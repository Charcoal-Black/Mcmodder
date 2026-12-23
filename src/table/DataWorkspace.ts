import { ref, shallowRef, triggerRef, type ShallowRef } from "vue";
import { Utils } from "../Utils.ts";
import { McmodderEditableTable } from "./EditableTable.ts";
import { Command } from "./command/Command.ts";
import type {
  EditConfigs,
  EditOptionsInitializer,
  TableAcceptable,
  TableContext,
  TableDataList,
  TableDataMap,
  TableRowData,
  TableRowSelection,
} from "../types/table";

/**
 * 响应式数据工作区：从 `GenericTable.vue` 抽出的数据与编辑状态（行数据、选中、未保存编辑、
 * 命令历史、加载态等），不依赖任何 DOM 或具体视图。
 *
 * - 状态以 Vue ref / shallowRef 暴露，供 `Viewer`、`GenericTable`、`GenericCard` 等订阅；
 * - 写操作仍以命令式方法提供（`setAllData`、`execute`、`undo`、`saveAll` 等），
 *   这些是“动作”而非可绑定状态，保留方法调用更自然，也便于命令栈回放；
 * - 行数据继续使用 `shallowRef`，避免对包含大量 Base64 图标的数据做深度代理。
 */
export class DataWorkspace<T extends TableAcceptable> {
  /** 数据主体：每行包含 content（原始数据）、selected（选中标记）、edited（未保存编辑） */
  readonly rows = shallowRef<TableRowData<T>[]>([]);
  /** 数据修订号：任何会影响视图的数据变化都会递增，供虚拟滚动与卡片重新计算 */
  readonly revision = ref(0);
  /** 编辑事件修订号：`editData` 每次调用递增，供宿主转发 `edit` 事件 */
  readonly editRevision = ref(0);
  /** 是否存在尚未 `saveAll` 的整行级改动 */
  readonly unsaved = ref(false);
  /** 当前选中的行数 */
  readonly selectedRowCount = ref(0);
  /** 规范化后的编辑配置；未传 `editConfigs` 时为只读 */
  readonly editConfigs: ShallowRef<EditConfigs<T>> = shallowRef() as ShallowRef<EditConfigs<T>>;
  /** 是否可编辑：由 `editConfigs` 是否有值决定 */
  readonly editable = ref(false);
  /** 当前悬停的行索引（右键菜单定位 + 悬停高亮） */
  readonly hoveringIndex = ref<number | null>(null);
  /** Shift 键是否按下（用于 Shift+悬停连续多选） */
  readonly isShiftKeyPressed = ref(false);
  /** 上一次切换选中态的行索引（Shift+悬停补间选择起点） */
  readonly prevHoverIndex = ref<number>();
  /** 加载遮罩相关状态 */
  readonly isLoading = ref(true);
  readonly showLoadingOverlay = ref(true);
  readonly classLoadingOverlayFaded = ref(false);

  /** 加载态持有计数：>0 时 `completeLoading` 不会真的收起遮罩 */
  private loadingHolds = 0;
  /** 撤销/重做命令历史，`historyStage` 指向即将被重做的位置 */
  private history: Command<T>[] = [];
  private historyStage = 0;
  /** 剪贴板：复制行时暂存的深拷贝数据 */
  private clipboard: TableDataList<T> = [];
  private loadingTimer: number | undefined;

  /** 命令执行上下文：打包给各 `Command` 使用，保证可撤销/重做 */
  readonly ctx: TableContext<T>;

  constructor() {
    this.ctx = {
      empty: () => this.empty(),
      showLoading: () => this.showLoading(),
      refreshAll: () => this.refreshAll(),
      getData: (index) => this.getData(index),
      getRowData: (index) => this.getRowData(index),
      editData: (index, key, value) => this.editData(index, key, value),
      appendData: (data) => this.appendData(data),
      appendDataList: (dataList) => this.appendDataList(dataList),
      insertRow: (index, newData) => this.insertRow(index, newData),
      insertRowWithDataMap: (dataMap) => this.insertRowWithDataMap(dataMap),
      insertMultipleRowWithDataMap: (dataMap) => this.insertMultipleRowWithDataMap(dataMap),
      deleteRow: (index) => this.deleteRow(index),
      deleteMultipleRow: (selection) => this.deleteMultipleRow(selection),
      copyRow: (selection) => this.copyRow(selection),
      pasteRow: (index) => this.pasteRow(index),
      dataMapToSelection: (dataMap) => this.dataMapToSelection(dataMap),
    };
  }

