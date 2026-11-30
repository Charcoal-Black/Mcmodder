import Dexie from "dexie";
import type { EntityTable } from "dexie";
import type { AppRepository } from "./AppRepository";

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

  /**
   * @param tableName 本仓储对应的表名。
   * @param indexedKeys 除 `_filename` 外需要建立的额外索引字段名。
   */
  constructor(tableName: string, indexedKeys: readonly string[]) {
    this.db = new Dexie(IDBRepository.databaseName);
    // 主键 `++_primaryKey` 必须自增：写入方从不提供 `_primaryKey`（导入数据经
    // purifyData 白名单过滤，也不会携带内部键），非自增主键下首写即 DataError
    // （"Data provided to an operation does not meet requirements."）。
    // 建表串此前漏 `++`，与本类头注释「primary key，自增」相悖。
    this.columns = ["++_primaryKey", "_filename", ...indexedKeys].join(", ");
    this.version = this.db.version(IDBRepository.versionNumber);
    this.tableName = tableName;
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

  /** 读回指定文件的全部行（保持插入/主键顺序） */
  async read(filename: string) {
    return await this.table!.where("_filename").equals(filename).toArray();
  }

  /**
   * 覆写指定文件的全部数据：先删除该文件旧行，再为每条数据带上 `_filename` 后批量写入。
   *
   * 注意：若该文件名已存在（含仅登记于 `tempFiles` 的情况），会再次登记，
   * 与 `createFile` 的语义保持一致。
   */
  async write(filename: string, data: T[]) {
    if ((await this.listFilename()).includes(filename)) {
      this.tempFiles.push(filename);
    }
    const dataWithFile = data.map((e) => Object.assign(e, { _filename: filename }));
    await this.table!.where("_filename").equals(filename).delete();
    await this.table!.bulkPut(dataWithFile);
  }
}
