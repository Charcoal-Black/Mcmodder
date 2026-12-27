export interface Item {
  /**
   * 该物品的百科资料 ID，
   * 未绑定百科资料时为 `0`
   */
  id: number;
  /**
   * 该物品的在百科中的资料类型编号，
   * 留空视为 `1` = 物品/方块
   */
  itemType?: number;
  /**
   * 该物品在百科中所属模组 ID
   */
  classID: number;
  /** 模组缩写 */
  classAbbr?: string;
  /** 该物品在百科中的所属模组主要名称 */
  className?: string;
  /** 模组次要名称 */
  classEname?: string;
  /** 注册名 */
  registerName?: string;
  /**
   * Meta ID
   * 仅用于 Minecraft 1.13-
   */
  metadata?: number;
  /** 小图标的 Base64 码 */
  smallIcon?: string;
  /** 大图标的 Base64 码 */
  largeIcon?: string;
  /** 物品的主要名称 */
  name: string;
  /** 物品的次要名称 */
  englishName?: string;
  /**
   * 具体意义视 JSON 来源/用途决定
   * - 百科内资料导出 -> 在百科中的资料分类
   * - 游戏内物品导出 -> 创造模式物品栏名称
   */
  creativeTabName?: string;
  /** 物品在百科中所属的版本分支 */
  branch?: string;
  /**
   * 若属于物品，则：若是 `BlockItem` 则为 `Block`，否则为 `Item`；
   * 若属于实体，则为 `Entity`
   */
  type?: "Block" | "Item" | "Entity";
  /**
   * 如果是合并子资料，则代表合并至的父资料百科内 ID
   * 否则此项留空
   */
  jumpTo?: number;
  /** 是否是合并父资料 */
  jumpParent?: boolean;
  /**
   * 如果是综合子资料，则代表综合至的父资料百科内 ID
   * 否则此项留空
   */
  generalTo?: number;
  /** 是否是综合父资料 */
  generalParent?: boolean;
  /** 若是综合父资料，则统计其子资料的数量 */
  generalNum?: number;
  /**
   * 矿物词典 / 物品标签列表的序列化
   *
   * 以单个逗号 `,` 不带空格分隔
   *
   * 每项无引号 `""` 包裹，无前缀 `#`；
   * 最外层*有*方括号 `[]`
   *
   * 合法的例子: `[minecraft:piglin_loved,forge:ingots/gold]`
   */
  OredictList?: string;
  /**
   * 可用挖掘工具的序列化
   *
   * 每一项都是一个物品的百科资料 ID 而非注册名
   * 以单个逗号 `,` 不带空格分隔
   *
   * 每项无引号 `""` 包裹，无前缀 `#`；
   * 最外层*有*方括号 `[]`
   *
   * 合法的例子: `[1,2]`
   */
  harvestTools?: string;
  /**
   * 最大堆叠（百科旧版也称“最大叠加”，今已更正）
   * 一些环境下使用别名 {@link UnpurifiedItem.maxStacksSize}`，脚本统一使用 `maxStackSize`
   */
  maxStackSize?: number;
  /** 最大耐久 */
  maxDurability?: number;
  /** 正文内容 */
  content?: string;
}

export type ItemList = Item[];

/** 资料预览右侧信息表中的一行（资料分类、最大堆叠等） */
export interface LinkPreviewInfoRow {
  /** 字段名（已去掉末尾的冒号） */
  label: string;
  /** 字段值的纯文本 */
  value: string;
  /** 字段值中第一个链接的绝对地址 */
  href?: string;
}

/** 物品资料预览：`getItemByID(id, true)` 在 `Item` 之外额外解析出的内容 */
export interface ItemPreview extends Item {
  /** 正文 HTML（已移除引用框中的编辑链接） */
  content: string;
  /** 右侧信息表解析出的结构化行 */
  infoRows: LinkPreviewInfoRow[];
  /** 合成 / 用途页链接 */
  tabUrl?: string;
}