  /** 归一化编辑配置：undefined 表示整表只读 */
  setEditConfigs(initializer?: EditOptionsInitializer<T>) {
    if (initializer === undefined) {
      this.editable.value = false;
      this.editConfigs.value = {} as EditConfigs<T>;
      return;
    }
    this.editable.value = true;
    const result: Partial<EditOptionsInitializer<T>> = {};
    Object.entries(initializer).forEach(([key, value]) => {
      result[key as keyof T] = McmodderEditableTable.parseEditConfigInitializer(value);
    });
    this.editConfigs.value = result as unknown as EditConfigs<T>;
  }

  /** 触发数据更新并递增修订号 */
  private bump() {
    triggerRef(this.rows);
    this.revision.value++;
  }

  /** 清空编辑历史，避免旧命令深拷贝的数据继续滞留 */
  clearEditHistory() {
    this.history.length = 0;
    this.historyStage = 0;
  }

  /** 释放定时器与历史引用（组件卸载时调用） */
  dispose() {
    if (this.loadingTimer !== undefined) {
      clearTimeout(this.loadingTimer);
      this.loadingTimer = undefined;
    }
    this.clearEditHistory();
    this.clipboard = [];
  }

  /** 刷新整表：触发视图更新、结束加载态并递增修订号 */
  refreshAll() {
    this.bump();
    this.completeLoading();
  }

  /** 清空全表数据（并复位选中计数 / 未保存标记 / 编辑历史），随后刷新 */
  empty() {
    this.rows.value = [];
    this.selectedRowCount.value = 0;
    this.unsaved.value = false;
    this.clearEditHistory();
    this.refreshAll();
  }

  /** 一次性设置全表数据（重置选中 / 未保存标记与编辑历史） */
  setAllData(data: TableDataList<T>) {
    this.selectedRowCount.value = 0;
    this.unsaved.value = false;
    this.clearEditHistory();
    this.rows.value = data.map((e) => ({ content: e }));
    this.refreshAll();
  }

  /** 取全表数据（解包回 `T[]`） */
  getAllData() {
    return this.rows.value.map((data) => data.content);
  }

  /** 取指定行的原始数据 */
  getData(index: number) {
    return this.rows.value[index].content;
  }

  /** 取指定行的整行包装 */
  getRowData(index: number) {
    return this.rows.value[index];
  }

  /** 取指定行指定字段的展示值（不含未保存编辑） */
  getValue(index: number, key: keyof T) {
    return this.getData(index)[key];
  }

  /** 取全部行包装（直接返回当前数组） */
  getAllRowData() {
    return this.rows.value;
  }

  /** 追加一行数据到表尾（不自动刷新，调用方按需 `refreshAll`） */
  appendData(data: T) {
    this.rows.value.push({ content: data });
  }

  /** 批量追加多行数据到表尾 */
  appendDataList(dataList: TableDataList<T>) {
    dataList.forEach((data) => this.appendData(data));
  }

  /** 直接设置某单元格字段值（用于外部程序化赋值，会刷新） */
  setValue(index: number, key: keyof T, value: T[keyof T]) {
    if (value === undefined) {
      this.deleteValue(index, key);
      return;
    }
    this.rows.value[index].content[key] = value;
    this.refreshAll();
  }

  /** 删除某单元格字段值 */
  deleteValue(index: number, key: keyof T) {
    delete this.rows.value[index].content[key];
    this.refreshAll();
  }

  /** 删除一行 */
  deleteData(index: number) {
    this.rows.value.splice(index, 1);
    this.refreshAll();
  }

  /** 按字段值全文查找：返回第一个匹配行索引，未找到返回 -1 */
  searchData(key: keyof T | null, value: unknown) {
    if (key) {
      for (const i in this.rows.value) {
        if (this.rows.value[i].content[key] == value) {
          return Number(i);
        }
      }
    }
    return -1;
  }

  /** 取某单元格生效中的展示值（未保存编辑优先） */
  getEditorData(index: number, key: keyof T) {
    const rowData = this.getRowData(index);
    return rowData.edited?.[key] ?? rowData.content[key];
  }

  /** 取某行生效中的完整数据（深拷贝 content 后用 edited 覆盖） */
  getEditorRowData(index: number) {
    const rowData = this.getRowData(index);
    const content = Utils.simpleDeepCopy(rowData.content);
    Object.keys(rowData.edited || {}).forEach((key) => {
      (content as Record<string, unknown>)[key] = rowData.edited![key];
    });
    return content;
  }

  /** 收集所有选中行的行索引（升序） */
  getSelection() {
    const selection: TableRowSelection = [];
    this.rows.value.forEach((data, index) => {
      if (data.selected) selection.push(index);
    });
    return selection;
  }

