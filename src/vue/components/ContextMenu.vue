<template>
  <Popover ref="popoverRef" v-bind="popoverProps">
    <div
      ref="root"
      class="mcmodder-contextmenu"
      tabindex="-1"
      @keydown="onKeydown"
      @keyup="onMenuKeyup"
    >
      <div class="mcmodder-contextmenu-inner">
        <div class="arrow" />
        <ul ref="listRef" class="mcmodder-menu-list">
          <li v-if="activeIndexLength === 0" class="empty">当前无可用选项...</li>
          <template v-for="(item, i) in visibleItems" :key="item.key">
            <li
              class="mcmodder-menu-option"
              :class="{ selected: selected === i }"
              :data-index="i"
              @pointermove="onMenuPointermove(i)"
              @click="onItemClick(i)"
            >
              <a>
                <span v-if="item.classList" :class="item.classList">{{ item.text }}</span>
                <template v-else>{{ item.text }}</template>
              </a>
              <span v-if="item.shortcut" class="item-shortcut-left">
                <KeyDisplay :key-data="item.shortcut" />
              </span>
            </li>
          </template>
        </ul>
      </div>
    </div>
  </Popover>
</template>
<script setup lang="ts">
/**
 * 通用右键菜单组件。
 *
 * # 由控制器驱动
 * 组件本体不监听任何宿主元素，由 `ContextMenuPopoverController` 统一挂载到 `document.body` 下。
 * 宿主通过 `addDynamic(container, (element, event) => option)` 登记右键容器，控制器在每次
 * `contextmenu` 时重新计算选项并调用 {@link setOption}；菜单的打开位置、条目列表、原始事件
 * 都来自这一次选项。
 *
 * # 定位与显隐复用 `Popover`
 * 右键位置被包装成一个零尺寸 `DOMRect` 作为锚点，交给 `<Popover>` 计算：
 * `direction="right"` 优先在光标右侧展开，右侧放不下时自动翻到左侧；
 * `align="start"` 让菜单上边缘对齐光标。视口越界、翻转与淡入淡出
 * 全部由 `Popover` 处理，本组件不维护坐标、`v-show` 和动画状态。
 *
 * # 菜单项的两层索引
 * 选项里给出**全部**条目（`option.options`）；每次打开时用每条的 `displayRule` 过滤出当前可用条目：
 * `visibleItems` 是过滤后的列表，`activeIndexList` 记录它们在 `items` 中的原下标。
 * 模板里遍历的是 `visibleItems`（下标 i），而 `selected` 与 `onItemClick(i)` 用的也是
 * 「过滤后下标」，最终经 `activeIndexList[i]` 映射回 `items` 取到真正的条目。
 *
 * # 回调拿到的事件
 * `callback` 收到的是**打开菜单的那次右键事件**（`contextmenuEvent`），不是点击菜单项的这次
 * click——因为菜单是浮在页面上的，宿主需要靠原右键事件的 `target` 判断「用户当时右键的是谁」。
 * 事件在回调执行时已经派发结束，`currentTarget` 会被浏览器置空，不要依赖它。
 */
import { nextTick, ref, useTemplateRef } from "vue";
import { Utils } from "../../Utils";
import KeyDisplay from "./KeyDisplay";
import { useMenuList } from "../composables/useMenuList";
import { usePopoverHost } from "../composables/usePopoverHost";
import Popover from "./Popover.vue";
import type { PopoverExpose } from "../../types/props";

/** 打开菜单的那次右键事件，回调时透传给 `callback`，供宿主定位被右键的对象 */
let contextmenuEvent: PointerEvent | undefined;
/** 本次打开时的选项（收起时要把显隐回传给宿主，控制器只负责它自己发起的关闭） */
let currentOption: ContextMenuOption | undefined;
/** 当前可用条目在 `items` 中的原下标（过滤后下标 → 原始下标的映射） */
const activeIndexList: number[] = [];

/** 菜单根节点（`.mcmodder-contextmenu`） */
const root = useTemplateRef("root");
/** 当前可用条目数（`visibleItems.length`，供快捷键遍历与「无可用选项」提示判断） */
const activeIndexLength = ref(0);
/** 本次打开时的全部菜单项（按宿主给出的顺序） */
const items = ref<ContextMenuItems>([]);
/** 本次打开时过滤出的可用菜单项（模板实际渲染的就是它） */
const visibleItems = ref<ContextMenuItems>([]);
/** 本组件不向控制器转发任何输入事件 */
const inputEvents: Record<string, never> = {};

