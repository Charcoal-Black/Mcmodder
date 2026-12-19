<template>
  <div class="center-setting-block">
    <div
      class="setting-item"
      :class="['backgroundPool', 'checkboxGroup', 'users'].includes(type) ? '' : 'flex'"
    >
      <span v-if="type !== 'checkbox'">
        <MatchedText :text="titleText" :ranges="matchedRanges?.title" />
      </span>
      <CheckboxInput
        v-if="type === 'checkbox'"
        :id="id"
        :title="title"
        :title-ranges="matchedRanges?.title"
        :value="value as boolean"
        :on-successful-change="onConfigSuccessfulChange"
        :with-label="true"
      />
      <TextInput
        v-else-if="type === 'text'"
        :title="title"
        :value="value as string"
        :on-successful-change="onConfigSuccessfulChange"
      />
      <UserListInput
        v-else-if="type === 'users'"
        :id="id"
        :parent="parent"
        :title="title"
        :value="value as string"
        :on-successful-change="onConfigSuccessfulChange"
      />
      <ColorpickerInput
        v-else-if="type === 'colorpicker'"
        :title="title"
        :value="value as string"
        :on-successful-change="onConfigSuccessfulChange"
      />
      <NumberInput
        v-else-if="type === 'number'"
        :title="title"
        :value="value as number"
        :on-successful-change="onConfigSuccessfulChange"
        :range="range"
      />
      <SliderInput
        v-else-if="type === 'slider'"
        :title="title"
        :value="value as number"
        :on-successful-change="onConfigSuccessfulChange"
        :range="finiteRange!"
      />
      <DropdownMenuInput
        v-else-if="type === 'dropdownMenu'"
        :title="title"
        :value="value as number"
        :on-successful-change="onConfigSuccessfulChange"
        :range="valueSet!"
      />
      <DropdownTextInput
        v-else-if="type === 'dropdownTextMenu'"
        :title="title"
        :value="value as string"
        :on-successful-change="onConfigSuccessfulChange"
        :suggestion-manager="{
          onInitSuggestion: () => suggestion!,
        }"
      />
      <KeybindInput
        v-else-if="type === 'keybind'"
        :title="title"
        :value="value as Key"
        :on-successful-change="onConfigSuccessfulChange"
      />
      <BackgroundPoolInput
        v-else-if="type === 'backgroundPool'"
        :id="id"
        :configs="configs"
        :parent="parent"
        :title="title"
        :value="value as number"
        :on-successful-change="onConfigSuccessfulChange"
      />
      <CheckboxGroupInput
        v-else-if="type === 'checkboxGroup'"
        :id="id"
        :title="title"
        :value="value as string[]"
        :on-successful-change="onConfigSuccessfulChange"
        :range="valueSet as InputValueTextSet"
      />
      <slot name="afterInput" />
    </div>
    <!-- 设置项描述内含 <del>/<code>/<a> 等排版标签，无法用纯文本渲染；内容来自 ConfigLoader 自身的静态配置，已过 sanitizeHTML -->
    <!-- 排版标签本身不参与匹配也不占位，故逐段渲染：标签段原样输出，文本段交给 MatchedText 高亮 -->
    <p class="text-muted">
      <template v-for="(segment, index) in descriptionSegments" :key="index">
        <!-- eslint-disable-next-line vue/no-v-html -- 片段取自已清洗的整段描述，此处按原样输出排版标签 -->
        <span v-if="segment.isTag" v-html="segment.text" />
        <MatchedText
          v-else
          :text="segment.text"
          :ranges="clipRanges(segment, matchedRanges?.description)"
        />
      </template>
    </p>
    <slot name="afterItem" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { ConfigUtils } from "../../../config/ConfigUtils";
import { Utils } from "../../../Utils";
import CheckboxInput from "../input/CheckboxInput.vue";
import TextInput from "../input/TextInput.vue";
import UserListInput from "../input/UserListInput.vue";
import ColorpickerInput from "../input/ColorpickerInput.vue";
import NumberInput from "../input/NumberInput.vue";
import SliderInput from "../input/SliderInput.vue";
import DropdownMenuInput from "../input/DropdownMenuInput.vue";
import DropdownTextInput from "../input/DropdownTextInput.vue";
import KeybindInput from "../input/KeybindInput.vue";
import BackgroundPoolInput from "../input/BackgroundPoolInput.vue";
import CheckboxGroupInput from "../input/CheckboxGroupInput.vue";
import { useSanitizedHTML } from "../../composables/useSanitizedHTML";
import type { ConfigRepository } from "../../../config/ConfigRepository.ts";
import type { ConfigMatchRanges } from "../../../types/props";
import type { Mcmodder } from "../../../Mcmodder";
import MatchedText from "../MatchedText";

interface Props {
  id: ConfigurableSettings["id"];
  cfgutils: ConfigUtils;
  configs: ConfigRepository;
  parent: Mcmodder;
  matchedRanges?: ConfigMatchRanges;
}

const props = withDefaults(defineProps<Props>(), {
  matchedRanges: undefined,
});
const configOption = shallowRef(props.cfgutils.options[props.id]);
const type = ref<Readonly<InputType>>(configOption.value.type);
const title = computed(() => configOption.value.title);
/** 标题（含紧跟其后的冒号与两侧空格）；命中区间相对标题本体，故结尾附加内容不影响高亮位置 */
const titleText = computed(() => `${title.value}: `);
const value = props.configs.getSettingsWritableRef(props.id);
// computed(() => configs.getSettings(id) ?? configOption.value.value);

