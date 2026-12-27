<template>
  <div ref="root" class="mcmodder-jsonframe">
    <div class="jsonframe-menu">
      <div
        ref="menuContent"
        class="jsonframe-menucontent"
        :class="{
          'jsonframe-fixedmenu': isFixedMenuVisible,
        }"
        :style="{
          width: cssMenuWidth,
          top: cssMenuTopOffset,
        }"
      >
        <DropdownMenuInput
          ref="fileDropdown"
          title="打开文件"
          :value="activeFileIndex"
          :range="activeFileMap"
          :on-successful-change="onFileChange"
          class="btn-sm"
          :disabled="isFrameLoading"
        />
        <ViewerModeDropdown :parent="parent" :disabled="isFrameLoading" />
        <template v-for="tool in tools" :key="tool.id">
          <label
            v-if="tool.labelAttr"
            v-show="tool.displayCondition"
            :for="`jsonframe_${id}-${tool.id}`"
            class="btn btn-sm"
            :class="{ 'btn-danger': tool.dangerMode, disabled: isFrameLoading }"
          >
            {{ tool.text }}
            <input
              v-show="false"
              :id="`jsonframe_${id}-${tool.id}`"
              type="file"
              accept="application/json"
              :disabled="isFrameLoading"
              @change="tool.onClick"
            />
          </label>
          <button
            v-else
            v-show="tool.displayCondition.value"
            :id="`jsonframe_${id}-${tool.id}`"
            class="btn btn-sm"
            :class="{ 'btn-danger': tool.dangerMode }"
            :disabled="isFrameLoading"
            @click="tool.onClick"
          >
            {{ tool.text }}
          </button>
        </template>
      </div>
    </div>
    <div class="jsonframe-content">
      <GenericViewer
        ref="viewer"
        :parent="parent"
        :attr="attr"
        :column-options="columnOptions"
        :edit-configs="editConfigs"
        :card-component="cardComponent"
        :row-action="rowAction"
        @edit="onEdit"
        @refresh="onRefresh"
      />
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends TableAcceptable">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  triggerRef,
  useTemplateRef,
  watch,
} from "vue";
import { Utils } from "../../../Utils";
import { IDBRepository } from "../../../jsonframe/repository/IDBRepository.ts";
import { GMStorageRepository } from "../../../jsonframe/repository/GMStorageRepository";
import type { AppRepository } from "../../../jsonframe/repository/AppRepository.ts";
import { Values } from "../../../Values";
import GenericViewer from "../viewer/GenericViewer.vue";
import ViewerModeDropdown from "../viewer/ViewerModeDropdown.vue";
import type { GenericJsonFrameProps } from "../../../types/props";
import DropdownMenuInput from "../input/DropdownMenuInput.vue";
import type { Command } from "../../../table/command/Command.ts";

const props = defineProps<GenericJsonFrameProps<T>>();
const configs = computed(() => props.parent.configRepository);

const root = useTemplateRef("root");
const viewer = useTemplateRef("viewer");
/** 「打开文件」下拉菜单：程序化改值时须经它自己的 `setCurrentValue` 同步显示（见 `reset`） */
const fileDropdown = useTemplateRef("fileDropdown");

/** 是否正在执行耗时操作（读取 / 写入 / 删除）：期间显示视图自带的加载遮罩，并禁用本组件的全部操作按钮 */
const isFrameLoading = ref(false);
/** 是否正在读取文件：只用于防止「同时读两次」，保存过程中仍允许重命名 / 删除触发的自动重载 */
const isReading = ref(false);
/** 加载态嵌套深度：读写可能互相嵌套（如重命名后自动载入新文件），只有最外层结束时才收起遮罩 */
let loadingDepth = 0;
/** 上一次汇报的进度百分比：避免上万行数据逐条触发视图更新（只按整数百分比汇报） */
let lastLoadingPercent = -1;

