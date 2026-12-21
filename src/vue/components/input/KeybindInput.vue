<template>
  <input
    ref="inputRef"
    class="form-control mcmodder-keybind-input"
    :aria-label="title"
    :value="content"
    :disabled="disabled"
    @focus="onFocus"
    @keydown="onKeydown"
    @keyup="onKeyup"
    @blur="onBlur"
  />
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef } from "vue";
import { useInputBase } from "../../composables/useInputBase";
import { Utils } from "../../../Utils";
import type { InputProps } from "../../../types/props";

const props = defineProps<InputProps<Key>>();

const inputRef = useTemplateRef("inputRef");
const valueRef = shallowRef(props.value);

const { getInstance, getValue, setCurrentValue, setDisplayValue } = useInputBase({
  inputRef,
  value: props.value,
  validate,
  getDOMValue,
  setDOMValue,
  onSuccessfulChange: props.onSuccessfulChange,
});

/**
 * 按键值没有自由文本：`<input>` 上的 `value` 只是由 `valueRef` 反向渲染出的展示文案，
 * 真正的值只存在于 `valueRef`。因此取值 / 回填都必须落到它上面——
 * 若沿用底座缺省实现（读底座内部的值），`setCurrentValue` 校验并提交的会是修改前的旧值，
 * 按键修改永远写不进配置。
 */
function getDOMValue() {
  return valueRef.value;
}

function setDOMValue(value: Key) {
  valueRef.value = value;
}

const keyFinished = ref(true);
const keyQueue = ref(0);

function onFocus() {
  valueRef.value = {};
  keyQueue.value = 0;
  keyFinished.value = false;
}

function onKeydown(e: KeyboardEvent) {
  e.preventDefault();
  e.stopPropagation();
  if (e.key === valueRef.value?.key) return;
  if (e.key === "Escape") {
    inputRef.value!.blur();
    return;
  }
  valueRef.value = e;
  keyQueue.value++;
  if (e.metaKey && !["Control", "Alt", "Meta", "Shift"].includes(e.key)) {
    onKeyup(e);
  }
}

function onKeyup(e: KeyboardEvent) {
  e.preventDefault();
  if (--keyQueue.value) return;
  const d: Key = {},
    r = valueRef.value;
  if (!r) return;
  if (r.ctrlKey) d.ctrlKey = true;
  if (r.shiftKey) d.shiftKey = true;
  if (r.altKey) d.altKey = true;
  if (r.metaKey) d.metaKey = true;
  d.key = r.key;
  if (r.keyCode && r.keyCode >= 97 && r.keyCode <= 122) r.keyCode -= 32;
  d.keyCode = r.keyCode;
  setCurrentValue(d);
  keyFinished.value = true;
  inputRef.value!.blur();
}

function onBlur(e: Event) {
  e.preventDefault();
  if (!keyFinished.value) {
    setCurrentValue({});
    keyFinished.value = true;
  }
}

const content = computed(() => {
  if (!keyFinished.value && keyQueue.value === 0) {
    return "";
  }
  return Utils.keyToString(valueRef.value);
});

function validate(newValue: Key) {
  return {
    isok: true,
    final: newValue,
  };
}

defineExpose<InputControlRef<Key>>({
  getInstance,
  getValue,
  setCurrentValue,
  setDisplayValue,
});
</script>