  /** 把选中（或传入选择集）的各行 content 深拷贝进剪贴板 */
  copyRow(selection = this.getSelection()) {
    this.clipboard = new Array(selection.length);
    selection.forEach((row, index) => {
      this.clipboard[index] = Utils.simpleDeepCopy(this.rows.value[row].content);
    });
  }

  /** 剪贴板是否为空 */
  isClipboardEmpty() {
    return !this.clipboard.length;
  }

  /** 把剪贴板内容粘贴到指定行之前，返回 `新行索引 → 行数据` 映射 */
  pasteRow(index: number) {
    this.insertMultipleRowWithArray(index, this.clipboard);
    const dataMap: TableDataMap<T> = {};
    const length = this.clipboard.length;
    for (let i = 0; i < length; i++) {
      dataMap[i + index] = this.clipboard[i];
    }
    return dataMap;
  }

  /** 删除一行，返回 `{ 行索引: 被删数据 }` 供撤销 */
  deleteRow(index: number): TableDataMap<T> {
    if (this.rows.value[index].selected) this.selectedRowCount.value--;
    const deletedData = Utils.simpleDeepCopy(this.rows.value[index].content);
    this.rows.value.splice(index, 1);
    this.refreshAll();
    this.unsaved.value = true;
    return { [index]: deletedData };
  }

  /** 批量删除多行，返回 `行索引 → 行数据` 映射供撤销 */
  deleteMultipleRow(selection: TableRowSelection) {
    const deletedData: TableDataMap<T> = {};
    const tempData: (TableRowData<T> | null)[] = [...this.rows.value];
    selection.forEach((i) => {
      if (this.rows.value[i].selected) this.selectedRowCount.value--;
      deletedData[i] = Utils.simpleDeepCopy(this.rows.value[i].content);
      tempData[i] = null;
    });
    this.rows.value = tempData.filter((row) => row !== null);
    this.refreshAll();
    this.unsaved.value = true;
    return deletedData;
  }

  /** 编辑单元格：写入行 `edited`（不落 content，待 `saveAll` 才提交） */
  editData(index: number, key: keyof T, newValue: unknown) {
    const data = this.rows.value[index] || ("" as unknown as TableRowData<T>);
    const original = data.content[key] || "";
    if (original != newValue) {
      if (!data.edited) data.edited = {};
      (data.edited as Partial<Record<keyof T, unknown>>)[key] = newValue;
      triggerRef(this.rows);
      this.revision.value++;
      this.unsaved.value = true;
    } else if (data.edited && data.edited[key]) {
      delete data.edited[key];
      triggerRef(this.rows);
      this.revision.value++;
    }
    this.editRevision.value++;
  }

  /** 把「行索引 → 行数据」映射转为升序行索引数组 */
  dataMapToSelection(dataMap: TableDataMap<T>) {
    return Object.keys(dataMap).map(Number).sort();
  }

  /** 按映射插入单行（取映射里第一项） */
  insertRowWithDataMap(dataMap: TableDataMap<T>) {
    const key = Number(Object.keys(dataMap)[0]);
    this.insertRow(key, dataMap[key]);
  }

  /** 生成一行默认数据（非 optional 字段的默认值） */
  createDefaultRowData() {
    const result: Partial<T> = {};
    (Object.keys(this.editConfigs.value!) as (keyof EditConfigs<T>)[]).forEach((key) => {
      const editConfig = this.editConfigs.value![key];
      if (!editConfig.optional) (result[key] as unknown) = editConfig.value;
    });
    return result as T;
  }

  /** 在指定位置插入一行；越界忽略 */
  insertRow(index: number, newData?: T) {
    if (!newData) newData = this.createDefaultRowData();
    if (index < 0 || index > this.rows.value.length) return;
    this.rows.value.splice(index, 0, {
      content: Utils.simpleDeepCopy(newData),
    });
    this.refreshAll();
    this.unsaved.value = true;
  }

  /** 在指定位置批量插入一组行（用于粘贴） */
  insertMultipleRowWithArray(index: number, dataList: TableDataList<T>) {
    const l = this.rows.value.slice(0, index);
    const r = this.rows.value.slice(index);
    this.rows.value = l
      .concat(
        Utils.simpleDeepCopy(
          dataList.map((e) => ({
            content: Utils.simpleDeepCopy(e),
          })),
        ),
      )
      .concat(r);
    this.refreshAll();
    this.unsaved.value = true;
  }

