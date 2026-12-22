<!-- eslint-disable vue/no-v-html -- 表格 v-html 为历史遗留，难以避免，但是未来可能会改进 -->
<template>
  <div
    v-show="showTable"
    ref="root"
    class="mcmodder-table-container"
    v-bind="attr"
    @click="gotoHandler"
  >
    <div
      v-show="showLoadingOverlay"
      class="mcmodder-table-loading-overlay"
      :class="{ faded: classLoadingOverlayFaded }"
    >
      <div class="mcmodder-table-loading-container">
        <div class="mcmodder-loading" />
        <ProgressBar ref="progressBar" />
      </div>
    </div>
    <table class="table mcmodder-table">
      <thead>
        <th v-for="(option, index) in columnOptions" :key="index" v-html="option.name" />
      </thead>
      <tbody ref="tbody">
        <tr class="mcmodder-table-margin-top" :style="{ height: startSpacerSize + 'px' }" />
        <tr v-show="!currentData.length" class="mcmodder-table-empty" />
        <!--
          行 key 用「数据行索引」而不是池视图 id：池视图会被回收复用，大跨度滚动时虚拟滚动
          甚至会整批重排索引↔视图的对应关系。若按视图 id 作 key，同一 DOM 行会在原地被换成
          另一行的内容，每个单元格都要重写 innerHTML（含图片 data URI），一帧几百次就会卡死。
          按索引作 key 后，同一个 DOM 行永远只表示同一行数据，滚动时只有进出视口的那一两行会变。
        -->
        <tr
          v-for="view in visiblePool"
          :key="view.nr.index"
          :data-index="view.nr.index"
          :class="{
            'mcmodder-table-pointerover-tr': view.nr.index === hoveringIndex,
            'mcmodder-table-unsaved-tr': view.item.edited && Object.keys(view.item.edited).length,
            'mcmodder-table-row-even': view.nr.index % 2 === 0,
            'mcmodder-table-row-odd': view.nr.index % 2 === 1,
            selected: view.item.selected,
          }"
          @pointerenter="rowOnPointerenter(view.nr.index)"
        >
          <td
            v-for="key in Object.keys(columnOptions)"
            :key="key"
            :data-key="key"
            :class="{
              'mcmodder-table-pointerover-td': key === hoveringKey,
              'mcmodder-table-unsaved-td': view.item.edited?.[key],
            }"
            @pointerenter="unitOnPointerenter(view.nr.index, key)"
            @pointerleave="unitOnPointerleave(view.nr.index, key)"
            @dblclick="onDblclick(view.nr.index, key)"
          >
            <div
              v-if="editingIndex !== view.nr.index || editingKey !== key"
              v-html="renderUnit(view.item, key)"
            />
            <div
              v-else
              ref="inputContainer"
              class="mcmodder-table-input"
              @keydown="onInputKeydown"
              @focusout="onInputFocusout"
            >
              <NumberInput
                v-if="inputNodeData?.type === 'number'"
                ref="input"
                :title="inputNodeData.title"
                :value="inputNodeData.value as number"
                :range="inputNodeData.range"
                ,
                :on-successful-change="inputNodeData.onSuccessfulChange"
              />
              <TextInput
                v-if="inputNodeData?.type === 'text'"
                ref="input"
                :title="inputNodeData.title"
                :value="inputNodeData.value as string"
                :on-successful-change="inputNodeData.onSuccessfulChange"
              />
            </div>
          </td>
        </tr>
        <tr class="mcmodder-table-margin-bottom" :style="{ height: endSpacerSize + 'px' }" />
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts" generic="T extends TableAcceptable">
/**
 * 通用可编辑表格组件：由旧版「Table / EditableTable 两个类」迁移而来。
 *
 * # 总体运行机制
 *
 * - **数据层**：外部通过 `setAllData` / `appendData` 输入 `T[]`，组件逐行包成 `TableRowData<T>`
 *   存入 `currentData`（`shallowRef`）：`content` 是原始数据、`selected` 是选中标记、`edited`
 *   是尚未保存的单元格改动。
 *
 * - **展示层**：`columnOptions` 的键即展示列，表头取 `name`，单元格由 `renderUnit` + 该列的
 *   `displayRule` 渲染成 HTML。**展示列与数据字段并不一定一一对应**：一个展示列可以是对多个
 *   字段综合加工后的结果（如 `DISPLAYRULE_LINK_CENTER_WITH_NAME` 以 `"id,名称"` 一列同时展示
 *   两个字段），这种「纯展示列」只有展示语义、无法反解回某个字段，因此**一定不能双击编辑**。
 *
 * - **渲染层**：表格体用 `vue-virtual-scroller` 的 headless `WindowScroller` 做虚拟滚动，只渲染
 *   可视行；上下各留一个 spacer 行补足未渲染部分的高度（见下方「虚拟滚动」小节）。
 *
 * - **编辑层**：`editConfigs` 声明哪些列可编辑及控件形态。双击可编辑单元格时按 `TableInputOption`
 *   装配 NUMBER/TEXT 输入控件，提交后经 `EditCommand`（或 `EditRowCommand`）写入 `edited`；
 *   `saveAll` 才把 `edited` 合并回 `content`。所有改动走「命令 / 撤销」模式（`Command` 子类），
 *   由 `execute`/`undo`/`redo` 在历史栈上回放。
 *
 * - **命令上下文**：组件把一组操作暴露为 `ctx: TableContext<T>` 交给各 `Command`，命令只经 `ctx`
 *   操作表格、不触碰组件内部状态，从而保证可撤销、可重做。
 */
