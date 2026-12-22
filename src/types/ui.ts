/** 菜单项显示规则：接收右键事件，返回该项在本次右键下是否应显示 */
export type ContextMenuDisplayRule = (e: PointerEvent) => boolean;

/** 菜单项回调：接收**打开菜单的那次右键事件**（非点击菜单项的 click），供宿主定位被右键的对象 */
export type ContextMenuCallback = (e: PointerEvent) => void;

/** 右键菜单项 */
export type ContextMenuItem = {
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
export type ContextMenuItems = ContextMenuItem[];

/** 宿主登记右键菜单时给出的条目（与 `ContextMenuItem` 形状一致，此处单列一份表示「注册」语义） */
export type ContextMenuItemOption = {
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

export type ProgressBarDisplayRule = (val: number, min: number, max: number) => string;

/** 数值输入的范围 `[min, max]`，两端可为 null 表示不设上限/下限（供 `NumberInput` 校验） */
export type InputValueNumericRange = [number | null, number | null];

/** 数值输入的范围 `[min, max]`（两端必有值） */
export type InputValueFiniteNumericRange = [number, number];

/** 每个选项的显示文案 */
export type InputValueLabel = string | { text: string; isHtml?: boolean; desc?: string };

/** 枚举值集合：值 → 显示文案（用于下拉类输入） */
export type InputValueSet = Record<number, InputValueLabel>;

/** 字符串键的取值集（多选复选框组用，键即写入配置的值） */
export type InputValueTextSet = Record<string, InputValueLabel>;

/** 输入范围：数值区间或枚举值集合 */
export type InputValueRange = InputValueNumericRange | InputValueSet;

/** 候选栏中的单条候选 */
export interface InputSuggestion {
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
export type InputSimplifiedSuggestion = InputSuggestion | string;

/** 候选的匹配评分与命中范围：`ranges` 记录各字段被命中的 `[start, end)` 区间（下标以小写后的文本为准） */
export interface InputSuggestionRate {
  score?: number;
  ranges?: {
    desc?: [number, number];
    value?: [number, number];
    alias: Record<number, [number, number]>;
  };
}

/** 参与展示的候选 = 原始候选 + 本次匹配算出的评分与命中范围（`suggestedList` 中的元素） */
export interface InputRatedSuggestion extends InputSuggestion, InputSuggestionRate {}

/** 输入成功变更的回调：收到校验结果 `InputValidInfo<T>`（其中 `final` 是规范后的最终值） */
export type InputSuccessfulChangeCallBack<T> = (info: InputValidInfo<T>) => void;

/** 所有 `input/*` 组件通过 `defineExpose` 暴露给宿主的统一操作面 */
export interface InputControlRef<T> {
  getInstance(): HTMLElement;
  getValue(): T;
  setCurrentValue(newValue: T): void;
  setDisplayValue(newValue: T): void;
}

export interface InputLimit {
  readonly type: InputType;
  readonly range?: InputValueRange;
}

export interface InputOption extends InputLimit {
  readonly value: unknown;
}

/** 表格字段的编辑选项：在 `InputOption` 之上增加自定义显示名、只读与可选标记 */
export interface TableInputOption extends InputOption {
  readonly customName?: string;
  readonly readonly?: boolean;
  readonly optional?: boolean;
}

/** 输入校验结果：`isok` 是否通过；`final` 为通过后规范化的最终值，`msg` 为失败原因（如越界） */
export interface InputValidInfo<T> {
  readonly msg?: string;
  readonly isok: boolean;
  readonly final?: T;
}

export interface ConfigOption extends InputOption {
  readonly title: string;
  readonly description: string;
  readonly permission: Permission;
  readonly suggestion?: InputSimplifiedSuggestion[];
}

export interface PreSubmission {
  id: string;
  createTime: number;
  lastSubmitTime: number;
  title: string;
  url: string;
  rawData: string;
  config: import("$").GmXmlhttpRequestOption<"text", unknown>;
  errState?: number;
}