/** 各导出器导出的物品数据，需经 `ItemJsonFrame.parseText` 归一化后才能作为 {@link Item} 使用 */
export interface UnpurifiedItem extends Omit<Item, "maxStackSize" | "maxDurability"> {
  /** 对应原 maxStackSize（IRR、IconR 的 Forge 移植、LMS、MAEx） */
  maxStacksSize?: number;
  /** 对应原 creativeTabName（Darknight 的移植不输出该字段） */
  CreativeTabName?: string;
  /** 对应原 englishName（IRR、MAEx 的实体导出行使用该大小写） */
  Englishname?: string;
  /** IconR v2 会把堆叠数与耐久序列化成字符串 */
  maxStackSize?: number | string;
  /** 同上，IconR v2 为字符串 */
  maxDurability?: number | string;
  /** IconR v2 的物品标签，以数组形式输出，需转换为 {@link Item.OredictList} */
  TagList?: string[] | string;
  /** MAEx 的合并文件（`<ns>_all.json`）用该字段区分物品/实体/效果/流体 */
  kind?: string;
  /** 实体/效果/流体的主图标（裸 Base64 或 Data URL），需转换为 {@link Item.largeIcon} */
  Icon?: string;
  /** MAEx 实体/效果/流体的 32×32 小图标；实体图标没有小图标，归一化时忽略 */
  IconSmall?: string;
}

export interface ItemIcon {
  itemPrimaryKey: number;
  smallIcon?: Blob;
  largeIcon?: Blob;
}

export interface Class {
  id: number;
  name: string;
  englishName: string;
  abbr: string;
  cover?: string;
}

/** 模组状态 / 开源状态的展示信息 */
export interface ClassPreviewTag {
  /** 站点显示的文字（如「活跃」「开源」） */
  text: string;
  /** 站点样式编号，对应 `status-N` / `source-N` */
  level?: number;
  /** 悬浮说明 */
  description?: string;
}

/** 模组资料预览：`getClassByID(id, true)` 在 `Class` 之外额外解析出的内容 */
export interface ClassPreview extends Class {
  /** 正文 HTML */
  content: string;
  /** 更新状态（如「活跃」「停更」） */
  status?: ClassPreviewTag;
  /** 开源状态 */
  source?: ClassPreviewTag;
}

export interface Author {
  id: number;
  name: string;
  alias: string;
  isTeam: boolean;
}

export interface Oredict {
  id: string;
}

export interface AutoLinkSearchTag {
  /** 匹配总分值 */
  matchScore: number;
  /** 是否完全匹配 ID */
  isAbsoluteMatches?: boolean;
  /** 所属模组是否匹配 */
  isModMatches?: boolean;
  /** 是否是原版系物品 */
  isModVanilla?: boolean;
  /** 附属模组是否匹配 */
  isModExpansionMatches?: boolean;
  /** 前置模组是否匹配 */
  isModDependenceMatches?: boolean;
  /** 成功匹配的字段与匹配范围 */
  ranges?: Partial<Record<keyof Item, [number, number][]>>;
}

export type AutoLinkEntryType = "item" | "class" | "modpack" | "author" | "oredict";

export interface AutoLinkBaseEntry {
  searchTag: AutoLinkSearchTag;
  type: AutoLinkEntryType;
}

export interface AutoLinkItemEntry extends AutoLinkBaseEntry {
  data: Item;
  type: "item";
}

export interface AutoLinkClassEntry extends AutoLinkBaseEntry {
  data: Class;
  type: "class" | "modpack";
}

export interface AutoLinkAuthorEntry extends AutoLinkBaseEntry {
  data: Author;
  type: "author";
}

export interface AutoLinkOredictEntry extends AutoLinkBaseEntry {
  data: Oredict;
  type: "oredict";
}

export type AutoLinkEntry =
  AutoLinkItemEntry | AutoLinkClassEntry | AutoLinkAuthorEntry | AutoLinkOredictEntry;

export type AutoLinkEntries = AutoLinkEntry[];

export type Almanacs = {
  date: number;
  good: string[];
  bad: string[];
};

export type AlmanacsPage = {
  almanacs: Almanacs;
  prevDate: number;
  nextDate: number;
};

export interface ChangedStorage {
  id: string;
  timestamp: number;
  item: string;
  key: string;
}

export type RecipeIngredient = string | string[];

export interface Recipe {
  in_id?: Record<string, RecipeIngredient>;
  out_id?: Record<string, RecipeIngredient>;
  in_num?: Record<string, number>;
  out_num?: Record<string, number>;
  in_chance?: Record<string, number>;
  out_chance?: Record<string, number>;
  power_num?: Record<string, string>;
  gui_id: string;
}

export interface SimpleRecipe extends Recipe {
  in_id?: Record<string, string>;
  out_id?: Record<string, string>;
}

export type RecipeList = Recipe[];

/** 一个表达自定义资料类型的数据 */
export interface ItemType {
  /** 所属模组 ID */
  classID: number;
  /** 资料类型的数字 ID */
  typeID: number;
  /** 资料类型 FontAwesome 图标代码，不要忽略前缀 `fa-` 或 `fas-` 等，若是百科原生类型（`classID` = 0）则为单字符 */
  icon: string;
  /** 资料类型名称 */
  text: string;
  /** 资料类型的十六进制格式颜色，带有前缀 `#` */
  color: string;
}