import {
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  type ShallowRef,
  shallowRef,
  triggerRef,
  useTemplateRef,
  watch,
} from "vue";
import { useWindowScroller } from "vue-virtual-scroller/composables/useWindowScroller";
import { TableUtils } from "../../../table/Table.ts";
import { Utils } from "../../../Utils.ts";
import { ContextMenuPopoverController } from "../../../widget/popover/ContextMenuPopoverController.ts";
import { McmodderEditableTable } from "../../../table/EditableTable.ts";
import { Command } from "../../../table/command/Command.ts";
import { EditCommand } from "../../../table/command/EditCommand.ts";
import NumberInput from "../input/NumberInput.vue";
import TextInput from "../input/TextInput.vue";
import { InsertRowCommand } from "../../../table/command/InsertRowCommand.ts";
import { PasteCommand } from "../../../table/command/PasteCommand.ts";
import { DeleteRowCommand } from "../../../table/command/DeleteRowCommand.ts";
import { DeleteMultipleRowCommand } from "../../../table/command/DeleteMultipleRowCommand.ts";
import ProgressBar from "../ProgressBar.vue";
import type { TableProps } from "../../../types/props";

const props = defineProps<TableProps<T>>();

// === 基础状态 === //
/** 数据主体：`TableRowData<T>[]`，用 `shallowRef` 包裹。每行 `content` 为原数据、`selected` 为选中标记、`edited` 为尚未保存的单元格改动 */
const currentData = shallowRef<TableRowData<T>[]>([]);
/** 是否处于加载中：控制加载遮罩的显示与淡入淡出（由 `showLoading`/`completeLoading` 驱动） */
const isLoading = ref(true);
/** 是否显示表格主表（`show`/`hide`/`switchDisplayState` 切换） */
const showTable = ref(true);
/** 加载遮罩是否可见（加载结束后淡出再隐藏） */
const showLoadingOverlay = ref(true);
/** 加载遮罩是否已进入淡出态（`completeLoading` 置 true，用于过渡动画） */
const classLoadingOverlayFaded = ref(false);
/** 加载态的持有计数：>0 时 `completeLoading` 不会真的收起遮罩（见 `holdLoading`） */
let loadingHolds = 0;

/** 组件根节点（`mcmodder-table-container`） */
const root = useTemplateRef<HTMLDivElement>("root");
/** 加载进度条子组件实例 */
const loadingProgress = useTemplateRef("progressBar");
/** 编辑态输入控件容器（双击单元格后在此渲染输入框） */
const inputContainer = useTemplateRef("inputContainer");

// === 虚拟滚动 === //

/** 表格体 `<tbody>`：作为虚拟滚动的内容容器（页面滚动模式），只渲染可视行 */
const tbody = useTemplateRef<HTMLTableSectionElement>("tbody");
/** 行高（px）：先按默认值估算、渲染后实测校正；表格内容不换行，所有行共用一个高度 */
const rowHeight = ref(TableUtils.ROW_HEIGHT_DEFAULT);
/**
 * 行高是否需要重新实测：只有数据/列配置变化或表格重新显示时才需要。
 * 滚动过程中每帧都量一次 `getBoundingClientRect()` 会强制同步布局，没必要。
 */
let rowHeightDirty = true;
/** 行数据没有稳定主键，用索引即可：flowMode 下视图始终按连续区间复用（须为稳定引用，避免反复全量重算） */
const getRowKey = (_item: TableRowData<T>, index: number) => index;

/**
 * 虚拟滚动核心（`vue-virtual-scroller` 的 headless `WindowScroller`）：
 * 以页面滚动为视口，`flowMode` 让渲染出的 `<tr>` 仍按普通表格行参与布局，
 * 未渲染的行由上下两个 spacer 行（`startSpacerSize` / `endSpacerSize`）占位。
 * 数据变化、实测行高变化都会触发重算；容器尺寸变化另行用 ResizeObserver 通知。
 */
const {
  visiblePool,
  startSpacerSize,
  endSpacerSize,
  getItemOffset,
  updateVisibleItems,
  handleResize,
} = useWindowScroller(() => ({
  items: currentData.value,
  keyField: getRowKey,
  el: tbody.value ?? undefined,
  // 表格始终随页面滚动（旧实现也只监听 window）；不能让自动探测选中 overflow:auto 但并未滚动的祖先
  scrollParent: window,
  itemSize: rowHeight.value,
  minItemSize: null,
  typeField: "type",
  buffer: rowHeight.value * 6,
  prerender: 0,
  emitUpdate: true,
  updateInterval: 0,
  flowMode: true,
  onUpdate: () => {
    syncRowHeight();
    scheduleTooltipUpdate();
  },
}));

/** 容器尺寸变化监听（显示/隐藏、数据增减、折叠展开等）→ 通知虚拟滚动重算可视区 */
let resizeObserver: ResizeObserver | undefined;

// === EDITABLE TABLE === //

/** 右键菜单条目（按注册顺序；右键时由控制器动态读取） */
const contextMenuItems: ContextMenuItemOption[] = [];

/**
 * 注册一个右键菜单项（仅追加，不立即显示，显示与否由每次右键时的 `displayRule` 决定）。
 *
 * 供本组件与宿主（如 `ItemJsonFrame`）在初始化阶段追加条目。
 *
 * @param option 菜单项：`key` 标识、`text` 为 HTML 文案、`shortcut` 为可选快捷键，
 *               `displayRule` 决定是否显示，`callback` 为点击回调（收到原右键事件）。
 * @returns `{ addContextMenuItem }`，支持链式注册多个条目。
 */
function addContextMenuItem(option: ContextMenuItemOption) {
  contextMenuItems.push(option);
  return { addContextMenuItem };
}

