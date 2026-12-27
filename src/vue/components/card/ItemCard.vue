<!-- eslint-disable vue/no-v-html -- 名称与展示值沿用表格的格式化 HTML -->
<template>
  <div class="mcmodder-jsoncard-top">
    <div class="mcmodder-jsoncard-thumbs">
      <img
        v-if="largeIconSrc && !largeIconFailed"
        class="mcmodder-jsoncard-icon"
        :src="largeIconSrc"
        alt=""
        @error="largeIconFailed = true"
      />
      <div v-else class="mcmodder-jsoncard-noicon">无图标</div>
      <img
        v-if="smallIconSrc && !smallIconFailed"
        class="mcmodder-jsoncard-icon sm"
        :src="smallIconSrc"
        alt=""
        @error="smallIconFailed = true"
      />
    </div>
    <div class="mcmodder-jsoncard-info">
      <div v-if="name" class="mcmodder-jsoncard-name" v-html="nameHtml" />
      <div class="mcmodder-jsoncard-sub" v-html="englishNameHtml" />
      <div v-if="metaText" class="mcmodder-jsoncard-meta">{{ metaText }}</div>
      <div v-if="registerName" class="mcmodder-jsoncard-reg">
        注册名：<code>{{ registerName }}</code>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 物品卡片主体：按交付预览页布局展示图标、名称、英文名、概要信息与注册名 */
import { computed, ref, watch } from "vue";
import { Utils } from "../../../Utils.ts";
import { type CardProps, toIconSrc, toText, useCardState } from "./card.ts";

const props = defineProps<CardProps<Item>>();
const { state } = useCardState(props);

const name = computed(() => toText(state.value.data.name));
const nameHtml = computed(() => Utils.getFormattedCodeDecoratedHTML(name.value));
const englishName = computed(() => toText(state.value.data.englishName));
const englishNameHtml = computed(() =>
  englishName.value ? Utils.getFormattedCodeDecoratedHTML(englishName.value) : "",
);
const registerName = computed(() => toText(state.value.data.registerName));

const metaText = computed(() => {
  const data = state.value.data;
  const parts: string[] = [];
  const type = toText(data.type);
  if (type) parts.push(type);
  // const reg = toText(data.registerName);
  // if (reg) parts.push(reg);

  const stackSize = data.maxStackSize ?? data.maxStacksSize;
  if (stackSize !== undefined && stackSize !== null && stackSize !== "") {
    parts.push(`堆叠 ${stackSize}`);
  }
  const durability = data.maxDurability;
  if (durability !== undefined && durability !== null && durability !== "") {
    parts.push(`耐久 ${durability}`);
  }
  const creativeTab = toText(data.creativeTabName ?? data.CreativeTabName);
  if (creativeTab) parts.push(`创造栏 ${creativeTab}`);
  return parts.join(" · ");
});

const largeIconSrc = computed(() => toIconSrc(state.value.data.largeIcon));
const smallIconSrc = computed(() => toIconSrc(state.value.data.smallIcon));
const largeIconFailed = ref(false);
const smallIconFailed = ref(false);
watch(largeIconSrc, () => {
  largeIconFailed.value = false;
});
watch(smallIconSrc, () => {
  smallIconFailed.value = false;
});
</script>
