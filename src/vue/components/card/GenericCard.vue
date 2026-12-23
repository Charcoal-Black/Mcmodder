<!-- eslint-disable vue/no-v-html -- 展示列名与展示值允许为 HTML（与 GenericTable 的 v-html 渲染一致） -->
<template>
  <div ref="root" class="mcmodder-jsoncards">
    <div ref="cardList" class="mcmodder-jsoncards-list">
      <div v-if="!rows.length" class="mcmodder-jsoncards-empty" />
      <template v-else>
        <div class="mcmodder-jsoncards-spacer" :style="{ height: cardStartSpacerSize + 'px' }" />
        <div
          v-for="view in cardVisiblePool"
          :key="view.key"
          v-dynamic-scroller-item="{ view }"
          class="mcmodder-jsoncards-row"
          :style="{ gridTemplateColumns: `repeat(${cardColumnCount}, minmax(0, 1fr))` }"
        >
          <article
            v-for="index in view.item.indices"
            :key="index"
            class="mcmodder-jsoncard"
            :class="{
              selected: rows[index].selected,
              'mcmodder-jsoncard-hovered': hoveringIndex === index,
              'mcmodder-jsoncard-unsaved':
                rows[index].edited && Object.keys(rows[index].edited!).length,
            }"
            :data-index="index"
            @pointerenter="onPointerenter(index)"
            @pointerleave="onPointerleave(index)"
          >
            <component
              :is="cardComponent ?? FieldCard"
              :content="rows[index].content"
              :edited="rows[index].edited"
              :column-options="columnOptions"
              :revision="revision"
            />
            <div v-if="rowAction" class="mcmodder-jsoncard-action">
              <a
                class="mcmodder-viewer-row-action"
                href="javascript:void(0)"
                @click.prevent.stop="emit('row-action', index)"
                >{{ rowAction.label }}</a
              >
            </div>
            <details class="mcmodder-jsoncard-details mcmodder-interpolate-details">
              <summary>原始 JSON</summary>
              <div>
                <div>
                  <pre class="mcmodder-jsoncard-raw">{{ rawJson(index) }}</pre>
                </div>
              </div>
            </details>
          </article>
        </div>
        <div class="mcmodder-jsoncards-spacer" :style="{ height: cardEndSpacerSize + 'px' }" />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends TableAcceptable">
/**
 * 通用卡片视图：只负责卡片列表的通用逻辑——动态虚拟滚动、按容器宽度分列、
 * 选择/悬停/未保存样式、`data-index` 定位、行操作入口与底部可展开的原始 JSON。
 * 卡片主体由 `cardComponent` 指定（`ItemCard` / `RecipeCard` / `FieldCard`）。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import type { Component } from "vue";
import { Utils } from "../../../Utils.ts";
import { useDynamicScroller } from "vue-virtual-scroller/composables/useDynamicScroller";
import type { DataWorkspace } from "../../../table/DataWorkspace.ts";
import type { ColumnOptions, TableRowAction } from "../../../types/table";
import FieldCard from "./FieldCard.vue";
import { getCardRawJson } from "./card.ts";

const props = defineProps<{
  workspace: DataWorkspace<T>;
  /** 归一化后的展示列配置 */
  columnOptions: ColumnOptions<T>;
  /** 卡片主体组件；缺省回退到通用字段卡片 */
  cardComponent?: Component;
  /** 数据版本：内容/编辑/重载变化时递增，驱动卡片重新测量与派生值重算 */
  revision: number;
  /** 行操作列描述（表格视图由 GenericTable 渲染，卡片视图在此渲染按钮） */
  rowAction?: TableRowAction;
}>();
const emit = defineEmits<{ "row-action": [index: number] }>();

const rows = props.workspace.rows;
const hoveringIndex = props.workspace.hoveringIndex;

/** 卡片网格的最小列宽与列间距（px），与下方样式保持一致 */
const CARD_MIN_WIDTH = 330;
const CARD_GAP = 16;
/** 卡片行高估算值（px）：折叠态卡片的初始高度，渲染后由动态滚动实测校正 */
const CARD_ROW_HEIGHT_DEFAULT = 180;

