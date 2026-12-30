<template>
  <ul class="tab-ul">
    <li class="tab-li mcmodder-json-autofill">
      <p class="title">JSON快速填充:</p>
      <input
        v-model="raw"
        class="mcmodder-json-autofill-input mcmodder-monospace form-control"
        placeholder="粘贴 JSON 物品导出行于此处以快速填充基本信息.."
        @change="
          () => error && console.warn('[Mcmodder] 试图解析或快速填充物品导出行时出现错误: ', error)
        "
      />
      <div class="mcmodder-interpolate-container" :class="raw.trim() ? '' : 'collapsed'">
        <p v-if="errorMessage" class="text-danger">{{ errorMessage }}</p>
        <p v-else-if="missingFields.length === 0" class="text-success">
          <i class="fa fa-check" /> 所有字段均已成功导入！
        </p>
        <p v-else class="text-muted">
          这些字段没有在导出行中找到：<span class="text-warning"
            ><strong>{{
              missingFields
                .map(
                  (field) =>
                    itemExportableFields[field as keyof typeof itemExportableFields] ?? field,
                )
                .join("、")
            }}</strong></span
          >
        </p>
      </div>
      <div class="mcmodder-json-search">
        <button class="btn btn-sm btn-dark" :disabled="isSearching" @click="onSearchJson">
          在本地 JSON 中查找此物品...
        </button>
        <!-- <button class="btn btn-dark" @click="toggleOverwriteSelector">
          选择要覆盖的字段...
        </button> -->
      </div>
      <!-- <div class="mcmodder-interpolate-container" :class="overwriteSelectorExpanded ? '' : 'collapsed'">
        <div class="mcmodder-json-overwrite-selector">
          <CheckboxGroupInput
            title="要覆盖的字段"
            :range="itemExportableFields"
            @successful-change="onChangeOverwritingFields"
          />
        </div>
      </div> -->
      <div class="mcmodder-interpolate-container" :class="searchResultExpanded ? '' : 'collapsed'">
        <div class="mcmodder-json-search-modal">
          <div class="mcmodder-json-search-viewermode">
            <ViewerModeDropdown
              class="mcmodder-json-search-viewermode"
              :z-index="1051"
              :parent="parent"
            />
          </div>
          <div class="mcmodder-json-search-result jsonframe-content">
            <GenericViewer
              ref="searchResultViewerRef"
              :parent="parent"
              :column-options="columns"
              :card-component="ItemCard"
              :row-action="rowAction"
            />
          </div>
        </div>
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useTemplateRef, watchEffect } from "vue";
import { Utils } from "../../Utils";
import type { Values } from "../../Values";
import GenericViewer from "./viewer/GenericViewer.vue";
import ItemCard from "./card/ItemCard.vue";
import type { ViewerRowAction } from "../../types/table";
import type { Mcmodder } from "../../Mcmodder.ts";
import { ItemIDBRepository } from "../../jsonframe/repository/ItemIDBRepository.ts";
import { ItemGMStorageRepository } from "../../jsonframe/repository/ItemGMStorageRepository.ts";
import { TableUtils } from "../../table/Table.ts";
import ViewerModeDropdown from "./viewer/ViewerModeDropdown.vue";
// import CheckboxGroupInput from "./input/CheckboxGroupInput.vue";

interface Props {
  parent: Mcmodder;
  editorData: () => McmodItemEditorData | null;
  onAutoFill?: (item: Item) => void;
}
const props = withDefaults(defineProps<Props>(), {
  onAutoFill: (item: Item) => {
    const data = Utils.itemToEditorData(item)["item-data"];

    $("[data-multi-id=name]").val(data.name ?? "");
    $("[data-multi-id=ename]").val(data.ename ?? "");
    // 实体图标没有小图标，归一化后的 `smallIcon` 为空串，这里也需要把原有小图标清掉
    if ("smallIcon" in item)
      $("#icon-32x")
        .val(item.smallIcon ?? "")
        .change();
    if ("largeIcon" in item)
      $("#icon-128x")
        .val(item.largeIcon ?? "")
        .change();
    if (data.oredict) {
      const input = $("[data-multi-id=oredict]");
      const oredicts = Utils.parseOredictList(data.oredict);
      input.tagsinput("removeAll");
      oredicts.forEach((oredict) => input.tagsinput("add", oredict));
    }
    if (data.damage) $("#item-damage").val(data.damage);
    $("#item-maxstack").val(data.maxstack ?? "");
    $("#item-regname").val(data.regname ?? "");
    $("#item-metadata").val(data.metadata ?? "");
  },
});
const parent = computed(() => props.parent);
const editorData = computed(() => props.editorData);
const onAutoFill = computed(() => props.onAutoFill);

