<template>
  <div ref="rootRef" class="mcmodder-checkbox-group" role="group" :aria-label="title">
    <div v-for="(item, index) in items" :key="item.value" class="checkbox">
      <input
        :id="fullIDs[index]"
        type="checkbox"
        :value="item.value"
        :checked="checked.has(item.value)"
        :aria-label="item.text"
        :disabled="disabled"
        @change="onToggle(item.value, ($event.target as HTMLInputElement).checked)"
      />
      <label :for="fullIDs[index]">
        <SuggestionLabel :item="item" />
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, useTemplateRef } from "vue";
import { useInputBase } from "../../composables/useInputBase";
import type { InputProps } from "../../../types/props";
import SuggestionLabel from "../SuggestionLabel.vue";
import { Utils } from "../../../Utils.ts";

/**
 * 多选复选框组（`"checkboxGroup"` 的实现）。
 *
 * 值以**半角逗号分隔的字符串**在配置里存取（与 `userBlacklist` 等方法一致），
 * 便于复用既有的文本型配置读写与解析逻辑。`range` 提供「值 → 展示文案」的映射。
 */
interface Props extends InputProps<string[]> {
  id?: string;
  range: InputValueTextSet;
}

const props = withDefaults(defineProps<Props>(), {
  id: () => Utils.randStr(8),
});

const rootRef = useTemplateRef("rootRef");

const items = computed(() =>
  Object.entries(props.range).map(([value, label]) => {
    if (typeof label === "string") return { text: label, value };
    return { ...label, value, ...(label.isHtml ? { html: label.text } : undefined) };
  }),
);

const fullIDs = computed(() => {
  return items.value.map((item) => `settings-${props.id}-${item.value}`);
});

/** 由配置字符串解析出的选中集合 */
const checked = reactive(new Set<string>(props.value));

const { onChange, getInstance } = useInputBase({
  inputRef: rootRef,
  value: props.value,
  getDOMValue,
  onSuccessfulChange: props.onSuccessfulChange,
});

/** 把选中集合序列化回配置字符串（保持 `range` 的声明顺序，输出稳定） */
function getDOMValue() {
  return items.value.map((item) => item.value).filter((value) => checked.has(value));
}

function onToggle(value: string, isChecked: boolean) {
  if (isChecked) {
    checked.add(value);
  } else {
    checked.delete(value);
  }
  onChange();
}

defineExpose<InputControlRef<string[]>>({
  getInstance,
  getValue: () => getDOMValue(),
  setCurrentValue: (newValue) => {
    checked.clear();
    newValue.forEach((item) => checked.add(item));
  },
  setDisplayValue: () => {
    // 受控于 `:checked`，无需额外回填
  },
});
</script>

<style scoped>
.mcmodder-checkbox-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
}
</style>
