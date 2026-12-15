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
            ...[birthdayDays.has(uid) ? 'user-birthday' : undefined],
          ]"
          :title="`${profile.nickname} · ${Utils.getProfileAbstract(profile, {
            showLv: true,
            plainText: true,
            showBirthdayCountdown: BIRTHDAY_REMINDER_DAY,
          })}`"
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
            <i
              v-if="birthdayDays.has(uid)"
              class="mcmodder-favuser-birthday fa fa-birthday-cake"
              :class="birthdayDays.get(uid) === 0 ? 'mcmodder-favuser-birthday-active' : ''"
            ></i>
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

const BIRTHDAY_REMINDER_DAY = 3;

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

const profileList = computed(() => {
  return userList.value.map((uid) => [uid, configs.value.getAllProfile(uid)] as [number, Profile]);
});

/** 近 {@link BIRTHDAY_REMINDER_DAY} 天内过生日的收藏用户 → 距离生日还有几天（按 UTC+8 日历日） */
const birthdayDays = computed(() => {
  const days = new Map<number, number>();
  profileList.value.forEach(([uid, profile]) => {
    // `null` 表示用户未设置 / 未公开生日，同样没有可用的日期
    if (
      !userFavList.value.includes(uid) ||
      profile.birthday === undefined ||
      profile.birthday === null
    )
      return;
    const remain = Utils.getDaysUntilBirthday(profile.birthday);
    if (remain <= BIRTHDAY_REMINDER_DAY) days.set(uid, remain);
  });
  return days;
});

/** 展示列表：临近生日的收藏用户按生日先后前置，其余保持原顺序 */
const profiles = computed(() => {
  const upcoming = profileList.value.filter(([uid]) => birthdayDays.value.has(uid));
  // 收藏用户之间谁先过生日谁在前；同一天时 `sort` 稳定，保持原有顺序
  upcoming.sort((a, b) => birthdayDays.value.get(a[0])! - birthdayDays.value.get(b[0])!);
  const upcomingUids = new Set(upcoming.map(([uid]) => uid));
  return [...upcoming, ...profileList.value.filter(([uid]) => !upcomingUids.has(uid))];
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
