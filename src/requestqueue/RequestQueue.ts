/**
 * 队列的核心循环：只认「一份请求表 + 一个把请求变成 Promise 的工厂」，不关心请求长什么样。
 *
 * # 它做什么
 * 用一个「生产者-消费者」式的循环把 `execution.queue` 消化掉：
 * - **并发上限** `maxConcurrent`：同时在飞的 Promise 不超过这个数；
 * - **派发间隔** `minInterval`：每派发一格前至少等这么久（由 `createPromise` 自己落实）；
 * - **结果对齐**：每个 Promise 要么在 `storeResult` 里按 `index` 写回槽位，要么被丢弃；
 * - **空槽**：`queue` 里没有实际请求的格子（子类用 `new Array(n)` 打洞留下的 `undefined`）直接跳过，
 *   但游标照常前进，对齐的结果数组里留空位。
 *
 * # 泛型
 * - `T`：单个请求的类型；
 * - `R`：单个请求成功后的结果类型。
 * - `C`：运行上下文类型（{@link RequestQueueExecution.ctx}）：子类自己的状态，或 `runTasks` 传入的占位 `{}`；
 *
 * # 与 HTTP 层的关系
 * 「请求」具体是 `WebRequest`、要限速 / 暂停 / 断点续传的实现在 {@link WebRequestQueue}，
 * 它通过 {@link createPromise} 把 `parent.web.createRequest` 接进来。本类不碰任何 GM / 网络 API。
 *
 * # 非网络任务
 * 本类不依赖 `Mcmodder`、也不要求子类：本地异步任务（例如 IndexedDB 图标 Base64 ↔ Blob
 * 的批量转换）可以直接 `new RequestQueue(并发数, 0, 工厂).runTasks(任务表, ctx)` 来限并发，
 * 结果按任务下标对齐返回（见 {@link runTasks}）。这类场景没有备份 / 暂停 / 全局限速。
 */
export class RequestQueue<T, R, C = Record<string, never>> {
  /** 是否空闲：`false` 表示从启动到全部完成的整个周期内都算忙 */
  isIdle = true;
  /** 待执行的请求表：子类在 `run()` 里填好，或由 {@link runTasks} 直接传入；与 `execution.queue` 共享引用 */
  queue: T[] = [];
  /** 本次运行的执行现场：队列（与 {@link queue} 同一份引用）、已回收的结果、进行中的下标集合、派发游标 */
  execution?: RequestQueueExecution<T, R, C>;
  /** 当前在飞的请求 Promise 集合，同时也是并发计数的依据 */
  running?: Set<Promise<RequestResult<R>>>;
  /** 全部完成后收集到的结果：静态队列按 `queue` 下标对齐，动态队列按成功顺序追加 */
  results?: RequestResult<R>[];
  /** 运行上下文：子类在启动前赋值，或由 {@link runTasks} 传入；会并入 `execution.ctx` 并随备份持久化 */
  ctx?: C;
  /** 本轮已落地的任务数（`onSettled` 的分子）；每次 {@link initializeExecution} 归零 */
  private settledCount = 0;
  /** 本轮实际任务数（`onSettled` 的分母，不含空洞）；在 {@link execute} 开始时计算 */
  private taskTotal = 0;
  /** 已落地、等待 `execute` 回收的结果：同一批可能落地多个，不能像 `Promise.race` 那样只取一个 */
  private settledResults: RequestResult<R>[] = [];
  /** 等待「至少一个任务落地」的唤醒函数；`execute` 在无事可做时挂上 */
  private wake?: () => void;

  constructor(
    /** 最大并发数 */
    protected readonly maxConcurrent = 6,
    /** 单个请求派发前的最小等待（ms） */
    protected readonly minInterval = 0,
    /** 根据 `request` 创建 `Promise` */
    protected readonly createPromise: (
      request: T,
      index: number,
      interval?: number,
      baseInterval?: number,
    ) => Promise<RequestResult<R>>,
    /**
     * 每个任务**落地**后的回调（可选），用于向 UI 汇报进度：
     * - `completed`：本轮已落地的任务数（成功、失败都算；重试会重复计数）；
     * - `total`：本轮实际任务数，**不含** `queue` 里的空洞（`undefined`）。
     *
     * 与 {@link onProgress} 的区别：后者按**派发**计数（且被 `WebRequestQueue` 用于自动备份），
     * 会领先实际完成数最多 `maxConcurrent` 个，不能当作「已完成」来用。
     */
    protected readonly onSettled?: (completed: number, total: number) => void,
  ) {}

  /**
   * 派发第 `index` 个请求：交给 `createPromise` 造 Promise，再把「在飞的 Promise」与
   * 「在飞的下标」登记进现场，交由 {@link execute} 回收。
   *
   * 落地时先把结果压进 {@link settledResults}（等 `execute` 统一写回），再撤销在飞登记、
   * 累加进度并唤醒可能正在等待的 `execute`。登记在 Promise 的 `.finally` 里成对撤销，
   * 因此 Promise 一落地就会从 {@link running} 与 `execution.runningIndex` 中消失；
   * 重试（子类再次调用本方法）会重新登记。
   *
   * @param index 请求在 `queue` 中的下标
   * @param interval 本次派发前的等待时长
   * @param baseInterval 重试时倍增的基准间隔（缺省即本次的 `interval`）
   */
  protected async sendRequest(index: number, interval: number, baseInterval = interval) {
    const request = this.execution!.queue[index];
    const promise = this.createPromise(request, index, interval, baseInterval)
      .then((result) => {
        // 先暂存结果：`execute` 醒来后逐个 `storeResult`，不会因为一批同时落地而漏掉
        this.settledResults.push(result);
        return result;
      })
      .finally(() => {
        this.running!.delete(promise);
        this.execution!.runningIndex!.delete(index);
        // 进度按「落地」计数：即使多个 Promise 在同一微任务批次里一起落地，也不会漏计
        this.settledCount++;
        this.onSettled?.(this.settledCount, this.taskTotal);
        this.wake?.();
      });
    this.running!.add(promise);
    // runningIndex 记录「在飞的下标」，它会被写进备份：中断后据此判断哪些结果尚未拿到
    this.execution!.runningIndex!.add(index);
  }

