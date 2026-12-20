<template>
  <div :id="id" class="mcmodder-text-editor">
    <div class="mcmodder-editor-header">
      <div class="title">
        <i class="fa" :class="icon" />
        {{ title }}
        <span
          v-show="requireRefresh && !sizeWarning"
          class="refresh-text badge-row"
          @click="onRefresh"
        >
          <span class="text-danger">
            <i class="fa fa-rotate-left" />
            轻触刷新
          </span>
        </span>
      </div>
    </div>
    <div
      v-if="status"
      class="mcmodder-editor-status"
      :class="`mcmodder-editor-status-${status.type}`"
    >
      <template v-if="status.type === 'loading'">
        <i class="fa fa-pulse fa-spinner" />
        <span class="mcmodder-editor-status-text">{{ status.message }}</span>
      </template>
      <template v-else>
        <i class="fa fa-exclamation-triangle" />
        <span class="mcmodder-editor-status-text"><strong>哎呀！</strong>{{ status.message }}</span>
        <div class="mcmodder-editor-status-opt">
          <button class="btn btn-sm" :class="`btn-${status.type}`" @click="onRetry">
            <i class="fa fa-refresh" />
            重试
          </button>
          <button class="btn btn-sm" :class="`btn-${status.type}`" @click="onHide">
            <i class="fa fa-eye-slash" />
            隐藏
          </button>
        </div>
      </template>
    </div>
    <div v-if="sizeWarning" class="mcmodder-editor-size-warning">
      <div class="mcmodder-editor-size-warning-content">
        <span class="mcmodder-editor-size-warning-title">警告</span>
        <span class="mcmodder-editor-size-warning-text"
          >当前编辑器内容较多，可能需要花费大量的时间来加载... 是否继续？</span
        >
        <button class="btn btn-warning" @click="onCloseSizeWarning">仍要启用</button>
        <button class="btn" @click="onDisable">关闭此编辑器</button>
      </div>
    </div>
    <div v-show="!sizeWarning" class="mcmodder-editor-container">
      <div v-once ref="containerRef" class="mcmodder-editor-inner" />
    </div>
  </div>
</template>

<script setup lang="ts">
import CodeMirror from "codemirror";
import { markRaw, nextTick, onMounted, ref, shallowRef, useTemplateRef } from "vue";

interface Props {
  /** 编辑器容器上的 `id` 属性 */
  id: string;
  /** 在编辑器标题栏上显示的图标代码，置于文本之前 */
  icon: string;
  /** 在编辑器标题栏上显示的文本 */
  title: string;
  /** 传递给组件内部 CodeMirror 编辑器的配置对象 */
  options: Parameters<typeof CodeMirror>[1];
  /** 组件挂载时，决定是否需要先弹警告窗口，而不立即加载内容，以优化性能 */
  shouldWarn?: () => boolean;
}
const props = defineProps<Props>();

const containerRef = useTemplateRef("containerRef");

/** 正文过大时的确认警告（与顶部状态条 `status` 无关） */
const sizeWarning = ref(false);
const requireRefresh = ref(false);
/** 编辑器附加状态条：`null` 表示不显示；加载中或加载失败时由外部通过 `setStatus` 设置 */
const status = ref<{ type: "loading" | "warning"; message: string } | null>(null);
const editor = shallowRef<ReturnType<typeof CodeMirror>>();

onMounted(() => {
  editor.value = markRaw(CodeMirror(containerRef.value!, props.options));
  if (props.shouldWarn?.()) {
    sizeWarning.value = true;
  } else {
    // 如果 `onLoad` 在当前编辑器字节数未超限时同步回调，那么一些事件监听方
    // 是没有办法拿到内部 CodeMirror 编辑器实例的，因此用 `nextTick` 强行转成异步
    nextTick(() => {
      emits("load");
    });
  }
});

function onRefresh() {
  requireRefresh.value = false;
  emits("refresh");
}

