<template>
  <div class="mcmodder-quick-edit">
    <div class="mcmodder-quick-edit-toolbar">
      <div class="mcmodder-quick-edit-toolbar-options">
        <CheckboxInput
          title="使用 CodeMirror 语法高亮"
          :value="
            props.parent.configRepository.getSettings('preferredItemEditFormCodeMirror') ?? false
          "
          :with-label="true"
          :on-successful-change="onToggleCodeMirror"
        />
        <CheckboxInput
          title="启用文本对比"
          :value="
            props.parent.configRepository.getSettings('preferredItemEditFormTextCompare') ?? false
          "
          :with-label="true"
          :on-successful-change="onToggleTextCompare"
        />
        <button
          type="button"
          class="btn btn-sm mcmodder-quick-edit-restore"
          :disabled="raw === initialRaw"
          title="恢复到初始载荷内容"
          @click="onRestore"
        >
          <i class="fa fa-undo" />
          还原
        </button>
      </div>
      <span class="text-muted">直接编辑下方 JSON 载荷，提交前会自动检查载荷格式与内容规范~</span>
    </div>
    <div
      class="mcmodder-quick-edit-body"
      :class="{ 'mcmodder-quick-edit-body--with-compare': useTextCompare }"
    >
      <div class="mcmodder-quick-edit-editor">
        <textarea
          v-show="!useCodeMirror"
          ref="textareaRef"
          v-model="raw"
          class="form-control mcmodder-monospace mcmodder-quick-edit-textarea"
          spellcheck="false"
          aria-label="资料编辑载荷 JSON"
          @keydown="onKeydown"
        />
        <div
          v-show="useCodeMirror"
          ref="codeMirrorContainer"
          class="mcmodder-quick-edit-codemirror-container"
        />
      </div>
      <div v-if="useTextCompare" class="mcmodder-quick-edit-compare">
        <p v-if="compareRaw === initialRaw" class="mcmodder-quick-edit-compare-empty text-muted">
          当前内容与初始载荷一致，暂无差异~
        </p>
        <TextComparator
          :parent="parent"
          :text-a="initialRaw"
          :text-b="compareRaw"
          :z-index="1051"
        />
      </div>
    </div>
    <ItemJsonAutofill :parent="parent" :editor-data="editorData" @auto-fill="onAutoFill" />
    <div class="mcmodder-quick-edit-result" aria-live="polite">
      <p v-if="parseError" class="text-danger"><i class="fa fa-times-circle" />{{ parseError }}</p>
      <template v-else-if="checkResult">
        <p
          v-for="(message, index) in checkResult.error"
          :key="`error-${index}`"
          class="text-danger"
        >
          <i class="fa fa-times-circle" />{{ message }}
        </p>
        <p
          v-for="(message, index) in checkResult.warning"
          :key="`warning-${index}`"
          class="text-warning"
        >
          <i class="fa fa-warning" />{{ message }}
        </p>
        <p v-for="(message, index) in checkResult.info" :key="`info-${index}`" class="text-info">
          <i class="fa fa-wrench" />{{ message }}
        </p>
      </template>
      <p v-if="notice" :class="noticeClass">
        <i class="fa" :class="noticeIcon" />{{ notice.text }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import CodeMirror from "codemirror";
import "codemirror/mode/javascript/javascript.js";
import {
  computed,
  markRaw,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import { ItemEditRules } from "../../../editrule/ItemEditRules.ts";
import type { Mcmodder } from "../../../Mcmodder.ts";
import CheckboxInput from "../input/CheckboxInput.vue";
import ItemJsonAutofill from "../ItemJsonAutofill.vue";
import TextComparator from "../TextComparator.vue";
import { Utils } from "../../../Utils.ts";

interface Props {
  parent: Mcmodder;
  data: McmodItemEditorData;
}

interface Notice {
  type: "error" | "warning" | "info" | "success";
  text: string;
}

const props = defineProps<Props>();

const initialRaw = JSON.stringify(props.data, null, 2);
const raw = ref(initialRaw);
const textareaRef = useTemplateRef("textareaRef");
const useCodeMirror = ref(
  props.parent.configRepository.getSettings("preferredItemEditFormCodeMirror") ?? false,
);
const useTextCompare = ref(
  props.parent.configRepository.getSettings("preferredItemEditFormTextCompare") ?? false,
);
/**
 * 对比栏实际使用的载荷文本：尾沿防抖，避免连续输入时逐键重算整份载荷的差异。
 * 与 `AdvancedUEditor` 的预览刷新同理，只在用户停手后渲染一次。
 */
const compareRaw = ref(initialRaw);
const flushCompareRaw = () => {
  compareRaw.value = raw.value;
};
const scheduleCompareRaw = Utils.debounce(flushCompareRaw, 300);
const parseError = ref<string | null>(null);
const checkResult = shallowRef<VerifyCheckResult | null>(null);
const notice = shallowRef<Notice | null>(null);
/**
 * 上次因存在警告而暂停提交时的载荷文本。
 * 载荷原样不变时再次提交视为用户已确认警告；内容一旦变动就需要重新确认。
 */
let warningAcknowledgedRaw: string | null = null;

const codeMirrorContainer = useTemplateRef("codeMirrorContainer");
const codeMirror = shallowRef<ReturnType<typeof CodeMirror> | null>(null);

const noticeClass = computed(() => {
  if (!notice.value) return "";
  return {
    error: "text-danger",
    warning: "text-warning",
    info: "text-info",
    success: "text-success",
  }[notice.value.type];
});

const noticeIcon = computed(() => {
  if (!notice.value) return "";
  return {
    error: "fa-times-circle",
    warning: "fa-warning",
    info: "fa-wrench",
    success: "fa-check-circle",
  }[notice.value.type];
});

watch(raw, () => {
  warningAcknowledgedRaw = null;
  parseError.value = null;
  checkResult.value = null;
  notice.value = null;
  scheduleCompareRaw();
  if (codeMirror.value && codeMirror.value.getValue() !== raw.value) {
    codeMirror.value.setValue(raw.value);
  }
});

watch(
  useCodeMirror,
  async (enabled) => {
    if (!enabled) return;
    await nextTick();
    if (!codeMirror.value) {
      const container = codeMirrorContainer.value;
      if (!container) return;
      const instance = markRaw(
        CodeMirror(container, {
          value: raw.value,
          mode: { name: "javascript", json: true },
          theme: "mcmodder",
          // lineNumbers: true,
          // lineWrapping: true,
          tabSize: 2,
          indentUnit: 2,
        }),
      );
      instance.on("change", () => {
        const value = instance.getValue();
        if (raw.value !== value) raw.value = value;
      });
      codeMirror.value = instance;
    } else {
      codeMirror.value.refresh();
    }
    codeMirror.value.focus();
  },
  { immediate: true },
);

/** 普通 textarea 的 Tab 键行为：插入两个空格，与 CodeMirror 的缩进宽度一致 */
function onKeydown(event: Event) {
  const textarea = event.target as HTMLTextAreaElement | null;
  if (
    !(event instanceof KeyboardEvent) ||
    textarea === null ||
    event.target !== textareaRef.value ||
    event.key !== "Tab" ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey
  ) {
    return;
  }
  event.preventDefault();

  const indent = "  ";
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const cursor = start + indent.length;
  textarea.value = textarea.value.slice(0, start) + indent + textarea.value.slice(end);
  textarea.setSelectionRange(cursor, cursor);
  raw.value = textarea.value;
}

function onToggleCodeMirror(info: InputValidInfo<boolean>) {
  if (!info.isok || info.final === undefined) return;
  props.parent.configRepository.setSettings("preferredItemEditFormCodeMirror", info.final);
  useCodeMirror.value = info.final;
}

function onToggleTextCompare(info: InputValidInfo<boolean>) {
  if (!info.isok || info.final === undefined) return;
  props.parent.configRepository.setSettings("preferredItemEditFormTextCompare", info.final);
  useTextCompare.value = info.final;
  // 面板刚挂载时不该等待防抖，直接把当前载荷交给对比组件
  flushCompareRaw();
}

/** 把当前载荷恢复为打开弹窗时的初始内容 */
function onRestore() {
  if (raw.value === initialRaw) return;
  raw.value = initialRaw;
  flushCompareRaw();
  focus();
}

/** 校验当前载荷格式是否正确，不校验具体信息。 */
function editorData() {
  let payload;
  try {
    payload = Utils.parsePayload(raw.value);
  } catch (err) {
    parseError.value = err instanceof Error ? err.message : String(err);
    return null;
  }
  return payload;
}

/**
 * 校验当前载荷并返回可提交的数据。
 *
 * 解析失败、内容存在 error 级问题或用户尚未确认警告时返回 `null`，并在组件内展示原因。
 */
function prepareSubmit(): McmodItemEditorData | null {
  parseError.value = null;
  checkResult.value = null;
  notice.value = null;

  let payload = editorData();
  if (payload === null) return null;

  let result: VerifyCheckResult;
  try {
    // `isAdd` 恒真，此参数只是鉴于后台审核时只展示发生改动的字段而设计
    result = ItemEditRules.check(payload["item-data"], true);
  } catch (err) {
    parseError.value = `检查载荷内容时遇到问题：${err instanceof Error ? err.message : String(err)}`;
    return null;
  }
  checkResult.value = result;

  if (result.error.length > 0) {
    notice.value = { type: "error", text: "载荷存在错误项，请修正后再次提交..." };
    return null;
  }

  if (result.warning.length > 0 && warningAcknowledgedRaw !== raw.value) {
    warningAcknowledgedRaw = raw.value;
    notice.value = {
      type: "warning",
      text: "载荷存在警告项，请确认内容无误后再次提交...",
    };
    return null;
  }

  return payload;
}

function setSubmitStatus(type: Notice["type"], message: string) {
  notice.value = { type, text: message };
}

function refreshCodeMirror() {
  codeMirror.value?.refresh();
}

/**
 * 清除 textarea 上的内联高度。
 *
 * 纵向拖拽会把高度写成内联 px 样式，优先级高于对比布局里的 `height: 100%` 与窄屏的 `32vh`，
 * 使编辑区超出外层等高容器、下方留下空隙；开启对比或切回横向布局时清掉，交还给样式表。
 */
function clearTextareaInlineHeight() {
  textareaRef.value?.style.removeProperty("height");
}

watch(useTextCompare, async (enabled) => {
  if (enabled) clearTextareaInlineHeight();
  await nextTick();
  codeMirror.value?.refresh();
});

function onWindowResize() {
  // 窄屏拖拽过的行内高度，在切回横向布局时会压过 height: 100%
  if (useTextCompare.value && window.matchMedia("(min-width: 992px)").matches) {
    clearTextareaInlineHeight();
  }
  codeMirror.value?.refresh();
}

onMounted(() => {
  window.addEventListener("resize", onWindowResize);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", onWindowResize);
});

function focus() {
  if (codeMirror.value) {
    codeMirror.value.focus();
  } else {
    textareaRef.value?.focus();
  }
}

function onAutoFill(item: Item) {
  const current = editorData();
  if (current === null) return;
  const data = Utils.itemToEditorData(item)["item-data"];
  Utils.deleteNullishProperties(data); // 防止空字段覆盖原有字段
  delete data.type; // 后台可以批量修改分类
  Object.assign(current["item-data"], data);
  // 实体图标没有小图标：归一化显式写入空串时清掉原有小图标，避免被空字段保护逻辑保留下来
  if ("smallIcon" in item && !item.smallIcon) delete current["item-data"]["icon-32x-data"];
  raw.value = JSON.stringify(current, null, 2);
}

defineExpose({
  prepareSubmit,
  setSubmitStatus,
  refreshCodeMirror,
  focus,
});
</script>

<style lang="css">
.mcmodder-quick-edit-modal .modal-dialog {
  width: calc(100% - 2em);
  max-width: 80em;
  margin: 1.75rem auto;
}

.mcmodder-quick-edit {
  text-align: left;
  font-size: 14px;
}

.mcmodder-quick-edit-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5em 1em;
  margin-bottom: var(--mcmodder-width-padding-3);
}

.mcmodder-quick-edit-toolbar .checkbox {
  margin: 0;
}

.mcmodder-quick-edit-toolbar-options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5em 1em;
}

