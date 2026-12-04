<template>
  <TextInput
    ref="textInput"
    :title="title"
    :value="value"
    :disabled="disabled"
    :on-successful-change="onSuccessfulChange"
  />
</template>

<script setup lang="ts">
/**
 * 带候选列表的文本输入：在 `TextInput` 外包一层，负责把自身登记进全局的 `InputListPopoverController`。
 *
 * 与 `DropdownMenuInput` 不同，这里**交互元素与输入元素是同一个**（`TextInput` 内部那个 input），
 * 因此无需传 `inputListBindElement`；props 直接充当 `InputListOption`（候选来源、别名等），
 * `InputList` 的匹配、补全、候选维护全部由 `TextInput` 自身的行为承接。
 */
import { onMounted, useTemplateRef, watch } from "vue";
import TextInput from "./TextInput.vue";
import { InputListPopoverController } from "../../../widget/popover/InputListPopoverController.ts";
import type { DropdownTextInputProps } from "../../../types/props";

const props = defineProps<Omit<DropdownTextInputProps, "type">>();
/** 内层 `TextInput` 组件实例（经它拿到真实的 input DOM） */
const inputRef = useTemplateRef("textInput");
/** 候选列表控制器（挂载时取到单例，供禁用时主动收起列表） */
let controller: InputListPopoverController | undefined;
/** 登记到控制器上的交互元素（即内层 input） */
let bindElement: HTMLElement | undefined;

onMounted(() => {
  // 登记的是最内层的 input：候选列表的 focus / 键盘 / 输入事件都挂在它上面
  bindElement = inputRef.value!.getInstance();
  controller = InputListPopoverController.instance;
  controller.add(bindElement as InputListBindElement, {
    type: "inputList",
    ...props,
    // 禁用时控制器不再打开列表（内层 input 的 disabled 属性是响应式的，这里只是把意图说清楚）
    isDisabled: () => props.disabled ?? false,
  });
});

// 控件被禁用时立刻收起已打开的列表：否则可以继续点击候选项，把值改到禁用控件上
watch(
  () => props.disabled,
  (disabled) => {
    if (disabled && bindElement !== undefined) {
      controller?.closeIfServing(bindElement);
    }
  },
);

defineExpose<InputControlRef<string>>({
  getInstance: () => inputRef.value!.getInstance(),
  getValue: () => inputRef.value!.getValue(),
  setCurrentValue: (val) => inputRef.value!.setCurrentValue(val),
  setDisplayValue: (val) => inputRef.value!.setDisplayValue(val),
});
</script>