/** 是否处于可编辑模式：由 `editConfigsInitializer` 是否有值决定（未传 `editConfigs` 时整表只读） */
const editable = ref(false);
/** `editConfigs` props 的副本；被 watch 监听以触发编辑配置归一化 */
const editConfigsInitializer: ShallowRef<EditOptionsInitializer<T> | undefined> = shallowRef(
  props.editConfigs,
);
/** 归一化后的编辑配置（键 = 数据字段）：缺失/空值视为只读，其余按 `InputType` 装配控件与默认值 */
const editConfigs = shallowRef<EditConfigs<T>>();
/** 是否存在尚未 `saveAll` 的整行级改动（增/删/粘贴行等） */
const unsaved = ref(false);
/** 当前选中的行数（由 `selectRow` 维护，供右键菜单判断「删除/复制所有选中行」） */
const selectedRowCount = ref(0);
/** Shift 键是否按下（用于 Shift+悬停 连续多选） */
const isShiftKeyPressed = ref(false);
/** 当前悬停的行索引（悬停高亮 + 右键菜单定位） */
const hoveringIndex = ref<number | null>(null);
/** 当前悬停的列（字段名，用于单元格高亮） */
const hoveringKey = ref<keyof T | null>(null);
/** 上一次切换选中态的行索引（Shift+悬停补间选择的起点） */
const prevHoverIndex = ref<number>();
/** 正在编辑单元格的行索引（模板据此渲染输入控件，null 表示非编辑态） */
const editingIndex = ref<number | null>(null);
/** 正在编辑单元格的字段名（模板据此渲染输入控件，null 表示非编辑态） */
const editingKey = ref<keyof T | null>(null);
/** 编辑历史栈（Command 序列）；`historyStage` 指向即将被重做的位置，撤销/重做只移动该指针 */
const history: Command<T>[] = [];
let historyStage = 0;
/** 剪贴板：复制行时暂存的深拷贝数据（粘贴时整体插入） */
let clipboard: TableDataList<T> = [];

// ====================== //

// 列配置初始化：把 props.columnOptions 里每列初始化器归一化为 `ColumnOption`（表头名 + 可选展示规则）。
// 注意：这里的键是「展示列」名，通常与数据字段同名，但也可以在 displayRule 里综合多个字段展示。
const columnOptionsConstructor: Partial<ColumnOptions<T>> = {};
Object.entries(props.columnOptions).forEach(([key, value]) => {
  columnOptionsConstructor[key] = TableUtils.parseColumnOptionsInitializer(value);
});
const columnOptions = columnOptionsConstructor as ColumnOptions<T>;

/**
 * 文档级 keydown → 撤销/重做/保存/全选/复制等快捷键分发，以及 Shift 按下进入连续多选模式。
 * 用命名引用而非匿名函数，卸载时才能 `off` 掉，否则整个组件作用域（含全表数据）会被
 * `document.body` 的事件链表一直持有。
 */
function onBodyKeydown(e: JQueryKeyEventObject) {
  // 撤销 Ctrl+Z
  if (Utils.isKeyMatch(McmodderEditableTable.undoKey, e) && !e.shiftKey) {
    e.preventDefault();
    undo();
  }

  // 重做 Ctrl+Y (Ctrl+Shift+Z)
  else if (
    Utils.isKeyMatch(McmodderEditableTable.redoKey, e) ||
    Utils.isKeyMatch(McmodderEditableTable.redoKey2, e)
  ) {
    e.preventDefault();
    redo();
  }

  // 保存 Ctrl+S
  else if (Utils.isKeyMatch(McmodderEditableTable.saveKey, e)) {
    e.preventDefault();
    saveAll();
  }

  // 全选 Ctrl+A
  else if (Utils.isKeyMatch(McmodderEditableTable.selectAllKey, e)) {
    e.preventDefault();
    selectAll(!e.shiftKey);
  }

  // 复制 Ctrl+C
  else if (Utils.isKeyMatch(McmodderEditableTable.copyKey, e)) {
    e.preventDefault();
    copyRow(getSelection());
  }

  // 选中行
  else if (e.key === "Shift") {
    if (editable.value) {
      isShiftKeyPressed.value = true;
      if (hoveringIndex.value !== null) {
        switchSelectState(hoveringIndex.value);
      }
    }
  }
}

/** 文档级 keyup → Shift 抬起清除多选标记（同 `onBodyKeydown`，需在卸载时解绑） */
function onBodyKeyup(e: JQueryKeyEventObject) {
  if (e.key === "Shift") isShiftKeyPressed.value = false;
}

/**
 * 绑定全局事件（挂载时调用一次）：
 * - 文档 keydown → 撤销/重做/保存/全选/复制等快捷键分发，以及 Shift 按下进入连续多选模式；
 * - 文档 keyup → Shift 抬起清除多选标记；
 * 滚动 / 缩放由虚拟滚动自身监听，无需在此处理。
 * 绑定结束后立即 `refreshAll()` 触发首屏渲染。
 */
function bindEvents() {
  refreshAll();

  $(document.body).on("keydown", onBodyKeydown).on("keyup", onBodyKeyup);
}

/**
 * 清空编辑历史。数据被整体替换（`setAllData`/`empty`）后，历史命令里深拷贝的旧行
 * （尤其是整份 Base64 图标）不应继续滞留，否则反复「删文件 → 读另一个大文件」会累积内存。
 */
function clearEditHistory() {
  history.length = 0;
  historyStage = 0;
}

/**
 * 表格容器上的点击委托：命中带 `mcmodder-table-goto` 类的「跳转链接」时，
 * 读出 `data-goto-key`/`data-goto-value`，用 `searchData` 定位行并滚动到该行；
 * 找不到时弹提示「没有找到该链接所指向的表格行...」。
 */
function gotoHandler(e: Event) {
  const target = e.composedPath()[0] as HTMLElement;
  if (target.classList.contains("mcmodder-table-goto")) {
    const key = target.dataset.gotoKey as keyof T;
    const value = target.dataset.gotoValue;
    const index = searchData(key, value);
    if (index === -1) Utils.commonMsg("没有找到该链接所指向的表格行...", false);
    else scrollTo(index);
  }
}

// === 虚拟滚动辅助 === //

/** 取表格体 `<tbody>` 的原生 DOM 节点 */
function getTbody() {
  return tbody.value;
}

/**
 * 实测当前渲染行的真实高度并同步给虚拟滚动：行高变化会自动触发重新布局。
 * 只在 `rowHeightDirty` 时测（数据变化 / 表格重新显示），避免滚动时每帧强制同步布局。
 * 表格被隐藏（`v-show`）或尚无渲染行时测不到高度，保留脏标记等下次再测。
 */
function syncRowHeight() {
  if (!rowHeightDirty) return;
  nextTick(() => {
    if (!rowHeightDirty) return;
    const row = tbody.value?.querySelector<HTMLElement>("tr[data-index]");
    const height = row?.getBoundingClientRect().height;
    if (!height) return;
    rowHeightDirty = false;
    if (Math.abs(height - rowHeight.value) > 0.5) {
      rowHeight.value = height;
    }
  });
}