export interface Profile {
  /**
   * 存储在浏览器 Cookie 中的验证用户身份的 UUID
   *
   * 只有用户拥有的账号信息才存在此属性
   */
  uuid?: string;

  /**
   * 已认证账户的认证 UID
   */
  auth_uid?: number;

  /**
   * 已认证账户的认证用户名
   */
  auth_username?: string;

  /**
   * 已认证账户的认证密钥
   */
  auth_key?: string;

  /**
   * 该账户的登录信息会于该时间戳 (毫秒单位) 过期，届时必须重新登录以刷新登录信息
   *
   * 百科账号登录一般 30 天过期，QQ 登录 7 天过期
   *
   * 只有用户拥有的账号信息才存在此属性
   */
  expirationDate?: number;

  /** 用户头像的图片 URL */
  avatar: string;

  /**
   * 用户*当前使用*的昵称，可以在百科个人主页设置里修改
   *
   * 注意不要和 `username` 混淆，默认二者相同
   */
  nickname: string;

  /**
   * 用户*注册使用*的昵称，已被使用的昵称无法重复使用，
   * 一经设置无法更改，QQ 登录则为 “QQ酱<百科用户ID>”
   *
   * 注意不要和 `nickname` 混淆，默认二者相同
   */
  username: string;

  /** 用户的注册时间戳 (毫秒单位)，用于科龄计算和周年提醒 */
  regTime: number;
  /** 主站用户等级，注意不要和社群用户等级混淆 */
  lv: number;

  /**
   * 主站用户组，通常表示为下列字符串之一：
   * - 百科用户
   * - 百科编辑员
   * - 资深编辑员
   * - 禁止发言
   * - 禁止编辑
   * - 禁止访问
   */
  userGroup: string;

  /** 总编辑字节数 */
  editByte: number;
  /** 总编辑次数 */
  editNum: number;
  /** 平均字节数，只计正文有字节数增加的编辑 */
  editAvg: number;
  /** 编辑员区域的模组 ID 列表与授予时刻 */
  editors?: { id: number; grantedAt: number }[];
  /** 编辑员区域的模组 ID 列表，以单个逗号 `,` 分隔 @deprecated 请使用 {@link editors} */
  editorModList?: string;
  /** 管理员区域的模组 ID 列表与授予时刻 */
  managers?: { id: number; grantedAt: number }[];
  /** 管理员区域的模组 ID 列表，以单个逗号 `,` 分隔 @deprecated 请使用 {@link managers} */
  adminModList?: string;
  /** 开发者区域的模组 ID 列表与授予时刻 */
  developers?: { id: number; grantedAt: number }[];
  /** 开发者区域的模组 ID 列表，以单个逗号 `,` 分隔 @deprecated 请使用 {@link developers} */
  devModList?: string;
  /** 权限等级 */
  permission: Permission;
  /** 该数据上次更新的时间戳 */
  lastUpdated?: number;

  /**
   * 用户已完成但尚未弹出过提示的成就 ID 列表，以单个 `,` 分隔
   */
  completed?: string;

  /**
   * 用户所有成就的完成情况的序列化
   */
  advancements?: string;

  /**
   * 关注模组列表
   */
  subscribeModlist?: number[];

  /**
   * 预编辑列表
   */
  preSubmitList?: PreSubmission[];

  /**
   * 最近一次周年庆祝时，账号自注册至今所过去的年份数
   */
  annualCelebration?: number;

  /**
   * 用户在社群中填写的生日，为生日当日零点的时间戳（毫秒，固定按 UTC+8 解析）。
   *
   * - `undefined`：本地还没有获取过（下次遇到该用户时需要补抓）；
   * - `null`：已经获取过，但用户未设置或未公开生日（不要重复抓取）。
   */
  birthday?: number | null;

  /**
   * 最近一次送上生日祝福的是哪一天，为生日当日 UTC+8 零点的时间戳，用于每年只提示一次
   */
  birthdayBlessed?: number;
}

export interface Advancement {
  lang: string;
  category: import("../advancement/AdvancementUtils").AdvancementType;
  id: import("../advancement/AdvancementUtils").AdvancementID;
  range: number;
  exp: number;
  image?: string | null;
  reward?: number | null;
  tier?: number;
  isCustom: boolean;
  prev?: Advancement;
  next?: Advancement;
  level?: number;
}

