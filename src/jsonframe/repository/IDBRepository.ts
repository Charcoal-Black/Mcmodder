import Dexie from "dexie";
import type { EntityTable, TransactionMode } from "dexie";
import type { AppRepository } from "./AppRepository";
import { omitKey } from "../../CollectionUtils";

/**
 * `AppRepository` 的 IndexedDB 形态实现（基于 Dexie）。
 *
 * # 存储结构
 * 同一数据库（`Mcmodder`）下按 `tableName` 分表。每行 = 一条数据 + 两个内部字段：
 * - `_filename`：该行所在文件的文件名（Dexie 索引，用于按文件筛选）；
 * - `_primaryKey`：Dexie 建表字符串的第一项（外层的 `primary key`，自增）。
 * 构造时传入的 `indexedKeys` 会作为额外索引加入建表 schema。
 *
 * # 文件语义（重要）
 * 文件名本身不在 IndexedDB 中登记 —— `createFile` 只把文件名记入内存数组 `tempFiles`，
 * 直到 `write` 真正写入数据后，文件名才会体现在 `listFilename` 的结果里；空文件被删除或
 * 从未写入时不会出现在列表中。`listFilename` 返回「库中出现的文件名」与 `tempFiles` 的并集。
 *
 * # 性能取舍
 * 相比 `GMStorageRepository` 的整存整取，本实现可按 `_filename` 精准删读，且借助
 * `_primaryKey` 支持逐行增删，适合数据量大、需要频繁单条读写的场景。
 *
 * # 分片事务（重要）
 * 单个 IndexedDB 请求携带上万行会一次性结构化克隆整段数据，既容易打满内存，也容易
 * 一次性撞上浏览器配额。因此读/写统一走 `readTransaction` / `writeTransaction` +
 * `runInChunks` / `mapInChunks` / `readPages`：按 `chunkSize`（默认 200 行）切片，
 * **所有分片共用同一个事务** —— 任一分片失败，Dexie 会让整个事务回滚，不会留下
 * 「写了一半」的文件。子类要跨表写入时，自己开一个包含全部表的事务再调用父类方法即可
 * （`runInTransaction` 检测到已有事务会直接加入，不会嵌套）。
 */
export class IDBRepository<T extends object> implements AppRepository<T> {
  protected readonly db;
  protected readonly version;
  /** Dexie 表句柄：行类型为 `IndexedType<IDBInsertType<T>>`（叠加 `_primaryKey` 与 `_filename`） */
  protected table?: EntityTable<IndexedType<IDBInsertType<T>>, "_primaryKey", IDBInsertType<T>>;
  /** 建表用列定义串，形如 `"_primaryKey, _filename, <indexedKeys 逗号连接>"` */
  private readonly columns;
  private readonly tableName: string;
  /** 已登记但尚未落盘的文件名（`createFile` 写入、`write` 落盘后仍保留） */
  private tempFiles: string[] = [];

  protected static readonly databaseName = "Mcmodder";
  /** v2（2026-11-30）：v1 建表串漏 `++` 把主表主键钉成非自增，而写入路径从不供键，
   *  建库以来任何写入必 DataError 回滚。v1 坏库由 `purgeLegacyBrokenDatabase` 清退。 */
  private static readonly versionNumber = 2;
  /** 单个分片最多携带的行数（读/写共用），见类注释「分片事务」 */
  protected static readonly defaultChunkSize = 200;
  /** 本实例的分片大小（构造时可覆写） */
  protected readonly chunkSize: number;

  /**
   * @param tableName 本仓储对应的表名。
   * @param indexedKeys 除 `_filename` 外需要建立的额外索引字段名。
   * @param chunkSize 单个事务内每个分片的最大行数，默认 `defaultChunkSize`。
   */
  constructor(
    tableName: string,
    indexedKeys: readonly string[],
    chunkSize: number = IDBRepository.defaultChunkSize,
  ) {
    this.db = new Dexie(IDBRepository.databaseName);
    // 主键 `++_primaryKey` 必须自增：写入方从不提供 `_primaryKey`（导入数据经
    // purifyData 白名单过滤，也不会携带内部键），非自增主键下首写即 DataError
    // （"Data provided to an operation does not meet requirements."）。
    // 建表串此前漏 `++`，与本类头注释「primary key，自增」相悖。
    this.columns = ["++_primaryKey", "_filename", ...indexedKeys].join(", ");
    this.version = this.db.version(IDBRepository.versionNumber);
    this.tableName = tableName;
    this.chunkSize = chunkSize > 0 ? chunkSize : IDBRepository.defaultChunkSize;
  }

  /** 子类可覆写以登记额外表（默认仅当前表），返回 `表名 → schema` 映射 */
  protected getSchema() {
    return {
      [this.tableName]: this.columns,
    };
  }

  /** 初始化：按 schema 建表并取得表句柄，随后清退 v1 坏库（见下） */
  async init() {
    this.version.stores(this.getSchema());
    this.table = this.db.table(this.tableName);
    await this.purgeLegacyBrokenDatabase();
  }