const tools = shallowRef<JsonFrameTool[]>([]);
const activeFileIndex = ref(0);
const activeFileName = computed({
  get() {
    if (activeFileIndex.value < 1) return "";
    return selectionList.value[activeFileIndex.value - 1];
  },
  set(newValue) {
    if (activeFileIndex.value < 1) return;
    selectionList.value[activeFileIndex.value - 1] = newValue;
  },
});
const activeFileMap = computed(() => {
  return Object.fromEntries([
    [0, "选择一个JSON文件"],
    ...selectionList.value.map((filename, index) => [index + 1, filename]),
  ]) as Record<number, string>;
});
const isFixedMenuVisible = ref(false);
const hasRearranged = ref(false);
const selectionList = ref<string[]>([]);
const cssMenuWidth = ref("100%");
const cssMenuTopOffset = ref("50px");

const idbEnabled = props.parent.configRepository.getSettings("itemRepository");
/** 由外部注入的仓库（此时生命周期由调用方负责，本组件不关闭它） */
const externalRepository = idbEnabled ? props.opts?.idbRepo?.() : props.opts?.gmStorageRepo?.();
/** 是否为本组件自建的仓库：卸载时只有自建实例需要 `close()` */
const ownsRepository = !externalRepository;
const appRepository: AppRepository<T> =
  externalRepository ??
  (idbEnabled
    ? new IDBRepository(props.configName, props.allowedKeys)
    : new GMStorageRepository(configs.value, props.configName));

/** 页面滚动 → 固定菜单定位（保存引用，卸载时移除监听） */
const onWindowScroll = Utils.animationThrottle(() => {
  if (!root.value) return;
  const frameRect = root.value.getBoundingClientRect();
  const isFrameVisible =
    frameRect.top < Values.headerContainerHeight &&
    frameRect.bottom >= Values.headerContainerHeight;

  if (isFrameVisible && !isFixedMenuVisible.value) {
    isFixedMenuVisible.value = true;
  } else if (!isFrameVisible && isFixedMenuVisible.value) {
    updateFixedMenu();
    isFixedMenuVisible.value = false;
  }
});

/** 窗口缩放 → 同步固定菜单尺寸（保存引用，卸载时移除监听） */
const onWindowResize = Utils.animationThrottle(() => updateFixedMenu());

onMounted(() => {
  addTool(
    "importLocal",
    "从本地导入JSON",
    () => true,
    (e) => {
      const fileList = (e.target as HTMLInputElement)?.files;
      if (!fileList) return;
      const file = fileList[0];
      importFromFile(file);
    },
    false,
    {
      type: "file",
      accept: "application/json",
    },
  );
  addTool(
    "new",
    "新建文件",
    () => true,
    () => newUnnamedJson(),
  );
  addTool(
    "saveedit",
    "保存修改",
    () => !!activeFileName.value || hasRearranged.value,
    () => saveEdit(),
  );
  addTool(
    "rename",
    "重命名",
    () => !!activeFileName.value && !viewer.value?.unsaved,
    () => rename(),
  );
  addTool(
    "deleteall",
    "删除当前文件",
    () => !!activeFileName.value,
    async () => {
      if (await tryDeleteJson(activeFileName.value)) reset();
    },
  );
  addTool(
    "more",
    "更多...",
    () => typeof props.opts?.more === "function",
    () => props.opts!.more!(),
  );

  window.addEventListener("scroll", onWindowScroll, {
    passive: true,
  });
  window.addEventListener("resize", onWindowResize, {
    passive: true,
  });

  appRepository.init().then(() => updateSelection());
});

onBeforeUnmount(() => {
  // 保存了引用的窗口监听必须成对移除，否则闭包会钉住整个组件作用域（含表格里的全量数据）
  window.removeEventListener("scroll", onWindowScroll);
  window.removeEventListener("resize", onWindowResize);
  // 自建的 IDB 仓库持有 Dexie 连接：反复挂载时主动关闭，避免连接堆积
  if (ownsRepository) void appRepository.close?.();
});

