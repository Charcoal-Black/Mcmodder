<template>
  <span ref="container" class="mcmodder-dropdown-container" :class="{ expanded: selected }">
    <input ref="valueInput" readonly class="hidden" :aria-hidden="true" @change="onChange" />
    <input
      ref="input"
      readonly
      class="btn mcmodder-dropdown-button"
      :class="props.class"
      :aria-label="title"
      :aria-haspopup="'listbox'"
      :aria-expanded="selected"
      :disabled="disabled"
      :value="content"
    />
  </span>
</template>

<script setup lang="ts">
/**
 * 下拉菜单式的枚举值选择器（`"dropdownMenu"` 的实现）：外观是一个只读按钮，
 * 展开后用全局的候选列表（`InputList`）来选值——**不自己实现下拉逻辑，而是复用候选列表**。
 *
 * # 交互元素 ≠ 输入元素（这里是重点）
 * 组件里有两个 input，职责完全不同：
 * - `ref="input"`（模板中的按钮）：**交互元素**。它被登记进 `InputListPopoverController`，
 *   负责触发候选列表；展开态由控制器回传的真实显隐驱动（`onVisibilityChange`），
 *   而不是靠 focus/blur 猜测——按钮保持焦点时弹出框也可能被关掉，两者并不等价；
 * - `ref="valueInput"`（模板中的隐藏 input）：**输入元素**。候选列表的一切输入逻辑都作用在它上面——
 *   值的读写、补全写回、以及 `useInputBase` 的校验流程（`getDOMValue` 从它取值、
 *   `@change` 触发 `onChange` 校验）。
 *
 * 登记时通过 `inputListBindElement` 把两者拆开、指向 `valueInput`，并用 `anchorElement` 让
 * 候选列表贴着可见的按钮定位；候选被采纳时写进的是 `valueInput` 的 `value`，
 * 再由 `content`（`range[值]`）反向渲染出按钮上的文案。
 * 若让两者合一，候选列表就会把「按钮」当作文本框来改写，`readonly` 的按钮将无法承载补全过程。
 */
import { computed, onMounted, ref, useTemplateRef, watch, type ClassValue } from "vue";
import { InputListPopoverController } from "../../../widget/popover/InputListPopoverController.ts";
import { useInputBase } from "../../composables/useInputBase.ts";
import type { InputProps } from "../../../types/props";

interface Props extends InputProps<number> {
  range: InputValueSet;
  zIndex?: number;
  class?: ClassValue;
}

const props = defineProps<Props>();
/** 外层容器（作为 `InputControlRef.getInstance` 返回的元素） */
const containerRef = useTemplateRef("container");
/** **交互元素**：可见的按钮，登记到 `InputListPopoverController` 的是它 */
const inputRef = useTemplateRef("input");
/** **输入元素**：隐藏的 input，候选列表与 `useInputBase` 的读写都作用在它上面 */
const valueInputRef = useTemplateRef("valueInput");

/** 手动向候选列表派发事件的函数（`add` 的返回值），用于补发该元素收不到的事件 */
let eventSender: ReturnType<typeof InputListPopoverController.instance.add>;
/** 候选列表控制器（挂载时取到单例，供禁用时主动收起列表） */
let controller: InputListPopoverController | undefined;
/** 是否处于展开态（决定按钮的 `.expanded` 样式）：由候选列表的真实显隐驱动 */
const selected = ref(false);

/** 按钮上显示的文案：按当前值从 `range` 里取（`range` 的值即展示用 HTML） */
const content = computed(() => {
  const item = props.range[valueRef.value];
  // 值已不在候选范围内（例如父组件刚删掉了对应条目、还没经 `setCurrentValue` 同步新值）：
  // 先显示空文案，避免整个组件在渲染阶段抛错
  if (item === undefined) return "";
  return typeof item === "string" ? item : item.text;
});

/**
 * 值与校验流程绑在**输入元素**（`valueInputRef`）上：取值走 `getDOMValue`，
 * 写入的 `input` 事件触发 `onChange` 校验；未通过时由 `useInputBase` 弹提示并回填当前值。
 */
const { valueRef, getValue, onChange } = useInputBase({
  inputRef: valueInputRef,
  value: props.value,
  getDOMValue,
  validate,
  onSuccessfulChange: props.onSuccessfulChange,
});

/** 从输入元素读取当前值（候选列表写回的是 `valueInput` 的 `value`，故这里是数字） */
function getDOMValue() {
  return Number(valueInputRef.value!.value);
}

onMounted(() => {
  // 登记交互元素（按钮），但把输入逻辑指向隐藏的 `valueInput`，定位锚点也用按钮
  controller = InputListPopoverController.instance;
  eventSender = controller.add(inputRef.value!, {
    type: "inputList",
    inputListBindElement: valueInputRef.value!,
    anchorElement: inputRef.value!,
    ...(props.zIndex ? { zIndex: props.zIndex } : undefined),
    closeWhenClickAgain: true,
    // 按钮被禁用时控制器不再打开列表（按钮的 disabled 属性是响应式的，这里只是把意图说清楚）
    isDisabled: () => props.disabled ?? false,
    // 展开态只认候选列表的真实显隐：点按钮收起、点外部关闭时都会收到 false
    onVisibilityChange: (visible) => {
      selected.value = visible;
    },
    // 枚举选择是「列出全部」而非「按输入过滤」，不做拼音匹配
    alwaysShowAllSuggestions: true,
    // 将下拉列表的默认选项设置为当前内存态的对应数值
    defaultSelectionProvider: getValue,
    // 不提供 onModifySuggestion → 候选列表不显示新增 / 删除 / 改名按钮
    suggestionManager: {
      onInitSuggestion: () =>
        Object.entries(props.range).map(([value, label]) => {
          if (typeof label === "string") return { text: label, value };
          return { ...label, value, ...(label.isHtml ? { html: label.text } : undefined) };
        }),
    },
  });
});

// 控件被禁用时立刻收起已打开的列表：否则可以继续点击候选项，把值改到禁用控件上
watch(
  () => props.disabled,
  (disabled) => {
    if (disabled && inputRef.value) {
      controller?.closeIfServing(inputRef.value);
    }
  },
);

/** 校验：采纳的候选必须是 `range` 中的键（正常流程下必然成立，此处兜底非法写入） */
function validate(newValue: number) {
  if (Object.keys(props.range).map(Number).includes(newValue))
    return {
      isok: true,
      final: newValue,
    };
  return {
    isok: false,
    msg: "你干~~嘛~~~哈哈哎~哟。",
  };
}

/** 对外暴露的元素：整个容器（含按钮与隐藏 input） */
function getInstance() {
  return containerRef.value!;
}

/** 直接改值并刷新显示（不触发 `onSuccessfulChange` 回调） */
function setCurrentValue(val: number) {
  valueRef.value = val;
  setDisplayValue(val);
}

/**
 * 刷新按钮上显示的值，并补发一次 `input` 事件。
 * 候选列表采纳某项时只改了隐藏 input 的 `value` 并派发 `input` / `change`，
 * 这里把同一事件也转交给候选列表，使匹配状态同步刷新（值未变时列表内容不变）。
 */
function setDisplayValue(val: number) {
  inputRef.value!.value = val.toString();
  eventSender("input");
}

defineExpose<InputControlRef<number>>({
  getInstance,
  getValue,
  setCurrentValue,
  setDisplayValue,
});
</script>