/** 待执行的 tooltip 刷新定时器（滚动过程中合并成一次） */
let tooltipTimer: number | undefined;

/**
 * 延后刷新 tooltip：`Utils.updateAllTooltip` 会扫全文档的 `[data-toggle="tooltip"]`，
 * 虚拟滚动每滚过一行就会触发一次更新，不能每帧都跑；合并到停止滚动后再统一初始化。
 */
function scheduleTooltipUpdate() {
  if (tooltipTimer !== undefined) return;
  tooltipTimer = window.setTimeout(() => {
    tooltipTimer = undefined;
    Utils.updateAllTooltip();
  }, 150);
}

/**
 * 按字段值全文查找：返回第一个 `content[key] == value` 的行索引。
 * 主要供 `gotoHandler` 的链接跳转及父组件调用的 `searchData` 使用。
 *
 * @param key 目标字段名；为 null 时不查找。
 * @param value 目标值（宽松相等比较）。
 * @returns 匹配行索引；未找到返回 -1。
 */
function searchData(key: keyof T | null, value: unknown) {
  if (key) {
    for (const i in currentData.value) {
      if (currentData.value[i].content[key] == value) {
        return Number(i);
      }
    }
  }
  return -1;
}

/**
 * 把窗口平滑滚动到指定行：以该行在文档中的位置减去半屏高度定位（行大致居中）。
 * `getItemOffset` 由虚拟滚动按已测行高给出，尚未渲染的行同样可用。
 */