function addTool(
  id: string,
  text: string,
  displayCondition: JsonFrameToolDisplayCondition,
  onClick: JsonFrameToolOnClickCallback,
  dangerMode = false,
  labelAttr?: object,
) {
  tools.value.push({
    id,
    text,
    displayCondition: computed(displayCondition),
    // 按钮 / 文件输入虽然都已置灰，仍在这里兜底：加载期间触发的操作一律忽略
    onClick: (ev) => {
      if (isFrameLoading.value) return;
      return onClick(ev);
    },
    dangerMode,
    labelAttr,
  });
  triggerRef(tools);
}

function purifyData(data: T) {
  const allowedKeys = props.allowedKeys;
  const entries = Object.entries(data);
  const filteredEntries = entries.filter(([key]) => allowedKeys.includes(key));
  return Object.fromEntries(filteredEntries) as T;
}

function parseText(text: string) {
  let success = 0,
    fail = 0,
    skip = 0,
    save: T[] | undefined;
  try {
    save = JSON.parse(text);
    success = 1;
  } catch (err) {
    onCaughtParseException(err);
    fail = 1;
  }
  return {
    success: success,
    fail: fail,
    skip: skip,
    result: save,
  };
}

function onCaughtParseException(err: unknown) {
  console.error("Error phasing raw JSON data: " + err);
  Utils.commonMsg(String(err), false, "解析错误");
}

function getUniqueRegulatedFileName(name: string) {
  let regulated = Utils.regulateFileName(name);
  if (selectionList.value.includes(regulated)) {
    let i = 2,
      dot = regulated.lastIndexOf("."),
      main = regulated.slice(0, dot),
      extension = regulated.slice(dot + 1);
    let newName;
    while ((newName = `${main}(${i}).${extension}`) && selectionList.value.includes(newName)) i++;
    regulated = newName!;
  }
  return regulated;
}

async function importFromText(text: string, saveAs: string) {
  saveAs = getUniqueRegulatedFileName(saveAs);
  /** 解析结果统计：解析失败（或解析出 0 条）时保持 undefined，不落盘也不提示成功 */
  let summary: { success: number; fail: number; skip?: number } | undefined;
  try {
    await runWithLoading(async () => {
      // 大文件的 JSON.parse 与白名单过滤同样是同步耗时操作，一并放进加载态里
      const { success, fail, skip, result } = await (props.opts?.parseText?.(text) ??
        parseText(text));
      if (!success) return;
      const purified = result!.map((e) => purifyData(e));
      await appRepository.write(saveAs, purified, updateLoadingProgress);
      await updateSelection();
      summary = { success, fail, skip };
    });
  } catch (error) {
    Utils.commonMsg(`导入 ${saveAs} 失败，数据未能写入数据库...`, false);
    console.error("[Mcmodder] 导入 JSON 文件失败: ", error);
    return;
  }
  if (!summary) return;
  Utils.commonMsg(
    `已读取并保存为 ${saveAs}，其中 ${summary.success} 条解析成功，${summary.fail} 条解析失败${
      summary.skip ? `，${summary.skip} 条非本类型的记录已跳过` : ""
    }。`,
  );
}

function importFromFile(file: File) {
  const reader = new FileReader();
  reader.onload = (o) => {
    const result = o.target?.result;
    if (typeof result === "string") {
      importFromText(result, file.name);
    }
  };
  reader.readAsText(file);
}

function isAvailableFileName(fileName: string) {
  return !!(fileName && selectionList.value.includes(fileName));
}

function onFileChange(info: InputValidInfo<number>) {
  if (isFrameLoading.value) return;
  if (info.isok) {
    activeFileIndex.value = info.final!;
  }
}

watch(
  () => activeFileName.value,
  () => {
    if (activeFileName.value) {
      loadJson(activeFileName.value);
    } else {
      reset();
    }
  },
);