  /** 关闭 Dexie 连接（`AppRepository.close` 的 IDB 实现）；关闭后本实例不可再读写 */
  close() {
    this.db.close();
  }

  /**
   * v1 坏库清退（2026-11-30）。
   *
   * # 坏库成因
   * v1 建表串把主表主键 `_primaryKey` 声明成非自增（漏 `++`，与类头注释「primary key，
   * 自增」相悖），而写入路径从不供键 → 建库以来任何写操作必然 DataError 且事务回滚。
   * **坏库可证恒空**——主表/图标表从未成功落过一行，整库删除不丢任何数据
   * （`Mcmodder` 库只有本仓储族使用：唯一子类是 `ItemIDBRepository`，历史也无其他表）。
   *
   * # 为什么删除重建
   * Dexie 不支持原地改既有表的主键（UpgradeError「Not yet support for changing
   * primary key」）；又因写入恒败，不存在需要保留的迁移数据。
   *
   * # 检测手段：原生 IDB 读实际 schema
   * 主表 `autoIncrement === false` 即坏库（修复后必自增）。不用
   * `indexedDB.databases().version` 判版——Dexie 的声明版本与实际 IDB 版本是 ×10
   * 内部映射（声明 1 = 实际 10），依赖它必然测空。检测自身的 `indexedDB.open` 不声明
   * 版本（同版本重开不触发升级）；删除用静态 `Dexie.delete`——实例 `db.delete()` 后
   * 复用会报 DatabaseClosedError。
   */
  private async purgeLegacyBrokenDatabase() {
    try {
      const exists = (await indexedDB.databases()).some(
        (d) => d.name === IDBRepository.databaseName,
      );
      if (!exists) return;
      const broken = await new Promise<boolean>((resolve) => {
        const req = indexedDB.open(IDBRepository.databaseName);
        req.onsuccess = () => {
          const conn = req.result;
          let broken = false;
          try {
            if (Array.from(conn.objectStoreNames).includes(this.tableName)) {
              broken =
                conn.transaction(this.tableName, "readonly").objectStore(this.tableName)
                  .autoIncrement === false;
            }
          } catch {
            // 表不可读按非坏库处理（保守）：缺表/异形库交给 Dexie 自身升级链兜底
          }
          conn.close();
          resolve(broken);
        };
        req.onerror = () => resolve(false);
      });
      if (broken) await Dexie.delete(IDBRepository.databaseName);
    } catch {
      // 检测面不可用（如 databases() 缺席）→ 放行；坏库病征经既有错误通道暴露
    }
  }

  /**
   * 事务统一入口：当前已处于事务中（例如子类先开了跨表事务，再调用本类的读写方法）时
   * 直接加入该事务，避免 Dexie 事务嵌套；否则用 `tables` 新开一个 `mode` 事务。
   *
   * @param mode `"r"` 只读 / `"rw"` 读写。
   * @param tables 事务锁定的表（跨表操作须全部列出）。
   * @param scope 事务体；`scope` 抛错即整体回滚。
   */
  protected async runInTransaction<R>(
    mode: TransactionMode,
    tables: Dexie.Table[],
    scope: () => Promise<R>,
  ): Promise<R> {
    if (Dexie.currentTransaction) return await scope();
    return await this.db.transaction(mode, tables, scope);
  }

  /** 读事务：把内部多次分片读取放进同一快照，避免读到「写了一半」的数据 */
  protected async readTransaction<R>(tables: Dexie.Table[], scope: () => Promise<R>) {
    return await this.runInTransaction("r", tables, scope);
  }

  /**
   * 写事务：`scope` 内所有分片同生共死 —— 任一分片失败都会让整个事务回滚，
   * 因此**不要**在 `scope` 里吞掉分片抛出的错误。
   */
  protected async writeTransaction<R>(tables: Dexie.Table[], scope: () => Promise<R>) {
    return await this.runInTransaction("rw", tables, scope);
  }

