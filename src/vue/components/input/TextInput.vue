<template>
  <input
    ref="inputRef"
    class="form-control"
    :placeholder="title + '..'"
    :aria-label="title"
    :disabled="disabled"
    @change="onChange"
  />
</template>

<script setup lang="ts">
import { useTemplateRef, watch } from "vue";
import { useInputBase } from "../../composables/useInputBase";
import type { InputProps } from "../../../types/props";

const props = defineProps<InputProps<string>>();

const inputRef = useTemplateRef("inputRef");

const { valueRef, onChange, getInstance, getValue, setCurrentValue, setDisplayValue } =
  useInputBase({
    inputRef,
    value: props.value,
    getDOMValue,
    setDOMValue,
    onSuccessfulChange: props.onSuccessfulChange,
  });

// 外部修改配置（如重置为默认值、跨标签页同步）时同步输入框与内部值
watch(
  () => props.value,
  (value) => {
    if (value === valueRef.value) return;
    valueRef.value = value;
    setDisplayValue(value);
  },
);

function getDOMValue() {
  return inputRef.value!.value;
}

function setDOMValue(value: string) {
  inputRef.value!.value = value;
}

defineExpose<InputControlRef<string>>({
  getInstance,
  getValue,
  setCurrentValue,
  setDisplayValue,
});
</script>