function updateFixedMenu() {
  if (!root.value) return;
  cssMenuWidth.value = root.value.getBoundingClientRect().width + "px";
  cssMenuTopOffset.value = Values.headerContainerHeight + "px";
}

async function updateSelection() {
  const selection = await appRepository.listFilename();
  selectionList.value = selection.filter(Boolean);
}

function fileExistedInquire(fileName: string) {
  return swal.fire({
    type: "warning",
    title: "文件名重复",
    text: `在脚本内部存储中已存在拥有该文件名 (${fileName}) 的文件，继续导入将会覆盖此文件，确定要继续吗？`,
    showCancelButton: true,
    confirmButtonText: "覆盖",
    cancelButtonText: "取消",
  });
}

/**
 * 新建（或覆盖）一个文件并写入初始内容。
 *
 * @param fileName 目标文件名
 * @param content 初始数据
 * @returns 是否真的写入（用户在「文件名重复」的确认框里取消时返回 `false`）
 */
async function newJson(fileName: string, content: T[]) {
  const storages = await appRepository.listFilename();
  if (storages.includes(fileName)) {
    const isConfirm = await fileExistedInquire(fileName);
    if (!isConfirm.value) return false;
  }
  await runWithLoading(() => appRepository.write(fileName, content, updateLoadingProgress));
  return true;
}

/** 把仓库的读 / 写进度（`0` ~ `1`）同步到表格自带的进度条上（按整数百分比节流） */
function updateLoadingProgress(progress: number) {
  const percent = Math.round(progress * 100);
  if (percent === lastLoadingPercent) return;
  lastLoadingPercent = percent;
  const bar = viewer.value?.loadingProgress;
  if (!bar) return;
  bar.setMax(1);
  bar.setProgress(percent / 100);
}

/**
 * 带加载态执行一段耗时操作：显示表格自带的加载遮罩，并禁用本组件的全部操作按钮。
 *
 * 遮罩通过 `holdLoading` / `releaseLoading` 持有，因此操作内部触发的 `refreshAll` / `empty`
 * 不会提前把它收掉。写入的前半段（图标 Base64 → Blob、GM 整存整取）是同步的，
 * 最外层先让出一帧，保证遮罩真的画出来再开始阻塞主线程。
 *
 * @param task 实际操作体；抛出的错误原样向上传递，由调用方负责提示
 */
async function runWithLoading(task: () => Promise<void>) {
  const viewerInstance = viewer.value!;
  const outermost = loadingDepth === 0;
  loadingDepth++;
  isFrameLoading.value = true;
  lastLoadingPercent = -1;
  viewerInstance.holdLoading();
  try {
    // `nextTick` 只刷新 Vue 的 DOM 队列，`sleep(0)` 才让浏览器有机会真正重绘一帧遮罩
    if (outermost) {
      await nextTick();
      await Utils.sleep(0);
    }
    await task();
  } finally {
    loadingDepth--;
    viewerInstance.releaseLoading();
    if (loadingDepth === 0) isFrameLoading.value = false;
  }
}

async function loadJson(fileName: string) {
  // 只防「同时读两次」：保存过程中仍要允许重命名 / 删除触发的自动重载
  if (isReading.value) return;
  isReading.value = true;
  try {
    await runWithLoading(async () => {
      // 读取可能很慢（IDB 形态还要把图标逐条转回 Base64），期间由进度条汇报读取进度
      const data = await appRepository.read(fileName, updateLoadingProgress);
      viewer.value!.setAllData(data ?? []);
      hasRearranged.value = false;
    });
  } finally {
    isReading.value = false;
  }
}

async function newUnnamedJson() {
  const regulated = getUniqueRegulatedFileName("Unnamed.json");
  await runWithLoading(async () => {
    await appRepository.createFile(regulated);
    await updateSelection();
  });
  Utils.commonMsg(`创建了新的文件 ${regulated} ~`);
}