/** 一行卡片的分组：按当前列数把数据切成若干行，每行渲染为一组网格 */
interface GenericCardChunk {
  /** 稳定键：列数 + 起始行索引，列数变化或行插入/删除后会自然产生新键 */
  id: string;
  /** 本行包含的数据行索引 */
  indices: number[];
}

const root = useTemplateRef<HTMLDivElement>("root");
const cardList = useTemplateRef<HTMLDivElement>("cardList");
/** 当前卡片网格列数：随容器宽度变化动态计算 */
const cardColumnCount = ref(1);

/** 按当前列数把数据切成卡片行分组 */
const cardChunks = computed<GenericCardChunk[]>(() => {
  const columnCount = cardColumnCount.value;
  const length = rows.value.length;
  const chunks: GenericCardChunk[] = [];
  for (let start = 0; start < length; start += columnCount) {
    const indices: number[] = [];
    for (let index = start; index < Math.min(start + columnCount, length); index++) {
      indices.push(index);
    }
    chunks.push({ id: `${columnCount}:${start}`, indices });
  }
  return chunks;
});

/**
 * 卡片视图的动态虚拟滚动（`useDynamicScroller`）：卡片高度随内容与「原始 JSON」展开/收起
 * 而变化，因此使用带逐行测量的 `DynamicScroller` 逻辑；`flowMode` 让渲染出的行仍按普通
 * 文档流排列，未渲染部分由上下 spacer 占位。
 */
const {
  visiblePool: cardVisiblePool,
  startSpacerSize: cardStartSpacerSize,
  endSpacerSize: cardEndSpacerSize,
  getItemOffset: getCardItemOffset,
  updateVisibleItems: updateCardVisibleItems,
  handleResize: handleCardResize,
  forceUpdate: forceCardUpdate,
  vDynamicScrollerItem,
} = useDynamicScroller<GenericCardChunk, "id">(() => ({
  items: cardChunks.value,
  keyField: "id",
  el: cardList.value ?? undefined,
  scrollParent: window,
  minItemSize: CARD_ROW_HEIGHT_DEFAULT,
  pageMode: true,
  flowMode: true,
  buffer: 800,
  prerender: 0,
  emitUpdate: true,
  updateInterval: 0,
  enabled: true,
  onUpdate: () => {
    scheduleTooltipUpdate();
  },
}));

/** 容器尺寸变化监听（显示/隐藏、数据增减、折叠展开等）→ 通知虚拟滚动重算可视区 */
let resizeObserver: ResizeObserver | undefined;

/** 根据卡片列表的实际宽度计算网格列数：与参考布局的 `repeat(auto-fill, minmax(330px, 1fr))` 等价 */
function updateCardColumns() {
  const list = cardList.value;
  if (!list) return;
  const width = list.clientWidth;
  if (!width) return;
  const columns = Math.max(1, Math.floor((width + CARD_GAP) / (CARD_MIN_WIDTH + CARD_GAP)));
  if (columns !== cardColumnCount.value) {
    cardColumnCount.value = columns;
  }
}

/** 列数变化会重排所有卡片行：旧键的行高缓存需清掉后重新测量 */
watch(cardColumnCount, () => {
  nextTick(() => {
    forceCardUpdate(true);
    handleCardResize();
  });
});

/** 数据修订变化：刷新列数、可视区与卡片测量 */
watch(
  () => props.revision,
  () => {
    nextTick(() => {
      updateCardColumns();
      updateCardVisibleItems(true);
      handleCardResize();
    });
  },
);

/** 待执行的 tooltip 刷新定时器（滚动时合并成一次） */
let tooltipTimer: number | undefined;
function scheduleTooltipUpdate() {
  if (tooltipTimer !== undefined) return;
  tooltipTimer = window.setTimeout(() => {
    tooltipTimer = undefined;
    Utils.updateAllTooltip();
  }, 150);
}

/** 卡片进入：记录悬停行并处理 Shift+悬停连续多选 */
function onPointerenter(index: number) {
  hoveringIndex.value = index;
  props.workspace.rowOnPointerenter(index);
}

