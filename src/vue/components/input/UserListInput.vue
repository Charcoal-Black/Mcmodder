<template>
  <div ref="rootRef" class="mcmodder-userlist-input" :aria-label="title">
    <UserList
      :parent="parent"
      :user-list="userList"
      sort-mode="original"
      :delete-mode="deleteMode"
      @reorder="onReorder"
      @remove="onRemove"
    />
  </div>
  <div class="mcmodder-userlist-opts">
    <button class="btn btn-dark" @click="toggleAddUser">
      {{ addUserActive ? "完成添加" : "添加..." }}
    </button>
    <button class="btn btn-danger" :disabled="userList.length === 0" @click="toggleDeleteMode">
      {{ deleteMode ? "完成移除" : "移除..." }}
    </button>
    <span v-if="userList.length > 0" class="mcmodder-userlist-draghint text-muted">
      {{ deleteMode ? "轻戳用户以移除~" : "拖拽用户以排序~" }}
    </span>
  </div>
  <div
    class="mcmodder-userlist-adduser-frame mcmodder-interpolate-container"
    :class="{ collapsed: !addUserActive }"
  >
    <div class="mcmodder-userlist-adduser">
      <input
        v-model="addUserInput"
        class="form-control"
        placeholder="输入用户 UID..."
        @keydown="onAddUserInputKeydown"
      />
      <ButtonWithSpinner
        ref="addUserButton"
        class="btn btn-success"
        :disabled="!addUserInputValid"
        :on-click="addUser"
        >确认添加</ButtonWithSpinner
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef } from "vue";
import { useInputBase } from "../../composables/useInputBase";
import type { InputProps } from "../../../types/props";
import type { Mcmodder } from "../../../Mcmodder";
import { Utils } from "../../../Utils";
import UserList from "../UserList.vue";
import ButtonWithSpinner from "../ButtonWithSpinner.vue";

/**
 * 用户 UID 列表（`"users"` 的实现）。
 *
 * 配置值以半角逗号分隔的字符串保存；按原始顺序渲染为用户头像列表，
 * 用户拖拽调整顺序后由本组件将新顺序写回配置；移除模式下点击用户后同样回写配置。
 * 添加用户时会获取其基本信息并写入档案；收藏用户还会同时记录生日，黑名单用户不记录。
 */
interface Props extends InputProps<string> {
  parent: Mcmodder;
  /** 配置项 ID，用于区分收藏用户与黑名单用户列表 */
  id: ConfigurableSettings["id"];
}

const props = defineProps<Props>();

const rootRef = useTemplateRef("rootRef");
const currentValue = shallowRef(props.value);
const userList = computed(() => parseUserList(currentValue.value));
const isFavList = computed(() => props.id === "userFavList");

const addUserButton = useTemplateRef("addUserButton");
const deleteMode = ref(false);
const addUserActive = ref(false);
const addUserInput = ref("");
const addUserInputValid = computed(() => /^[1-9]\d*$/.test(addUserInput.value.trim()));

const { getInstance, getValue, setCurrentValue, setDisplayValue } = useInputBase({
  inputRef: rootRef,
  value: props.value,
  getDOMValue: () => currentValue.value,
  setDOMValue: (value) => {
    currentValue.value = value;
  },
  onSuccessfulChange: props.onSuccessfulChange,
});

function toggleAddUser() {
  addUserActive.value = !addUserActive.value;
  if (addUserActive.value) deleteMode.value = false;
}

function toggleDeleteMode() {
  deleteMode.value = !deleteMode.value;
  if (deleteMode.value) addUserActive.value = false;
}

/** 将拖拽后的 UID 顺序序列化回配置格式并走统一的变更提交流程 */
function onReorder(uids: number[]) {
  setCurrentValue(uids.join(","));
}

/** 将移除模式中确认的 UID 从配置里剔除并走统一的变更提交流程 */
function onRemove(uid: number) {
  const modified = userList.value.filter((id) => id !== uid).join(",");
  setCurrentValue(modified);
  if (modified.length === 0 && deleteMode.value) toggleDeleteMode();
}

function parseUserList(value: string) {
  if (!value) return [];
  return value
    .replaceAll(" ", "")
    .split(",")
    .map(Number)
    .filter((uid) => Number.isInteger(uid) && uid > 0);
}

async function addUser() {
  if (!addUserInputValid.value) return;
  const uid = Number(addUserInput.value.trim());
  if (userList.value.includes(uid)) {
    Utils.commonMsg(`UID:${uid} 已存在于当前列表中...`, false);
    return;
  }

  try {
    // 收藏用户需要记录生日，黑名单用户只记录基本信息
    const profile = await props.parent.web.recordProfile(uid, {
      withBirthday: isFavList.value,
    });
    if (!profile) {
      Utils.commonMsg(`未能获取 UID:${uid} 的用户信息，请检查 UID 是否正确...`, false);
      return;
    }
    setCurrentValue([...userList.value, uid].join(","));
    addUserInput.value = "";
    const ironDust = isFavList.value
      ? props.parent.configRepository.getSettingsAsNumberList("userBlacklist")?.includes(uid)
      : props.parent.configRepository.getSettingsAsNumberList("userFavList")?.includes(uid);
    Utils.commonMsg(
      isFavList.value
        ? ironDust
          ? `您已成为 UID:${uid} 的黑粉！`
          : `已将 UID:${uid} 加入我的收藏列表~`
        : ironDust
          ? `您已成为 UID:${uid} 的黑粉！`
          : `已将 UID:${uid} 加入用户黑名单~`,
    );
  } catch (error) {
    console.error("添加用户失败...", error);
    Utils.commonMsg(`添加 UID:${uid} 失败... (${error})`, false);
  }
}

function onAddUserInputKeydown(ev: KeyboardEvent) {
  if (ev.key === "Enter") {
    addUserButton.value?.click();
  }
}

defineExpose<InputControlRef<string>>({
  getInstance,
  getValue,
  setCurrentValue,
  setDisplayValue,
});
</script>

<style scoped>
.mcmodder-userlist-input {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
}
.mcmodder-userlist-opts,
.mcmodder-userlist-adduser {
  display: flex;
  align-items: center;
  gap: var(--mcmodder-width-padding-3);
  width: 100%;
  overflow-x: auto;
  flex-wrap: nowrap;
  padding: 5px;
}
.mcmodder-userlist-opts > .btn,
.mcmodder-userlist-adduser > .btn {
  margin: inherit;
}
.mcmodder-userlist-draghint {
  font-size: 12px;
}
</style>