async function saveEdit() {
  if (!viewer.value!.unsaved) {
    Utils.commonMsg("当前暂无需要保存的改动...", false);
    return;
  }
  // 先把编辑合并进内容（同步），再带加载态落盘：`saveAll` 内部会刷新表格，
  // 若在它之前开遮罩，就会被 `refreshAll` 的结束动作收掉
  viewer.value!.saveAll();
  try {
    await runWithLoading(() =>
      appRepository.write(activeFileName.value, viewer.value!.getAllData(), updateLoadingProgress),
    );
  } catch (error) {
    // 改动已经合并进表格内容、但本次没落盘：恢复「未保存」标记，让用户可以重试
    viewer.value!.markUnsaved();
    Utils.commonMsg("保存失败，改动仍保留在当前表格中，请重试...", false);
    console.error("[Mcmodder] 保存 JSON 文件失败: ", error);
    return;
  }
  Utils.commonMsg("所有改动均已保存~");
}

async function rename() {
  const name = activeFileName.value;
  if (!name) return;
  swal.fire({
    title: "重命名当前文件",
    html: `将当前已打开的文件重命名为... <input class="form-control" id="jsonframe-rename-input">`,
    showCancelButton: true,
    preConfirm: async () => {
      const newName = getUniqueRegulatedFileName(input.val().trim());
      if (name === newName) return;

      try {
        await runWithLoading(async () => {
          // 读取 → 删除旧文件 → 写入新文件：三步都算在「保存中」，进度按读/写各占一半
          const fileData = await appRepository.read(name, (progress) =>
            updateLoadingProgress(progress * 0.5),
          );
          await appRepository.deleteFile(name);
          await appRepository.write(newName, fileData, (progress) =>
            updateLoadingProgress(0.5 + progress * 0.5),
          );

          emit("rename", name, newName);
        });
      } catch (error) {
        Utils.commonMsg(`重命名 ${name} 失败，文件保持原样...`, false);
        console.error("[Mcmodder] 重命名 JSON 文件失败: ", error);
        return;
      }

      Utils.commonMsg("文件重命名成功~");
      activeFileName.value = newName;
      updateSelection();
    },
  });
  const input = $("#jsonframe-rename-input")
    .val(name)
    .change((e) => {
      const target = e.currentTarget as HTMLInputElement;
      let newName = target.value.trim();
      target.value = Utils.regulateFileName(newName);
    });
  /*.keydown(e => {
    if (e.keyCode === 13) Swal.clickConfirm();
  }*/
}

function fileDeleteInquire(fileName: string): Promise<SweetAlertCallbackState<null>> {
  return new Promise((resolve) =>
    swal
      .fire({
        type: "warning",
        title: "警告",
        text: `您正在尝试删除 (${fileName})，此操作不可逆，确定要继续吗？`,
        showCancelButton: true,
        confirmButtonText: "删除",
        cancelButtonText: "取消",
        confirmButtonColor: "var(--mcmodder-color-danger)",
      })
      .then((isConfirm) => resolve(isConfirm)),
  );
}

async function tryDeleteJson(fileName: string) {
  if (!isAvailableFileName(fileName)) return false;
  const { value: isConfirm } = await fileDeleteInquire(fileName);
  if (!isConfirm) return false;

  try {
    await deleteJson(fileName);
  } catch (error) {
    // 删除失败时文件仍留在库里，别再触发后面的「重置 / 通知删除」流程
    Utils.commonMsg(`删除 ${fileName} 失败...`, false);
    console.error("[Mcmodder] 删除 JSON 文件失败: ", error);
    return false;
  }

  emit("delete", fileName);
  Utils.commonMsg(`成功删除 ${fileName} ~`);
  updateSelection();
  return true;
}

async function deleteJson(fileName: string) {
  await runWithLoading(() => appRepository.deleteFile(fileName));
}

