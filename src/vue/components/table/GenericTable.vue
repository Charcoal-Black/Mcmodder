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
      v-if="showOverlay"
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
        <tr>
          <th v-for="(option, index) in columnOptions" :key="index" v-html="option.name" />
          <th v-if="rowAction" v-html="rowAction.title" />
        </tr>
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
                :title="inputNodeData.title"
                :value="inputNodeData.value as number"
                :range="inputNodeData.range"
                :on-successful-change="inputNodeData.onSuccessfulChange"
              />
              <TextInput
                v-if="inputNodeData?.type === 'text'"
                :title="inputNodeData.title"
                :value="inputNodeData.value as string"
                :on-successful-change="inputNodeData.onSuccessfulChange"
              />
            </div>
          </td>
          <td v-if="rowAction" class="mcmodder-viewer-row-action-cell">
            <a
              class="mcmodder-viewer-row-action"
              href="javascript:void(0)"
              @click.prevent.stop="emit('row-action', view.nr.index)"
              >{{ rowAction.label }}</a
            >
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
 * - **数据层**：数据与编辑状态由 {@link DataWorkspace} 持有；独立使用时组件自建 workspace，
 *   由 `Viewer` 编排时接收外部 workspace。外部仍可通过 `setAllData` / `appendData` 等写入，
 *   组件只负责把 workspace 的状态渲染出来。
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
 *   由 workspace 的 `execute`/`undo`/`redo` 在历史栈上回放。
 */
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import { useWindowScroller } from "vue-virtual-scroller/composables/useWindowScroller";
import { TableUtils } from "../../../table/Table.ts";
import { Utils } from "../../../Utils.ts";
import { EditCommand } from "../../../table/command/EditCommand.ts";
import type { Command } from "../../../table/command/Command.ts";
import { DataWorkspace } from "../../../table/DataWorkspace.ts";
import { TableContextMenu } from "../../../table/TableContextMenu.ts";
import { bindTableShortcuts } from "../../../table/TableShortcuts.ts";
import { getElementIndex } from "../../../table/TableDom.ts";
import NumberInput from "../input/NumberInput.vue";
import TextInput from "../input/TextInput.vue";
import ProgressBar from "../ProgressBar.vue";
import type { TableProps } from "../../../types/props";
import type { ColumnOptions, TableRowData } from "../../../types/table";

const props = withDefaults(defineProps<TableProps<T>>(), {
  overlay: true,
  active: true,
});
const emit = defineEmits<{
  edit: [];
  refresh: [];
  "row-action": [index: number];
}>();

/** 独立使用时自建工作区；由 Viewer 编排时共享外部工作区 */
const ownsWorkspace = props.workspace === undefined;
const workspace = props.workspace ?? new DataWorkspace<T>();

const currentData = workspace.rows;
const isLoading = workspace.isLoading;
const showLoadingOverlay = workspace.showLoadingOverlay;
const classLoadingOverlayFaded = workspace.classLoadingOverlayFaded;
const unsaved = workspace.unsaved;
const selectedRowCount = workspace.selectedRowCount;
const hoveringIndex = workspace.hoveringIndex;

/** 是否渲染加载遮罩：由 Viewer 编排时遮罩提升到 Viewer 层 */
const showOverlay = computed(() => props.overlay !== false);

if (ownsWorkspace) {
  watch(
    () => props.editConfigs,
    (configs) => workspace.setEditConfigs(configs),
    {
      immediate: true,
    },
  );
}

/** 是否显示表格主表（`show`/`hide`/`switchDisplayState` 切换） */
const showTable = ref(true);

/** 组件根节点（`mcmodder-table-container`） */
const root = useTemplateRef<HTMLDivElement>("root");
/** 加载进度条子组件实例 */
const loadingProgress = useTemplateRef("progressBar");
/** 编辑态输入控件容器（双击单元格后在此渲染输入框） */
const inputContainer = useTemplateRef("inputContainer");

// 虚拟滚动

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
 * 由 Viewer 切到卡片视图时通过 `active` 停用，避免隐藏的表格继续计算可视区。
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
  enabled: props.active !== false,
  onUpdate: () => {
    syncRowHeight();
    scheduleTooltipUpdate();
  },
}));

/** 容器尺寸变化监听（显示/隐藏、数据增减、折叠展开等）→ 通知虚拟滚动重算可视区 */
let resizeObserver: ResizeObserver | undefined;

// 右键菜单

