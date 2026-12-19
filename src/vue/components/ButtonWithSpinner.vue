<template>
  <button
    ref="btn"
    class="btn"
    :class="{ disabled: isDisabled }"
    :disabled="disabled || isDisabled"
    :aria-busy="isDisabled"
    @click="onButtonClick"
  >
    <slot />
    <i v-if="isDisabled" class="fa fa-pulse fa-spinner"></i>
  </button>
</template>

<script setup lang="ts">
import { ref, useTemplateRef } from "vue";

interface Props {
  onClick: (e: PointerEvent) => void | Promise<void>;
  disabled?: boolean;
}

const props = defineProps<Props>();

const btn = useTemplateRef("btn");
const isDisabled = ref(false);

function setLoading() {
  isDisabled.value = true;
}
function completeLoading() {
  isDisabled.value = false;
}

async function onButtonClick(e: PointerEvent) {
  if (props.disabled) return;
  setLoading();
  await props.onClick(e);
  completeLoading();
}

function click() {
  btn.value?.click();
}

defineExpose({
  click,
  setLoading,
  completeLoading,
});
</script>