/**
 * 带加载态覆写一个文件：供外部流程（如物品资料爬取）落盘大数据时复用表格的加载遮罩。
 *
 * @param fileName 目标文件名
 * @param data 待写入的全量数据
 */
async function writeWithLoading(fileName: string, data: T[]) {
  try {
    await runWithLoading(() => appRepository.write(fileName, data, updateLoadingProgress));
  } catch (error) {
    Utils.commonMsg(`写入 ${fileName} 失败，数据未能写入数据库...`, false);
    console.error("[Mcmodder] 写入 JSON 文件失败: ", error);
    // 交给调用方（如爬取流程）记入日志 / 中断后续步骤
    throw error;
  }
}

/**
 * 回到「未选择文件」的初始状态。
 *
 * `DropdownMenuInput` 的显示值由它自己的内部状态驱动（`props.value` 只是初值），
 * 所以程序化改值必须显式同步：否则删除文件后它的值仍停在被删的下标上，
 * 一旦该下标从候选范围里消失，按钮取文案时就会读到 `undefined`。
 */
function reset() {
  activeFileIndex.value = 0;
  fileDropdown.value?.setCurrentValue(0);
  viewer.value!.empty();
}

function onStopRearrage() {
  hasRearranged.value = true;
}

function onEdit() {
  emit("edit");
}

function onRefresh() {
  emit("refresh");
}

const emit = defineEmits<{
  edit: [];
  refresh: [];
  rename: [newName: string, oldName: string];
  delete: [filename: string];
}>();

/** 高层面板操作：宿主组件只通过这些方法读写当前视图，不接触内部表格/卡片实例 */
defineExpose({
  activeFileName,
  appRepository,
  isAvailableFileName,
  importFromText,
  updateSelection,
  writeWithLoading,
  addTool,
  onCaughtParseException,

  // 数据与视图操作（代理到内部 GenericViewer）
  setAllData: (data: TableDataList<T>) => viewer.value!.setAllData(data),
  getAllData: () => viewer.value!.getAllData(),
  getData: (index: number) => viewer.value!.getData(index),
  getRowData: (index: number) => viewer.value!.getRowData(index),
  getValue: (index: number, key: keyof T) => viewer.value!.getValue(index, key),
  getAllRowData: () => viewer.value!.getAllRowData(),
  getEditorData: (index: number, key: keyof T) => viewer.value!.getEditorData(index, key),
  getEditorRowData: (index: number) => viewer.value!.getEditorRowData(index),
  getSelection: () => viewer.value!.getSelection(),
  execute: (command: Command<T>) => viewer.value!.execute(command),
  undo: () => viewer.value!.undo(),
  redo: () => viewer.value!.redo(),
  saveAll: () => viewer.value!.saveAll(),
  markUnsaved: () => viewer.value!.markUnsaved(),
  empty: () => viewer.value!.empty(),
  refreshAll: () => viewer.value!.refreshAll(),
  showLoading: () => viewer.value!.showLoading(),
  completeLoading: () => viewer.value!.completeLoading(),
  holdLoading: () => viewer.value!.holdLoading(),
  releaseLoading: () => viewer.value!.releaseLoading(),
  scrollTo: (index: number) => viewer.value!.scrollTo(index),
  getElementIndex: (target?: EventTarget | Element | JQuery | null) =>
    viewer.value!.getElementIndex(target),
  getRowElement: (index: number) => viewer.value!.getRowElement(index),
  getUnitElement: (index: number, key: string) => viewer.value!.getUnitElement(index, key),
  addContextMenuItem: (option: ContextMenuItemOption) => viewer.value!.addContextMenuItem(option),
  get ctx() {
    return viewer.value!.ctx;
  },
  get isLoading() {
    return viewer.value?.isLoading ?? false;
  },
  get unsaved() {
    return viewer.value?.unsaved ?? false;
  },
  get selectedRowCount() {
    return viewer.value?.selectedRowCount ?? 0;
  },

  // 暂时没有用
  newJson,
  onStopRearrage,
});
</script>