const itemExportableFields = {
  name: "主要名称",
  registerName: "注册名",
  englishName: "次要名称",
  smallIcon: "小图标",
  largeIcon: "大图标",
  OredictList: "矿物词典",
  maxStackSize: "最大叠加",
  maxDurability: "最大耐久",
  // metadata: "元数据",
} as const satisfies Partial<Record<keyof Item, ValueOf<typeof Values.itemEditFields>>>;

const raw = ref("");
const missingFields = shallowRef<string[]>([]);
const errorMessage = ref<string | null>(null);
const error = ref<unknown>(null);

/** 每个输入序号对应一次解析：丢弃图标缩放较慢导致的过期结果 */
let fillToken = 0;

/** 把原始 JSON 文本解析并填充到当前物品编辑页的表单中 */
async function fillFromRaw(rawText: string) {
  const token = ++fillToken;
  if (!rawText) return;
  let parsed: UnpurifiedItem;
  try {
    parsed = JSON.parse(rawText);
  } catch (e) {
    if (token !== fillToken) return;
    if (e instanceof SyntaxError)
      errorMessage.value = "解析失败，请检查输入的 JSON 语法是否正确...";
    else errorMessage.value = "试图解析物品导入行时遇到了未知错误...";
    error.value = e;
    return;
  }
  try {
    const item = await Utils.normalizeExportedItem(parsed);
    if (token !== fillToken) return;

    const allFields = new Set(Object.keys(itemExportableFields));
    Object.keys(item).forEach((field) => allFields.delete(field));
    missingFields.value = [...allFields];

    onAutoFill.value(item);
  } catch (e) {
    if (token !== fillToken) return;
    if (e instanceof TypeError) Utils.commonMsg(e.toString(), false);
    errorMessage.value = String(e);
    error.value = e;
    return;
  }
  if (token !== fillToken) return;
  errorMessage.value = null;
  error.value = null;
}

watchEffect(() => {
  void fillFromRaw(raw.value);
});

type ItemRepositoryImpl = ItemIDBRepository | ItemGMStorageRepository;

const configs = computed(() => parent.value.configRepository);
const searchResultViewerRef = useTemplateRef("searchResultViewerRef");
const columns = computed(() => TableUtils.itemColumns(configs.value));

/** 检索结果行操作：在表格显示为操作列、在卡片显示为「填充」按钮 */
const rowAction: ViewerRowAction<Item> = {
  title: "操作",
  label: "填充",
  onClick: (_row, index) => {
    void onFillSearchRow(index);
  },
};

const isSearching = ref(false);
const searchResultExpanded = ref(false);
let searchRepository: ItemRepositoryImpl | undefined;
/** 与检索结果各行的显示顺序一一对应的仓储主键，仅供按主键取回完整条目 */
let searchPrimaryKeys: (number | string)[] = [];

function closeRepository(repository: ItemRepositoryImpl | undefined) {
  if (repository instanceof ItemIDBRepository) repository.close();
}

function normalizeMatchText(value: unknown) {
  if (value === undefined || value === null) return "";
  return String(value).trim().toLowerCase();
}

