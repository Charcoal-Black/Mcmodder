<template>
  <div class="mcmodder-changelog-cover">
    <span class="mcmodder-changelog-title">啊哈哈哈、更新来咯！</span>
    <span class="mcmodder-changelog-subtitle">
      <span class="mcmodder-common-danger">{{ Values.mcmodderVersion }}</span>
      &nbsp;→&nbsp;
      <span class="mcmodder-common-light">{{ latestVersion }}</span>
    </span>
  </div>
  <!-- 更新日志为 Markdown 渲染后的 HTML，保留 <del>/<b>/<code> 等排版标签 -->
  <!-- eslint-disable-next-line vue/no-v-html -- 入参为 useSanitizedHTML 清洗后的结果 -->
  <div class="mcmodder-changelog-content common-text" v-html="safeChangelog"></div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from "vue";
import { Values } from "../../Values";
import { useSanitizedHTML } from "../composables/useSanitizedHTML";
import { Utils } from "../../Utils";

interface Props {
  latestVersion: string;
  changelog: string;
}

const props = defineProps<Props>();

const STYLE = "mcmodder-changelog-style";

onMounted(() => {
  const bg = Values.assets.bg[Math.floor(Math.random() * Values.assets.bg.length)];
  Utils.addStyle({
    value: `
    .mcmodder-changelog-cover,
    .mcmodder-changelog-model {
      background-image: url(${bg});
    }
  `,
    id: STYLE,
  });
});

onUnmounted(() => {
  $(`#${STYLE}`).remove();
});

/** 更新日志含 Markdown 渲染出的排版标签，绑定 `v-html` 前统一过一遍 sanitizeHTML */
const safeChangelog = useSanitizedHTML(() => props.changelog);
</script>

<style lang="css">
.mcmodder-changelog-model {
  background-size: cover;
  background-blend-mode: lighten;
  background-position: 50% 50%;
}
html.dark .mcmodder-changelog-model {
  background-blend-mode: darken;
}
.mcmodder-changelog-cover {
  width: 100%;
  display: inline-block;
  aspect-ratio: 16 / 9;
  background-position-y: 100%;
  background-size: 100%;
  position: relative;
}
.mcmodder-changelog-title {
  position: absolute;
  bottom: 1em;
  right: 0;
  color: white;
  text-shadow: 3px 3px 1px var(--mcmodder-color-text-shadow-strong);
  font-size: 1.875em;
}
.mcmodder-changelog-subtitle {
  position: absolute;
  bottom: 0.7em;
  right: 0.5em;
  color: white;
}
.mcmodder-changelog-content {
  max-height: 300px;
  overflow: scroll;
  text-align: left;
  font-size: 14px;
}
.mcmodder-changelog li {
  margin-left: 2em;
}
.mcmodder-changelog ul li {
  list-style-type: disc;
}
</style>