  /** 结果数组的初始形态：按请求数开同长度的空槽（下标对齐）；动态队列会 override 成空数组 */
  protected getResultInitializer(requestLength?: number) {
    return new Array(requestLength);
  }

  /**
   * 建一份执行现场：把 {@link ctx} 原样放进 `execution.ctx`，按 {@link getResultInitializer}
   * 开出结果数组，并清空在飞集合与派发游标。
   *
   * 重入保护由调用方负责（{@link runTasks} 与 {@link WebRequestQueue.execute} 各自检查），
   * 本方法只决定「现场长什么样」。`ctx` 未赋值时直接抛错——子类常把它当唯一数据源，
   * 静默跑空队列只会让问题更晚暴露。
   */
  protected initializeExecution() {
    this.isIdle = false;
    if (this.ctx === undefined) {
      throw new Error("`ctx` is undefined");
    }
    this.settledCount = 0;
    this.execution = {
      ctx: this.ctx,
      queue: this.queue,
      results: this.getResultInitializer(this.queue.length),
      runningIndex: new Set(),
      progress: 0,
    };
    this.running = new Set();
  }

  /**
   * 「一次性任务表」的通用入口：建现场 → 跑完 → 返回与 `queue` 下标对齐的结果数组。
   *
   * 面向**不涉及 HTTP 的本地异步任务**（如 IDB 图标转换）：没有备份、暂停与全局限速，
   * 只有 `maxConcurrent` 并发上限，`minInterval` 通常传 0。`ctx` 仅用于满足现场结构，
   * 传 `{}` 即可（`C` 的默认值正是 `Record<string, never>`）。
   *
   * 失败任务的槽位留空（与静态队列语义一致），调用方按 `results[i]?.value` 取值即可。
   * 需要汇报进度时，在构造时传入 `onSettled`（见构造函数注释）。
   *
   * @param queue 任务表；空洞（`undefined`）会被跳过并留空结果槽
   * @param ctx 运行上下文，原样放进 `execution.ctx`
   * @returns 与 `queue` 下标对齐的结果数组
   */
  async runTasks(queue: T[], ctx: C): Promise<RequestResult<R>[]> {
    if (!this.isIdle) throw new Error("该队列已在运行中...");
    this.queue = queue;
    this.ctx = ctx;
    this.initializeExecution();
    await this.execute();
    return this.results!;
  }

  /**
   * 主循环：尽可能填满并发地派发请求，直到全部派发完且在飞请求全部落地。
   *
   * 每轮二选一——**有空位就继续派发**（每格派发后调用 {@link onProgress}），
   * **没空位就等任意一个落地**（落地时结果先压进 {@link settledResults}，这里再统一回收）。
   * 一批里可能同时落地多个，因此回收是「清空队列」而不是只取一个。
   *
   * 重入保护与现场初始化由调用方完成（{@link runTasks}，或子类在调 `super.execute()`
   * 之前自己建好现场），本方法只消费已建好的 {@link execution} 与 {@link running}。
   */
  async execute() {
    if (!this.execution || this.running === undefined) return;
    this.settledResults = [];
    this.settledCount = 0;
    const requestLength = this.execution.queue.length;
    // 实际任务数（排除打洞留下的空槽）：进度分母不能用 requestLength，否则有洞时永远到不了 100%
    this.taskTotal = this.execution.queue.reduce<number>(
      (count, request) => count + (request === undefined ? 0 : 1),
      0,
    );
    // 派发条件与结束条件是两个「或」：队列派完 ≠ 结束，在飞的还得等回来
    while (this.execution.progress < requestLength || this.running.size) {
      if (this.running.size < this.maxConcurrent && this.execution.progress < requestLength) {
        const index = this.execution.progress;
        const request = this.execution.queue[index];
        if (request !== undefined) {
          this.sendRequest(index, this.minInterval);
        }
        // 无论这一格是否为空洞，游标都要前进（洞位只留空结果）
        this.execution.progress++;
        this.onProgress();
      } else {
        // 并发已满：等任意一个落地（`.finally` 里会唤醒），收完立刻回到循环顶部补位
        await new Promise<void>((resolve) => {
          this.wake = resolve;
        });
        this.wake = undefined;
        // 同一批可能落地多个：全部回收，避免漏掉同时完成的结果
        while (this.settledResults.length) {
          this.storeResult(this.settledResults.shift()!);
        }
      }
    }
    this.results = this.execution.results;
    this.isIdle = true;
  }

  /** 回收一个完成的结果：按 `index` 写回对齐槽位，失败与缺下标的结果直接丢弃 */
  protected storeResult(result: RequestResult<R>) {
    if (result?.success && result.index !== undefined) {
      this.execution!.results[result.index] = result;
    }
  }

  /** 派发游标每前进一格（不论该格是请求还是空洞）时的回调；备份频率等按此计数 */
  protected onProgress() {}
}
