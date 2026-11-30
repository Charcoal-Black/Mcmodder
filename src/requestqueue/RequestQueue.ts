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
 * - `C`：子类自己的上下文类型（{@link RequestQueueExecution.ctx}）；
 *
 * # 与 HTTP 层的关系
 * 「请求」具体是 `WebRequest`、要限速 / 暂停 / 断点续传的实现在 {@link WebRequestQueue}，
 * 它通过 {@link createPromise} 把 `parent.web.createRequest` 接进来。本类不碰任何 GM / 网络 API。
 */
export abstract class RequestQueue<T, R, C = never> {
  /** 是否空闲：`false` 表示从启动到全部完成的整个周期内都算忙 */
  isIdle = true;
  /** 本次运行的执行现场：队列（与 {@link queue} 同一份引用）、已回收的结果、进行中的下标集合、派发游标 */
  execution?: RequestQueueExecution<T, R, C>;
  /** 当前在飞的请求 Promise 集合，同时也是并发计数的依据 */
  running?: Set<Promise<RequestResult<R>>>;
  /** 全部完成后收集到的结果：静态队列按 `queue` 下标对齐，动态队列按成功顺序追加 */
  results?: RequestResult<R>[];

  constructor(
    /** 最大并发数 */
    protected readonly maxConcurrent = 6,
    /** 单个请求派发前的最小等待（ms） */
    protected readonly minInterval = 0,
    /** 根据 `request` 创建 `Promise` */
    protected readonly createPromise: (
      request: T,
      index: number,
      interval: number,
      baseInterval: number,
    ) => Promise<RequestResult<R>>,
  ) {}

  /**
   * 派发第 `index` 个请求：交给 `createPromise` 造 Promise，再把「在飞的 Promise」与
   * 「在飞的下标」登记进现场，交由 {@link execute} 的 `Promise.race` 回收。
   *
   * @param index 请求在 `queue` 中的下标
   * @param interval 本次派发前的等待时长
   * @param baseInterval 重试时倍增的基准间隔（缺省即本次的 `interval`）
   */
  protected async sendRequest(index: number, interval: number, baseInterval = interval) {
    const request = this.execution!.queue[index];
    const promise = this.createPromise(request, index, interval, baseInterval);
    this.running!.add(promise);
    // runningIndex 记录「在飞的下标」，它会被写进备份：中断后据此判断哪些结果尚未拿到
    this.execution!.runningIndex!.add(index);
  }

  /**
   * 主循环：尽可能填满并发地派发请求，直到全部派发完且在飞请求全部落地。
   *
   * 每轮二选一——**有空位就继续派发**（每格派发后调用 {@link onProgress}），
   * **没空位就等最先回来的那个**，收回后立刻回到循环顶部补位。
   *
   * 重入保护与现场初始化由子类在调 `super.execute()` 之前完成，本方法只消费已建好的
   * {@link execution} 与 {@link running}。
   */
  async execute() {
    if (!this.execution || this.running === undefined) return;
    const requestLength = this.execution.queue.length;
    // 派发条件与结束条件是两个「或」：队列派完 ≠ 结束，在飞的还得等回来
    while (this.execution.progress < requestLength || this.running.size) {
      if (this.running.size < this.maxConcurrent && this.execution.progress < requestLength) {
        const index = this.execution.progress;
        const request = this.execution.queue[index];
        if (request !== undefined && Object.prototype.hasOwnProperty.call(request, "config")) {
          this.sendRequest(index, this.minInterval);
        }
        // 无论这一格是否为空洞，游标都要前进（洞位只留空结果）
        this.execution.progress++;
        this.onProgress();
      } else {
        // 并发已满：等最先返回的那个，收完立刻回到循环顶部补位
        const result = await Promise.race(this.running);
        this.storeResult(result);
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
