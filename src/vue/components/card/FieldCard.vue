<!-- eslint-disable vue/no-v-html -- 展示列名与字段值沿用表格的 displayRule HTML -->
<template>
  <div class="mcmodder-jsoncard-fields">
    <div v-for="key in keys" :key="key" class="mcmodder-jsoncard-field">
      <span class="mcmodder-jsoncard-field-label" v-html="columnOptions[key].name" />
      <span class="mcmodder-jsoncard-field-value" v-html="renderField(key)" />
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends TableAcceptable">
/** 通用字段卡片主体：按 columnOptions 逐列展示「列名 + 展示值」，作为没有专用卡片时的兜底 */
import { computed } from "vue";
import { type CardProps, renderCardField, useCardState } from "./card.ts";

const props = defineProps<CardProps<T>>();
const { state } = useCardState(props);
const keys = computed(() => Object.keys(props.columnOptions));

function renderField(key: string) {
  return renderCardField(state.value.data, key, props.columnOptions);
}
</script>
