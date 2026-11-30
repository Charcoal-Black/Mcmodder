<template>
  <span class="mcmodder-suggestionlabel">
    <template v-if="item.text && item.noEscape">
      <!-- eslint-disable-next-line vue/no-v-html -->
      <span v-if="item.isHtml" v-html="item.text" />
      <span v-else v-text="item.text" />
    </template>
    <template v-else-if="item.text !== undefined">
      <!-- eslint-disable-next-line vue/no-v-html -->
      <span v-if="item.isHtml" v-html="item.text" />
      <span v-else v-text="item.text" />
    </template>
    <span v-else>
      <MatchedText v-if="rated(item)" :text="item.value" :ranges="[item.ranges?.value]" />
      <template v-else>{{ item.value }}</template>
    </span>
    <span v-if="item.desc" class="desc">
      <MatchedText v-if="rated(item)" :text="item.desc" :ranges="[item.ranges?.desc]" />
      <template v-else>{{ item.value }}</template>
    </span>
    <span v-if="item.text === undefined && item.showValue" class="value">
      &nbsp;
      {{ item.value }}
    </span>
    <span v-if="item.alias !== undefined" class="alias">
      <span v-for="(alias, aliasIndex) in item.alias" :key="aliasIndex">
        <MatchedText v-if="rated(item)" :text="alias" :ranges="[item.ranges?.alias[aliasIndex]]" />
        <template v-else>{{ item.value }}</template>
      </span>
    </span>
  </span>
</template>

<script setup lang="ts">
import MatchedText from "./MatchedText";

interface Props {
  item: InputSuggestion | InputRatedSuggestion;
}
defineProps<Props>();

function rated(item: Props["item"]): item is InputRatedSuggestion {
  return "range" in item;
}
</script>

<style lang="css">
.mcmodder-suggestionlabel .value {
  margin-left: 3px;
  font-size: 12px;
  color: var(--mcmodder-color-text-dark3);
}
.mcmodder-suggestionlabel .desc,
.mcmodder-suggestionlabel .alias {
  font-size: 12px;
  color: var(--mcmodder-color-text-dark2);
  margin-left: 5px;
}
</style>