const opt = computed(() => {
  const data = configOption.value;
  // 目前没有使用 `text` 类型的配置项；保留该分支以支持后续新增文本配置
  if ((data.type as string) === "text") return {};
  switch (data.type) {
    case "checkbox":
      return {};
    case "users":
      return {};
    case "colorpicker":
      return {};
    case "number":
      return { range: data.range };
    case "slider":
      return { finiteRange: data.range };
    case "dropdownMenu": {
      const valueSet = { ...data.range } as InputValueSet;
      const defaultValue = data.value as number;
      if (typeof valueSet[defaultValue] === "string") {
        valueSet[defaultValue] += " (默认)";
      } else {
        valueSet[defaultValue].text += " (默认)";
      }
      return { valueSet };
    }
    case "dropdownTextMenu": {
      const suggestion = (data.suggestion as InputSuggestion[]).map((e) => {
        if (typeof e === "string" && e === data.value) {
          e = {
            text: e,
            value: e,
          };
        }
        if (typeof e === "object" && e.value === data.value) {
          e = { ...e };
          e.text += " (默认)";
        }
        return e;
      });
      return { suggestion };
    }
    case "keybind":
      return {};
    case "backgroundPool":
      return {};
    case "checkboxGroup":
      return { valueSet: { ...data.range } as InputValueTextSet };
  }
  throw new Error("这 InputType 有力气");
});
const range = computed(() => opt.value.range);
const finiteRange = computed(() => opt.value.finiteRange);
const valueSet = computed(() => opt.value.valueSet);
const suggestion = computed(() => opt.value.suggestion);

function onConfigSuccessfulChange(resp: InputValidInfo<typeof value.value>) {
  if (resp.final !== undefined) {
    Utils.commonMsg(PublicLangData.center.setting.complete);
    value.value = resp.final;
  }
  // configs.setSettings(id, resp.final);
}

const description = computed(() => {
  const option = configOption.value;
  if (option.type === "dropdownMenu") {
    return option.description;
  }
  if (option.type === "backgroundPool") {
    // 此类型内容遵循非常规逻辑，具体图片数据存储在 GM Storage 的其他键中，Settings 本体只存图片数量，
    // 图片本身无法用纯文本直接完整描述，且目前所有背景图配置项均默认为无预设背景，因此同样不描述默认值
    return option.description;
  }
  let list = [];
  let val = option.value;
  if (val != null)
    list.push(
      `默认：${
        typeof val === "boolean"
          ? val
            ? "开启"
            : "关闭"
          : typeof val === "number"
            ? val.toLocaleString()
            : typeof val === "object"
              ? Array.isArray(val)
                ? val.length === 0
                  ? "空"
                  : (val as string[]).join(", ")
                : Utils.keyToString(val)
              : val || "空"
      }`,
    );
  const range = "range" in option && Array.isArray(option.range) ? option.range : [null, null];
  let l = range[0],
    r = range[1];
  let tl = l?.toLocaleString(),
    tr = r?.toLocaleString();
  if (l !== null && r !== null) list.push(`允许范围：${tl} ~ ${tr}`);
  else if (l !== null) list.push(`最小值：${tl}`);
  else if (r !== null) list.push(`最大值：${tr}`);
  let appendix = list.length ? `（${list.join("；")}）` : ``;
  return `${option.description}${appendix}`;
});

/** `description` 含排版标签，渲染前统一过一遍 sanitizeHTML */
const safeDescription = useSanitizedHTML(() => description.value);

/** 介绍文本按「HTML 标签 / 纯文本」切分出的片段 */
interface DescriptionSegment {
  /** 是否为 HTML 标签段（标签段需按原样输出，不参与匹配也不占位） */
  isTag: boolean;
  /** 片段文本 */
  text: string;
  /** 该片段在「剔除标签后的纯文本流」中的起始偏移 */
  offset: number;
}

/**
 * 把一段（已清洗的）HTML 介绍文本切分成标签段与文本段。
 * 文本段各自记录自己在**纯文本流**中的偏移，从而让「按纯文本计算的命中区间」对齐到具体片段上。
 */
function splitDescription(html: string): DescriptionSegment[] {
  const segments: DescriptionSegment[] = [];
  let offset = 0;
  html.split(/(<[^>]*>)/).forEach((text) => {
    if (!text) return;
    const isTag = text.startsWith("<");
    segments.push({ isTag, text, offset });
    if (!isTag) offset += text.length;
  });
  return segments;
}

const descriptionSegments = computed<DescriptionSegment[]>(() =>
  splitDescription(safeDescription.value),
);

/** 把整段介绍的命中区间裁剪到某个文本段内，并换算成该段自身的偏移 */
function clipRanges(segment: DescriptionSegment, ranges?: [number, number][]) {
  if (!ranges) return;
  const start = segment.offset;
  const end = start + segment.text.length;
  const clipped = ranges
    .map(([l, r]) => [Math.max(l, start) - start, Math.min(r, end) - start] as [number, number])
    .filter(([l, r]) => r > l);
  return clipped.length ? clipped : undefined;
}
</script>
