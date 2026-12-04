/**
 * 应用数据仓储的抽象接口：以「文件」为单位组织某种类型的数据列表，
 * 屏蔽底层存储形态差异（GM Storage / IndexedDB）。
 *
 * # 设计约定
 * - 「文件」是一个逻辑分组单元（如一个导入的 JSON 文件），由文件名唯一标识；
 *   `createFile` → `write` 即可落盘一个文件，`listFilename` → `read` 可再读回。
 * - 所有方法均为异步（返回 Promise），即便底层实现是同步的也保持接口一致。
 * - 泛型 `T` 为单条数据的类型（如 `Item`）。
 */
export interface AppRepository<T extends object> {
  /** 初始化底层存储（建库/建表/建默认值等），须在其余方法之前调用 */
  init(): Promise<void>;
  /**
   * 可选：释放底层资源（如 IndexedDB 连接）。由仓库所有者调用；组件只关闭自己创建的仓库，
   * 外部注入的共享仓库仍由调用方管理。
   */
  close?(): Awaitable<void>;
  /** 列出当前已存在的所有文件名 */
  listFilename(): Promise<string[]>;
  /** 新建一个空文件（仅登记文件名，不写数据） */
  createFile(filename: string): Promise<void>;
  /** 删除指定文件 */
  deleteFile(filename: string): Promise<void>;
  /**
   * 读回指定文件的全部数据。
   *
   * @param filename 目标文件名
   * @param onProgress 可选的读取进度回调（`0` ~ `1`）。不同实现覆盖的阶段不同
   *                   （如 IDB 形态目前只覆盖图标回填），无法报告进度的实现可以不调用
   */
  read(filename: string, onProgress?: (progress: number) => void): Promise<T[]>;
  // readByIndex(index: number): Promise<T | undefined>;
  /**
   * 覆写指定文件的全部数据。
   *
   * @param filename 目标文件名
   * @param data 新的全量数据
   * @param onProgress 可选的写入进度回调（`0` ~ `1`）。分片写入的实现可按已写入行数汇报
   *                   （如 IDB 形态）；同步落盘的实现（GM Storage）过程中没有可汇报的中间态，
   *                   可以不调用
   */
  write(filename: string, data: T[], onProgress?: (progress: number) => void): Promise<void>;
}
