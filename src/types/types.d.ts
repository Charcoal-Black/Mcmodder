declare const unsafeWindow: unknown;

type Mutable<T> = {
  -readonly [K in keyof T]: T[K];
};

type Equal<X, Y> =
  (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2 ? true : false;

type KeysOfType<T, P> = {
  [K in keyof T]-?: T[K] extends P ? K : never;
}[keyof T];

type KeysOfExactType<T, P> = {
  [K in keyof T]-?: Equal<T[K], P> extends true ? K : never;
}[keyof T];

type ValueOf<T extends object> = T[keyof T];

type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

type DeepRequired<T> = {
  [P in keyof T]-?: T[P] extends object ? DeepRequired<T[P]> : T[P];
};

type SetRequired<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>;

type SetDeepRequired<T, K extends keyof T> = Omit<T, K> & DeepRequired<Pick<T, K>>;

type ReverseMap<T extends Record<PropertyKey, PropertyKey>> = {
  [K in keyof T as T[K]]: K;
};

type ElementOf<T extends readonly unknown[]> = T[number];

type ArrayToMap<
  T extends ReadonlyArray<Record<PropertyKey, unknown>>,
  K extends keyof ElementOf<T>,
> = {
  [V in Extract<ElementOf<T>[K], PropertyKey>]: Extract<ElementOf<T>, { [P in K]: V }>;
};

type ArrayToMap2<
  T extends ReadonlyArray<Record<PropertyKey, unknown>>,
  K extends keyof ElementOf<T>,
  K2 extends keyof ElementOf<T>,
> = {
  [V in Extract<ElementOf<T>[K], PropertyKey>]: Extract<ElementOf<T>, { [P in K]: V }>[K2];
};

type WithDefault<T, V> =
  Equal<Extract<T, undefined>, undefined> extends true ? Exclude<T, undefined> | V : T;

type WithDefaultKey<T extends Record<PropertyKey, unknown>, K extends PropertyKey, V> = Omit<
  T,
  K
> & {
  [P in K]: P extends keyof T ? WithDefault<T[P], V> : V;
};

type Awaitable<T> = T | Promise<T>;

type Arrayable<T> = T | T[];

type IndexedType<T extends object, K extends number | string | symbol = number> = T & {
  _primaryKey: K;
};

type IDBInsertType<T extends object> = T & { _filename: string };

interface RGB {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

interface HSL {
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

interface RGBA extends RGB {
  readonly a: number;
}

interface HSLA extends HSL {
  readonly a: number;
}

/**
 * 调色盘：一组「颜色名 → 颜色值」的映射。
 * 颜色名是最终 CSS 变量的组成部分（如 `background` ⇒ `--mcmodder-color-background`），
 * 颜色值一般为 `#rrggbb` 等字符串，由 `StyleLoader.applyPaletteModifier` 负责展开。
 */
type Palette = Record<string, string>;

/** 颜色转换器：接收当前颜色与（可选）档号，返回处理后的新颜色。档号供多档修饰区分不同层级（如 `dark1~dark4`） */
type PaletteConverter = (color: string, tier?: number) => string;

/** 一种修饰：`converter` 为颜色转换函数；`maxTier` 表示要展开几档（设了才传入档号 `tier`） */
interface PaletteModifier {
  maxTier?: number;
  converter: PaletteConverter;
}

/** 一个修饰步骤：修饰名 → 修饰定义。修饰名会作为前缀追加进变量名（如 `dark`/`transparent`） */
type PaletteModifierStep = Record<string, PaletteModifier>;

/** 修饰表：按序排列的修饰步骤数组，驱动 `applyPaletteModifier` 的递归展开 */
type PaletteModifierSchedule = PaletteModifierStep[];

type Template = {
  id: string;
  title: string;
  description: string;
  content: string;
};

interface AppStorage {
  mcmodderSettings?: Settings;
  userProfile?: Record<string, string>;
  mcmodderSplashList_v2?: string;
  templateList?: Template[];
  almanacsList?: Almanacs[];
  mcmodderLogger?: string;
  mcmodderJsonStorage?: Record<string, ItemList>;
  mcmodderRecipeJsonStorage?: Record<string, RecipeList>;
  latestEditTime?: Record<string, number>;
  latestComment?: Record<string, number>;
  classNameIDMap?: Record<string, string>;
  idClassNameMap?: Record<string, string>;
  modExpansions_v2?: Record<string, number[]>;
  modDependences_v2?: Record<string, number[]>;
  scheduleRequestList?: ScheduleRequestList;
  mcmodderInteracts?: Record<string, unknown>;
  mcmodderBackup?: Record<string, unknown>;
  rankData?: Record<string, /* { user: number, value: number }[] */ string>;
  guiBound?: RecipeJsonFrameGuiBound[];
  classData?: Record<string, string>;
  inputList?: Record<string, InputSimplifiedSuggestion[]>;
  assistantViewed?: Record<string, (number | [id: number, refund: number])[]>;
  /**
   * 跨标签页弹窗广播槽：仅存放**当前唯一一条**待弹记录（键不存在即表示无挂起）。
   *
   * 一次性协调通道，不登记为可缓存键，读写均直接走 GM Storage。
   * 结构见 {@link ModalBroadcastRecord}。
   */
  mcmodderModalBroadcast?: ModalBroadcastRecord;
  /**
   * 跨标签页请求提示通道的记录数组：按时间先后存放最近的若干条请求，**只增不删**。
   *
   * 与 {@link AppStorage.mcmodderModalBroadcast} 一样属一次性协调通道，不登记为可缓存键，
   * 读写均直接走 GM Storage。结构见 {@link RequestToastRecord}。
   */
  mcmodderRequestToasts?: RequestToastRecord[];
  /**
   * 自定义表态的轻量缓存（与 {@link AppStorage.mcmodderModalBroadcast} 一样不登记为可缓存键，
   * 读写直接走 GM Storage），供跨页面的未读表态提醒复用。
   */
  attitudeCache?: {
    unread?: number;
    total?: number;
    unreadAt?: number;
    /** 已确认看到的最大表态记录 id（打开消息中心 / 点击铃铛时推进） */
    lastSeenId?: number;
    /** 最近一次增量检查看到的最大表态记录 id */
    latestId?: number;
    /** 最近一次增量检查的时间戳与结果（多标签去重用） */
    checkedAt?: number;
    checkedCount?: number;
  };
}

interface Settings {
  themeColor1: string;
  themeColor2: string;
  autoCheckUpdate: boolean;
  useSupabase_v2: boolean;
  updateChannel: 0 | 1;
  fetchCustomSplashes: boolean;
  customSplashRate: number;
  supabaseSplash: boolean;
  anonymiseSplashContributor: boolean;
  supabaseByteChart: boolean;
  showUserBadge: boolean;
  customAttitude_v2: boolean;
  attitudeTwemoji: boolean;
  moveAds: boolean;
  customFont: 0 | 1 | 2 | 3;
  disableGradient: boolean;
  adaptableNightMode: boolean;
  bbsNightMode: boolean;
  forceV4: boolean;
  // mcmodderUI: boolean,
  disableAutoStyleFix: boolean;
  // unlockHeaderContainer: boolean,
  customAdvancements: boolean;
  disableClassDataTypesetting: boolean;
  fastCopyName: boolean;
  compactSupportedVersions: boolean;
  gtceuIntegration: boolean;
  almanacs: boolean;
  enableSplashTracker: boolean;
  splashStyle: 0 | 1;
  splashFontUrl: string;
  enableLive2D: boolean;
  enableAprilFools: boolean;
  autoCheckin: boolean;
  /** 白天本地图池（仅记录数量，图片实体在 GM storage） */
  backgroundPoolDay: number;
  /** 夜间本地图池（仅记录数量，图片实体在 GM storage） */
  backgroundPoolNight: number;
  /**
   * 轮换预设：
   * 0=随机（不连续）、1=完全随机（可连续，权重主导）、2=顺序循环、
   * 3=洗牌轮完重洗、4=每天固定
   */
  backgroundPoolRotateMode: 0 | 1 | 2 | 3 | 4;
  /** 是否覆盖页面自带的背景（默认否：只替换原本没有背景的页面） */
  backgroundOverrideExisting: boolean;
  backgroundAlpha: number;
  textShadowAlpha: number;
  radiusRatio: number;
  classAddHelper: boolean;
  editorAutoResize: boolean;
  noSubmitWarningDelay: boolean;
  autoSaveFix: boolean;
  fastSubmitFix: boolean;
  tabSelectorInfo: boolean;
  rememberModRelation: boolean;
  editorStats: number;
  mdEditorInlineCodeConverter: 0 | 1 | 2;
  mdEditorBlockquoteConverter: 0 | 1 | 2;
  htmlEditorIndentSize: 0 | 1 | 2 | 4 | 8;
  anonymousUknowtoomuch: boolean;
  autoExpandPage: boolean;
  autoCloseSwal: boolean;
  multiDiffCompare: boolean;
  versionHelper: boolean;
  versionEditorHelper: boolean;
  subscribeDelay: number;
  subscribeComment: boolean;
  hoverDescription: boolean;
  hoverImage: boolean;
  imageLocalizedCheck: boolean;
  autoFoldTable: number;
  tableFix: boolean;
  tableThemeColor: boolean;
  tableLeftAlign: boolean;
  linkCheck: boolean;
  linkMark: boolean;
  removePostProtection: boolean;
  compactedChild: boolean;
  // compactedTablist: boolean,
  compactedVerifylist: boolean;
  compactedVerifyEntry: boolean;
  advancedRanklist: boolean;
  advancedOredictPage: boolean;
  rememberVisited: boolean;
  favUserDisplayStyle: 0 | 1 | 2;
  rememberVisitedMods: boolean;
  centerMainExpand: boolean;
  byteChart: boolean;
  maxByteColorValue: number;
  expCalculator: boolean;
  freezeAdvancements: boolean;
  unlockComment: boolean;
  uploadFileButton: boolean;
  ignoreEmptyLine: boolean;
  replyLink: boolean;
  /** 是否启用短评跨页定位（关闭后 #comment-xxx 链接与楼层输入框都不工作） */
  commentJumpEnabled: boolean;
  missileAlert: boolean;
  missileAlertHeight: number;
  commentExpandHeight: number;
  commentJumpRequestLimit: number;
  userFavList: string;
  userBlacklist: string;
  /** 是否把黑名单用户在消息中心发的表态、短评通知一并隐藏 */
  blacklistFilterMessage: boolean;
  /** 要隐藏的表态类型（短评结果条 + 消息中心通知），逗号分隔的 data-type */
  hiddenAttitudeTypes: string[];
  autoVerifyDelay: number;
  splitScreenOnVerify: boolean;
  itemListStylePreview: boolean;
  itemListStyleFix: boolean;
  alwaysNotify: number;
  alwaysNotifyVerification: number;
  preSubmitCheckInterval: number;
  fastUrge: boolean;
  enableStructureEditor: boolean;
  enableJsonHelper: boolean;
  itemRepository: 0 | 1;
  minimumRequestInterval: number;
  requestMonitorPosition: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  lieqi: boolean;
  keybindFastLink: Key;
  keybindFastSubmit: Key;
  keybindVerifyPass: Key;
  keybindVerifyRefund: Key;
  keybindVerifyCheck: Key;
  keybindVerifyReason: Key;

  // 以下不显示在设置界面
  nightMode: boolean;
  preferredWiderScreen: boolean;
  lastUid: number;
  lastRequestTime: number;
  itemCustomTypeList: ItemType[];
  /** 最近使用的自定义表态 emoji（JSON 数组字符串，本机维度） */
  attitudeRecentEmojis: string;
  recentlyVisited: string;
  recentlyVisitedMods: RecentlyVisited[];
  myProfiles: string;
  guiLocker: number;
  shapelessLocker: boolean;
  jsonDatabase_v2: Record<0 | 1, string[]>;
  markdownIt: boolean;
  htmlEditor: boolean;
  editorVertical: boolean;
  editorToolkit: boolean;
  autolinkSourceLocal: boolean;
  autolinkSourceOnline: boolean;
  autolinkStyleSpace: boolean;
  preferredAutolinkStyle: 1 | 2;
  structureSelected: number;
  preferredDragPos: Record<string, number>;
  preferredGIFViewerRatioLock: boolean;
  preferredItemEditFormCodeMirror: boolean;
  preferredItemEditFormTextCompare: boolean;
  preferredStickerPlazaSort: 0 | 1;
  coverGaussianBlurRadiusPercent: number;

  // 以下为旧版遗留
  templateList?: Template[];
  useNotoSans?: boolean;
  almanacsList?: Almanacs[];
  jsonDatabase?: string[];
  useSupabase?: boolean;
  customAttitude?: boolean;
  defaultBackground?: string;
  defaultNightBackground?: string;
}

type OnlineSettings = ConfigurableSettings & {
  readonly syncWithSupabase: true;
};

interface SettingsSection {
  id: string;
  label: string;
  settings: ConfigParams[];
}

interface SettingsCategory {
  id: string;
  label: string;
  sections: SettingsSection[];
}

type InputType =
  | "checkbox"
  | "number"
  | "slider"
  | "text"
  | "users"
  | "colorpicker"
  | "keybind"
  | "dropdownMenu"
  | "dropdownTextMenu"
  | "backgroundPool"
  | "checkboxGroup";

type Permission = "banned" | "none" | "editor" | "developer" | "manager" | "admin";

type ConfigurableSettings = ElementOf<
  ElementOf<ElementOf<typeof import("../loader/ConfigLoader").settings>["sections"]>["settings"]
>;

type ConfigurableSettingsOption<V extends ConfigurableSettings["id"]> = WithDefaultKey<
  WithDefaultKey<
    Omit<Extract<ConfigurableSettings, { id: V }>, "id">,
    "value",
    (typeof import("../config/ConfigUtils.ts").ConfigUtils.defaultValue)[Extract<
      ConfigurableSettings,
      { id: V }
    >["type"]]
  >,
  "permission",
  "none"
>;

type ConfigurableSettingsOptions = {
  [V in ConfigurableSettings["id"]]: ConfigurableSettingsOption<V>;
};

/**
 * 配置项注册参数的公共部分，`id`/`value` 的取值类型由各输入类型的参数接口指定。
 *
 * @template T 配置项字段名，须与输入类型匹配（如复选框类只能是布尔值字段）。
 * @template V 配置项默认值的类型。
 * @template R 输入范围的类型，取 `never` 表示该输入类型不接受范围。
 */
interface ConfigParamsBase<T, V, R> {
  /** 配置项字段名 */
  id: T;
  /** 配置项标题 */
  title: string;
  /** 配置项说明 */
  description: string;
  /** 配置项默认值，缺省时取 `ConfigUtils.defaultValue` 中该输入类型的默认值 */
  value?: V | null;
  /** 输入范围：数值区间或枚举值集合（仅数值/滑块/下拉类输入有效） */
  range?: R;
  /** 可见性，缺省为始终可见 */
  visible?: (ctx: ConfigVisibilityContext) => boolean | undefined;
  /** 配置项需要与云端同步 */
  syncWithSupabase?: boolean;
}

/** 复选框类配置项 */
interface CheckboxConfigParams extends ConfigParamsBase<string, boolean, never> {
  type: "checkbox";
}

/** 文本类配置项 */
interface TextConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, string>,
  string,
  never
> {
  type: "text";
}

/** 取色器类配置项 */
interface ColorpickerConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, string>,
  string,
  never
> {
  type: "colorpicker";
}

/** 数字类配置项 */
interface NumberConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, number>,
  number,
  InputValueNumericRange
> {
  type: "number";
}

/** 滑块类配置项 */
interface SliderConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, number>,
  number,
  InputValueFiniteNumericRange
> {
  type: "slider";
}

/** 快捷键类配置项 */
interface KeybindConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, Key>,
  Key,
  never
> {
  type: "keybind";
}

/**
 * 本地背景图池。配置值只记录图片数量（用于让设置面板感知变化），
 * 图片实体存放在 GM storage，见 `background/BackgroundRepository.ts`。
 */
interface BackgroundPoolConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, number>,
  number,
  never
> {
  type: "backgroundPool";
}

/** 多选复选框组（值为逗号分隔的字符串） */
interface CheckboxGroupConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, string[]>,
  string[],
  InputValueTextSet
> {
  type: "checkboxGroup";
}

/** 下拉菜单类配置项 */
interface DropdownConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, number>,
  number,
  InputValueSet
> {
  type: "dropdownMenu";
}

/** 下拉文本类配置项 */
interface DropdownTextConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, string>,
  string,
  never
> {
  type: "dropdownTextMenu";
  /** 输入框的候选列表 */
  suggestion?: InputSimplifiedSuggestion[];
}

/** 用户 UID 列表（值为逗号分隔的字符串） */
interface UserListConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, string>,
  string,
  InputValueTextSet
> {
  type: "users";
}

/** `ConfigUtils.add` 接受的注册参数：以 `type` 区分的各种输入类型 */
type ConfigParams =
  | CheckboxConfigParams
  | TextConfigParams
  | ColorpickerConfigParams
  | NumberConfigParams
  | SliderConfigParams
  | KeybindConfigParams
  | DropdownConfigParams
  | DropdownTextConfigParams
  | BackgroundPoolConfigParams
  | CheckboxGroupConfigParams
  | UserListConfigParams;

type ConfigValueOfType<T extends ConfigParams["type"]> = (ConfigParams & { type: T })["value"];

/** 用于决定配置项是否显示的上下文 */
interface ConfigVisibilityContext {
  /** 所有配置项 */
  configs: import("../config/ConfigRepository.ts").ConfigRepository;
  /** 当前是否为移动端环境 _（不具有响应性）_ */
  mobile: boolean;
  /** 当前用户组 _（不具有响应性）_ */
  permission: Permission;
}

interface Item {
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
type ItemList = Item[];

/** 资料预览右侧信息表中的一行（资料分类、最大堆叠等） */
interface LinkPreviewInfoRow {
  /** 字段名（已去掉末尾的冒号） */
  label: string;
  /** 字段值的纯文本 */
  value: string;
  /** 字段值中第一个链接的绝对地址 */
  href?: string;
}

/** 物品资料预览：`getItemByID(id, true)` 在 `Item` 之外额外解析出的内容 */
interface ItemPreview extends Item {
  /** 正文 HTML（已移除引用框中的编辑链接） */
  content: string;
  /** 右侧信息表解析出的结构化行 */
  infoRows: LinkPreviewInfoRow[];
  /** 合成 / 用途页链接 */
  tabUrl?: string;
}

/** 各导出器导出的物品数据，需经 `ItemJsonFrame.parseText` 归一化后才能作为 {@link Item} 使用 */
interface UnpurifiedItem extends Omit<Item, "maxStackSize" | "maxDurability"> {
  /** 对应原 maxStackSize（IRR、IconR 的 Forge 移植、LMS、MAEx） */
  maxStacksSize?: number;
  /** 对应原 creativeTabName（Darknight 的移植不输出该字段） */
  CreativeTabName?: string;
  /** IconR v2 会把堆叠数与耐久序列化成字符串 */
  maxStackSize?: number | string;
  /** 同上，IconR v2 为字符串 */
  maxDurability?: number | string;
  /** IconR v2 的物品标签，以数组形式输出，需转换为 {@link Item.OredictList} */
  TagList?: string[] | string;
  /** MAEx 的合并文件（`<ns>_all.json`）用该字段区分物品/实体/效果/流体 */
  kind?: string;
}

interface ItemIcon {
  itemPrimaryKey: number;
  smallIcon?: Blob;
  largeIcon?: Blob;
}

interface Class {
  id: number;
  name: string;
  englishName: string;
  abbr: string;
  cover?: string;
}

/** 模组状态 / 开源状态的展示信息 */
interface ClassPreviewTag {
  /** 站点显示的文字（如「活跃」「开源」） */
  text: string;
  /** 站点样式编号，对应 `status-N` / `source-N` */
  level?: number;
  /** 悬浮说明 */
  description?: string;
}

/** 模组资料预览：`getClassByID(id, true)` 在 `Class` 之外额外解析出的内容 */
interface ClassPreview extends Class {
  /** 正文 HTML */
  content: string;
  /** 更新状态（如「活跃」「停更」） */
  status?: ClassPreviewTag;
  /** 开源状态 */
  source?: ClassPreviewTag;
}

interface Author {
  id: number;
  name: string;
  alias: string;
  isTeam: boolean;
}

interface Oredict {
  id: string;
}

interface AutoLinkSearchTag {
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
type AutoLinkEntryType = "item" | "class" | "modpack" | "author" | "oredict";
interface AutoLinkBaseEntry {
  searchTag: AutoLinkSearchTag;
  type: AutoLinkEntryType;
}
interface AutoLinkItemEntry extends AutoLinkBaseEntry {
  data: Item;
  type: "item";
}
interface AutoLinkClassEntry extends AutoLinkBaseEntry {
  data: Class;
  type: "class" | "modpack";
}
interface AutoLinkAuthorEntry extends AutoLinkBaseEntry {
  data: Author;
  type: "author";
}
interface AutoLinkOredictEntry extends AutoLinkBaseEntry {
  data: Oredict;
  type: "oredict";
}
type AutoLinkEntry =
  AutoLinkItemEntry | AutoLinkClassEntry | AutoLinkAuthorEntry | AutoLinkOredictEntry;
type AutoLinkEntries = AutoLinkEntry[];

type Almanacs = {
  date: number;
  good: string[];
  bad: string[];
};
type AlmanacsPage = {
  almanacs: Almanacs;
  prevDate: number;
  nextDate: number;
};

interface ChangedStorage {
  id: string;
  timestamp: number;
  item: string;
  key: string;
}

type RecipeIngredient = string | string[];
interface Recipe {
  in_id?: Record<string, RecipeIngredient>;
  out_id?: Record<string, RecipeIngredient>;
  in_num?: Record<string, number>;
  out_num?: Record<string, number>;
  in_chance?: Record<string, number>;
  out_chance?: Record<string, number>;
  power_num?: Record<string, string>;
  gui_id: string;
}
interface SimpleRecipe extends Recipe {
  in_id?: Record<string, string>;
  out_id?: Record<string, string>;
}
type RecipeList = Recipe[];

/** 一个表达自定义资料类型的数据 */
interface ItemType {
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

interface Profile {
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

interface Advancement {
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

interface AdvancementProgression {
  id: import("../advancement/AdvancementUtils").AdvancementID;
  progress: number;
}

interface VerifyContent {
  row: JQuery;
  title: string;
  currentCell: JQuery;
  previousCell: JQuery;
  currentText: JQuery;
  previousText: JQuery;
  current: JQuery;
  previous: JQuery;
}

interface VerifyCheckResult {
  error: string[];
  warning: string[];
  info: string[];
}

/** 表格行的数据形状：一行即一个普通对象（键 = 数据字段，值任意）。泛型 T 是字段名到字段类型的映射 */
// 以后会考虑给 Table 加另外一个泛型参数来限定各列数据类型
// eslint-disable-next-line
type TableAcceptable = Record<string, any>;
/** 单列配置：`name` 是表头文案；`displayRule` 决定该展示列如何把（可能多个）字段渲染成 HTML/文本 */
interface ColumnOption<T> {
  readonly name: string;
  readonly displayRule?: TableDisplayRule<T>;
}
/** 所有列的配置表：键 = 展示列名（通常与数据字段同名），值 = 该列配置 */
type ColumnOptions<T> = Record<string, ColumnOption<T>>;
/** 单列初始化器：只给表头名的字符串，或「表头名 + 展示规则」的二元组 */
type ColumnOptionInitializer<T> = string | [string, TableDisplayRule<T>];
/** 列配置初始化表：交给组件后由 `TableUtils.parseColumnOptionsInitializer` 逐一归一化 */
type ColumnOptionsInitializer<T> = Record<string, ColumnOptionInitializer<T>>;

/**
 * 归一化后的编辑配置：键 = 数据字段。
 * 两个映射部分的交叉类型表达「该字段是否允许缺省」——
 * 值为 `undefined` 的字段被划入带 `optional: true` 的一边，其余字段走另一边。
 */
type EditConfigs<T> = {
  [P in keyof T as T[P] extends undefined ? P : never]: TableInputOption & {
    optional: true;
  };
} & {
  [P in keyof T as T[P] extends undefined ? never : P]: TableInputOption;
}; // Record<keyof T, InputOption>;
/**
 * 单个字段的编辑配置初始化器（归一化前的各种简写形态）：
 * 空值（只读）、`InputType` 数值、`InputLimit`/`InputOption`/`TableInputOption` 对象、`{ readonly: true }`。
 */
type EditOptionInitializer =
  null | undefined | InputType | InputLimit | InputOption | TableInputOption | { readonly: true };
/** 全部字段的编辑配置初始化表 */
type EditOptionsInitializer<T> = Record<keyof T, EditOptionInitializer>;

/**
 * 组件内部的一行数据包装：
 * - `content` —— 原始数据对象（只读展示以它为准）；
 * - `selected` —— 是否被选中；
 * - `edited` —— 尚未保存的字段改动（双击编辑后暂存于此，`saveAll` 时写回 `content`）。
 */
interface TableRowData<T> {
  content: T;
  selected?: boolean;
  edited?: Partial<T>;
}

/** 「行索引 → 行数据」映射，是各编辑命令 execute 的返回值 / undo 的入参，用于成批记录改动 */
type TableDataMap<T extends TableAcceptable> = Record<number, T>;
/** 被选中行的行索引集合（升序） */
type TableRowSelection = number[];
/** 行数据列表（一整个表格的数据体） */
type TableDataList<T extends TableAcceptable> = T[];

/**
 * 展示规则：把某展示列的原始值与（可选的）整行数据渲染成可展示内容。
 * 输入 `unit` 即列值的原始数据，`row` 为该字段所在整行（便于一个展示列综合多个字段）；
 * 返回 HTML/文本/数字，返回 `null`/`undefined` 时组件显示「∅」。
 */
// 以后会考虑给 Table 加另外一个泛型参数来限定各列数据类型
type TableDisplayRule<T> = (
  unit: any, // eslint-disable-line
  row: Partial<T>,
) => JQuery | string | number | null | undefined;

/**
 * 表格的「命令执行上下文」：`GenericTable` 暴露给各 `Command` 的操作面。
 * 命令只调用这些方法、不直接接触组件内部状态，从而让 execute/undo/redo 可回放。
 */
interface TableContext<T extends TableAcceptable> {
  empty: () => void;
  showLoading: () => void;
  refreshAll: () => void;
  getData: (index: number) => T;
  getRowData: (index: number) => TableRowData<T>;
  editData: (index: number, key: keyof T, value: unknown) => void;
  appendData: (data: T) => void;
  appendDataList: (dataList: TableDataList<T>) => void;
  insertRow: (index: number, newData?: T) => void;
  insertRowWithDataMap: (dataMap: TableDataMap<T>) => void;
  insertMultipleRowWithDataMap: (dataMap: TableDataMap<T>) => void;
  deleteRow: (index: number) => TableDataMap<T>;
  deleteMultipleRow: (selection: TableRowSelection) => TableDataMap<T>;
  copyRow: (selection: TableRowSelection) => void;
  pasteRow: (index: number) => TableDataMap<T>;
  dataMapToSelection: (dataMap: TableDataMap<T>) => number[];
}

type ConfigParser<TConfig extends object> = (config: string) => TConfig;
type DataParser<TData extends TableAcceptable> = (key: string, value: unknown) => TData;

type TimerDataGetter = () => number;
type TimerDataFormatter = (t: number) => string;

/**
 * 候选列表的「输入元素」：候选列表真正**读写文本**的那个 input / textarea。
 * 与「交互元素」区分开是为了复用——同一个按钮/容器可以只是被点击才弹出列表，
 * 而文本的读写、选区维护、补全替换都发生在另一个隐藏的 input 上
 * （典型用例见 `DropdownMenuInput.vue`：`ref="input"` 负责交互、`ref="valueInput"` 负责输入逻辑）。
 */
type InputListBindElement = HTMLInputElement | HTMLTextAreaElement;
/** 初始化候选列表：在输入框获得焦点时调用，返回本次要使用的候选（可含简写形式） */
type InputListOnInitSuggestion = () => InputSimplifiedSuggestion[];
/** 修改候选列表（新增/删除/改名后回调）：接收变更后的完整列表，返回是否保存成功（失败时列表会回滚提示） */
type InputListOnModifySuggestion = (list: InputSuggestion[]) => boolean;

/** 候选数据提供方式之一：手动指定初始化与修改时的回调函数（只读场景不需 `onModifySuggestion`） */
interface SuggestionCallbackManager {
  // 手动指定初始化与修改时的回调函数
  onInitSuggestion: InputListOnInitSuggestion;
  onModifySuggestion?: InputListOnModifySuggestion;
}
/** 候选数据提供方式之二：给出配置读写器与配置键名，候选列表自动从配置中加载与保存 */
interface SuggestionConfigManager {
  // 或是：设定好配置提供器和配置键名，组件自动从配置中获取推荐列表
  configs: import("../config/ConfigRepository").ConfigRepository;
  configKey: string;
}

type InputListOption = import("./props").InputListOption;

type AttitudePickerState = import("./props").AttitudePickerState;

type AttitudeStickerListProps = import("./props").AttitudeStickerListProps;

type StickerViewerOption = import("./props").StickerViewerOption;

type AttitudeReactorsOption = import("./props").AttitudeReactorsOption;

type LinkPreviewOption = import("./props").LinkPreviewOption;

type ContextMenuOption = import("./props").ContextMenuOption;

type PopoverOption =
  | InputListOption
  | AttitudePickerState
  | StickerViewerOption
  | AttitudeReactorsOption
  | LinkPreviewOption
  | ContextMenuOption;

interface McmodEditorInnerMetaData {
  /**
   * 审核附言。用于给审核留下信息，只有审核员会看到。
   */
  remark?: string;

  /**
   * 审核说明。描述大致修改了哪些地方，会在改动对比中显示，所有人都能看到。
   */
  reason?: string;
}

interface McmodItemEditorInnerData {
  /**
   * HTML 正文。
   */
  content?: string;

  /**
   * 资料封面的 URL。
   *
   * > 可上传一张游戏截图作为封面，适用于非“物品/方块”的资料，裁剪比例为16:10，
   * 上传后会根据图像实际大小自动转换为合适的尺寸 (720x450、480x300、240x150)。不可上传与资料无关或不清晰、边缘有瑕疵的封面。
   */
  "cover-data"?: string;

  /**
   * 本次编辑是否要求**删除封面**。
   */
  "cover-delete"?: { 0: "0" | "1" };

  /**
   * 资料的**主要名称**。新建资料时，通常为必填项。
   *
   * > 有汉化则填之，否则填其他语言名。译名需来自官方或大型社区汉化团队，
   * 不可擅自随意添加，详见编辑帮助中的《主站通用命名规则》。
   *
   * @see https://bbs.mcmod.cn/thread-653-1-1.html 《[#4] 主站通用命名规则》
   */
  name?: string;

  /**
   * 资料的**次要名称**。
   *
   * > 有汉化则填原名，否则留空。详见编辑帮助中的《主站通用命名规则》。
   *
   * @see https://bbs.mcmod.cn/thread-653-1-1.html 《[#4] 主站通用命名规则》
   */
  ename?: string;

  /**
   * 资料所属的**资料分类**的名称（*不*是数字 ID）。
   *
   * > 相同分类的资料会显示在一起，新分类在提交后会自动创建，分类内若没有资料则会被自动清理。
   */
  type?: string;

  /**
   * 资料所属的**资料类型**。键值 Number() 后必须是正整数，代表资料类型的数字 ID。
   *
   * @warning 考虑到自定义资料类型在解析时可能会因为脚本尚未记录此名称而解析失败，在解析返回的结果中允许
   * 将 ID 设置为 -1 以标记为解析失败（而不是缺少此字段）。
   *
   * > 资料的所属类型。
   */
  category?: { 0: string };

  /**
   * 物品**小图标**的 Base64 编码，带有 MIME 数据。
   *
   * > 尺寸统一为 32x32，BUFF/DEBUFF类型允许为 36x36（大/小图标的比例需一致，例如小图标使用 36x36，大图标则需使用 144x144）。
   * 请到游戏资源文件夹中找原版纹理的透明图标，不允许上传带有背景/比例尺寸不正常/手动截图/模糊的图标。
   */
  "icon-32x-data"?: string;

  /**
   * 是否**锁定小图标**。
   */
  "icon-32x-lock"?: { 0: "0" | "1" };

  /**
   * 本次编辑是否要求**删除小图标**。
   */
  "icon-32x-delete"?: { 0: "0" | "1" };

  /**
   * 物品**大图标**的 Base64 编码，带有 MIME 数据。
   *
   * > 尺寸统一为 128x128，BUFF/DEBUFF类型允许为 144x144（大/小图标的比例需一致，例如小图标使用 36x36，大图标则需使用 144x144）。
   * 请到游戏资源文件夹中找原版纹理的透明图标，不允许上传带有背景/比例尺寸不正常/手动截图/模糊的图标。
   */
  "icon-128x-data"?: string;

  /**
   * 是否**锁定大图标**。
   */
  "icon-128x-lock"?: { 0: "0" | "1" };

  /**
   * 本次编辑是否要求**删除大图标**。
   */
  "icon-128x-delete"?: { 0: "0" | "1" };

  /**
   * 若资料是**综合子资料**，则为 `"1"`，否则为 `"0"`。
   */
  "is-general-node"?: "0" | "1";

  /**
   * 若资料是**综合父资料**，则为 `"1"`，否则为 `"0"`。
   */
  "is-general-parents"?: "0" | "1";

  /**
   * 物品的**采集工具**。`id` 为工具在百科内的数字 ID，Number() 后必须为正整数。
   *
   * > 适用于“物品/方块”的资料，非破坏性挖掘最低所需要的工具。
   */
  tool?: Record<number, { id: string }>;

  /**
   * 本物品的所有**矿物词典**或**物品标签**，以单个半角逗号不加空格分隔。
   *
   * > 适用于“物品/方块”的资料，可填写 Forge 矿物词典与 1.13+ 的物品标签或其他模组引擎提供的物品通用标识。
   */
  oredict?: string;

  /**
   * 本物品的**注册名**。
   *
   * > 适用于“物品/方块”、“群系/群落”、“生物/实体”、“BUFF/DEBUFF”、“附魔/魔咒”、“维度/世界”、“自然生成（结构/地物/拼图）”的资料，
   * 注意是注册名而非变量名，且必须带有 MODID，不能含有空格等非法字符 (例子: minecraft:coal_ore)，重要字段，不确定不要改。
   */
  regname?: string;

  /**
   * 本物品的**最大耐久**。
   *
   * *Number() 后必须是介于 [1, 2^31-1] 的整数。*
   *
   * > 适用于“物品/方块”的资料，物品的最大耐久度 (即损耗值-Damage 在 1.13+ 变为独立的 NBT 标签)。
   */
  damage?: string;

  /**
   * 本物品的**最大堆叠**（后台审核和旧编辑页也称**最大叠加**），Number() 后必须为正整数。
   *
   * > 适用于“物品/方块”的资料，单组最大的堆叠数量。
   */
  maxstack?: string;

  /**
   * 本物品的**元数据**。
   *
   * > 适用于“物品/方块”的资料，在 1.12 及以下版本物品的 metadata，通常用来区分同类方块 (例如不同颜色的染色玻璃)，重要字段，不确定不要改。
   */
  metadata?: string;
}

interface McmodEditorMetaData {
  /**
   * 操作类型。
   */
  action: ElementOf<typeof import("../Values.ts").Values.editActionTypes>["id"];

  /**
   * 当前正在编辑的内容的所属资料 ID。如果正在编辑的是日志/作者/教程类资料，则为日志/作者/教程 ID。
   *
   * 若当前编辑没有明确的所属资料，例如**资料添加**、**日志添加**、**模组添加**、**教程添加**，则为 `"0"` 或空串。
   */
  "edit-id": string;

  /**
   * 当前正在编辑的内容的所属模组 ID。
   *
   * 若当前编辑没有明确的所属模组，例如**模组添加**、**教程添加/编辑**、**作者添加/编辑**类编辑等，则为 `"0"` 或空串。
   */
  "class-id": string;

  /**
   * 创建编辑时，为 `"0"` 或空串。
   *
   * 修改编辑时，为当前正在修改的编辑的 ID。
   */
  "redo-id": string;

  /**
   * 验证码。
   *
   * 用户非编辑员，且主站用户等级低于 Lv.5 时，需要两字符验证码才能提交/修改编辑。
   */
  captcha?: string;
}

interface McmodItemEditorData extends McmodEditorMetaData {
  action: (ElementOf<typeof import("../Values.ts").Values.editActionTypes> & { type: "3" })["id"];
  "item-data": McmodItemEditorInnerData & McmodEditorInnerMetaData;
}

interface McmodClassEditorInnerData {
  /**
   * 本模组所有参与的活动的英文 ID，以单个半角逗号不加空格分隔。
   * 例如：`Teacon2026`, `Teaconjiachen`, `ModFestCanival`, `Modoff2Reforged`, `TheModdingTrials`。
   *
   * > 选择前请先确认该模组已经参与了指定的活动。
   */
  activity?: { 0: string };

  /**
   * 本模组支持的所有**运作方式**，键名为数值的顺序索引。
   *
   * > 开发此模组所使用的引擎或者模组运行原理，包括引擎自身。
   */
  api?: Record<number, ValueOf<typeof import("../Values").Values.loaderID>>;

  /**
   * 本模组的 **Mod 作者/开发团队**信息。
   *
   * > 编辑时，请先搜索添加现有的作者，搜不到的情况下再新建，否则会出现重复。使用默认前缀会自动根据情况显示“开发团队”、“作者”或“成员”。
   *
   * *两个字段的数字索引必须在本字段对象中全局唯一*，索引决定了本模组作者列表的顺序（已有作者和新增作者会在同一个列表中混合显示）。
   */
  author?: {
    /** 新建模组的同时新建的作者。这些作者尚未被正式添加，因此无对应数字 ID，只记录名称信息 */
    add?: Record<
      number,
      {
        name: string;
        /** 作者职位。若为「自动」或「自定义」则缺省。可能带有异常空串，处理时记得清洗 */
        select?: (keyof typeof import("../Values").Values.authorPositionMap | "")[];
        /** 当作者职位为 `other`（其他）时，提供用户输入的自定义职位名称 */
        custom?: string;
      }
    >;
    /** 已被百科正式收录的作者列表 */
    link?: Record<
      number,
      {
        /** 作者在百科内的数字 ID，Number() 后必须为正整数 */
        id: string;
        /** 作者职位。若为「自动」或「自定义」则缺省。可能带有异常空串，处理时记得清洗 */
        select?: (keyof typeof import("../Values").Values.authorPositionMap | "")[];
        /** 当作者职位为 `other`（其他）时，提供用户输入的自定义职位名称 */
        custom?: string;
      }
    >;
  };

  /**
   * **模组元素**，包括核心元素、世界生成器与杂项。
   *
   * > 模组中所包含的元素，核心元素是一个 Mod 最核心的玩法，只能选择一种。详见编辑帮助中的《模组元素定义与优先级》。
   *
   * @see https://bbs.mcmod.cn/thread-2704-1-1.html 《[#7] 模组元素定义与优先级》
   */
  category?: Record<
    number,
    ElementOf<typeof import("../Values.ts").Values.classCategories>["value"]
  >;

  /**
   * > 该模组在 CurseForge 中的项目 ID，没有 CurseForge 地址可忽略。
   *
   * 多个 ID 以单个半角逗号不加空格分隔，各个 ID 被解析后必须为正整数。
   */
  cfprojectid?: string;

  /**
   * HTML 正文。
   */
  content?: string;

  /**
   * 模组封面的 URL。
   *
   * > 上传能够辨识此模组的 LOGO 或游戏截图，边缘不能有影响观感的留白或重要部位被裁剪，裁剪比例为 16:10，
   * 上传后会根据图像实际大小自动转换为合适的尺寸 (720x450、480x300、240x150)。
   * 不可上传与模组无关或不清晰、边缘有瑕疵的封面。
   */
  "cover-data"?: string;

  /**
   * 本次编辑是否要求**删除封面**。
   */
  "cover-delete"?: { 0: "0" | "1" };

  /**
   * 模组的**次要名称**。
   *
   * > 有汉化则填原名，否则留空。详见编辑帮助中的《主站通用命名规则》。
   *
   * @see https://bbs.mcmod.cn/thread-653-1-1.html 《[#4] 主站通用命名规则》
   */
  ename?: string;

  /**
   * > 仅看名称与封面或许无法理解模组的作用，使用**模组简介**来用一句话简要概括这个模组，方便在列表中查看。
   */
  intro?: string;

  /**
   * > 用于为 MC 百科搜索追加的**辅助关键词**，例如模组别名、模组外号、分词。禁止滥用，不清楚用法请留空。
   *
   * 以单个半角逗号不加空格分隔。
   */
  keys?: string;

  /**
   * > 如果有特别需要，可使用条件组功能实现精确表达**开源许可协议**。
   *
   * > - 源码：源代码。
   * > - 资产：纹理、音频、模型等内容。
   * > - 构件：最终生成的模组文件，通常为 jar。
   *
   * > 注意：在构件发布站（例如 CurseForge）中声明的协议不能算作源码协议，源码协议以源码所在地为准。
   */
  license?: Record<
    number,
    {
      /** 条件组名称，空串显示为「通用」 */
      title: string;
      /** 本条件组所含的许可协议列表 */
      list: Record<
        number,
        {
          /** 指定本协议适用的区域（源码/资产/构建）。若为 `string` 类型，则属于自定义类型 */
          type: string | (keyof typeof import("../Values").Values.licenseTypeMap)[];
          /** 协议英文 ID */
          name: keyof typeof import("../Values").Values.licenseName;
          /** 开源信息链接 */
          link: string;
          /** 开源信息备注 */
          text: string;
        }
      >;
    }
  >;

  /**
   * > 可添加用于导向的正规网站链接，用于导航与考证模组真实性，请勿添加非正规网站的链接。
   * > 与模组没有直接关联的作者个人链接需要添加至作者页面。
   */
  link?: Record<
    number,
    {
      /** 链接所指向的站点 ID */
      title: keyof typeof import("../Values").Values.siteMap;
      /**
       * 链接 URL。
       *
       * 以下是常见的合法范例。链接末端是否有斜杠不影响合法性，都能过审。
       *
       * - **CurseForge 链接范例**：https://www.curseforge.com/minecraft/mc-mods/gregtechceu-modern
       * - **Modrinth 链接范例**：https://modrinth.com/mod/gregtechceu-modern
       * - **GitHub 链接范例**：https://github.com/GregTechCEu/GregTech-Modern
       *
       * 注意不能出现冗余后缀。常见的后缀列举在了 `ClassEditRules` 中的
       * `redundantLinkParams`、`redundantCFLinkSuffixes`、`redundantMRLinkSuffixes` 里。
       *
       * 此外，指向「某个人」而非模组本身的地址也不能出现。常见的个人地址已经列举在了
       * `ClassEditRules.personalPatterns` 里。
       */
      href: string;
      /**
       * > 在此处可以填写链接备注（例如：“Forge”、“已失效”等），会在鼠标悬浮时显示。
       * 请勿添加与前缀相同的冗余备注（例如：CurseForge、GitHub）。
       */
      text: string;
      /** 当 `title` 为 `other`（其他）时，用户输入的自定义站点名称。 */
      custom: string;
    }
  >;

  /**
   * > 此模组所支持的MC原版版本，选择条件为作者声称支持+实际支持
   * （意外支持的版本、实际不支持的版本无需添加）。
   */
  mcversion?: Record<
    ValueOf<typeof import("../Values").Values.loaderID>,
    Record<number, keyof typeof import("../Values").Values.mcVersionMap>
  >;

  /**
   * 此模组运行的**客户端需求**。*只有第一个键会被读取。*
   *
   * > - 需装：需要正确安装在对应端上才能运行模组。
   * > - 可选：不安装也可以运行模组，但安装后提供额外的功能。
   * > - 无效：安装后不会有任何效果，或是造成无法启动。
   */
  "mode-1"?: Record<number, keyof typeof import("../Values").Values.modEnvironmentModeMap>;

  /**
   * 此模组运行的**服务端需求**。*只有第一个键会被读取。*
   *
   * > - 需装：需要正确安装在对应端上才能运行模组。
   * > - 可选：不安装也可以运行模组，但安装后提供额外的功能。
   * > - 无效：安装后不会有任何效果，或是造成无法启动。
   */
  "mode-2"?: Record<number, keyof typeof import("../Values").Values.modEnvironmentModeMap>;

  /**
   * > 模组的 **MODID**，大小写敏感，Forge Mod 通常会写在 mcmod.info 或 mods.toml 文件中，
   * Fabric Mod 通常会写在 fabric.mod.json 文件中，NeoForge Mod 通常会写在 neoforge.mods.toml 文件中，
   * 也可以通过物品注册名的前缀获取，重要字段，不确定不要改。
   *
   * 多个 ID 以单个半角逗号不加空格分隔。
   */
  modid?: string;

  /**
   * > 填写该模组在 Modrinth 中的项目 ID，没有 Modrinth 地址可忽略。
   *
   * 多个 ID 以单个半角逗号不加空格分隔。
   */
  mrprojectid?: string;

  /**
   * 模组的**主要名称**。新建模组时，通常为必填项。
   *
   * > 有汉化则填之，否则填其他语言名。译名需来自官方或大型社区汉化团队，
   * 不可擅自随意添加，详见编辑帮助中的《主站通用命名规则》。
   *
   * @see https://bbs.mcmod.cn/thread-653-1-1.html 《[#4] 主站通用命名规则》
   */
  name?: string;

  /**
   * 模组的**支持平台**。Java 版 = 1，基岩版 = 2。*是复选栏，部分模组同时拥有支持双平台的版本。*
   *
   * > 此模组所支持的 Minecraft 平台。
   */
  platform?: Record<number, keyof typeof import("../Values").Values.modPlatformMap>;

  /**
   * > 此模组**与其他模组的关系**，关系组条件尽量用标准格式，
   * 例如“1.8 / 1.9”、“1.7.10 ~ 1.12.2”、“> 1.7.10”等（不写条件默认为通用）。
   *
   * > - 前置：本模组必须依靠这些前置模组才能启动游戏。
   * > - 拓展：这些模组向此模组追加了一些东西，可有可无且无法独立运行。
   * > - 联动：两个模组之间皆可独立存在并启动游戏，且一方为另一方添加了专属的资源或代码（编辑时需注意是否为单向联动）。
   *
   * > 模组关系并非由玩家玩法或魔改来判定，而是根据代码层面判定，详见编辑帮助中的《模组关系的定义》。
   *
   * @see https://bbs.mcmod.cn/thread-2771-1-1.html 《[#8] 模组关系的定义》
   */
  relation?: Record<
    number,
    {
      /** 条件组名称，空串显示为「通用」 */
      title: string;
      /** 本条件组所包含的具体关系列表 */
      list: Record<
        number,
        {
          /** 关联类型。1 = 前置；2 = 拓展；3 = 联动 */
          type: keyof typeof import("../Values").Values.modRelationTypeMap;
          /** 关联的模组数字 ID，Number() 后必须为正整数 */
          id: string;
        }
      >;
    }
  >;

  /**
   * 0 = 不显示，1 = 开源，2 = 闭源。只有第一个键会被读取。
   *
   * > 请选择该模组的**开源状态**。
   * > - 不显示：不确定是否存在源码及协议、源码可见但设为 ARR、仅有协议、矛盾、无法确认，或是有争议。
   * > - 开源：作者已公开模组源码，并指定了开源许可协议。
   * > - 闭源：已确认无任何可见源码及协议，或作者已声明不会公开模组源码。
   */
  source?: Record<number, keyof typeof import("../Values").Values.modSourceMap>;

  /**
   * 0 = 不确定，1 = 活跃，2 = 半弃坑，3 = 停更。只有第一个键会被读取。
   *
   * > 请选择目前最适合该模组的**官方状态**。
   * > - 活跃：状态正常，保持更新。
   * > - 半弃坑：开发成员超过 6 个月但不满 1 年: (没有发布本模组更新文件 或 仅发布了本模组相关更新计划)。
   * > - 停更：开发成员超过1年没有发布本模组更新文件，或明确表示弃坑。
   */
  status?: Record<number, keyof typeof import("../Values").Values.modStatusMap>;

  /**
   * 模组的**简写名称**。
   *
   * 实际允许输入：
   * - ASCII 符号与数字；
   * - 拉丁字母及其带变音扩展形式；
   * - 西里尔字母和希腊字母。
   *
   * 不允许空格和中文。
   *
   * > 模组的通用简称/缩写，只能为字母、符号或数字。
   * 必须已在社区内频繁使用或由作者提供，例：GT6、TiC2。详见编辑帮助中的《主站通用命名规则》。
   *
   * @see https://bbs.mcmod.cn/thread-653-1-1.html 《[#4] 主站通用命名规则》
   */
  sname?: string;

  /**
   * **模组标签**。以单个半角逗号不加空格分隔。
   *
   * > 用于方便查找有相同标签的模组。
   */
  tag?: string;
}

interface McmodClassEditorData extends McmodEditorMetaData {
  action: (ElementOf<typeof import("../Values.ts").Values.editActionTypes> & { type: "1" })["id"];
  "class-data": McmodClassEditorInnerData & McmodEditorInnerMetaData;
}

interface McmodTabEditorInnerData {
  /**
   * 合成表使用的 **GUI**。键值 Number() 后必须是正整数，代表 GUI 的数字 ID。
   */
  gui?: string;

  /**
   * 合成表的**摆放要求**。*只有第一个键会被读取。*
   *
   * 注意映射关系，`"0"` 为有序合成，`"1"` 为无序合成。
   */
  orderly?: Record<number, "0" | "1">;

  /**
   * 合成表的**模组要求**，键名为数值的顺序索引，键值 Number() 后必须是正整数，
   * 代表所要求的模组在百科内的数字 ID。
   */
  others?: Record<number, string>;

  /**
   * 合成表的**原料类型**，键名必须和原料格的编号严格对应（如 2 号原料的索引必须是 2），键值含义如下：
   * - 若可被解析为正整数，则代表一个独立的物品资料，含义为其在百科内的数字 ID；
   * - 否则，代表矿物词典/物品标签。
   */
  "slot-in-item"?: Record<number, string>;

  /**
   * 合成表的**原料数量**，键名必须和原料格的编号严格对应（如 2 号原料的索引必须是 2），
   * 键值必须可被解析为正整数，代表原料数量。
   */
  "slot-in-number"?: Record<number, string>;

  /**
   * 合成表的**原料消耗概率**，键名必须和原料格的编号严格对应（如 2 号原料的索引必须是 2），
   * 键值必须可被解析为正实数，代表原料消耗概率。
   */
  "slot-in-chance"?: Record<number, string>;

  /**
   * 合成表的**产物类型**，键名必须和产物格的编号严格对应（如 2 号产物的索引必须是 2），
   * 键值必须可被解析为正整数，代表产物的资料在百科内的数字 ID。*不接受矿物词典/物品标签*，此类字段在试图提交时会被拦截。
   */
  "slot-out-item"?: Record<number, string>;

  /**
   * 合成表的**产物数量**，键名必须和产物格的编号严格对应（如 2 号产物的索引必须是 2），
   * 键值必须可被解析为正整数，代表原料数量。
   */
  "slot-out-number"?: Record<number, string>;

  /**
   * 合成表的**产物出产概率**，键名必须和产物格的编号严格对应（如 2 号产物的索引必须是 2），
   * 键值必须可被解析为正实数，代表原料消耗概率。
   */
  "slot-out-chance"?: Record<number, string>;

  /**
   * 合成表的**燃料数量**，键名必须和燃料格的编号严格对应（如 2 号燃料的索引必须是 2），
   * 键值必须可被解析为正整数，代表燃料数量。
   */
  "slot-fuel-number"?: Record<number, string>;

  /**
   * 合成表的**能量数据**。
   */
  "slot-power-number"?: Record<number, string>;

  /** 开始版本 */
  startver?: string;

  /** 结束版本 */
  endver?: string;

  /** 备注 */
  text?: string;
}

interface McmodTabEditorData extends McmodEditorMetaData {
  action: (ElementOf<typeof import("../Values.ts").Values.editActionTypes> & { type: "4" })["id"];
  "item-table-data": McmodTabEditorInnerData & McmodEditorInnerMetaData;
}

interface McmodAuthorEditorInnerData {
  /**
   * > 请选择如何显示个人作者/开发团队的头像。手动上传时，
   * 会根据图像实际大小自动转换为合适的尺寸 (100x100、200x200、400x400)。
   *
   * 头像显示方式。*只有第一个键会被读取。*
   *
   * - `0`: 不显示
   * - `1`: 绑定 MC 百科头像
   * - `2`: 绑定 GitHub 头像
   * - `3`: 手动上传
   */
  "avatar-type"?: Record<0 | 1 | 2 | 3, "1">;

  /**
   * 头像值，含义由 {@link avatar-type} 决定。
   *
   * - `0`: 留空
   * - `1`: 要绑定的 MC 百科用户 UID
   * - `2`: 要绑定的 GitHub 用户 ID
   * - `3`: 图片 URL
   */
  "avatar-value"?: string;

  /** 正文 */
  content?: string;

  /**
   * > 可添加用于导向的正规网站链接，用于导航与考证个人作者或开发团队的相关主页，请勿添加非正规网站的链接。
   * （其中“官方”代表“个人网站”或“官方网站”）
   */
  link?: Record<
    number,
    {
      /** 链接所指向的站点 ID */
      title: keyof typeof import("../Values").Values.authorSiteMap;
      /** 链接 URL。*/
      href: string;
      /** 网址的内容描述与备注。 */
      text: string;
      /** 当 `title` 为 `other`（其他）时，用户输入的自定义站点名称。 */
      custom: string;
    }
  >;

  /**
   * > 请添加此团队中所包含的作者成员。
   *
   * 编辑团队的作者信息时，只能添加已经被收录的作者，而不能像编辑模组那样顺带新建作者。
   */
  member?: Required<Required<McmodClassEditorInnerData>["author"]>["link"];

  /**
   * > 填写个人作者/开发团队的名称，如有需要，可增加更多昵称，但只能设置其中一个为主要名称。
   */
  name: {
    /** 主要名称。 */
    main: string;
    /** 全部昵称的列表。*主要名称除在 `main` 记录之外，也是需要重复包含在其中的*，但是不一定是第 0 项。 */
    list: Record<number, { name: string }>;
  };

  /**
   * > 名称为开发团队时请勾选，个人作者的情况下勿选。
   */
  team?: { 0: "0" | "1" };
}

interface McmodAuthorEditorData extends McmodEditorMetaData {
  action: (ElementOf<typeof import("../Values.ts").Values.editActionTypes> & { type: "8" })["id"];
  "author-data": McmodAuthorEditorInnerData & McmodEditorInnerMetaData;
  /** 编辑前的作者头像经解析后的 URL，目前暂不清楚实际用途 */
  "author-avatar-cover"?: string;
}

interface McmodPostEditorInnerData {
  /**
   * **著作权**。*只有第一个键的**值**会被读取。*
   *
   * > 声明本篇教程是否允许被转载或所使用哪种知识共享协议。
   */
  copyright?: Record<number, ElementOf<typeof import("../Values.ts").Values.postCopyrights>["id"]>;

  /** 正文 */
  content?: string;

  /**
   * > 上传一张图片作为教程的封面，裁剪比例为16:10，上传后会根据图像实际大小自动转换为合适的尺寸
   *  (720x450、480x300、240x150)。不可上传与教程无关或不清晰、边缘有瑕疵的封面。
   */
  "cover-data"?: string;

  /**
   * 本次编辑是否要求**删除封面**。
   */
  "cover-delete"?: { 0: "0" | "1" };

  /**
   * **教程标题**。
   */
  name: string;

  /**
   * > 选择本篇教程中所使用或涉及到的模组或整合包，教程会显示在被关联的分区中，设为主要关联会在分区下有更靠前的排名，
   * 最多可添加 10 个。备注内可填入 MC/Mod 版本、注意事项等信息（选填）。
   */
  relation: {
    /** 主要关联的分区。 */
    main: {
      /** 模组/整合包的百科数字 ID */
      id: string;
      /** 关联的是模组还是整合包 */
      type: "mod" | "modpack";
      /** 分区备注 */
      remark: "";
    };
    /** 全部分区的列表。*主要分区除在 `main` 记录之外，也是需要重复包含在其中的*，但是不一定是第 0 项。 */
    list: Record<number, McmodPostEditorInnerData["relation"]["main"]>;
  };

  /**
   * > 设置教程的权限。
   * > - 个人教程：默认只有创建者可以编辑，同时也可以设置协作者。
   * > - 社区教程：创建一篇由社区维护的公开教程，所有人都能编辑完善，但必须严格遵守编辑规范。
   *
   * 文案与实际不符，实际只有作者本人可编辑，无法设置协作者。
   * *只有第一个键的**值**会被读取，`0` 为 __社区教程__，`1` 为 __个人教程__。*
   */
  owned: Record<0 | 1, "0" | "1">;
}

interface McmodPostEditorData extends McmodEditorMetaData {
  action: (ElementOf<typeof import("../Values.ts").Values.editActionTypes> & { type: "5" })["id"];
  "post-data": McmodPostEditorInnerData & McmodEditorInnerMetaData;
}

interface McmodAuthorEditorInnerData {
  /**
   * > 请选择如何显示个人作者/开发团队的头像。手动上传时，
   * 会根据图像实际大小自动转换为合适的尺寸 (100x100、200x200、400x400)。
   *
   * 头像显示方式。*只有第一个键会被读取。*
   *
   * - `0`: 不显示
   * - `1`: 绑定 MC 百科头像
   * - `2`: 绑定 GitHub 头像
   * - `3`: 手动上传
   */
  "avatar-type"?: Record<0 | 1 | 2 | 3, "1">;

  /**
   * 头像值，含义由 {@link avatar-type} 决定。
   *
   * - `0`: 留空
   * - `1`: 要绑定的 MC 百科用户 UID
   * - `2`: 要绑定的 GitHub 用户 ID
   * - `3`: 图片 URL
   */
  "avatar-value"?: string;

  /** 正文 */
  content?: string;

  /**
   * > 可添加用于导向的正规网站链接，用于导航与考证个人作者或开发团队的相关主页，请勿添加非正规网站的链接。
   * （其中“官方”代表“个人网站”或“官方网站”）
   */
  link?: Record<
    number,
    {
      /** 链接所指向的站点 ID */
      title: keyof typeof import("../Values").Values.authorSiteMap;
      /** 链接 URL。*/
      href: string;
      /** 网址的内容描述与备注。 */
      text: string;
      /** 当 `title` 为 `other`（其他）时，用户输入的自定义站点名称。 */
      custom: string;
    }
  >;

  /**
   * > 请添加此团队中所包含的作者成员。
   *
   * 编辑团队的作者信息时，只能添加已经被收录的作者，而不能像编辑模组那样顺带新建作者。
   */
  member?: Required<Required<McmodClassEditorInnerData>["author"]>["link"];

  /**
   * > 填写个人作者/开发团队的名称，如有需要，可增加更多昵称，但只能设置其中一个为主要名称。
   */
  name: {
    /** 主要名称。 */
    main: string;
    /** 全部昵称的列表。*主要名称除在 `main` 记录之外，也是需要重复包含在其中的*，但是不一定是第 0 项。 */
    list: Record<number, { name: string }>;
  };

  /**
   * > 名称为开发团队时请勾选，个人作者的情况下勿选。
   */
  team?: { 0: "0" | "1" };
}

interface McmodAuthorEditorData extends McmodEditorMetaData {
  action: (ElementOf<typeof import("../Values.ts").Values.editActionTypes> & { type: "8" })["id"];
  "author-data": McmodAuthorEditorInnerData & McmodEditorInnerMetaData;
  /** 编辑前的作者头像经解析后的 URL，目前暂不清楚实际用途 */
  "author-avatar-cover"?: string;
}

interface McmodVersionEditorInnerData {
  /** 正文 */
  content?: string;

  /**
   * > 日志更新的对应支持 MC 版本，相当于给日志分类，相同的版本会合在一起显示。
   */
  mcversion?: string;

  /**
   * > 日志的版本号，需与官方一致。
   */
  name: string;

  /**
   * > 作者更新此版本的日期。
   *
   * @warning 直接通过页面 `window` 上的 `getEditorData()` 拿到的 `updatetime` 是 `Date` 对象。
   * 序列化时，需要转为 **ISO 字符串** 来存储和作为请求载荷。
   *
   * @warning 百科原生疑似漏洞：日期选择控件无法设置时间，在设置为相同日期的情况下，最终提交的本字段
   * 数据会受本机时区影响而产生偏移。例如：在 UTC+8 下，实际提交数据为前一天的 16 时；在 UTC-7 下，
   * 实际提交数据为当天的 7 时。可能会让最终线上展示的更新日期产生一天的偏差，尚未测试。
   */
  updatetime?: string;
}

interface McmodVersionEditorData extends McmodEditorMetaData {
  action: (ElementOf<typeof import("../Values.ts").Values.editActionTypes> & { type: "2" })["id"];
  "class-version-data": McmodVersionEditorInnerData & McmodEditorInnerMetaData;
}

interface ClassName {
  className: string;
  classEname: string;
  classAbbr: string;
}

interface Key {
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  keyCode?: number;
  key?: string;
}

/** 菜单项显示规则：接收右键事件，返回该项在本次右键下是否应显示 */
type ContextMenuDisplayRule = (e: PointerEvent) => boolean;
/** 菜单项回调：接收**打开菜单的那次右键事件**（非点击菜单项的 click），供宿主定位被右键的对象 */
type ContextMenuCallback = (e: PointerEvent) => void;

/** 右键菜单项 */
type ContextMenuItem = {
  /** 唯一标识 */
  key: string;
  /** 要应用到文字上的 CSS class */
  classList?: string | string[];
  /** 菜单项文案 */
  text: string;
  /** 可选快捷键 */
  shortcut?: Key;
  /** 用户打开菜单项时，用于决定显隐而触发的回调 */
  displayRule: ContextMenuDisplayRule;
  /** 点击触发的回调 */
  callback: ContextMenuCallback;
};
/** 全部菜单项（右键菜单打开时渲染的候选集合） */
type ContextMenuItems = ContextMenuItem[];

/** 宿主登记右键菜单时给出的条目（与 `ContextMenuItem` 形状一致，此处单列一份表示「注册」语义） */
type ContextMenuItemOption = {
  /** 菜单项 */
  key: string;
  /** 选项需要携带的 class */
  classList?: Arrayable<string>;
  /** HTML 文案 */
  text: string;
  /** 快捷键 */
  shortcut?: Key;
  /** 决定是否显示 */
  displayRule: ContextMenuDisplayRule;
  /** 点击回调 */
  callback: ContextMenuCallback;
};

type ProgressBarDisplayRule = (val: number, min: number, max: number) => string;

type ItemCustomTypeList = ItemType[];

/** 数值输入的范围 `[min, max]`，两端可为 null 表示不设上限/下限（供 `NumberInput` 校验） */
type InputValueNumericRange = [number | null, number | null];
/** 数值输入的范围 `[min, max]`（两端必有值） */
type InputValueFiniteNumericRange = [number, number];
/** 每个选项的显示文案 */
type InputValueLabel = string | { text: string; isHtml?: boolean; desc?: string };
/** 枚举值集合：值 → 显示文案（用于下拉类输入） */
type InputValueSet = Record<number, InputValueLabel>;
/** 字符串键的取值集（多选复选框组用，键即写入配置的值） */
type InputValueTextSet = Record<string, InputValueLabel>;
/** 输入范围：数值区间或枚举值集合 */
type InputValueRange = InputValueNumericRange | InputValueSet;

/** 候选栏中的单条候选 */
interface InputSuggestion {
  /** 自定义展示文本 */
  text?: string;
  /** 自定义展示补充描述文本 */
  desc?: string;
  /** 原始数值 */
  value: string;
  /** 是否显示原始数值 */
  showValue?: boolean;
  /** 参与匹配的别名 */
  alias?: string[];
  /** 是否强制对 {@link text} 中出现的非法字符转义 */
  noEscape?: boolean;
  /**
   * 是否强制以 HTML 格式渲染 {@link text}。
   *
   * @warning 这将令文本失去匹配高亮！
   */
  isHtml?: boolean;
}
/** 候选的简写形式：允许直接写字符串（等价于 `{ value }`），`onInitSuggestion` 返回时会统一规范化 */
type InputSimplifiedSuggestion = InputSuggestion | string;
/** 候选的匹配评分与命中范围：`ranges` 记录各字段被命中的 `[start, end)` 区间（下标以小写后的文本为准） */
interface InputSuggestionRate {
  score?: number;
  ranges?: {
    desc?: [number, number];
    value?: [number, number];
    alias: Record<number, [number, number]>;
  };
}
/** 参与展示的候选 = 原始候选 + 本次匹配算出的评分与命中范围（`suggestedList` 中的元素） */
interface InputRatedSuggestion extends InputSuggestion, InputSuggestionRate {}

/** 输入成功变更的回调：收到校验结果 `InputValidInfo<T>`（其中 `final` 是规范后的最终值） */
type InputSuccessfulChangeCallBack<T> = (info: InputValidInfo<T>) => void;

/** 所有 `input/*` 组件通过 `defineExpose` 暴露给宿主的统一操作面 */
interface InputControlRef<T> {
  getInstance(): HTMLElement;
  getValue(): T;
  setCurrentValue(newValue: T): void;
  setDisplayValue(newValue: T): void;
}

interface InputLimit {
  readonly type: InputType;
  readonly range?: InputValueRange;
}

interface InputOption extends InputLimit {
  readonly value: unknown;
}

/** 表格字段的编辑选项：在 `InputOption` 之上增加自定义显示名、只读与可选标记 */
interface TableInputOption extends InputOption {
  readonly customName?: string;
  readonly readonly?: boolean;
  readonly optional?: boolean;
}

/** 输入校验结果：`isok` 是否通过；`final` 为通过后规范化的最终值，`msg` 为失败原因（如越界） */
interface InputValidInfo<T> {
  readonly msg?: string;
  readonly isok: boolean;
  readonly final?: T;
}

interface ConfigOption extends InputOption {
  readonly title: string;
  readonly description: string;
  readonly permission: Permission;
  readonly suggestion?: InputSimplifiedSuggestion[];
}

interface PreSubmission {
  id: string;
  createTime: number;
  lastSubmitTime: number;
  title: string;
  url: string;
  rawData: string;
  config: import("$").GmXmlhttpRequestOption<"text", unknown>;
  errState?: number;
}

interface GameVersion {
  date: Date;
  name: string;
  mcver: string[];
  logid: number;
}
interface CFGameVersion {
  id: number;
  releaseType: number;
  fileName: string;
  gameVersions: string[];
  dateCreated: number;
}
interface MRGameVersion {
  id: number;
  version_type: string;
  version_number: string;
  game_versions: string[];
  date_published: number;
}
interface GameVersionCompareEntry {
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

interface RecentlyVisited {
  id: number;
  time: number;
}

/**
 * 动态纹理可以使纹理随着时间的变化而自动变化。在实际运行过程中，动态纹理的每帧都在重复上传到同一个纹理的位置，
 * 使得渲染时纹理产生变化。
 *
 * @see https://zh.minecraft.wiki/w/%E7%BA%B9%E7%90%86#%E5%8A%A8%E6%80%81%E7%BA%B9%E7%90%86
 */
interface AnimatedTexture {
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

type EditorAlertHTMLModifier = (e: HTMLElement) => void;
type EditorAlertForm = () => JQuery;

/** 已预定义的跨标签页弹窗类型：`键 → 弹窗类`，新增弹窗时在此登记（参见 `src/modal/ModalType.ts`） */
interface ModalTypeTypes {
  newVerification: import("../modal/types/NewVerificationModal").NewVerificationModal;
  birthdayBlessing: import("../modal/types/BirthdayBlessingModal").BirthdayBlessingModal;
}

/**
 * 跨标签页弹窗广播记录（判别联合）。
 *
 * GM Storage 只能传 JSON，弹窗的 `preConfirm`、`interceptEvents` 等回调无法序列化，
 * 故跨标签页传递的只是「**弹窗类型 + 该类型的业务字段**」，由接收标签页用
 * {@link ModalTypeTypes} 中登记的类重建出真正的弹窗，回调因此得以存活。
 *
 * - `id` —— 本条记录的随机标识，用于日志与去重；
 * - `tabID` —— 发送方标签页标识，「只弹一次」的认领环节需要区分写入者；
 * - `createdAt` —— 发送时间戳（毫秒），超过 `Values.MODAL_BROADCAST_EXPIRE` 即视为过期丢弃；
 * - `type` —— 判别字段，接收端据此收窄出对应的 `payload` 类型。
 */
type ModalBroadcastRecord = {
  [K in keyof ModalTypeTypes]: {
    id: string;
    tabID: string;
    createdAt: number;
    type: K;
    payload: ModalOption<ModalTypeTypes[K]>;
  };
}[keyof ModalTypeTypes];

/** 某个弹窗类型的 payload 类型：取其 `option` 字段（各弹窗类自行声明，如 `NewVerificationModalOption`） */
type ModalOption<T extends import("../modal/ModalType.ts").ModalType> = T["option"];

/**
 * 跨标签页请求提示记录。
 *
 * 每次 {@link import("../WebFetchUtils").WebFetchUtils.createRequest} 真正派发请求时写一条，用于让**所有可见的标签页**各自显示一条
 * iziToast 气泡（请求方法 + URL），便于调试与监控。
 *
 * - `id` —— 随机标识，接收端据此本地去重（同一 `id` 只弹一次）；
 * - `tabID` —— 发送方标签页标识，仅用于日志排查；
 * - `createdAt` —— 发送时间戳（毫秒），比 {@link Values.REQUEST_TOAST_EXPIRE} 更旧的记录直接丢弃；
 * - `method` —— 已大写的请求方法名，缺省为 `GET`；
 * - `url` —— 请求地址（原样透传，不做转义）。
 * - `message` —— 请求的附加信息，在启用“网络请求监控”时显示在 URL 旁。
 */
interface RequestToastRecord {
  id: string;
  tabID: string;
  createdAt: number;
  method: string;
  url: string;
  message: string;
}

interface ScheduleRequestTypes {
  annualCelebration: import("../schedulerequest/types/AnnualCelebrationScheduleRequest").AnnualCelebrationScheduleRequest;
  autoCheckin: import("../schedulerequest/types/AutoCheckinScheduleRequest").AutoCheckinScheduleRequest;
  autoCheckUpdate: import("../schedulerequest/types/AutoCheckUpdateScheduleRequest").AutoCheckUpdateScheduleRequest;
  autoCheckVerify: import("../schedulerequest/types/AutoCheckVerifyScheduleRequest").AutoCheckVerifyScheduleRequest;
  autoHandlePreSubmit: import("../schedulerequest/types/AutoHandlePreSubmitScheduleRequest").AutoHandlePreSubmitScheduleRequest;
  autoSubscribe: import("../schedulerequest/types/AutoSubscribeScheduleRequest").AutoSubscribeScheduleRequest;
  birthdayBlessing: import("../schedulerequest/types/BirthdayBlessingScheduleRequest").BirthdayBlessingScheduleRequest;
}

interface ScheduleRequest {
  time: number;
  todo: keyof ScheduleRequestTypes;
  userID?: number;
  priority: number;
  id: string;
}

type ScheduleRequestOption = Partial<
  Record<
    keyof ScheduleRequestTypes,
    import("../schedulerequest/ScheduleRequestType").ScheduleRequestType
  >
>;
type ScheduleRequestList = ScheduleRequest[];

type TextCompareMode = "diffLines" | "diffWords" | "diffChars";

type JsDiffResult = {
  added: boolean;
  removed: boolean;
  value: string;
};

type JsDiffResultList = JsDiffResult[];

interface Splash {
  time: number;
  content: string;
  num: number;
}

interface ClassRelation {
  id: number;
  children: number[];
}

interface RankUserStorage {
  user: number;
  value: number;
}
type RankStorage = RankUserStorage[];

interface RankDisplay {
  date: number;
  byteTop1: string;
  totalEdited: number;
  size: number;
}

interface FileDisplay {
  fileName: string;
  size: number;
}

type JsonFrameToolOnClickCallback = (ev: Event) => unknown;
type JsonFrameToolDisplayCondition = () => boolean;

interface JsonFrameTool {
  id: string;
  text: string;
  displayCondition: import("vue").ComputedRef<boolean>;
  onClick: JsonFrameToolOnClickCallback;
  dangerMode: boolean;
  labelAttr?: object;
}

interface ItemJsonFrameConfig {
  /** 要爬取的目标模组 ID */
  classID: number;
  /** 要爬取的资料类型 ID */
  typeID: number;
  /** 是否启用了「访问潜在资料」 */
  infer: boolean;
  /** 是否启用了「保存完整数据」 */
  getall: boolean;
  /** 是否启用了「保存物品图标」 */
  geticon: boolean;
}

interface ItemJsonFrameApplication {
  rate: {
    value: number;
    text: string;
  };
  time: number;
  user: string;
  pid: number;
  name: string;
  size: string;
  info: string;
  op: string;
}

interface RecipeJsonFrameGuiBound {
  guiID: string;
  mcmodID: number;
}

type JsonStorage<T extends TableAcceptable> = Record<string, T[]>;

/** 队列里的一个 HTTP 请求：只带 `GM_xmlhttpRequest` 的配置，由 `WebRequestQueue` 负责派发 */
interface WebRequest {
  config: import("$").GmXmlhttpRequestOption<"text", unknown>;
}

/** 单个任务的回收结果：静态队列按下标对齐写回，动态队列按成功顺序追加 */
interface RequestResult<R> {
  /** 请求在 `queue` 中的下标（动态队列里只反映派发时的窗口下标，仅供参考） */
  index?: number;
  /** 请求是否成功拿到响应并解析出结果；失败项不会被回收进 `results` */
  success?: boolean;
  /** {@link WebRequestQueue.onCallback} 的返回值；解析不出有效内容时为 `null` */
  value: R | null;
}

/** 一次运行的执行现场：`WebRequestQueue` 会把它整体备份到 GM 存储，恢复时再拍平回来 */
interface RequestQueueExecution<T, R, C> {
  /** 当前正在飞的请求索引集合 */
  runningIndex: Set<number>;
  /** 需要处理的所有请求 */
  queue: T[];
  /** 已经处理完成的请求结果 */
  results: RequestResult<R>[];
  /** 派发游标：已处理过的格数（含空槽）；动态队列每轮派发前归零 */
  progress: number;
  /** 子类上下文：启动前由子类提供（或 `runTasks` 传入），随备份一起持久化 */
  ctx: C;
}

/** 落盘形态的现场：`runningIndex` 是 `Set`，JSON 化时拍平成数组，恢复时再还原 */
type RequestQueueBackup<T, R, C> = Omit<RequestQueueExecution<T, R, C>, "runningIndex"> & {
  runningIndex: number[];
};

interface Attitude {
  /** 脚本内部使用的类型标识（与站点 `data-type` 一致） */
  type: string;
  /** 站点显示的中文名（`li` 的 `title`） */
  name: string;
  /** FontAwesome 图标类名（不含 `fa`/`fas` 前缀拼接，直接匹配 `class` 字符串里的片段） */
  iconClass: string;
  /**
   * 根据情绪表达和含义对表态的分类。
   * - `"positive"`: 正面表态，收到时会提醒
   * - `"neutral"`: 中性表态，收到时会提醒（其中部分表态在百科曾经的某次调整之前不会），
   *   但是其含义可能存在争议
   * - `"negative"`: 负面表态，收到时不会提醒
   */
  category: "positive" | "neutral" | "negative";
}

/** 一条短评的自定义表态聚合结果 */
interface AttitudeRecord {
  /** `attitude_type` → 数量 */
  counts: AttitudeCounts;
  /** 我点过的 `attitude_type`；未认证时为空 */
  mine: string[];
}

/** 我收到的表态统计（页头提醒、消息中心徽标与合计行共用） */
interface AttitudeStats {
  /** 未读条数 */
  unread: number;
  /** 我收到的表态总条数 */
  total: number;
}

/** 写一条表态所需的短评上下文 */
interface AttitudeTarget {
  commentId: string;
  toUid: number;
  toUsername: string;
  commentText: string;
  sourceUrl: string;
  /** 短评节点：顶层 `.comment-row` 或楼中楼 `.comment-reply-row` */
  row: HTMLElement;
}

type MapKeyHandler<V, K> = (data: V) => K | K[];

interface StructureEditorBlocktype {
  id: number;
  itemID: number;
  blockName: string;
  class: string;
  textures: string[];
  op: string | null;
}

interface SupabaseErrorResponse {
  error?: string;
}

interface SupabaseTrackSplashResponse {
  count: number;
  last_visited_user_id: number;
  last_visited_user_name: string;
  last_visited_at: string;
}

interface SupabaseByteChartResponse {
  data: [string, number][];
}

interface SupabaseAuthenticatorResponse {
  user_id: number;
  user_name: string;
  auth_key: string;
}

interface SupabaseSyncSettingsResponse {
  last_modified: string;
  mcmodder_settings?: string;
  user_profile?: string;
  template_list?: string;
}

interface SupabaseCustomSplash {
  id?: number;
  content: string;
  author_id?: number;
  author_name?: string;
}

interface SupabaseUploadSplashResponse {
  message?: string;
  error?: string;
  data?: unknown;
}

interface SupabaseGetCustomSplashesResponse {
  splashes?: SupabaseCustomSplash[];
  error?: string;
}

/** 单条表态的聚合计数：`attitude_type` → 数量 */
type AttitudeCounts = Record<string, number>;

/**
 * RPC `mcmodder_attitude_counts` 的一行：某短评下某类型的聚合计数。
 *
 * 行序（`order by min(id)`）即「各类别首次表态的时间序」，客户端按行序构造展示顺序；服务端不返回
 * 聚合对象，避免 json 聚合打乱键序。
 */
interface SupabaseAttitudeCountRow {
  comment_id: string;
  attitude_type: string;
  total: number;
  /** 我是否点过该类型（未认证时恒为 false） */
  mine: boolean;
}

/** RPC `mcmodder_attitude_user_counts` 的一行：某用户收到的某类型表态数量（行序同 `SupabaseAttitudeCountRow`） */
interface SupabaseAttitudeUserCountRow {
  attitude_type: string;
  total: number;
}

/** RPC `mcmodder_attitude_reactors` 的一行：某短评下某类型的表态者 + 同条件下的总人数 */
interface SupabaseAttitudeReactorRow {
  uid: number;
  username?: string;
  avatar?: string;
  created_at: string;
  /** 同条件下的总人数（服务端 `count(*) over ()`） */
  total: number;
}

/** RPC `mcmodder_attitude_sticker_quota` 的一行：今日贴纸额度（东八区自然日） */
interface SupabaseAttitudeStickerQuotaRow {
  used_today: number;
  daily_limit: number;
  remaining: number;
}

/** RPC `mcmodder_attitude_inbox_list` 的一行：一条表态消息 + 符合条件的总条数 */
interface SupabaseAttitudeInboxListRow extends SupabaseAttitudeInboxItem {
  /** 与 `unreadOnly` 对应的总条数（服务端 `count(*) over ()`） */
  total: number;
}

/** RPC `mcmodder_attitude_inbox_stats` 的一行：我收到的表态统计 */
interface SupabaseAttitudeStatsRow {
  /** 未读条数 */
  unread: number;
  /** 总条数 */
  total: number;
}

/** RPC `mcmodder_attitude_inbox_check` 的一行：`since_id` 之后的新表态数量与我的最新记录 id */
interface SupabaseAttitudeCheckRow {
  new_count: number;
  latest_id: number;
}

/** `attitude-put`（Edge，写操作）的响应：目标短评的最新聚合计数与我的表态类型 */
interface SupabaseAttitudePutResponse {
  counts?: AttitudeCounts;
  mine?: string[];
  error?: string;
}

/** 一张自定义表态贴纸（图片本体在百科图床，云端只登记归属与创建时间） */
interface SupabaseAttitudeSticker {
  id: number;
  uid: number;
  image_url: string;
  /** 原始文件名（展示用，服务端截断） */
  name?: string;
  created_at: string;
  /** 共享到贴纸广场的时间；null/undefined = 未共享 */
  shared_at?: string | null;
  /** 是否我上传的（“我的贴纸”集合行；广场行同义） */
  is_mine?: boolean;
  /** 是否我收藏的（“我的贴纸”集合行 / 广场行） */
  is_favorite?: boolean;
  /** 收藏人数（广场行；其他来源可能缺省） */
  favorite_count?: number;
}

/** 贴纸广场的排序方式：latest = 最新共享，favorites = 收藏人数最多 */
type StickerPlazaSort = "latest" | "favorites";

/** RPC `mcmodder_attitude_sticker_plaza` 的一行：广场贴纸 + 收藏人数 + 分页总数 */
interface SupabaseAttitudeStickerPlazaRow extends SupabaseAttitudeSticker {
  /** 该贴纸被多少用户收藏（服务端聚合 `sticker_likes`） */
  favorite_count: number;
  /** 与当前过滤条件对应的总条数（服务端 `count(*) over ()`） */
  total: number;
}

/** RPC `mcmodder_attitude_sticker_favorite` 的一行：操作后的收藏状态与收藏人数 */
interface SupabaseAttitudeStickerFavoriteRow {
  id: number;
  is_favorite: boolean;
  favorite_count: number;
}

/** 贴纸上传额度（东八区自然日） */
interface SupabaseAttitudeStickerQuota {
  limit?: number;
  used?: number;
  remaining?: number;
}

/** `attitude-sticker`（Edge）的 `put` 响应：登记的贴纸与最新额度 */
interface SupabaseAttitudeStickerPutResponse {
  sticker?: SupabaseAttitudeSticker;
  quota?: SupabaseAttitudeStickerQuota;
  error?: string;
}

/** 表态消息中心的一条记录（RPC `mcmodder_attitude_inbox_list` 的行去掉 `total`） */
interface SupabaseAttitudeInboxItem {
  id: number;
  comment_id: string;
  attitude_type: string;
  from_uid: number;
  from_username?: string;
  from_avatar?: string;
  comment_text?: string;
  source_url?: string;
  is_read: boolean;
  created_at: string;
}
