<template>
  <span v-if="isProfileInvalid" class="text-danger"> 用户信息获取失败... </span>
  <template v-else>
    <span v-if="profile.userGroup === '百科编辑员'" class="mcmodder-admin-editor">百科编辑员</span>
    <span v-else-if="profile.userGroup === '资深编辑员'" class="mcmodder-admin-admin"
      >资深编辑员</span
    >
    <span v-else v-text="profile.userGroup" />
    <span v-if="showLv">Lv.{{ profile.lv }}</span>
    <span v-if="profile.editNum">{{ profile.editNum.toLocaleString() }} 次编辑</span>
    <span v-if="profile.editByte">{{ profile.editByte.toLocaleString() }} 字节</span>
    <template v-if="profile.expirationDate">
      <!-- 逻辑与 `src/util/format.ts` 一致，记得同时改 -->
      <span v-if="profile.expirationDate < 0" class="text-warning">登录信息过期时间未知</span>
      <span v-else-if="profile.expirationDate > Date.now()">
        登录信息
        <Countdown :parent="parent" :data-getter="profile.expirationDate" />
        后过期
      </span>
      <span v-else class="text-danger">登录信息已过期（须重新登录以刷新状态）</span>
    </template>
  </template>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { Mcmodder } from "../../Mcmodder";
import Countdown from "./Countdown.vue";

interface Props {
  parent: Mcmodder;
  target: number | Profile;
  showLv?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  showLv: false,
});

const profile = computed(() => {
  const target = props.target;
  return typeof target === "number" ? props.parent.configRepository.getAllProfile(target) : target;
});

const isProfileInvalid = computed(() => {
  return !Object.keys(profile.value).length;
});
</script>