.mcmodder-quick-edit-toolbar-options label {
  margin-bottom: 0;
}

.mcmodder-quick-edit-restore {
  display: inline-flex;
  align-items: center;
  gap: 0.35em;
}

.mcmodder-quick-edit-body {
  display: flex;
  align-items: stretch;
  gap: var(--mcmodder-width-padding-2);
}

.mcmodder-quick-edit-editor,
.mcmodder-quick-edit-compare {
  flex: 1 1 0;
  min-width: 0;
}

/* 横向排列时由外层统一给出高度，两侧再各自撑满。
   若对比栏另设 55vh，而编辑框被用户拖拽改变高度，二者就会一高一低、下方留出大片空白。 */
.mcmodder-quick-edit-body--with-compare {
  height: 55vh;
  min-height: 320px;
}

.mcmodder-quick-edit-body--with-compare .mcmodder-quick-edit-editor,
.mcmodder-quick-edit-body--with-compare .mcmodder-quick-edit-compare {
  height: 100%;
  min-height: 0;
}

.mcmodder-quick-edit-body--with-compare .mcmodder-quick-edit-textarea.form-control,
.mcmodder-quick-edit-body--with-compare .mcmodder-quick-edit-codemirror-container {
  height: 100%;
  min-height: 0;
}

.mcmodder-quick-edit-body--with-compare .mcmodder-quick-edit-textarea.form-control {
  /* 拖拽会改掉内联高度，与「两侧等高」冲突，开启对比时禁用 */
  resize: none;
}

