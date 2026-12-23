<template>
  <JsonFrame
    :id="id"
    ref="jsonFrame"
    :parent="parent"
    :config-name="configName"
    :indexed-keys="Values.assets.storage.indexes.mcmodderRecipeData"
    :allowed-keys="Values.assets.storage.keys.mcmodderRecipeData"
    :column-options="columnOptions"
    :edit-configs="editConfigs"
    :card-component="RecipeCard"
    :attr="{
      class: 'table jsonframe-table',
    }"
    @refresh="onRefresh"
  />
  <Collapsible>
    <template #header>绑定 GUI</template>
    <template #content>
      <GenericTable
        ref="guiBoundTable"
        :parent="parent"
        :column-options="guiBoundcolumnOptions"
        :edit-configs="guiBoundEditConfigs"
        @edit="onEditGuiBound"
      />
    </template>
  </Collapsible>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from "vue";
import { FieldIndex } from "../../../fieldindex/FieldIndex.ts";
import { TableUtils } from "../../../table/Table.ts";
import { ItemDisplay } from "../../../widget/ItemDisplay.ts";
import Collapsible from "../Collapsible.vue";
import GenericTable from "../table/GenericTable.vue";
import JsonFrame from "./JsonFrame.vue";
import RecipeCard from "../card/RecipeCard.vue";
import { Values } from "../../../Values.ts";
import { Utils } from "../../../Utils.ts";
import type { JsonFrameProps } from "../../../types/props";

const props = defineProps<JsonFrameProps>();

const configName = "mcmodderRecipeJsonStorage";
const columnOptions = {
  gui_id: "GUI",
  input: ["输入", itemInputDisplay],
  output: ["输出", itemOutputDisplay],
  power_text: ["额外数据", TableUtils.DISPLAYRULE_ARRAY],
} satisfies ColumnOptionsInitializer<Recipe>;
const editConfigs = {
  in_id: null,
  out_id: null,
  in_num: null,
  out_num: null,
  in_chance: null,
  out_chance: null,
  power_num: null,
  gui_id: "text",
} satisfies EditOptionsInitializer<Recipe>;

const jsonFrame = useTemplateRef("jsonFrame");
const guiBoundTable = useTemplateRef("guiBoundTable");

const guiBoundcolumnOptions = {
  guiID: ["GUI 注册名", TableUtils.DISPLAYRULE_MONOSPACE],
  mcmodID: "对应百科 ID",
  img: [
    "GUI 图片",
    (_, data) => {
      return data.mcmodID ? `<img src="//i.mcmod.cn/gui/bg/${data.mcmodID}.gif"><img>` : "-";
    },
  ],
} satisfies ColumnOptionsInitializer<RecipeJsonFrameGuiBound>;
const guiBoundEditConfigs = {
  guiID: null,
  mcmodID: "number",
} satisfies EditOptionsInitializer<RecipeJsonFrameGuiBound>;

const itemMap = new FieldIndex<Item, "registerName">("registerName");
const tagMap = new FieldIndex<Item, "OredictList">("OredictList", (list) =>
  Utils.parseOredictList(list),
);
const guiMap = new FieldIndex<RecipeJsonFrameGuiBound, "guiID">("guiID");
let guiBound: RecipeJsonFrameGuiBound[] | undefined;

const selection: JsonStorage<Item> =
  props.parent.configRepository.getAll("mcmodderJsonStorage") ?? {};
Object.values(selection).forEach((content) => {
  itemMap.add(content);
  tagMap.add(content);
});

onMounted(() => {
  updateBindFrame();
});

function itemListDisplay(
  ids?: Record<string, RecipeIngredient>,
  counts?: Record<string, number>,
  chances?: Record<string, number>,
) {
  let res = "";
  if (ids)
    Object.keys(ids).forEach((id) => {
      const count = counts && counts[id];
      const chance = chances && chances[id];
      const display = new ItemDisplay(itemMap, tagMap, ids[id], count, chance);
      res += display.getHTML();
    });
  return res;
}

function itemInputDisplay(_: string, row: Partial<Recipe>) {
  return itemListDisplay(row.in_id, row.in_num, row.in_chance);
}

function itemOutputDisplay(_: string, row: Partial<Recipe>) {
  return itemListDisplay(row.out_id, row.out_num, row.out_chance);
}

function onRefresh() {
  updateGuiBound();
}

function updateGuiBound() {
  guiMap.clear();
  guiBound = props.parent.configRepository.getAll("guiBound") ?? Values.defaultGuiBound;
  guiMap.add(guiBound!);
}

function getCurrentGuiSet() {
  const set = new Set<string>();
  jsonFrame.value!.getAllData().forEach((recipe) => {
    if (recipe.gui_id) {
      set!.add(recipe.gui_id);
    }
  });
  guiBound?.forEach((bound) => {
    set.add(bound.guiID);
  });
  return set;
}

function updateBindFrame() {
  const content: RecipeJsonFrameGuiBound[] = [];
  getCurrentGuiSet().forEach((id) => {
    const bound = guiMap.get(id);
    content.push({
      guiID: id,
      mcmodID: bound?.[0]?.mcmodID ?? 0,
    });
  });
  guiBoundTable.value!.setAllData(content);
}

function onEditGuiBound() {
  guiBoundTable.value!.saveAll();
  props.parent.configRepository.setAll(
    "guiBound",
    guiBoundTable.value!.getAllData().filter((bound) => bound.mcmodID > 0),
  );
}
</script>