/**
 * 弹出框宿主的接线：显隐、锚点定位、视口翻转与淡入淡出都交给 `<Popover>`。
 * 右键菜单在光标右侧展开、上边缘对齐光标，对应 `direction="right"` + `align="start"`。
 */
const {
  popoverRef,
  visible,
  popoverProps,
  applyOption,
  updatePos,
  close,
  getPopoverElement,
  getAnchorElement,
} = usePopoverHost({
  direction: "right",
  align: "start",
  zIndex: 1001,
  offset: 8,
  oppositeOffset: -12,
});

const { selected, onMenuPointermove, onMenuKeydown, onMenuKeyup } = useMenuList({
  items: visibleItems,
  listRef: useTemplateRef("listRef"),
  onOptionClick: () => onItemClick(selected.value),
});

/** 切换为打开状态；已经打开时只重新测一次尺寸（条目与位置可能变了） */
function openMenu() {
  selected.value = -1;
  if (visible.value) {
    popoverRef.value?.onPopoverHeightChange();
  } else {
    visible.value = true;
  }
  nextTick(() => {
    if (visible.value) root.value?.focus();
  });
}

/**
 * 按各条目的 `displayRule` 过滤当前可用项：重建 `activeIndexList`（原下标）、`visibleItems`
 * （可用项本身）与 `activeIndexLength`（数量）。
 *
 * @param e 本次右键事件——`displayRule` 可据此判断上下文（如鼠标是否在某一列表项上）。
 */
function updateMenu(e: PointerEvent) {
  activeIndexList.length = 0;
  visibleItems.value.length = 0;
  activeIndexLength.value = 0;
  items.value.forEach((option, index) => {
    if (option.displayRule(e)) {
      activeIndexList.push(index);
      visibleItems.value.push(option);
      activeIndexLength.value++;
    }
  });
}

/**
 * 由 `ContextMenuPopoverController` 调用：用选项里的条目、位置与原始事件打开菜单。
 *
 * @param option 本次右键的选项；`event` 会透传给条目的 `displayRule` 与 `callback`。
 */
function setOption(option: ContextMenuOption) {
  currentOption = option;
  items.value = option.options;
  contextmenuEvent = option.event;
  updateMenu(option.event);
  applyOption(option);
  if (!option.anchorElement) {
    popoverProps.anchorElement = new DOMRect(option.x, option.y, 0, 0);
  }
  openMenu();
}

/**
 * 收起菜单。
 *
 * 除了让 `<Popover>` 隐藏，还要把显隐回传给宿主——控制器只在**它自己**发起关闭
 * （点击外部等）时通知宿主，条目点击、Esc 这类组件内部关闭必须在这里补齐。
 */
function closeMenu() {
  close();
  currentOption?.onVisibilityChange?.(false);
}

function onKeydown(e: KeyboardEvent) {
  if (!visible.value) {
    return;
  }
  for (let i = 0; i < activeIndexLength.value; i++) {
    const shortcut = items.value[activeIndexList[i]].shortcut;
    if (shortcut && Utils.isKeyMatch(shortcut, e)) {
      selected.value = i;
      onItemClick(i);
      return;
    }
  }
  if (Utils.isKeyMatch({ keyCode: 27 }, e)) {
    e.preventDefault();
    root.value?.blur();
    closeMenu();
  }
  onMenuKeydown(e);
}

/**
 * 执行某项：把「过滤后下标」经 `activeIndexList` 映射回 `items` 取到真正条目，
 * 把**打开菜单时的右键事件**交给其 `callback`，随后关闭菜单（200ms 后清除选中态）。
 *
 * @param index `visibleItems` 的下标（即模板 `v-for` 的 i）。
 */
function onItemClick(index: number) {
  if (!visible.value) {
    return;
  }
  items.value[activeIndexList[index]].callback(contextmenuEvent!);
  closeMenu();
  setTimeout(() => {
    selected.value = -1;
  }, 2e2);
}

defineExpose<PopoverExpose<ContextMenuOption, Record<string, never>>>({
  setOption,
  inputEvents,
  updatePos,
  close,
  getPopoverElement,
  getAnchorElement,
});
</script>