/** 卡片离开：清除该行的悬停记录 */
function onPointerleave(index: number) {
  if (hoveringIndex.value === index) {
    hoveringIndex.value = null;
  }
}

/** 卡片底部原始 JSON 文本（图标 Base64 以占位符替代） */
function rawJson(index: number) {
  const row = rows.value[index];
  return getCardRawJson(row.content, row.edited);
}

/** 把窗口平滑滚动到指定卡片行（按当前列数换算所在卡片行） */
function scrollTo(index: number) {
  const list = cardList.value;
  if (!list) return;
  const chunkIndex = Math.floor(index / cardColumnCount.value);
  const top = Utils.getAbsolutePos(list).y + getCardItemOffset(chunkIndex) - window.innerHeight / 2;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

onMounted(() => {
  updateCardColumns();
  nextTick(() => {
    updateCardVisibleItems(true);
    handleCardResize();
  });
  resizeObserver = new ResizeObserver(() => {
    updateCardColumns();
    handleCardResize();
  });
  if (root.value) resizeObserver.observe(root.value);
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  if (tooltipTimer !== undefined) clearTimeout(tooltipTimer);
});

/** 重新显示卡片列表后刷新列数与可视区（Viewer 的 `show` 会调用） */
function show() {
  nextTick(() => {
    updateCardColumns();
    updateCardVisibleItems(true);
    handleCardResize();
  });
}

/** 取指定卡片的 DOM 元素（仅在该行处于渲染区间时可用，否则返回空 jQuery 集） */
function getRowElement(index: number) {
  const element = root.value;
  if (!element) return $();
  return $(element).find(`.mcmodder-jsoncard[data-index="${index}"]`);
}

defineExpose({
  scrollTo,
  show,
  getRowElement,
});
</script>

<style lang="css">
/* 卡片视图：通用网格、卡片壳与卡片主体共用样式，配色跟随站内主题变量 */
.mcmodder-jsoncards {
  padding: 20px;
  overflow-anchor: none;
}
.mcmodder-jsoncards-list {
  display: block;
}
/* 每行卡片为一个动态滚动测量单元：间距放在 padding 内，使间距一并计入测量高度 */
.mcmodder-jsoncards-row {
  display: grid;
  gap: 16px;
  align-items: start;
  padding-bottom: 16px;
}
.mcmodder-jsoncards-spacer {
  width: 100%;
  pointer-events: none;
}
.mcmodder-jsoncards-empty {
  height: 100px;
  position: relative;
}
.mcmodder-jsoncards-empty::before {
  content: "暂无数据";
  position: absolute;
  width: 100%;
  line-height: 100px;
  color: var(--mcmodder-color-text-dark3);
  text-align: center;
}
body .mcmodder-jsoncard {
  position: relative;
  box-sizing: border-box;
  min-width: 0;
  padding: 14px;
  overflow: hidden;
  color: var(--mcmodder-color-text);
  border-radius: 10px;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}
.mcmodder-jsoncard-hovered {
  border-color: var(--mcmodder-color-primary);
}
.mcmodder-jsoncard.selected {
  box-shadow: 0 0 0 2px var(--mcmodder-color-primary) inset;
  background-color: var(--mcmodder-color-primary-light);
}
.mcmodder-jsoncard.selected::after {
  content: "\f00c";
  position: absolute;
  top: 8px;
  right: 10px;
  color: var(--mcmodder-color-primary-dark1);
  font-family: FontAwesome;
  font-size: 18px;
}
.mcmodder-jsoncard-unsaved {
  border-color: var(--mcmodder-color-primary);
}
.mcmodder-jsoncard-top {
  display: flex;
  gap: 14px;
  align-items: flex-start;
}
.mcmodder-jsoncard-thumbs {
  flex: 0 0 96px;
  width: 96px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mcmodder-jsoncard-icon {
  display: block;
  box-sizing: border-box;
  width: 96px;
  height: 96px;
  image-rendering: pixelated;
  background-color: var(--mcmodder-color-background-dark1);
  border: 1px solid var(--mcmodder-color-background-dark2);
  border-radius: 8px;
}
.mcmodder-jsoncard-icon.sm {
  width: 40px;
  height: 40px;
  border-radius: 6px;
}
.mcmodder-jsoncard-noicon {
  box-sizing: border-box;
  width: 96px;
  height: 96px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 96px;
  color: var(--mcmodder-color-text-dark3);
  border: 1px dashed var(--mcmodder-color-background-dark2);
  border-radius: 8px;
  font-size: 12px;
}
.mcmodder-jsoncard-info {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
}
.mcmodder-jsoncard-name {
  font-size: 17px;
  font-weight: 600;
  color: var(--mcmodder-color-primary-dark2);
  overflow-wrap: anywhere;
}
.mcmodder-jsoncard-sub {
  min-height: 16px;
  font-size: 12px;
  color: var(--mcmodder-color-text-dark2);
  overflow-wrap: anywhere;
}
/* 卡片里只展示格式化后的名称与配色，不再显示 § 格式代码本身（表格视图仍保留代码提示） */
.mcmodder-jsoncard-name .mcmodder-format-formatter,
.mcmodder-jsoncard-sub .mcmodder-format-formatter {
  display: none;
}
.mcmodder-jsoncard-meta {
  margin-top: 4px;
  font-size: 12px;
  color: var(--mcmodder-color-text-dark2);
  word-break: break-all;
}
.mcmodder-jsoncard-reg {
  margin-top: 6px;
  max-width: 100%;
  font-size: 12px;
  color: var(--mcmodder-color-text-dark2);
}
.mcmodder-jsoncard-reg code {
  display: block;
  box-sizing: border-box;
  max-width: 100%;
  margin-top: 2px;
  padding: 3px 6px;
  color: var(--mcmodder-color-text);
  background-color: var(--mcmodder-color-background-dark1);
  border: 1px solid var(--mcmodder-color-background-dark2);
  border-radius: 4px;
  font-family: var(--mcmodder-font-monospace);
  font-size: 11px;
  line-height: 1.45;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-all;
  user-select: all;
}
.mcmodder-jsoncard-fields {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: 4px 8px;
  font-size: 12px;
}
.mcmodder-jsoncard-field {
  display: contents;
}
.mcmodder-jsoncard-field-label {
  color: var(--mcmodder-color-text-dark2);
}
.mcmodder-jsoncard-field-value {
  min-width: 0;
  color: var(--mcmodder-color-text);
  word-break: break-all;
}
.mcmodder-jsoncard-field-value img {
  margin-bottom: 0;
  width: 32px;
  height: 32px;
  image-rendering: pixelated;
}
.mcmodder-jsoncard-action {
  margin-top: 8px;
  text-align: right;
}
.mcmodder-viewer-row-action {
  cursor: var(--mcmodder-cursor-hand);
}
.mcmodder-recipecard-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px dashed var(--mcmodder-color-background-dark2);
}
.mcmodder-recipecard-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--mcmodder-color-primary-dark2);
}
.mcmodder-recipecard-gui {
  padding: 2px 6px;
  color: var(--mcmodder-color-text);
  background-color: var(--mcmodder-color-background-dark1);
  border: 1px solid var(--mcmodder-color-background-dark2);
  border-radius: 4px;
  font-family: var(--mcmodder-font-monospace);
  font-size: 11px;
  overflow-wrap: anywhere;
}
.mcmodder-jsoncard-details {
  margin-top: 8px;
  padding-top: 6px;
  border-top: 1px dashed var(--mcmodder-color-background-dark2);
}
.mcmodder-jsoncard-details > summary {
  cursor: var(--mcmodder-cursor-hand);
  color: var(--mcmodder-color-text-dark2);
  font-size: 12px;
  user-select: none;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
}
.mcmodder-jsoncard-raw {
  margin: 6px 0 0;
  padding: 10px;
  max-height: 340px;
  overflow: auto;
  color: var(--mcmodder-color-text-dark2);
  background-color: var(--mcmodder-color-background-dark1);
  border: 1px solid var(--mcmodder-color-background-dark2);
  border-radius: 6px;
  font-family: var(--mcmodder-font-monospace);
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-all;
}
</style>
