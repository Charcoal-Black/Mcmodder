/** 表格行的数据形状：一行即一个普通对象（键 = 数据字段，值任意）。泛型 T 是字段名到字段类型的映射 */
// 以后会考虑给 Table 加另外一个泛型参数来限定各列数据类型
// eslint-disable-next-line
export type TableAcceptable = Record<string, any>;

/** 通用数据视图的展示模式：表格视图或卡片视图 */
export type TableViewMode = "table" | "card";

/** 表格视图可用的行操作列描述（实际点击由宿主转发 `row-action` 事件处理） */
export interface TableRowAction {
  /** 操作列标题 */
  title: string;
  /** 操作链接/按钮文案 */
  label: string;
}

/** Viewer 的行操作：在通用行操作描述之上附带点击回调 */
export interface ViewerRowAction<
  T extends TableAcceptable = TableAcceptable,
> extends TableRowAction {
  onClick: (row: T, index: number) => void;
}

/** 单列配置：`name` 是表头文案；`displayRule` 决定该展示列如何把（可能多个）字段渲染成 HTML/文本 */
export interface ColumnOption<T> {
  readonly name: string;
  readonly displayRule?: TableDisplayRule<T>;
}

/** 所有列的配置表：键 = 展示列名（通常与数据字段同名），值 = 该列配置 */
export type ColumnOptions<T> = Record<string, ColumnOption<T>>;

/** 单列初始化器：只给表头名的字符串，或「表头名 + 展示规则」的二元组 */
export type ColumnOptionInitializer<T> = string | [string, TableDisplayRule<T>];

/** 列配置初始化表：交给组件后由 `TableUtils.parseColumnOptionsInitializer` 逐一归一化 */
export type ColumnOptionsInitializer<T> = Record<string, ColumnOptionInitializer<T>>;

/**
 * 归一化后的编辑配置：键 = 数据字段。
 * 两个映射部分的交叉类型表达「该字段是否允许缺省」——
 * 值为 `undefined` 的字段被划入带 `optional: true` 的一边，其余字段走另一边。
 */
export type EditConfigs<T> = {
  [P in keyof T as T[P] extends undefined ? P : never]: TableInputOption & {
    optional: true;
  };
} & {
  [P in keyof T as T[P] extends undefined ? never : P]: TableInputOption;
};

// Record<keyof T, InputOption>;
/**
 * 单个字段的编辑配置初始化器（归一化前的各种简写形态）：
 * 空值（只读）、`InputType` 数值、`InputLimit`/`InputOption`/`TableInputOption` 对象、`{ readonly: true }`。
 */
export type EditOptionInitializer =
  null | undefined | InputType | InputLimit | InputOption | TableInputOption | { readonly: true };

/** 全部字段的编辑配置初始化表 */
export type EditOptionsInitializer<T> = Record<keyof T, EditOptionInitializer>;

/**
 * 组件内部的一行数据包装：
 * - `content` —— 原始数据对象（只读展示以它为准）；
 * - `selected` —— 是否被选中；
 * - `edited` —— 尚未保存的字段改动（双击编辑后暂存于此，`saveAll` 时写回 `content`）。
 */
export interface TableRowData<T> {
  content: T;
  selected?: boolean;
  edited?: Partial<T>;
}

/** 「行索引 → 行数据」映射，是各编辑命令 execute 的返回值 / undo 的入参，用于成批记录改动 */
export type TableDataMap<T extends TableAcceptable> = Record<number, T>;

/** 被选中行的行索引集合（升序） */
export type TableRowSelection = number[];

/** 行数据列表（一整个表格的数据体） */
export type TableDataList<T extends TableAcceptable> = T[];

/**
 * 展示规则：把某展示列的原始值与（可选的）整行数据渲染成可展示内容。
 * 输入 `unit` 即列值的原始数据，`row` 为该字段所在整行（便于一个展示列综合多个字段）；
 * 返回 HTML/文本/数字，返回 `null`/`undefined` 时组件显示「∅」。
 */
// 以后会考虑给 Table 加另外一个泛型参数来限定各列数据类型
export type TableDisplayRule<T> = (
  unit: any, // eslint-disable-line
  row: Partial<T>,
) => JQuery | string | number | null | undefined;

/**
 * 表格的「命令执行上下文」：`GenericTable` 暴露给各 `Command` 的操作面。
 * 命令只调用这些方法、不直接接触组件内部状态，从而让 execute/undo/redo 可回放。
 */
export interface TableContext<T extends TableAcceptable> {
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

export type ConfigParser<TConfig extends object> = (config: string) => TConfig;

export type DataParser<TData extends TableAcceptable> = (key: string, value: unknown) => TData;

export type TimerDataGetter = () => number;

export type TimerDataFormatter = (t: number) => string;

/**
 * 候选列表的「输入元素」：候选列表真正**读写文本**的那个 input / textarea。
 * 与「交互元素」区分开是为了复用——同一个按钮/容器可以只是被点击才弹出列表，
 * 而文本的读写、选区维护、补全替换都发生在另一个隐藏的 input 上
 * （典型用例见 `DropdownMenuInput.vue`：`ref="input"` 负责交互、`ref="valueInput"` 负责输入逻辑）。
 */
export type InputListBindElement = HTMLInputElement | HTMLTextAreaElement;

/** 初始化候选列表：在输入框获得焦点时调用，返回本次要使用的候选（可含简写形式） */
export type InputListOnInitSuggestion = () => InputSimplifiedSuggestion[];

/** 修改候选列表（新增/删除/改名后回调）：接收变更后的完整列表，返回是否保存成功（失败时列表会回滚提示） */
export type InputListOnModifySuggestion = (list: InputSuggestion[]) => boolean;

/** 候选数据提供方式之一：手动指定初始化与修改时的回调函数（只读场景不需 `onModifySuggestion`） */
export interface SuggestionCallbackManager {
  // 手动指定初始化与修改时的回调函数
  onInitSuggestion: InputListOnInitSuggestion;
  onModifySuggestion?: InputListOnModifySuggestion;
}

/** 候选数据提供方式之二：给出配置读写器与配置键名，候选列表自动从配置中加载与保存 */
export interface SuggestionConfigManager {
  // 或是：设定好配置提供器和配置键名，组件自动从配置中获取推荐列表
  configs: import("../config/ConfigRepository").ConfigRepository;
  configKey: string;
}
