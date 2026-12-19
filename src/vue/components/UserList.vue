<template>
  <draggable
    v-if="profiles.length"
    tag="div"
    class="mcmodder-userlist"
    :class="[
      isReorderable ? 'mcmodder-userlist-reorderable' : undefined,
      deleteMode ? 'delete-mode' : undefined,
    ]"
    :model-value="profiles"
    item-key="uid"
    :disabled="!isReorderable"
    @update:model-value="onReorder"
  >
    <template #item="{ element }">
      <a
        :key="element.uid"
        class="user"
        :class="[getUserClass(element.uid), deleted.has(element.uid) ? 'deleted' : undefined]"
        :title="`${element.displayName} · ${Utils.getProfileAbstract(element.profile, {
          showLv: true,
          plainText: true,
          showBirthdayCountdown: BIRTHDAY_REMINDER_DAY,
        })}`"
        target="_blank"
        :href="Utils.getCenterURL(element.uid)"
        @click="onUserClick($event, element.uid)"
      >
        <div :class="getAvatarClass(element.uid)">
          <img :alt="element.displayName" :src="element.avatarURL" />
          <i
            v-if="birthdayDays.has(element.uid)"
            class="mcmodder-favuser-birthday fa fa-birthday-cake"
            :class="birthdayDays.get(element.uid) === 0 ? 'mcmodder-favuser-birthday-active' : ''"
          ></i>
        </div>
        <div class="nickname">{{ element.displayName }}</div>
        <div class="nickname delete-text">移除</div>
      </a>
    </template>
  </draggable>
  <div v-else class="mcmodder-userlist">
    <span class="text-muted">暂无用户...</span>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, triggerRef } from "vue";
// 必须直接引用包内 ESM 源码：默认入口 UMD 产物内嵌了 core-js 的 String.prototype.replace 补丁，
// 会与百科页面的 shCore.js 冲突，引发 `too much recursion`。
import draggable from "vuedraggable/src/vuedraggable.js";
import type { Mcmodder } from "../../Mcmodder";
import { Utils } from "../../Utils";

type SortMode = "original" | "recommended";

interface Props {
  parent: Mcmodder;
  /** 原始用户 UID 列表，展示的用户范围由调用方决定 */
  userList: number[];
  /** `original` 保留原始顺序并允许拖拽调整；`recommended` 按关注程度与最近串门情况推荐排序且禁止拖拽 */
  sortMode?: SortMode;
  /** 移除模式：点击用户后在动画结束时通过 `remove` 事件通知调用方 */
  deleteMode?: boolean;
}

interface ProfileItem {
  uid: number;
  profile: Profile;
  displayName: string;
  avatarURL: string;
}

const BIRTHDAY_REMINDER_DAY = 3;

const props = withDefaults(defineProps<Props>(), {
  sortMode: "original",
  deleteMode: false,
});
const emit = defineEmits<{
  /** 用户在列表中拖拽调整后的 UID 顺序（仅 `original` 模式触发） */
  reorder: [userList: number[]];
  /** 移除模式下，用户点击条目并完成收起动画后触发 */
  remove: [uid: number];
}>();
const configs = computed(() => props.parent.configRepository);

const favUserDisplayStyle = configs.value.getSettingsRef("favUserDisplayStyle", 0);

const userPriority = computed(() => configs.value.getUserPriority());

const uniqueUserList = computed(() => [...new Set(props.userList.filter(Boolean))]);

const profileMap = computed(() => {
  const map = new Map<number, Profile>();
  uniqueUserList.value.forEach((uid) => {
    map.set(uid, configs.value.getAllProfile(uid));
  });
  return map;
});

/** 近 {@link BIRTHDAY_REMINDER_DAY} 天内过生日的收藏用户 → 距离生日还有几天（按 UTC+8 日历日） */
const birthdayDays = computed(() => {
  const days = new Map<number, number>();
  uniqueUserList.value.forEach((uid) => {
    // `null` 表示用户未设置 / 未公开生日，同样没有可用的日期
    if (userPriority.value.getRelation(uid) !== "fav") return;
    const birthday = profileMap.value.get(uid)?.birthday;
    if (!Utils.isUsableBirthday(birthday)) return;
    const remain = Utils.getDaysUntilBirthday(birthday);
    if (remain <= BIRTHDAY_REMINDER_DAY) days.set(uid, remain);
  });
  return days;
});

const orderedUids = computed(() => {
  if (props.sortMode !== "recommended") return uniqueUserList.value;
  return Utils.sortUserListByPriority(uniqueUserList.value, userPriority.value, birthdayDays.value);
});

const isReorderable = computed(() => props.sortMode === "original" && !props.deleteMode);

/** 正在播放移除收起动画的用户 UID；动画结束后再通知父组件真正移除 */
const deleted = shallowRef(new Set<number>());

const profiles = computed<ProfileItem[]>(() =>
  orderedUids.value.map((uid) => {
    const profile = profileMap.value.get(uid)!;
    return {
      uid,
      profile,
      displayName: Utils.getUserDisplayName(uid, profile),
      avatarURL: Utils.getThumbnailOrIdenticonURL(profile, uid),
    };
  }),
);

function onReorder(nextProfiles: ProfileItem[]) {
  emit(
    "reorder",
    nextProfiles.map(({ uid }) => uid),
  );
}

function onUserClick(e: Event, uid: number) {
  if (!props.deleteMode) return;
  e.preventDefault();
  if (deleted.value.has(uid)) return;
  deleted.value.add(uid);
  triggerRef(deleted);
  setTimeout(() => {
    deleted.value.delete(uid);
    triggerRef(deleted);
    emit("remove", uid);
  }, 300);
}

function getUserClass(uid: number) {
  return Utils.getUserRelationClass(userPriority.value.getRelation(uid));
}

function getAvatarClass(uid: number) {
  if (userPriority.value.getRelation(uid) !== "fav") return "avatar";
  return ["avatar", ...Utils.getFavUserAvatarClasses(favUserDisplayStyle.value ?? 0)];
}
</script>

<style scoped>
.mcmodder-userlist-reorderable .user {
  cursor: grab;
}

.mcmodder-userlist-reorderable .user:active,
.mcmodder-userlist-reorderable .user.sortable-chosen {
  cursor: grabbing;
}

.mcmodder-userlist-reorderable .user.sortable-ghost {
  opacity: 0.4;
}
</style>
