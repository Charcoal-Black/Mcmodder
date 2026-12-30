import type { AppRepository } from "./AppRepository";

/**
 * 检索面中的单条物品及其仓储定位主键。
 * 主键属于仓储内部信息，只用于后续按主键读取，不应写回物品数据或导出内容。
 */
export interface ItemSearchEntry<K extends number | string | symbol = number> {
  /** 仓储内部分配的主键（IDB 为自增数字，GM 形态为 `filename/index` 合成字符串） */
  primaryKey: K;
  /** 不含仓储内部字段的物品数据（不带图标） */
  item: Item;
}

/**
 * 物品仓储接口：在 `AppRepository` 文件级读写之上，额外支持「按主键/按条目」检索。
 *
 * # 泛型 `K`
 * 表示单条物品的「主键」类型，由底层实现决定：
 * - GM Storage 形态用字符串主键 `filename/index`（见 `ItemGMStorageRepository`，`K = string`）；
 * - IndexedDB 形态用自增数字主键 `_primaryKey`（见 `ItemIDBRepository`，`K = number`）。
 */
export interface ItemRepository<
  K extends number | string | symbol = number,
> extends AppRepository<Item> {
  /** 读取指定文件中全部条目的「检索面」：只返回干净的物品数据（不带图标、不含仓储内部字段） */
  readSearchText(filename: string): Promise<Item[]>;
  /** 读取指定文件中全部条目的检索面，并把仓储主键与干净的物品数据分开返回 */
  readSearchEntries(filename: string): Promise<ItemSearchEntry<K>[]>;
  /** 按主键批量读取条目；主键不存在时对应位置返回 undefined */
  readByPrimaryKeys(itemPrimaryKeys: K[]): Promise<Item[]>;
  /** 按条目对象读取（GM 形态直接原样返回；IDB 形态据 `_primaryKey` 补回图标），返回与入参对齐的结果 */
  readByItems(items: Item[]): Promise<Item[]>;
}