  /** 按映射批量插回多行（撤销批量删除的逆操作） */
  insertMultipleRowWithDataMap(dataMap: TableDataMap<T>) {
    let i = 0,
      j = 0;
    const total = this.rows.value.length + Object.keys(dataMap).length;
    const newData: TableRowData<T>[] = [];
    const deletedRowIndex = this.dataMapToSelection(dataMap);
    for (let k = 0; k < total; k++) {
      if (deletedRowIndex[j] == k) {
        newData.push({ content: Utils.simpleDeepCopy(dataMap[k]) });
        j++;
      } else newData.push(this.rows.value[i++]);
    }
    this.rows.value = newData;
    this.refreshAll();
    this.unsaved.value = true;
  }

  /** 保存全部未存编辑：把 edited 合并回 content 并清空 edited */
  saveAll() {
    this.rows.value.forEach((data) => {
      if (!data.edited) return;
      (Object.keys(data.edited) as (keyof T)[]).forEach((key) => {
        if (data.edited && data.edited[key]) {
          data.content[key] = data.edited[key];
        }
      });
      delete data.edited;
    });
    this.refreshAll();
    this.unsaved.value = false;
  }

  /** 重新标记为有未保存改动 */
  markUnsaved() {
    this.unsaved.value = true;
  }

  /** 执行一条编辑命令并压入历史栈；只读模式直接忽略 */
  execute(command: Command<T>) {
    if (!this.editable.value) return;
    command.execute();
    this.history.length = this.historyStage;
    this.historyStage = this.history.push(command);
  }

  /** 撤销上一条命令 */
  undo() {
    if (this.historyStage > 0) {
      this.history[--this.historyStage].undo();
    }
  }

  /** 重做刚被撤销的命令 */
  redo() {
    if (this.historyStage < this.history.length) {
      this.history[this.historyStage++].redo();
    }
  }

  /** 设置单行选中态并维护选中计数 */
  selectRow(index: number, state: boolean) {
    const data = this.rows.value[index];
    data.selected = !!state;
    if (state) {
      data.selected = true;
      this.selectedRowCount.value++;
    } else {
      data.selected = false;
      this.selectedRowCount.value--;
    }
    triggerRef(this.rows);
  }

  /** 整段选中/取消选中 [l, r] 闭区间 */
  selectRange(l: number, r: number, state: boolean) {
    for (let i = l; i <= r; i++) {
      this.selectRow(i, state);
    }
  }

  /** 全选/取消全选 */
  selectAll(state: boolean) {
    this.selectRange(0, this.rows.value.length - 1, state);
  }

  /** 翻转某行选中态，并记为 Shift 连续多选起点 */
  switchSelectState(index: number) {
    if (isNaN(index)) return;
    const target = this.rows.value[index];
    if (!target) return;
    this.prevHoverIndex.value = index;
    this.selectRow(index, !target.selected);
  }

  /** 行悬停时处理 Shift 连续多选 */
  rowOnPointerenter(index: number) {
    if (!this.isShiftKeyPressed.value) return;
    if (this.prevHoverIndex.value != undefined) {
      if (index === this.prevHoverIndex.value) return;
      const dir = index > this.prevHoverIndex.value ? 1 : -1;
      for (let i = this.prevHoverIndex.value + dir; i != index; i += dir) {
        this.switchSelectState(i);
      }
    }
    this.switchSelectState(index);
  }

  /** 显示加载遮罩并把进度条归零（进度条由视图侧监听 isLoading 处理） */
  showLoading() {
    if (this.isLoading.value) return;
    this.isLoading.value = true;
    this.showLoadingOverlay.value = true;
    this.classLoadingOverlayFaded.value = false;
  }

  /** 持有加载态（引用计数），必须与 `releaseLoading` 配对 */
  holdLoading() {
    this.loadingHolds++;
    this.showLoading();
  }

  /** 释放一次加载态持有；计数归零时才真正结束加载 */
  releaseLoading() {
    if (this.loadingHolds > 0) this.loadingHolds--;
    if (this.loadingHolds === 0) this.completeLoading();
  }

  /** 结束加载：标记淡出，800ms 后若未再次加载则隐藏遮罩 */
  completeLoading() {
    if (this.loadingHolds > 0) return;
    if (!this.isLoading.value) return;
    this.isLoading.value = false;
    this.classLoadingOverlayFaded.value = true;
    if (this.loadingTimer !== undefined) clearTimeout(this.loadingTimer);
    this.loadingTimer = window.setTimeout(() => {
      this.loadingTimer = undefined;
      if (!this.isLoading.value) this.showLoadingOverlay.value = false;
    }, 800);
  }
}
