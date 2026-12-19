<template>
  <div v-show="userList.length" class="mcmodder-favuser">
    <div class="title">最近串门</div>
    <div class="mcmodder-favuser-container">
      <UserList :parent="props.parent" :user-list="userList" sort-mode="recommended" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { Mcmodder } from "../../Mcmodder";
import UserList from "./UserList.vue";

interface Props {
  parent: Mcmodder;
}

const props = defineProps<Props>();
const configs = computed(() => props.parent.configRepository);

const userFavList = configs.value.getSettingsRefAsNumberList("userFavList");
const myProfileList = configs.value.getSettingsRefAsNumberList("myProfiles");
const recentlyVisited = configs.value.getSettingsRefAsNumberList("recentlyVisited");

/** 收藏用户与最近串门用户的合集，排除自己的账号 */
const userList = computed(() => {
  const myUids = new Set(myProfileList.value.filter(Boolean));
  return [...new Set([...userFavList.value, ...recentlyVisited.value].filter(Boolean))].filter(
    (uid) => !myUids.has(uid),
  );
});

function isEmpty() {
  return !userList.value.length;
}

defineExpose({
  isEmpty,
});
</script>