/** 右键菜单：独立使用时由本组件装配到根节点；Viewer 编排时由 Viewer 统一装配 */
const contextMenu = new TableContextMenu(workspace);

function addContextMenuItem(option: ContextMenuItemOption) {
  return contextMenu.addContextMenuItem(option);
}

// 列配置初始化：把 props.columnOptions 里每列初始化器归一化为 `ColumnOption`（表头名 + 可选展示规则）。
// 注意：这里的键是「展示列」名，通常与数据字段同名，但也可以在 displayRule 里综合多个字段展示。
const columnOptionsConstructor: Partial<ColumnOptions<T>> = {};
Object.entries(props.columnOptions).forEach(([key, value]) => {
  columnOptionsConstructor[key] = TableUtils.parseColumnOptionsInitializer(value);
});
const columnOptions = columnOptionsConstructor as ColumnOptions<T>;

/** 当前悬停的列（字段名，用于单元格高亮） */
const hoveringKey = ref<keyof T | null>(null);
/** 正在编辑单元格的行索引（模板据此渲染输入控件，null 表示非编辑态） */
const editingIndex = ref<number | null>(null);
/** 正在编辑单元格的字段名（模板据此渲染输入控件，null 表示非编辑态） */
const editingKey = ref<keyof T | null>(null);

/** 独立使用时解绑文档级快捷键的函数；由 Viewer 编排时快捷键归 Viewer 管理 */
let unbindShortcuts: (() => void) | undefined;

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
    const index = workspace.searchData(key, value);
    if (index === -1) Utils.commonMsg("没有找到该链接所指向的表格行...", false);
    else scrollTo(index);
  }
}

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
 * 把窗口平滑滚动到指定行：以该行在文档中的位置减去半屏高度定位（行大致居中）。
 * 尚未渲染的行同样可用。
 */