export interface AdvancementProgression {
  id: import("../advancement/AdvancementUtils").AdvancementID;
  progress: number;
}

export interface VerifyContent {
  row: JQuery;
  title: string;
  currentCell: JQuery;
  previousCell: JQuery;
  currentText: JQuery;
  previousText: JQuery;
  current: JQuery;
  previous: JQuery;
}

export interface VerifyCheckResult {
  error: string[];
  warning: string[];
  info: string[];
}

export interface ClassName {
  className: string;
  classEname: string;
  classAbbr: string;
}

export interface Key {
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  keyCode?: number;
  key?: string;
}

export type ItemCustomTypeList = ItemType[];

export interface GameVersion {
  date: Date;
  name: string;
  mcver: string[];
  logid: number;
}

export interface CFGameVersion {
  id: number;
  releaseType: number;
  fileName: string;
  gameVersions: string[];
  dateCreated: number;
}

export interface MRGameVersion {
  id: number;
  version_type: string;
  version_number: string;
  game_versions: string[];
  date_published: number;
}

export interface GameVersionCompareEntry {
  platform: 1 | 2;
  cfid?: string;
  mrid?: string;
  fileID: number;
  releaseType: string;
  displayName: string;
  gameVersions: string;
  releaseTime: Date;
  mcmodVer?: string;
  mcmodMcver?: string;
  mcmodDate?: Date;
  options: string;
}

export interface RecentlyVisited {
  id: number;
  time: number;
}

/**
 * 动态纹理可以使纹理随着时间的变化而自动变化。在实际运行过程中，动态纹理的每帧都在重复上传到同一个纹理的位置，
 * 使得渲染时纹理产生变化。
 *
 * @see https://zh.minecraft.wiki/w/%E7%BA%B9%E7%90%86#%E5%8A%A8%E6%80%81%E7%BA%B9%E7%90%86
 */
export interface AnimatedTexture {
  /**
   * （大于 0）帧纹理的高度，以像素为单位。如果指定高度的同时不指定宽度，则帧纹理的宽度为整个纹理的宽度。
   * 如果宽度和高度都不指定，则帧纹理的大小为正方形，边长为高度和宽度的较小值。
   * 如果指定的高度大于纹理的高度，则这个纹理会被作为静态纹理渲染。
   * 设置为 -1 则与不设置此值无差别。
   *
   * @warning 此值很少被设置和使用，脚本目前忽略该值，若使用时遇到非预期现象，请报告。
   */
  height?: number;

  /**
   * （大于 0）帧纹理的宽度，以像素为单位。如果指定宽度的同时不指定高度，则帧纹理的高度为整个纹理的高度。
   * 如果宽度和高度都不指定，则帧纹理的大小为正方形，边长为高度和宽度的较小值。
   * 如果指定的宽度大于纹理的宽度，则这个纹理会被作为静态纹理渲染。
   * 设置为 -1 则与不设置此值无差别。
   *
   * @warning 此值很少被设置和使用，脚本目前忽略该值，若使用时遇到非预期现象，请报告。
   */
  width?: number;

  /**
   * 一个帧列表，列表内的帧按照顺序依次播放，当播放到最后一帧完毕时从头开始继续播放。
   * 如果此列表不存在或为空，则按照帧纹理的顺序作为播放顺序。
   */
  frames?: (
    | {
        /**
         * （不小于 0）指定这一帧显示帧纹理的编号。如果帧纹理的编号小于0或大于帧纹理数量，则这一帧不会被播放。
         */
        index: number;

        /**
         * （大于 0）这一帧的持续时间，覆盖整型 {@link frametime} 的值。如果此值不大于 0，则这一帧不会被播放。
         */
        time?: number;
      }
    | number
  )[];

  /**
   * （大于 0）设置每一帧渲染持续多少游戏刻。
   * @default 1
   */
  frametime?: number;

  /**
   * 表示是否在帧之间进行插值渲染。如果为 true，游戏将根据当前渲染帧的时间混合前后两帧的纹理进行渲染。
   * @default false
   */
  interpolate?: boolean;
}

export interface Splash {
  time: number;
  content: string;
  num: number;
}

export interface ClassRelation {
  id: number;
  children: number[];
}

export interface RankUserStorage {
  user: number;
  value: number;
}

export type RankStorage = RankUserStorage[];

export interface RankDisplay {
  date: number;
  byteTop1: string;
  totalEdited: number;
  size: number;
}

export interface FileDisplay {
  fileName: string;
  size: number;
}