function scrollTo(index: number) {
  const tbodyElement = tbody.value;
  if (!tbodyElement) return;
  const top = Utils.getAbsolutePos(tbodyElement).y + getItemOffset(index) - window.innerHeight / 2;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

/**
 * 一次性设置全表数据：清空表格后用外部传入的 `T[]` 重建 `currentData`。
 * 这是外部载入数据的主入口之一（每行数据先包成 `{ content: e }` 行包装）。
 */
function setAllData(data: TableDataList<T>) {
  empty();
  currentData.value = data.map((e) => ({ content: e }));
}

// 挂载初始化：隐藏初始进度动画 → 绑定全局事件 → 刷新渲染 → 装配右键菜单 → 监听容器尺寸
onMounted(() => {
  loadingProgress.value?.hide();
  bindEvents(); // 内部末尾也会 refreshAll，与下一条 refreshAll 各触发一次（保持原行为）
  refreshAll();
  initContextMenu();

  resizeObserver = new ResizeObserver(() => handleResize());
  if (root.value) resizeObserver.observe(root.value);
});

onBeforeUnmount(() => {
  // 必须解开 document.body 上的快捷键监听：jQuery 事件表会一直持有回调闭包
  //（进而持有整个组件作用域与 `currentData` 中的全表数据）
  $(document.body).off("keydown", onBodyKeydown).off("keyup", onBodyKeyup);
  resizeObserver?.disconnect();
  if (tooltipTimer !== undefined) clearTimeout(tooltipTimer);
  clearEditHistory();
  clipboard = [];
});

/** 取全表数据：把每行包装解包回 `content`，返回 `T[]`（父组件读取/导出用） */
function getAllData() {
  return currentData.value.map((data) => data.content);
}

/** 取指定行的原始数据 `T`；越界会 undefined（调用方需保证 index 合法） */
function getData(index: number) {
  return currentData.value[index].content;
}

/** 取指定行的整行包装 `TableRowData<T>`（含 selected/edited 标记，命令上下文内部使用） */
function getRowData(index: number) {
  return currentData.value[index];
}

/** 取指定行指定字段的展示值（从 `content` 直接读，不含未保存编辑） */
function getValue(index: number, key: keyof T) {
  return getData(index)[key];
}

/** 取全部行包装（含 selected/edited 标记），直接返回 `currentData` 本身 */
function getAllRowData() {
  return currentData.value;
}

/** 追加一行数据到表尾 */
function appendData(data: T) {
  currentData.value.push({
    content: data,
  });
}

/** 批量追加多行数据到表尾 */
function appendDataList(dataList: TableDataList<T>) {
  dataList.forEach((data) => {
    appendData(data);
  });
}

/**
 * 直接设置某单元格字段值（忽略撤销历史，用于外部程序化赋值）。
 * 值为 undefined 时转为删除该字段。
 */
function setValue(index: number, key: keyof T, value: T[keyof T]) {
  if (value === undefined) {
    deleteValue(index, key);
    return;
  }
  currentData.value[index].content[key] = value;
  refreshAll();
}

/** 删除某单元格字段值 */
function deleteValue(index: number, key: keyof T) {
  delete currentData.value[index].content[key];
  refreshAll();
}

/** 删除一行 */
function deleteData(index: number) {
  currentData.value.splice(index, 1);
  refreshAll();
}

/** 判断某行当前是否在虚拟滚动的渲染区间内（只有渲染中的行才有对应 DOM） */
function isIndexRendering(index: number) {
  return visiblePool.value.some((view) => view.nr.index === index);
}

/**
 * 从事件目标/元素反查其所属行的行索引：优先取元素自身 `data-index`，
 * 否则向上查找最近的 `[data-index]` 祖先。右键菜单据此定位当前操作行。
 */
function getElementIndex(target?: EventTarget | Element | JQuery | null) {
  if (!target) return -1;
  target = $(target);
  if (target.data("index") !== undefined) return Number(target.data("index"));
  return Number(target.parents("[data-index]").data("index"));
}

/** 取指定行的 DOM 元素（仅在该行处于渲染区间时可用，否则返回空 jQuery 集） */
function getRowElement(index: number) {
  const tbodyElement = getTbody();
  if (tbodyElement && isIndexRendering(index)) return $(tbodyElement).find(`[data-index=${index}]`);
  return $();
}

/** 取指定行指定列的单元格 DOM 元素 */
function getUnitElement(index: number, key: string) {
  return getRowElement(index).find(`[data-key=${key}]`);
}

/**
 * 渲染单个单元格的展示 HTML：优先取未保存编辑值（`edited`），否则取 `content` 原值；
 * 有展示规则时用 `displayRule(rawContent, 整行)` 加工（展示列可综合多个字段），否则原样输出；
 * 内容为空时显示灰色「∅」占位。返回值直接 `v-html` 注入。
 */
function renderUnit(data: TableRowData<T>, key: string) {
  const rawContent = data.edited?.[key] ?? data.content[key];
  const displayRule = columnOptions[key].displayRule;
  let content;
  if (
    (!displayRule || displayRule.length < 2) &&
    (rawContent === undefined || rawContent === null)
  ) {
    content = null;
  } else {
    content = displayRule?.(rawContent, data.content) ?? rawContent;
  }
  if (content === undefined || content === null) {
    return '<span class="text-muted">∅</span>';
  }
  return content;
}

/** 刷新整表：手动 `triggerRef(currentData)` 触发视图更新、结束加载态、重算可视区并发 `refresh` 事件 */
function refreshAll() {
  triggerRef(currentData);
  completeLoading();
  emit("refresh");
  // 数据/列配置变了，行高需要重新实测一次
  rowHeightDirty = true;
  nextTick(() => {
    updateVisibleItems(false);
    syncRowHeight();
  });
}

/** 清空全表数据（并复位选中计数 / 未保存标记 / 编辑历史），随后刷新 */
function empty() {
  currentData.value = [];
  selectedRowCount.value = 0;
  unsaved.value = false;
  // 旧数据被整体丢弃后，历史命令里深拷贝的旧行不应再让它们滞留
  clearEditHistory();
  refreshAll();
}

/** 显示加载遮罩并把进度条归零（`isLoading` 防止重复触发） */
function showLoading() {
  if (isLoading.value) return;
  isLoading.value = true;
  showLoadingOverlay.value = true;
  classLoadingOverlayFaded.value = false;
  loadingProgress.value!.hide();
  loadingProgress.value!.setProgress(0);
}

/**
 * 持有加载态（引用计数）：每个 `holdLoading` 必须配对一次 `releaseLoading`。
 *
 * 用于「一段耗时操作内部还会触发 `refreshAll` / `empty`」的场景 —— 这些内部动作会调用
 * {@link completeLoading}，计数未归零时不会真的收起遮罩，避免外层操作还在进行、遮罩先消失。
 */
function holdLoading() {
  loadingHolds++;
  showLoading();
}

/** 释放一次加载态持有；计数归零时才真正结束加载 */
function releaseLoading() {
  if (loadingHolds > 0) loadingHolds--;
  if (loadingHolds === 0) completeLoading();
}

/** 结束加载：进度条拉满、标记淡出，800ms 后（若期间未再次加载）隐藏遮罩 */
function completeLoading() {
  // 仍有人持有加载态（如保存过程包住了表格内部的刷新）时不要提前收起遮罩
  if (loadingHolds > 0) return;
  if (!isLoading.value) return;
  loadingProgress.value!.setProgressToMax();
  isLoading.value = false;
  classLoadingOverlayFaded.value = true;
  setTimeout(() => {
    if (!isLoading.value) showLoadingOverlay.value = false;
  }, 800);
}

/** 显示表格主表（重新显示时 tbody 才有尺寸，需让虚拟滚动重算一次） */
function show() {
  showTable.value = true;
  rowHeightDirty = true;
  nextTick(() => {
    updateVisibleItems(true);
    syncRowHeight();
  });
}

/** 隐藏表格主表 */
function hide() {
  showTable.value = false;
}

/** 切换表格主表显示/隐藏 */
function switchDisplayState() {
  if (!showTable.value) show();
  else hide();
}

// === EDITABLE TABLE === //

/**
 * 编辑配置的归一化 watch（immediate）：监听 `editConfigsInitializer`，把每字段的
 * `EditOptionInitializer` 解析为 `TableInputOption` 存入 `editConfigs`。
 * 未传 `editConfigs`（undefined）时整表 `editable = false`（只读模式）。
 */
watch(
  () => editConfigsInitializer.value,
  () => {
    // edit config init
    if (editConfigsInitializer.value === undefined) {
      editable.value = false;
      editConfigs.value = {} as EditConfigs<T>;
      return;
    }
    editable.value = true;
    const result: Partial<EditOptionsInitializer<T>> = {};
    Object.entries(editConfigsInitializer.value).forEach(([key, value]) => {
      result[key as keyof T] = McmodderEditableTable.parseEditConfigInitializer(value);
    });
    editConfigs.value = result as unknown as EditConfigs<T>; // doge
  },
  {
    immediate: true,
  },
);

/**
 * 执行一条编辑命令并压入历史栈：先截断「撤销后又执行新操作」产生的多余历史
 * （`history.length = historyStage`），再 push 并把 `historyStage` 指向栈顶。
 * 只读模式下直接忽略。
 */
function execute(command: Command<T>) {
  if (!editable.value) {
    return;
  }
  command.execute();
  history.length = historyStage;
  historyStage = history.push(command);
}

/** 撤销上一条命令：`historyStage` 后退一位并调用该命令的 `undo` */
function undo() {
  if (historyStage > 0) {
    history[--historyStage].undo();
  }
}

/** 重做刚被撤销的命令：`historyStage` 前进一位并调用该命令的 `redo` */
function redo() {
  if (historyStage < history.length) {
    history[historyStage++].redo();
  }
}

/** 取某单元格「生效中的展示值」：优先未保存编辑值（`edited`），否则取 `content` 原值 */
function getEditorData(index: number, key: keyof T) {
  const rowData = getRowData(index);
  return rowData.edited?.[key] ?? rowData.content[key];
}

/** 取某行「生效中的完整数据」：深拷贝 `content` 后用 `edited` 里的字段覆盖，返回合并结果 */
function getEditorRowData(index: number) {
  const rowData = getRowData(index);
  const content = Utils.simpleDeepCopy(rowData.content);
  Object.keys(rowData.edited || {}).forEach((key) => {
    (content as Record<string, unknown>)[key] = rowData.edited![key];
  });
  return content;
}

/** 收集所有 `selected` 行的行索引（升序），用于复制/删除选中行 */
function getSelection() {
  let selection: TableRowSelection = [];
  currentData.value.forEach((data, index) => {
    if (data.selected) selection.push(index);
  });
  return selection;
}

/** 把选中（或传入选择集）的各行 `content` 深拷贝进剪贴板，供后续粘贴 */
function copyRow(selection = getSelection()) {
  clipboard = new Array(selection.length);
  selection.forEach((row, index) => {
    clipboard[index] = Utils.simpleDeepCopy(currentData.value[row].content);
    // delete this.clipboard[index]._selected;
  });
}

/**
 * 把剪贴板内容粘贴到指定行之前：插入后构造「新行索引 → 行数据」映射返回，
 * 供 `PasteCommand` 记录以便撤销/重做。
 */
function pasteRow(index: number) {
  insertMultipleRowWithArray(index, clipboard);
  const dataMap: TableDataMap<T> = {};
  const length = clipboard.length;
  for (let i = 0; i < length; i++) {
    dataMap[i + index] = clipboard[i];
  }
  return dataMap;
}

/** 删除一行（若该行被选中则同步减少选中计数），返回 `{ 被删行索引: 行数据浅拷贝 }` 供撤销 */
function deleteRow(index: number): TableDataMap<T> {
  if (currentData.value[index].selected) selectedRowCount.value--;
  let deletedData = Utils.simpleDeepCopy(currentData.value[index].content);
  currentData.value.splice(index, 1);
  refreshAll();
  unsaved.value = true;
  return { [index]: deletedData };
}

/** 批量删除多行（O(n) 一趟完成，避免循环 deleteRow 的 O(n²)），返回 `行索引 → 行数据` 映射供撤销 */
function deleteMultipleRow(selection: TableRowSelection) {
  const deletedData: TableDataMap<T> = {};
  const tempData: (TableRowData<T> | null)[] = [...currentData.value];
  selection.forEach((i) => {
    if (currentData.value[i].selected) selectedRowCount.value--;
    deletedData[i] = Utils.simpleDeepCopy(currentData.value[i].content);
    tempData[i] = null;
  });
  currentData.value = tempData.filter((row) => row !== null);
  refreshAll();
  unsaved.value = true;
  return deletedData;
}

/**
 * 编辑单元格（`EditCommand` 的唯一写入面，自身直接可逆）：
 * 改动不为 undefined 且与原值不同时写入行 `edited`；改回原值时清除该字段的未保存标记。
 * 不落 `content`，待 `saveAll` 才真正提交。
 */
function editData(index: number, key: keyof T, newValue: unknown) {
  let data = currentData.value[index] || "";
  let original = data.content[key] || "";
  if (original != newValue) {
    if (!data.edited) data.edited = {};
    (data.edited as Partial<Record<keyof T, unknown>>)[key] = newValue;
    triggerRef(currentData);
    unsaved.value = true;
  } else {
    if (data.edited && data.edited[key]) {
      delete data.edited[key];
      triggerRef(currentData);
    }
  }
  emit("edit");
}

/** 把「行索引 → 行数据」映射转为升序的行索引数组（供批量删除/插入定位） */
function dataMapToSelection(dataMap: TableDataMap<T>) {
  return Object.keys(dataMap).map(Number).sort();
}

/** 按「行索引 → 行数据」映射插入单行（取映射里第一项的索引与数据） */
function insertRowWithDataMap(dataMap: TableDataMap<T>) {
  const key = Number(Object.keys(dataMap)[0]);
  insertRow(key, dataMap[key]);
}

/** 生成一行默认数据：把每个非可选（`optional` 为假）字段的默认值从 `editConfigs` 摘出来 */
function createDefaultRowData() {
  const result: Partial<T> = {};
  (Object.keys(editConfigs.value!) as (keyof EditConfigs<T>)[]).forEach((key) => {
    const editConfig = editConfigs.value![key];
    if (!editConfig.optional) (result[key] as unknown) = editConfigs.value![key].value;
  });
  return result as T;
}

/** 在指定位置插入一行（缺省时用 `createDefaultRowData` 生成默认行；越界则忽略） */
function insertRow(index: number, newData?: T) {
  if (!newData) newData = createDefaultRowData();
  if (index < 0 || index > currentData.value.length) return;
  currentData.value.splice(index, 0, {
    content: Utils.simpleDeepCopy(newData),
  });
  refreshAll();
  unsaved.value = true;
}

/** 在指定位置批量插入一组行（用于粘贴） */
function insertMultipleRowWithArray(index: number, dataList: TableDataList<T>) {
  const l = currentData.value.slice(0, index);
  const r = currentData.value.slice(index);
  currentData.value = l
    .concat(
      Utils.simpleDeepCopy(
        dataList.map((e) => ({
          content: Utils.simpleDeepCopy(e),
        })),
      ),
    )
    .concat(r);
  refreshAll();
  unsaved.value = true;
}

/**
 * 按「行索引 → 行数据」映射批量插回多行（撤销批量删除的逆操作）：
 * 遍历目标长度，命中映射里的索引时填入对应数据，否则依次取现有行。
 */
function insertMultipleRowWithDataMap(dataMap: TableDataMap<T>) {
  let i = 0,
    j = 0;
  let total = currentData.value.length + Object.keys(dataMap).length;
  const newData: TableRowData<T>[] = [];
  const deletedRowIndex = dataMapToSelection(dataMap);
  for (let k = 0; k < total; k++) {
    if (deletedRowIndex[j] == k) {
      newData.push({ content: Utils.simpleDeepCopy(dataMap[k]) });
      j++;
    } else newData.push(currentData.value[i++]);
  }
  currentData.value = newData;
  refreshAll();
  unsaved.value = true;
}

/** 保存全部未存编辑：把每行 `edited` 里改动过的字段写回 `content` 并清空 `edited`，复位 `unsaved` */
function saveAll() {
  currentData.value.forEach((data) => {
    if (!data.edited) return;
    (Object.keys(data.edited) as (keyof T)[]).forEach((key) => {
      if (data.edited && data.edited[key]) {
        data.content[key] = data.edited[key];
      }
    });
    delete data.edited;
  });
  // this.rearrangeRows();
  refreshAll();
  unsaved.value = false;
}

/** 重新标记为「有未保存改动」：落盘失败后用它恢复标记，让用户可以重试 */
function markUnsaved() {
  unsaved.value = true;
}

/**
 * 设置单行选中态（并维护 `selectedRowCount` 计数）。直接改 `content` 的浅层包装对象，
 * 随后 `triggerRef` 强制视图更新（因 `currentData` 是 shallowRef）。
 */
function selectRow(index: number, state: boolean) {
  const data = currentData.value[index];
  data.selected = !!state;
  if (state) {
    data.selected = true;
    selectedRowCount.value++;
  } else {
    data.selected = false;
    selectedRowCount.value--;
  }
  triggerRef(currentData);
  // if (isIndexRendering(index)) {
  //   const row = getRowElement(index);
  //   if (state) row.addClass("selected");
  //   else row.removeClass("selected");
  // }
}

/** 整段选中/取消选中 `[l, r]` 闭区间的行 */
function selectRange(l: number, r: number, state: boolean) {
  for (let i = l; i <= r; i++) {
    selectRow(i, state);
  }
}

/** 全选/取消全选（Ctrl+A 及右键菜单「复制/删除所有选中行」依赖它） */
function selectAll(state: boolean) {
  selectRange(0, currentData.value.length - 1, state);
}

/** 翻转某行的选中态，并把它记为 Shift 连续多选的起点（`prevHoverIndex`） */
function switchSelectState(index: number) {
  if (isNaN(index)) return;
  const target = currentData.value[index];
  if (!target) return;
  prevHoverIndex.value = index;
  const selected = !target.selected;
  selectRow(index, selected);
}

/**
 * 行悬停处理：仅 Shift 按下时生效，从上次选中行到本行之间「补间」翻转各行的选中态，
 * 实现 Shift+悬停 的连续多选。
 */
function rowOnPointerenter(index: number) {
  if (!isShiftKeyPressed.value) return;
  if (prevHoverIndex.value != undefined) {
    if (index === prevHoverIndex.value) return;
    let dir = index > prevHoverIndex.value ? 1 : -1;
    for (let i = prevHoverIndex.value + dir; i != index; i += dir) {
      // 补间
      switchSelectState(i);
    }
  }
  switchSelectState(index);
}

/** 单元格进入：记录当前悬停行/列（用于高亮 + 右键菜单定位） */
function unitOnPointerenter(index: number, key: keyof T) {
  hoveringIndex.value = index;
  hoveringKey.value = key;
}

/** 单元格离开：清除对应行列的悬停记录 */
function unitOnPointerleave(index: number, key: keyof T) {
  if (hoveringIndex.value === index) {
    hoveringIndex.value = null;
  }
  if (hoveringKey.value === key) {
    hoveringKey.value = null;
  }
}

/** 取当前编辑中单元格「生效中的值」（Escape 恢复输入框时用） */
function getEditedValue() {
  const data = currentData.value[editingIndex.value!];
  return data.edited?.[editingKey.value] ?? data.content[editingKey.value];
}

/**
 * 双击单元格进入编辑态：
 * 1. 该展示列不在 `editConfigs` 中、或标记只读 → 不可编辑，直接返回（**这正是「展示列与
 *    数据字段不一定对应」的体现——没有编辑配置 / 只读的展示列无法双击编辑**）；
 * 2. 记录编辑中的行列，取当前生效值（未保存编辑优先，缺失时回退该输入类型的默认值）；
 * 3. 装配输入控件（NUMBER/TEXT），键入成功后用 `EditCommand` 写入 `edited`；
 * 4. 下一帧聚焦输入框。
 */
function onDblclick(index: number, key: keyof T) {
  if (!editConfigs.value!.hasOwnProperty(key)) {
    return;
  }
  if (editConfigs.value![key as keyof EditConfigs<T>]?.readonly) {
    return;
  }
  editingIndex.value = index;
  editingKey.value = key;

  const inputData = currentData.value[index];
  const value = inputData.edited?.hasOwnProperty(key)
    ? inputData.edited[key]
    : inputData.content[key];
  if (!editConfigs.value!.hasOwnProperty(key)) {
    throw new Error("Unexpected data key.");
  }

  const typedKey = key as keyof EditConfigs<T>;
  const editConfig = editConfigs.value![typedKey] as TableInputOption;
  const nonNullValue = value ?? editConfig.value;
  computeInputNode(typedKey, nonNullValue, editConfig, (info) => {
    execute(new EditCommand(ctx, index, key, info.final as T[typeof key]));
    onInputFocusout();
  });
  nextTick(() => {
    $(inputContainer.value![0]).children("input").focus();
  });
}

/** 编辑态输入控件的数据快照：模板据此把一个单元格临时 `v-else` 替换成 `<NumberInput>`/`<TextInput>` */
const inputNodeData = shallowRef<{
  type: InputType;
  title: string;
  value: number | string;
  range?: InputValueNumericRange;
  onSuccessfulChange: InputSuccessfulChangeCallBack<unknown>;
}>();

/**
 * 根据 `TableInputOption` 装配编辑态输入控件快照：
 * 显示名优先 `customName`，其次列配置的 `name`，最后字段名；
 * NUMBER 型附带 `range` 数值范围，其余类型一律按 TEXT 字符串处理。
 */
function computeInputNode(
  key: keyof EditConfigs<T>,
  value: unknown,
  inputData: TableInputOption,
  onSuccessfulChange: InputSuccessfulChangeCallBack<unknown>,
) {
  const displayName = inputData.customName || columnOptions[key].name || String(key);
  if (inputData.type === "number") {
    inputNodeData.value = {
      type: inputData.type,
      title: displayName,
      value: value as number,
      range: inputData.range as InputValueNumericRange | undefined,
      onSuccessfulChange,
    };
  } else {
    inputNodeData.value = {
      type: inputData.type,
      title: displayName,
      value: value as string,
      onSuccessfulChange,
    };
  }
}

/** 编辑态输入框按键：Enter 提交（失焦触发 onSuccessfulChange）、Escape 还原后失焦取消、Shift 阻止冒泡 */
function onInputKeydown(e: KeyboardEvent) {
  const self = e.composedPath()[0] as HTMLInputElement;
  if (e.key === "Enter") {
    e.preventDefault();
    self.blur();
  } else if (e.key === "Escape") {
    e.preventDefault();
    self.value = getEditedValue() as string;
    self.blur();
  } else if (e.key === "Shift") {
    e.stopPropagation();
  }
}

/** 输入框失焦：退出编辑态（清空编辑中的行列） */
function onInputFocusout() {
  editingIndex.value = null;
  editingKey.value = null;
}

/** 命令执行上下文：把这些方法打包交给各 `Command`，命令只经此面操作表格，保证可撤销/重做 */
const ctx: TableContext<T> = {
  empty,
  showLoading,
  refreshAll,
  getData,
  getRowData,
  editData,
  appendData,
  appendDataList,
  insertRow,
  insertRowWithDataMap,
  insertMultipleRowWithDataMap,
  deleteRow,
  deleteMultipleRow,
  copyRow,
  pasteRow,
  dataMapToSelection,
};

/** 当前是否有行处于悬停态（右键菜单显示「在某行上下方插入/复制/删除该行」的前提） */
function isPointerOnAnyRow() {
  return hoveringIndex.value !== null;
}

/** 当前是否有选中行（右键菜单显示「复制/删除所有选中行」的前提） */
function hasSelection() {
  return !!selectedRowCount.value;
}

/** 剪贴板是否为空（右键菜单显示「粘贴」的前提） */
function isCopyboardEmpty() {
  return !clipboard.length;
}

/** 装配右键菜单：每个条目通过 `displayRule` 决定是否显示，回调统一走 `execute` 入历史栈 */
function initContextMenu() {
  addContextMenuItem({
    key: "newRow",
    text: "新建行",
    displayRule: (_e) => !isLoading.value && editable.value && !currentData.value.length,
    callback: (_e) => execute(new InsertRowCommand(ctx, 0)),
  })
    .addContextMenuItem({
      key: "insertRowUpper",
      text: "在此行上方插入行",
      displayRule: (_e) => !isLoading.value && editable.value && isPointerOnAnyRow(),
      callback: (e) => execute(new InsertRowCommand(ctx, getElementIndex(e?.target))),
    })
    .addContextMenuItem({
      key: "insertRowLower",
      text: "在此行下方插入行",
      displayRule: (_e) => !isLoading.value && editable.value && isPointerOnAnyRow(),
      callback: (e) => execute(new InsertRowCommand(ctx, getElementIndex(e?.target) + 1)),
    })
    .addContextMenuItem({
      key: "copyRow",
      text: "复制行",
      displayRule: (_e) => !isLoading.value && editable.value && isPointerOnAnyRow(),
      callback: (e) => copyRow([getElementIndex(e.target)]),
    })
    .addContextMenuItem({
      key: "copyMultipleRow",
      text: "复制所有选中行",
      shortcut: McmodderEditableTable.copyKey,
      displayRule: (_e) => !isLoading.value && editable.value && hasSelection(),
      callback: (_e) => copyRow(getSelection()),
    })
    .addContextMenuItem({
      key: "pasteRowUpper",
      text: "粘贴在其上方",
      displayRule: (_e) =>
        !isLoading.value && editable.value && isPointerOnAnyRow() && !isCopyboardEmpty(),
      callback: (e) => execute(new PasteCommand(ctx, getElementIndex(e?.target))),
    })
    .addContextMenuItem({
      key: "pasteRowLower",
      text: "粘贴在其下方",
      displayRule: (_e) =>
        !isLoading.value && editable.value && isPointerOnAnyRow() && !isCopyboardEmpty(),
      callback: (e) => execute(new PasteCommand(ctx, getElementIndex(e?.target) + 1)),
    })
    .addContextMenuItem({
      key: "deleteRow",
      text: "删除该行",
      displayRule: (_e) => !isLoading.value && editable.value && isPointerOnAnyRow(),
      callback: (e) => execute(new DeleteRowCommand(ctx, getElementIndex(e?.target))),
    })
    .addContextMenuItem({
      key: "deleteMultipleRow",
      text: "删除所有选中行",
      displayRule: (_e) => !isLoading.value && editable.value && hasSelection(),
      callback: (_e) => execute(new DeleteMultipleRowCommand(ctx, getSelection())),
    });

  // 每次右键重新生成选项：条目可能被宿主追加，位置也取决于本次事件
  ContextMenuPopoverController.instance.addDynamic(root.value!, (_element, event) => {
    const pointerEvent = event as PointerEvent;
    return {
      type: "contextMenu",
      options: contextMenuItems,
      x: pointerEvent.clientX,
      y: pointerEvent.clientY,
      event: pointerEvent,
    };
  });
}

/** 组件事件：`edit` 单元格改动、`refresh` 刷新（均无参数，仅供父组件感知时机） */
const emit = defineEmits<{
  edit: [];
  refresh: [];
}>();

/** 暴露给父组件/`TemplateRef` 的操作面（数据读写、编辑、选中、命令栈、右键菜单等） */
defineExpose({
  searchData,
  scrollTo,
  setAllData,
  getAllData,
  getData,
  getRowData,
  getValue,
  getAllRowData,
  appendData,
  appendDataList,
  setValue,
  deleteValue,
  deleteData,
  getElementIndex,
  getRowElement,
  getUnitElement,
  refreshAll,
  empty,
  showLoading,
  completeLoading,
  holdLoading,
  releaseLoading,
  show,
  hide,
  switchDisplayState,
  execute,
  undo,
  redo,
  getEditorData,
  getEditorRowData,
  getSelection,
  saveAll,
  markUnsaved,
  isLoading,
  loadingProgress,
  unsaved,
  root: root.value!,
  ctx,
  addContextMenuItem,
  selectedRowCount,
});
</script>
