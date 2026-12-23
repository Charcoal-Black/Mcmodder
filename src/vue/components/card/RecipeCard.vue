<!-- eslint-disable vue/no-v-html -- 展示列名与配方字段值沿用表格的 displayRule HTML -->
<template>
  <div class="mcmodder-recipecard">
    <div class="mcmodder-recipecard-head">
      <span class="mcmodder-recipecard-title">合成表</span>
      <code class="mcmodder-recipecard-gui">{{ guiId || "∅" }}</code>
    </div>
    <div class="mcmodder-jsoncard-fields">
      <div v-for="key in keys" :key="key" class="mcmodder-jsoncard-field">
        <span class="mcmodder-jsoncard-field-label" v-html="columnOptions[key].name" />
        <span class="mcmodder-jsoncard-field-value" v-html="renderField(key)" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 合成表卡片主体：突出 GUI 标识，其余输入/输出/额外数据按展示列规则渲染 */
import { computed } from "vue";
import { type CardProps, renderCardField, toText, useCardState } from "./card.ts";

const props = defineProps<CardProps<Recipe>>();
const { state } = useCardState(props);
const guiId = computed(() => toText(state.value.data.gui_id));
const keys = computed(() => Object.keys(props.columnOptions).filter((key) => key !== "gui_id"));

function renderField(key: string) {
  return renderCardField(state.value.data, key, props.columnOptions);
}
</script>