  /**
   * 按 `chunkSize` 把数组切片；空数组返回空数组（不会产生空片）。
   * `size <= 0` 或未超过上限时整段作为一片。
   */
  protected static splitIntoChunks<U>(list: readonly U[], size: number): U[][] {
    if (list.length === 0) return [];
    if (size <= 0 || list.length <= size) return [list.slice()];
    const chunks: U[][] = [];
    for (let i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size));
    return chunks;
  }

  /**
   * 按片顺序执行写入动作（分批 `bulkPut` / `bulkAdd` / `delete`）。
   * 须在 `writeTransaction` 内调用，才能保证某一片失败时已写入的分片一并回滚。
   */
  protected async runInChunks<I>(
    input: readonly I[],
    work: (chunk: I[]) => Promise<unknown>,
  ): Promise<void> {
    for (const chunk of IDBRepository.splitIntoChunks(input, this.chunkSize)) {
      await work(chunk);
    }
  }

  /**
   * 按片顺序处理入参，并把各片结果按原顺序拼平（用于按主键 `bulkGet` / `anyOf` 读取）。
   * 每片的回调须在事务内执行，返回结果的行序会被保留。
   */
  protected async mapInChunks<I, O>(
    input: readonly I[],
    work: (chunk: I[]) => Promise<O[]>,
  ): Promise<O[]> {
    const result: O[] = [];
    for (const chunk of IDBRepository.splitIntoChunks(input, this.chunkSize)) {
      result.push(...(await work(chunk)));
    }
    return result;
  }

  /**
   * 分页读取整段结果：`fetchPage(offset, limit)` 每页最多返回 `chunkSize` 行，
   * 直到某一页不足 `chunkSize` 行为止。须在事务内调用（同一事务保证各页快照一致）。
   */
  protected async readPages<E>(
    fetchPage: (offset: number, limit: number) => Promise<E[]>,
  ): Promise<E[]> {
    const rows: E[] = [];
    for (let offset = 0; ; offset += this.chunkSize) {
      const page = await fetchPage(offset, this.chunkSize);
      rows.push(...page);
      if (page.length < this.chunkSize) return rows;
    }
  }

  /** 列出全部文件名：库中实际出现过的 `_filename` 与内存 `tempFiles` 的并集 */
  async listFilename() {
    const existFiles = await this.table!.orderBy("_filename").uniqueKeys();
    return existFiles.concat(this.tempFiles) as string[];
  }

  /** 新建空文件：仅登记文件名到内存，不落盘（见类注释「文件语义」） */
  async createFile(filename: string) {
    this.tempFiles.push(filename);
  }

  /** 删除指定文件的所有行，并从内存登记表中移除该文件名 */
  async deleteFile(filename: string) {
    await this.table!.where("_filename").equals(filename).delete();
    this.tempFiles = this.tempFiles.filter((e) => e !== filename);
  }

  /**
   * 读回指定文件的原始行（含 `_filename` / `_primaryKey` 等仓储内部字段）。
   * 仅供本类与子类内部使用；对调用方暴露的数据应通过 `read()` 获取。
   */
  protected async readRaw(filename: string) {
    return await this.readTransaction([this.table!], async () =>
      this.readPages((offset, limit) =>
        this.table!.where("_filename").equals(filename).offset(offset).limit(limit).toArray(),
      ),
    );
  }

  /** 去掉行上的仓储内部字段（不修改原行），返回调用方可见的干净数据 */
  protected static toPublicData<T extends object>(row: T): Omit<T, "_filename" | "_primaryKey"> {
    return omitKey(row as T & Partial<Record<"_filename" | "_primaryKey", unknown>>, [
      "_filename",
      "_primaryKey",
    ]) as Omit<T, "_filename" | "_primaryKey">;
  }

  /** 把调用方数据包装成待落盘的存储行：复制并剔除内部字段，不修改入参 */
  protected static toStorageRow<T extends object>(row: T, filename: string): IDBInsertType<T> {
    const copy = { ...row, _filename: filename } as IDBInsertType<T> & {
      _primaryKey?: number;
    };
    delete copy._primaryKey;
    return copy;
  }

  /** 读回指定文件的全部数据（不含仓储内部字段；保持插入/主键顺序，按 `chunkSize` 分页读，避免一次拉爆内存） */
  async read(filename: string): Promise<T[]> {
    const rows = await this.readRaw(filename);
    return rows.map((row) => IDBRepository.toPublicData(row) as T);
  }

  /**
   * 把文件名登记进 `tempFiles`：仅当库中已存在该文件名时追加，与 `createFile` 的语义一致。
   * 子类跨表覆写写入路径时（如 `ItemIDBRepository.write`）须复用本方法，
   * 避免「文件名登记」出现两套实现。
   */
  protected async markFilenameWritten(filename: string) {
    if ((await this.listFilename()).includes(filename)) {
      this.tempFiles.push(filename);
    }
  }

  /**
   * 覆写指定文件的全部数据：先删除该文件旧行，再为每条数据带上 `_filename` 后分片写入。
   * 删除与所有分片的写入在同一事务里，任一分片失败则整体回滚。
   *
   * 注意：若该文件名已存在（含仅登记于 `tempFiles` 的情况），会再次登记，
   * 与 `createFile` 的语义保持一致。
   *
   * @param filename 目标文件名。
   * @param data 新的全量数据。
   * @param onProgress 可选的写入进度回调（`0` ~ `1`），按每片 `bulkPut` 落地后的已写行数汇报。
   */
  async write(filename: string, data: T[], onProgress?: (progress: number) => void) {
    await this.writeTransaction([this.table!], async () => {
      await this.markFilenameWritten(filename);
      const dataWithFile = data.map((e) => IDBRepository.toStorageRow(e, filename));
      await this.table!.where("_filename").equals(filename).delete();
      let completed = 0;
      await this.runInChunks(dataWithFile, async (chunk) => {
        await this.table!.bulkPut(chunk);
        completed += chunk.length;
        onProgress?.(completed / data.length);
      });
    });
    // 空文件没有分片可写，也要给出一份「已完成」的进度，避免进度条停在 0
    if (data.length === 0) onProgress?.(1);
  }
}
