<template>
  <DropdownMenuInput
    ref="viewDropdown"
    title="显示视图"
    :z-index="zIndex"
    :value="viewModeIndex"
    :range="viewModeMap"
    :on-successful-change="onViewModeChange"
    class="btn-sm mcmodder-viewer-dropdown"
    :disabled="disabled"
  />
</template>

<script setup lang="ts">
/**
 * 「显示视图」下拉控件：读写全局设置 `jsonViewMode`（0 = 表格视图，1 = 卡片视图）。
 * 把模式映射与设置同步封装在这里，JSON 框架本身不需要知道具体有哪些展示视图。
 */
import { computed, useTemplateRef, watch } from "vue";
import type { Mcmodder } from "../../../Mcmodder";
import DropdownMenuInput from "../input/DropdownMenuInput.vue";

const props = defineProps<{
  parent: Mcmodder;
  disabled?: boolean;
  zIndex?: number;
}>();

const configs = computed(() => props.parent.configRepository);
const viewModeRef = configs.value.getSettingsRef("jsonViewMode", 0 as 0 | 1);
const viewModeIndex = computed(() => (viewModeRef.value === 1 ? 1 : 0));
const viewModeMap: InputValueSet = { 0: "表格视图", 1: "卡片视图" };

const viewDropdown = useTemplateRef("viewDropdown");

watch(viewModeIndex, (index) => {
  viewDropdown.value?.setCurrentValue(index);
});

function onViewModeChange(info: InputValidInfo<number>) {
  if (!info.isok) return;
  configs.value.setSettings("jsonViewMode", info.final === 1 ? 1 : 0);
}
</script>

<style lang="css">
.btn.mcmodder-dropdown-button.mcmodder-viewer-dropdown {
  width: 120px;
}
</style>
