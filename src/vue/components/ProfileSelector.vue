<template>
  <div>
    <div id="mcmodder-profile-frame">
      <ul>
        <li :class="{ 'profile-selected': !uuid }">
          <div class="profile-option empty-profile" @click="onClick($event, 0)">
            -- 未登录状态 --
          </div>
        </li>
        <li
          v-for="[uid, profile] in myProfiles"
          :key="uid"
          :class="{ 'profile-selected': profile.uuid === uuid }"
        >
          <div class="profile-option" @click="onClick($event, uid, profile)">
            <div class="avatar">
              <img :src="profile.avatar" />
            </div>
            <div class="info">
              <div class="title">
                <span class="uid mcmodder-slim-dark">{{ uid }}</span>
                <span class="username mcmodder-subtitle">{{ getSubtitle(profile) }}</span>
                <span class="lv">
                  <a :class="`common-user-lv lv-${profile.lv}`">Lv.{{ profile.lv || "null" }}</a>
                </span>
              </div>
              <div class="text">
                <ProfileAbstract :parent="parent" :target="profile" />
                <a class="delete">
                  <i class="fa fa-trash"></i>
                </a>
              </div>
            </div>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { Mcmodder } from "../../Mcmodder";
import ProfileAbstract from "./ProfileAbstract.vue";
import { Utils } from "../../Utils.ts";

interface Props {
  parent: Mcmodder;
}

const { parent } = defineProps<Props>();
const configs = computed(() => parent.configRepository);

const myUID = configs.value.getSettingsWritableRefAsNumberList("myProfiles");
const myProfiles = computed(() => {
  return myUID.value
    .filter(Boolean)
    .map((uid) => [uid, configs.value.getAllProfile(uid)] as [number, Profile]);
});
const uuid = ref<string>();
Utils.getUuidCookie().then((result) => (uuid.value = result));

function getSubtitle(profile: Profile) {
  return profile.username + (profile.nickname ? ` (${profile.nickname})` : "");
}

function onClick(e: Event, uid: number, profile?: Profile) {
  const target = e.target as HTMLElement;
  if (target.className === "delete" || target.parentElement?.className === "delete") {
    configs.value.delete("userProfile", uid.toString());
    myUID.value = myUID.value.filter((id) => id !== uid);
    configs.value.setSettingsAsNumberList("myProfiles", myUID.value);
    return;
  }
  parent.profile.switchProfile(uid).then((result) => {
    if (result) {
      uuid.value = profile?.uuid;
    }
  });
}
</script>

<style lang="css">
#mcmodder-profile-frame {
  max-height: 600px;
  overflow: auto;
}
#mcmodder-profile-frame > ul {
  display: flex;
  flex-direction: column;
  gap: var(--mcmodder-width-padding-3);
  padding: 4px;
}
.profile-option {
  position: relative;
  height: 100px;
  border-radius: var(--mcmodder-width-radius);
  cursor: var(--mcmodder-cursor-hand);
  border: 2px solid transparent;
  background-color: var(--mcmodder-color-background-transparent);
  box-shadow: var(--mcmodder-box-shadow);
}
.profile-option.empty-profile {
  align-content: center;
  color: var(--mcmodder-color-text-dark3);
}
.profile-option .avatar {
  width: 80px;
  height: 80px;
  position: absolute;
  left: 10px;
  top: 10px;
}
.profile-option .avatar img {
  width: 80px;
  height: 80px;
  border-radius: 50%;
}
.profile-selected .profile-option {
  border-color: var(--mcmodder-color-primary);
  background-color: var(--mcmodder-color-primary-background);
}
.profile-option:hover {
  border-color: var(--mcmodder-color-accent);
  background-color: var(--mcmodder-color-accent-background);
}
.profile-option .info {
  padding: 5px 10px 5px 100px;
  text-align: left;
}
.profile-option .info .title {
  text-wrap: nowrap;
  overflow: clip;
  text-overflow: ellipsis;
}
.profile-option .info .title .uid {
  font-size: 16px;
  margin-right: 0.25em;
}
.profile-option .info .title .lv a {
  font-size: 14px;
  color: white;
}
.profile-option .text {
  color: var(--mcmodder-color-text-dark2);
  font-size: 14px;
}
.profile-option .text .delete {
  color: var(--mcmodder-color-danger);
  position: absolute;
  top: 5px;
  right: 5px;
}
.profile-option .text span:not(:first-child)::before {
  content: " · ";
}
</style>
