<template>
  <div
    v-show="profiles.length"
    class="mcmodder-favuser"
    :class="[...[deleteMode ? 'delete-mode' : undefined]]"
  >
    <div class="title">
      最近串门
      <span class="edit" @click="onEditClick">
        <i class="fa" :class="deleteMode ? 'fa-close' : 'fa-pencil'"></i>
      </span>
    </div>
    <div class="mcmodder-favuser-container">
      <div class="content">
        <a
          v-for="[uid, profile] in profiles"
          :key="uid"
          class="user"
          :class="[
            [userFavList.includes(uid) ? 'user-fav' : 'user-recent'],
            ...[deleted.has(uid) ? 'deleted' : undefined],
          ]"
          :title="`${profile.nickname} · ${Utils.getProfileAbstract(profile, true, true)}`"
          target="_blank"
          :href="Utils.getCenterURL(uid)"
          @click="onUserClick($event, uid)"
        >
          <div
            :class="
              userFavList.includes(uid)
                ? [
                    'avatar',
                    'mcmodder-favuser-avatar',
                    Utils.getFavUserAvatarIcon(configs.getSettings('favUserDisplayStyle') ?? 0),
                  ]
                : 'avatar'
            "
          >
            <img :alt="profile.nickname" :src="profile.avatar" />
          </div>
          <div class="nickname">{{ profile.nickname }}</div>
          <div class="nickname delete-text">移除</div>
        </a>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, triggerRef } from "vue";
import { Mcmodder } from "../../Mcmodder";
import { Utils } from "../../Utils";

interface Props {
  parent: Mcmodder;
}

const { parent } = defineProps<Props>();
const configs = computed(() => parent.configRepository);

const userFavList = configs.value.getSettingsWritableRefAsNumberList(
  "userFavList",
  (value) => value?.filter(Boolean) ?? [],
);

const myProfileList = configs.value.getSettingsRefAsNumberList("myProfiles");

const recentlyVisited = configs.value.getSettingsWritableRefAsNumberList(
  "recentlyVisited",
  (value) => value.filter(Boolean),
);

const userList = computed(() =>
  Utils.getOrderedUserList(userFavList.value, recentlyVisited.value, myProfileList.value),
);

const profiles = computed(() => {
  return userList.value.map((uid) => [uid, configs.value.getAllProfile(uid)] as [number, Profile]);
});

const deleteMode = ref(false);
const deleted = shallowRef(new Set<number>());

function onEditClick() {
  deleteMode.value = !deleteMode.value;
}

function onUserClick(e: Event, uid: number) {
  if (!deleteMode.value) {
    return;
  }
  e.preventDefault();
  deleted.value.add(uid);
  triggerRef(deleted);
  setTimeout(() => {
    deleted.value.delete(uid);
    userFavList.value = userFavList.value.filter((id) => id !== uid);
    recentlyVisited.value = recentlyVisited.value.filter((id) => id !== uid);
  }, 300);
}

function isEmpty() {
  return !userList.value.length;
}

defineExpose({
  isEmpty,
});
</script>