function scrollTo(index: number) {
  const tbodyElement = tbody.value;
  if (!tbodyElement) return;
  const top = Utils.getAbsolutePos(tbodyElement).y + getItemOffset(index) - window.innerHeight / 2;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

// 挂载初始化：独立使用时隐藏初始进度动画 → 绑定全局快捷键 → 刷新首屏 → 装配右键菜单；
// 由 Viewer 编排时遮罩、快捷键、右键菜单与初始刷新都由 Viewer 负责
onMounted(() => {
  if (ownsWorkspace) {
    loadingProgress.value?.hide();
    unbindShortcuts = bindTableShortcuts(workspace);
    workspace.refreshAll();
    contextMenu.init(root.value!);
  } else {
    // 卡片视图切回表格视图会重新挂载本组件：重新计算可视区与行高
    nextTick(() => {
      updateVisibleItems(true);
      syncRowHeight();
    });
  }

  resizeObserver = new ResizeObserver(() => {
    handleResize();
  });
  if (root.value) resizeObserver.observe(root.value);
});

onBeforeUnmount(() => {
  // 必须解开 document.body 上的快捷键监听：jQuery 事件表会一直持有回调闭包
  //（进而持有整个组件作用域与 `currentData` 中的全表数据）
  unbindShortcuts?.();
  resizeObserver?.disconnect();
  if (tooltipTimer !== undefined) clearTimeout(tooltipTimer);
  if (ownsWorkspace) workspace.dispose();
});

// 加载态切换时同步独立使用的进度条：开始加载复位并隐藏，完成时拉满
watch(
  () => workspace.isLoading.value,
  (loading, oldLoading) => {
    const bar = loadingProgress.value;
    if (!bar) return;
    if (loading) {
      bar.hide();
      bar.setProgress(0);
    } else if (oldLoading) {
      bar.setProgressToMax();
    }
  },
  { flush: "sync" },
);

// 数据修订号变化：刷新虚拟滚动可见区与行高；独立使用时对外转发 refresh 事件
watch(
  () => workspace.revision.value,
  () => {
    rowHeightDirty = true;
    nextTick(() => {
      updateVisibleItems(false);
      syncRowHeight();
    });
    if (ownsWorkspace) emit("refresh");
  },
  { flush: "sync" },
);

// 编辑事件：独立使用时对外转发 edit；Viewer 编排时由 Viewer 转发
watch(
  () => workspace.editRevision.value,
  () => {
    if (ownsWorkspace) emit("edit");
  },
  { flush: "sync" },
);

/** 判断某行当前是否在虚拟滚动的渲染区间内（只有渲染中的行才有对应 DOM） */
function isIndexRendering(index: number) {
  return visiblePool.value.some((view) => view.nr.index === index);
}

/** 取指定行的 DOM 元素（仅在该行处于渲染区间时可用，否则返回空 jQuery 集） */
function getRowElement(index: number) {
  if (!isIndexRendering(index)) return $();
  const container = getTbody();
  if (container) return $(container).find(`[data-index=${index}]`);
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

/** 显示主表（重新显示时才有尺寸，需让虚拟滚动重算一次） */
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

/** 行悬停：记录悬停行并处理 Shift+悬停连续多选 */
function rowOnPointerenter(index: number) {
  workspace.hoveringIndex.value = index;
  workspace.rowOnPointerenter(index);
}

/** 单元格进入：记录当前悬停行/列（用于高亮 + 右键菜单定位） */
function unitOnPointerenter(index: number, key: keyof T) {
  workspace.hoveringIndex.value = index;
  hoveringKey.value = key;
}

/** 单元格离开：清除对应行列的悬停记录 */
function unitOnPointerleave(index: number, key: keyof T) {
  if (workspace.hoveringIndex.value === index) {
    workspace.hoveringIndex.value = null;
  }
  if (hoveringKey.value === key) {
    hoveringKey.value = null;
  }
}

/** 取当前编辑中单元格「生效中的值」（Escape 恢复输入框时用） */
function getEditedValue() {
  const data = workspace.rows.value[editingIndex.value!];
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
  if (!workspace.editConfigs.value!.hasOwnProperty(key)) {
    return;
  }
  if (workspace.editConfigs.value![key as keyof EditConfigs<T>]?.readonly) {
    return;
  }
  editingIndex.value = index;
  editingKey.value = key;

  const inputData = workspace.rows.value[index];
  const value = inputData.edited?.hasOwnProperty(key)
    ? inputData.edited[key]
    : inputData.content[key];
  if (!workspace.editConfigs.value!.hasOwnProperty(key)) {
    throw new Error("Unexpected data key.");
  }

  const typedKey = key as keyof EditConfigs<T>;
  const editConfig = workspace.editConfigs.value![typedKey] as TableInputOption;
  const nonNullValue = value ?? editConfig.value;
  computeInputNode(typedKey, nonNullValue, editConfig, (info) => {
    workspace.execute(new EditCommand(workspace.ctx, index, key, info.final as T[typeof key]));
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

/** 暴露给父组件/`TemplateRef` 的操作面（数据读写、编辑、选中、命令栈、右键菜单等） */
defineExpose({
  workspace,
  searchData: (key: keyof T | null, value: unknown) => workspace.searchData(key, value),
  scrollTo,
  setAllData: (data: TableDataList<T>) => workspace.setAllData(data),
  getAllData: () => workspace.getAllData(),
  getData: (index: number) => workspace.getData(index),
  getRowData: (index: number) => workspace.getRowData(index),
  getValue: (index: number, key: keyof T) => workspace.getValue(index, key),
  getAllRowData: () => workspace.getAllRowData(),
  appendData: (data: T) => workspace.appendData(data),
  appendDataList: (dataList: TableDataList<T>) => workspace.appendDataList(dataList),
  setValue: (index: number, key: keyof T, value: T[keyof T]) =>
    workspace.setValue(index, key, value),
  deleteValue: (index: number, key: keyof T) => workspace.deleteValue(index, key),
  deleteData: (index: number) => workspace.deleteData(index),
  getElementIndex,
  getRowElement,
  getUnitElement,
  refreshAll: () => workspace.refreshAll(),
  empty: () => workspace.empty(),
  showLoading: () => workspace.showLoading(),
  completeLoading: () => workspace.completeLoading(),
  holdLoading: () => workspace.holdLoading(),
  releaseLoading: () => workspace.releaseLoading(),
  show,
  hide,
  switchDisplayState,
  execute: (command: Command<T>) => workspace.execute(command),
  undo: () => workspace.undo(),
  redo: () => workspace.redo(),
  getEditorData: (index: number, key: keyof T) => workspace.getEditorData(index, key),
  getEditorRowData: (index: number) => workspace.getEditorRowData(index),
  getSelection: () => workspace.getSelection(),
  saveAll: () => workspace.saveAll(),
  markUnsaved: () => workspace.markUnsaved(),
  isLoading,
  loadingProgress,
  unsaved,
  get root() {
    return root.value!;
  },
  ctx: workspace.ctx,
  addContextMenuItem,
  selectedRowCount,
});
</script>