function normalizeMetadata(value: unknown) {
  if (value === undefined || value === null || value === "") return undefined;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

/** 按百科内 ID、注册名/元数据、主要名称、次要名称计算候选条目与当前编辑页的契合度 */
function evaluateMatchScore(editorData: McmodItemEditorData, candidate: Item) {
  let score = 0;
  const targetId = Number(editorData["edit-id"]);
  const target = editorData["item-data"];

  if (targetId > 0 && Number(candidate.id) === targetId) score += 1000;

  const targetRegname = normalizeMatchText(target.regname);
  const candidateRegname = normalizeMatchText(candidate.registerName);
  if (targetRegname && candidateRegname && targetRegname === candidateRegname) {
    score += 200;
    const targetMetadata = normalizeMetadata(target.metadata);
    const candidateMetadata = normalizeMetadata(candidate.metadata);
    if (targetMetadata === candidateMetadata) score += targetMetadata === undefined ? 10 : 50;
  }

  const targetName = normalizeMatchText(target.name);
  if (targetName && normalizeMatchText(candidate.name) === targetName) score += 100;

  const targetEnglishName = normalizeMatchText(target.ename);
  if (targetEnglishName && normalizeMatchText(candidate.englishName) === targetEnglishName)
    score += 80;

  return score;
}

async function onSearchJson() {
  if (isSearching.value) return;
  const data = editorData.value();
  if (data === null) return;
  const id = Number(data["edit-id"]);
  const target = data["item-data"];
  const hasCriteria =
    id > 0 ||
    normalizeMatchText(target.regname) !== "" ||
    normalizeMatchText(target.name) !== "" ||
    normalizeMatchText(target.ename) !== "";
  if (!hasCriteria) {
    Utils.commonMsg("当前编辑页没有可用于匹配的物品信息...", false);
    return;
  }

  isSearching.value = true;
  searchResultExpanded.value = true;
  const viewer = searchResultViewerRef.value;
  viewer?.holdLoading();
  let repository: ItemRepositoryImpl | undefined;
  try {
    const idbEnabled = configs.value.getSettings("itemRepository");
    repository = idbEnabled ? new ItemIDBRepository() : new ItemGMStorageRepository(configs.value);
    await repository.init();
    const filenames = [...new Set(await repository.listFilename())];
    const fileEntries = await Promise.all(
      filenames.map((filename) => repository!.readSearchEntries(filename)),
    );
    const ranked = fileEntries
      .flat()
      .map((entry) => ({ ...entry, score: evaluateMatchScore(data, entry.item) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score);
    const primaryKeys = ranked.map(({ primaryKey }) => primaryKey);
    const rankedItems = ranked.map(({ item }) => item);

    // 检索面不携带图标（IndexedDB 形态将图标拆表存储），只给命中的结果按主键补回图标用于表格预览
    const rows =
      rankedItems.length && repository instanceof ItemIDBRepository
        ? await repository.readByPrimaryKeys(primaryKeys as number[])
        : rankedItems;
    viewer?.setAllData(rows);
    searchPrimaryKeys = primaryKeys;
    closeRepository(searchRepository);
    searchRepository = repository;
    repository = undefined;
    if (!rows.length) {
      Utils.commonMsg("没有在本地 JSON 中找到匹配当前编辑页的物品资料...", false);
    }
  } catch (error) {
    console.error("[Mcmodder] 在本地 JSON 中查找物品时遇到错误: ", error);
    Utils.commonMsg(
      `在本地 JSON 中查找物品时遇到错误... (${error instanceof Error ? error.message : String(error)})`,
      false,
    );
    closeRepository(repository);
  } finally {
    isSearching.value = false;
    viewer?.releaseLoading();
  }
}

async function onFillSearchRow(index: number) {
  const viewer = searchResultViewerRef.value;
  let item = viewer?.getData(index) as Item | undefined;
  const primaryKey = searchPrimaryKeys[index];
  const repository = searchRepository;
  if (repository && primaryKey !== undefined) {
    try {
      const [fullItem] =
        repository instanceof ItemIDBRepository
          ? await repository.readByPrimaryKeys([primaryKey as number])
          : await repository.readByPrimaryKeys([String(primaryKey)]);
      if (fullItem) item = fullItem;
    } catch (error) {
      console.warn("[Mcmodder] 从本地 JSON 读取完整物品数据时遇到错误: ", error);
      Utils.commonMsg("读取完整物品数据失败，已使用表格中的基础数据填充...", false);
    }
  }
  if (!item) return;

  const serialized = JSON.stringify(item);
  if (raw.value === serialized) void fillFromRaw(serialized);
  else raw.value = serialized;
}

// const overwriteSelectorExpanded = ref(false);

// function toggleOverwriteSelector() {
//   overwriteSelectorExpanded.value = !overwriteSelectorExpanded.value;
// }

// function onChangeOverwritingFields() {

// }

onBeforeUnmount(() => {
  closeRepository(searchRepository);
  searchRepository = undefined;
  searchPrimaryKeys = [];
});

defineExpose({
  raw,
});
</script>

<style lang="css">
.mcmodder-json-autofill {
  font-size: 14px;
  margin-top: var(--mcmodder-width-padding-2);
}

.mcmodder-json-autofill .form-control {
  font-size: inherit;
}

.mcmodder-json-autofill p * {
  font-size: inherit !important;
}

.mcmodder-json-search-modal {
  width: 100%;
  overflow: auto;
}

.mcmodder-json-search,
.mcmodder-json-search-viewermode {
  padding: 4px;
}

.mcmodder-json-search-viewermode > .mcmodder-dropdown-container {
  margin: 0;
}
</style>
