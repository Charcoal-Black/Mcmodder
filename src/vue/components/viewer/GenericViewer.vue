<template>
  <div v-show="isVisible" ref="root" class="mcmodder-table-container mcmodder-viewer" v-bind="attr">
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
    <GenericTable
      v-if="currentViewMode === 'table'"
      ref="tableRef"
      :parent="parent"
      :column-options="columnOptions"
      :workspace="workspace"
      :overlay="false"
      :row-action="tableRowAction"
      @row-action="onRowAction"
    />
    <GenericCard
      v-else
      ref="cardRef"
      :workspace="workspace"
      :column-options="resolvedColumnOptions"
      :card-component="cardComponent"
      :revision="revision"
      :row-action="tableRowAction"
      @row-action="onRowAction"
    />
  </div>
</template>

<script setup lang="ts" generic="T extends TableAcceptable">
/**
 * 通用数据查看/编辑视图（`GenericViewer`）：数据工作区与展示层之间的编排者。
 *
 * - 持有 {@link DataWorkspace}（响应式数据、编辑状态、命令栈、加载态）与展示视图切换
 *   （表格 `GenericTable` / 卡片 `GenericCard`）；宿主不再需要知道当前是哪种展示。
 * - 统一渲染加载遮罩与进度条、装配右键菜单、绑定全局快捷键、处理行操作回调，
 *   并对外暴露与旧 `GenericTable` 兼容的数据/命令 API。
 * - 具体编辑仍由表格单元格完成；卡片视图当前只读展示，但右键菜单、选择、快捷键仍走同一工作区。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { TableUtils } from "../../../table/Table.ts";
import { DataWorkspace } from "../../../table/DataWorkspace.ts";
import { TableContextMenu } from "../../../table/TableContextMenu.ts";
import { bindTableShortcuts } from "../../../table/TableShortcuts.ts";
import { getElementIndex } from "../../../table/TableDom.ts";
import GenericTable from "../table/GenericTable.vue";
import GenericCard from "../card/GenericCard.vue";
import ProgressBar from "../ProgressBar.vue";
import type { ViewerProps } from "../../../types/props";
import type { TableDataList, TableRowAction, TableViewMode } from "../../../types/table";
import type { Command } from "../../../table/command/Command.ts";

const props = defineProps<ViewerProps<T>>();
const emit = defineEmits<{
  edit: [];
  refresh: [];
}>();

const workspace = new DataWorkspace<T>();
watch(
  () => props.editConfigs,
  (configs) => workspace.setEditConfigs(configs),
  { immediate: true },
);

const revision = workspace.revision;
const isLoading = workspace.isLoading;
const unsaved = workspace.unsaved;
const selectedRowCount = workspace.selectedRowCount;
const showLoadingOverlay = workspace.showLoadingOverlay;
const classLoadingOverlayFaded = workspace.classLoadingOverlayFaded;

/** 未显式指定视图时跟随全局设置 `jsonViewMode`（0 表格 / 1 卡片） */
const configViewMode = props.parent.configRepository.getSettingsRef("jsonViewMode", 0 as 0 | 1);
const currentViewMode = computed<TableViewMode>(() => {
  if (props.viewMode !== undefined) return props.viewMode;
  return configViewMode.value === 1 ? "card" : "table";
});

/** 卡片视图与表格共用归一化后的展示列配置（表格内部仍接收初始化器自行归一化） */
const resolvedColumnOptions = computed(() => TableUtils.parseColumnOptions(props.columnOptions));

/** 传给展示层的行操作描述（点击统一由本组件转发给 `rowAction.onClick`） */
const tableRowAction = computed<TableRowAction | undefined>(() => {
  const action = props.rowAction;
  return action ? { title: action.title, label: action.label } : undefined;
});

function onRowAction(index: number) {
  props.rowAction?.onClick(workspace.getData(index), index);
}

const root = useTemplateRef<HTMLDivElement>("root");
const loadingProgress = useTemplateRef("progressBar");
const tableRef = useTemplateRef("tableRef");
const cardRef = useTemplateRef("cardRef");

/** 是否显示整个视图（`show` / `hide` / `switchDisplayState` 切换） */
const isVisible = ref(true);

/** 右键菜单：由 Viewer 统一装配到根节点，表格/卡片视图共用同一套内置与宿主扩展条目 */
const contextMenu = new TableContextMenu(workspace);
function addContextMenuItem(option: ContextMenuItemOption) {
  return contextMenu.addContextMenuItem(option);
}

/** 独立于视图的文档快捷键绑定清理函数 */
let unbindShortcuts: (() => void) | undefined;

/** 显示视图：重新显示后通知当前展示层重新计算布局 */
function show() {
  isVisible.value = true;
  nextTick(() => {
    if (currentViewMode.value === "table") tableRef.value?.show();
    else cardRef.value?.show();
  });
}

/** 隐藏视图 */
function hide() {
  isVisible.value = false;
}

/** 切换视图显示/隐藏 */
function switchDisplayState() {
  if (!isVisible.value) show();
  else hide();
}

/** 把窗口平滑滚动到指定数据行（由当前展示层实现） */
function scrollTo(index: number) {
  if (currentViewMode.value === "table") tableRef.value?.scrollTo(index);
  else cardRef.value?.scrollTo(index);
}

/** 取指定行的 DOM 元素：表格取 `<tr>`，卡片取 `.mcmodder-jsoncard` */
function getRowElement(index: number) {
  if (currentViewMode.value === "card") {
    return cardRef.value?.getRowElement(index) ?? $();
  }
  return tableRef.value?.getRowElement(index) ?? $();
}

/** 取指定行指定列单元格的 DOM 元素（仅表格视图可用） */
function getUnitElement(index: number, key: string) {
  return tableRef.value?.getUnitElement(index, key) ?? $();
}

onMounted(() => {
  loadingProgress.value?.hide();
  unbindShortcuts = bindTableShortcuts(workspace);
  contextMenu.init(root.value!);
  workspace.refreshAll();
});

onBeforeUnmount(() => {
  unbindShortcuts?.();
  workspace.dispose();
});

// 数据修订号变化：对外转发 refresh（宿主如 JsonFrame 借此刷新工具按钮状态）
watch(
  () => workspace.revision.value,
  () => emit("refresh"),
  { flush: "sync" },
);

// 编辑事件修订号变化：对外转发 edit
watch(
  () => workspace.editRevision.value,
  () => emit("edit"),
  { flush: "sync" },
);

// 加载态切换时同步进度条：开始加载复位并隐藏，完成时拉满
watch(
  isLoading,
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

/** 统一对外 API：数据读写、编辑命令、加载态、行/选区、右键菜单与视图控制 */
defineExpose({
  workspace,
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
  searchData: (key: keyof T | null, value: unknown) => workspace.searchData(key, value),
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
  selectedRowCount,
  ctx: workspace.ctx,
  addContextMenuItem,
  getElementIndex,
  getRowElement,
  getUnitElement,
  get root() {
    return root.value!;
  },
});
</script>
