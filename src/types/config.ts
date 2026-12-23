export type Template = {
  id: string;
  title: string;
  description: string;
  content: string;
};

export interface AppStorage {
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

export interface Settings {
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
  /** JSON 管理页面的展示视图：0 = 表格视图，1 = 卡片视图 */
  jsonViewMode: 0 | 1;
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

export type OnlineSettings = ConfigurableSettings & {
  readonly syncWithSupabase: true;
};

export interface SettingsSection {
  id: string;
  label: string;
  settings: ConfigParams[];
}

export interface SettingsCategory {
  id: string;
  label: string;
  sections: SettingsSection[];
}

export type InputType =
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

export type Permission = "banned" | "none" | "editor" | "developer" | "manager" | "admin";

export type ConfigurableSettings = ElementOf<
  ElementOf<ElementOf<typeof import("../loader/ConfigLoader").settings>["sections"]>["settings"]
>;

export type ConfigurableSettingsOption<V extends ConfigurableSettings["id"]> = WithDefaultKey<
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

export type ConfigurableSettingsOptions = {
  [V in ConfigurableSettings["id"]]: ConfigurableSettingsOption<V>;
};

/**
 * 配置项注册参数的公共部分，`id`/`value` 的取值类型由各输入类型的参数接口指定。
 *
 * @template T 配置项字段名，须与输入类型匹配（如复选框类只能是布尔值字段）。
 * @template V 配置项默认值的类型。
 * @template R 输入范围的类型，取 `never` 表示该输入类型不接受范围。
 */
export interface ConfigParamsBase<T, V, R> {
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
export interface CheckboxConfigParams extends ConfigParamsBase<string, boolean, never> {
  type: "checkbox";
}

/** 文本类配置项 */
export interface TextConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, string>,
  string,
  never
> {
  type: "text";
}

/** 取色器类配置项 */
export interface ColorpickerConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, string>,
  string,
  never
> {
  type: "colorpicker";
}

/** 数字类配置项 */
export interface NumberConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, number>,
  number,
  InputValueNumericRange
> {
  type: "number";
}

/** 滑块类配置项 */
export interface SliderConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, number>,
  number,
  InputValueFiniteNumericRange
> {
  type: "slider";
}

/** 快捷键类配置项 */
export interface KeybindConfigParams extends ConfigParamsBase<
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
export interface BackgroundPoolConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, number>,
  number,
  never
> {
  type: "backgroundPool";
}

/** 多选复选框组（值为逗号分隔的字符串） */
export interface CheckboxGroupConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, string[]>,
  string[],
  InputValueTextSet
> {
  type: "checkboxGroup";
}

/** 下拉菜单类配置项 */
export interface DropdownConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, number>,
  number,
  InputValueSet
> {
  type: "dropdownMenu";
}

/** 下拉文本类配置项 */
export interface DropdownTextConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, string>,
  string,
  never
> {
  type: "dropdownTextMenu";
  /** 输入框的候选列表 */
  suggestion?: InputSimplifiedSuggestion[];
}

/** 用户 UID 列表（值为逗号分隔的字符串） */
export interface UserListConfigParams extends ConfigParamsBase<
  KeysOfType<Required<Settings>, string>,
  string,
  InputValueTextSet
> {
  type: "users";
}

/** `ConfigUtils.add` 接受的注册参数：以 `type` 区分的各种输入类型 */
export type ConfigParams =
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

export type ConfigValueOfType<T extends ConfigParams["type"]> = (ConfigParams & {
  type: T;
})["value"];

/** 用于决定配置项是否显示的上下文 */
export interface ConfigVisibilityContext {
  /** 所有配置项 */
  configs: import("../config/ConfigRepository.ts").ConfigRepository;
  /** 当前是否为移动端环境 _（不具有响应性）_ */
  mobile: boolean;
  /** 当前用户组 _（不具有响应性）_ */
  permission: Permission;
}