function onDisable() {
  emits("disable");
}

function onCloseSizeWarning() {
  sizeWarning.value = false;
  emits("load");
}

function onRetry() {
  emits("retry");
}

/** 隐藏状态条：只关闭提示，不改变外部加载状态（重新开启开关或再次触发加载时会重新出现） */
function onHide() {
  status.value = null;
  emits("hide");
}

/** 设置/清除状态条（`type` 传 `null` 即隐藏） */
function setStatus(type: "loading" | "warning" | null, message = "") {
  status.value = type ? { type, message } : null;
}

const emits = defineEmits<{
  refresh: [];
  disable: [];
  load: [];
  retry: [];
  hide: [];
}>();

defineExpose({
  editor: () => editor.value,
  requestRefresh: () => (requireRefresh.value = true),
  available: () => !sizeWarning.value && !!editor.value,
  setStatus,
});
</script>

<style lang="css">
.mcmodder-text-editor {
  display: flex;
  flex-direction: column;
}

.mcmodder-editor-header {
  background-image: linear-gradient(
    to bottom,
    var(--mcmodder-color-background),
    var(--mcmodder-color-primary-background)
  );
  border-bottom: 1px solid var(--mcmodder-color-primary-light);
  box-shadow: 0 1px 4px var(--mcmodder-color-primary-light-transparent2);
  width: 100%;
  height: 32px;
  flex-shrink: 0;
}

.mcmodder-editor-header.refresh-text {
  font-size: 14px;
}

.mcmodder-editor-status {
  display: flex;
  align-items: center;
  gap: var(--mcmodder-width-padding-3);
  padding: var(--mcmodder-width-padding-3) var(--mcmodder-width-padding-2);
  font-size: 14px;
  flex-shrink: 0;
  border-bottom: 1px solid var(--mcmodder-color-primary-light);
}

@media (max-width: 991px) {
  .mcmodder-editor-status {
    flex-direction: column;
  }
}

.mcmodder-editor-status-loading {
  color: var(--mcmodder-color-primary-dark2);
}

.mcmodder-editor-status-warning {
  color: var(--mcmodder-color-warning-dark2);
  background-color: var(--mcmodder-color-warning-transparent1);
}

.mcmodder-editor-status-text {
  flex: 1 1 auto;
}

.mcmodder-editor-status-opt {
  display: flex;
  gap: var(--mcmodder-width-padding-3);
}

.mcmodder-editor-container {
  display: flex;
  overflow: auto;
  flex: 1 1 auto;
  min-height: 0;
  height: auto;
}

.mcmodder-editor-inner {
  width: 100%;
}

.mcmodder-editor-size-warning-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--mcmodder-width-padding-3);
  min-height: 300px;
  margin: var(--mcmodder-width-padding-3);
  padding: 50px 10%;
  border-radius: var(--mcmodder-width-radius);
  border: 2px dashed var(--mcmodder-color-warning);
}

.mcmodder-editor-size-warning-title {
  font-size: 24px;
  font-weight: bold;
  color: var(--mcmodder-color-warning-dark2);
}

.mcmodder-editor-size-warning-text {
  color: var(--mcmodder-color-text-warning);
}

.mcmodder-editor-container .CodeMirror {
  color: var(--mcmodder-color-text);
  padding: 0.2em var(--mcmodder-width-padding-3);
  background-color: transparent;
  width: 100%;
  height: 100%;
}

.mcmodder-editor-container .CodeMirror-scroll {
  height: 100%;
}

.mcmodder-editor-container .CodeMirror span {
  font-family: monospace;
}

.mcmodder-editor-container .CodeMirror-cursor {
  border-color: var(--mcmodder-color-text);
}

.mcmodder-editor-container .CodeMirror-selected {
  background-color: var(--mcmodder-color-accent-transparent1);
}

.mcmodder-editor-container .CodeMirror-lines {
  line-height: 1.5em;
  font-size: 14px;
}
</style>