.mcmodder-quick-edit-compare {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.mcmodder-quick-edit-compare-empty {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 1em;
  border: 1px dashed var(--mcmodder-color-primary-light);
  border-radius: var(--mcmodder-width-radius);
  background-color: var(--mcmodder-color-background-transparent);
  text-align: center;
}

.mcmodder-quick-edit .mcmodder-quick-edit-compare .mcmodder-text-area {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.mcmodder-quick-edit .mcmodder-quick-edit-compare .mcmodder-text-result {
  flex: 1 1 auto;
  min-height: 0;
  max-height: none;
  margin: 4px 0 0;
}

.mcmodder-quick-edit-textarea.form-control {
  display: block;
  height: 55vh;
  min-height: 320px;
  resize: vertical;
  font-size: 13px;
  line-height: 1.5;
  white-space: pre;
  overflow: auto;
  padding: 0.4em 0.7em;
}

.mcmodder-quick-edit-codemirror-container {
  height: 55vh;
  min-height: 320px;
  overflow: hidden;
  border: 1px solid var(--mcmodder-color-primary-light);
  border-radius: var(--mcmodder-width-radius);
  background-color: var(--mcmodder-color-background);
}

.mcmodder-quick-edit-codemirror-container .CodeMirror {
  height: 100%;
  font-size: 13px;
  line-height: 1.5;
  color: var(--mcmodder-color-text);
  background-color: transparent;
}

.mcmodder-quick-edit-codemirror-container .CodeMirror-scroll {
  height: 100%;
}

.mcmodder-quick-edit-codemirror-container .CodeMirror-gutters {
  border-right-color: var(--mcmodder-color-primary-light);
  background-color: var(--mcmodder-color-background-dark1);
}

.mcmodder-quick-edit-codemirror-container .CodeMirror-linenumber {
  color: var(--mcmodder-color-text-dark2);
}

.mcmodder-quick-edit-result {
  max-height: 20vh;
  margin-top: var(--mcmodder-width-padding-3);
  overflow-y: auto;
}

.mcmodder-quick-edit-result p {
  display: flex;
  align-items: flex-start;
  gap: 0.4em;
  margin: 0 0 0.3em;
  line-height: 1.5;
  text-align: left;
}

.mcmodder-quick-edit-result p:last-child {
  margin-bottom: 0;
}

.mcmodder-quick-edit-result p > i {
  flex-shrink: 0;
  margin-top: 0.25em;
}

@media (max-width: 991px) {
  .mcmodder-quick-edit-body--with-compare {
    flex-direction: column-reverse;
    height: auto;
    min-height: 0;
  }

  .mcmodder-quick-edit-body--with-compare .mcmodder-quick-edit-editor,
  .mcmodder-quick-edit-body--with-compare .mcmodder-quick-edit-compare {
    flex: 0 0 auto;
    height: auto;
  }

  .mcmodder-quick-edit-body--with-compare .mcmodder-quick-edit-compare {
    height: 26vh;
    min-height: 150px;
  }

  .mcmodder-quick-edit-body--with-compare .mcmodder-quick-edit-textarea.form-control,
  .mcmodder-quick-edit-body--with-compare .mcmodder-quick-edit-codemirror-container {
    height: 32vh;
    min-height: 200px;
  }

  .mcmodder-quick-edit-body--with-compare .mcmodder-quick-edit-textarea.form-control {
    resize: vertical;
  }
}
</style>
