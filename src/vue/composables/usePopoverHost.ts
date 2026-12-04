import { type Ref, reactive, ref, watch, useTemplateRef } from "vue";
import type { ComponentExposed } from "vue-component-type-helpers";
import Popover from "../components/Popover.vue";
import type { PopoverBaseOption } from "../../types/props";

/** `Popover` 组件对外暴露的接口（重新定位、显隐同步、高度测量） */
export type PopoverInstance = ComponentExposed<typeof Popover>;

/**
 * 弹出框默认的 z-index（与 `base.css` 里 `.mcmodder-popover` 的取值一致）。
 *
 * 之所以在这里也写一份：选项（`PopoverBaseOption.zIndex`）可能显式指定别的值，
 * 那时就要盖过样式表里的默认值。
 */
const DEFAULT_Z_INDEX = 500;

/** 透传给 `<Popover>` 的属性 */
export interface PopoverProps {
  /** 定位锚点（以此元素的矩形计算位置与宽度；也接受现成的 `DOMRect`） */
  anchorElement: HTMLElement | DOMRect | undefined;
  /** {@link PopoverBaseOption.zIndex} */
  zIndex: number;
  /** 最大高度限制（`null` = 不限） */
  maxHeight: number | null;

  /**
   * 弹出框的优先展开方向。
   *
   * - `down`: 优先**向下展开**。下方空间不够时才向上展开。
   * - `up-down`: 优先向上方和下方中空间更大的方向展开。
   * - `right`: 优先**向右展开**。右侧空间不够时才向左展开。
   * - `left-right`: 优先向左方和右方中空间更大的方向展开。
   *
   * @default "up-down"
   */
  direction?: "down" | "up-down" | "right" | "left-right";

  /**
   * 弹出框在与展开方向垂直的方向上，相对于锚点元素的对齐方式。
   *
   * - `start`:
   *   + 若 {@link direction} 为 `"down" | "up-down"`，则弹出框的**左边缘**将尽可能与锚点元素的**左边缘**对齐。
   *   + 若 {@link direction} 为 `"right" | "left-right"`，则弹出框的**上边缘**将尽可能与锚点元素的**上边缘**对齐。
   * - `center`:
   *   + 若 {@link direction} 为 `"down" | "up-down"`，则弹出框将尽可能沿**同一条竖直轴线**与锚点对齐。
   *   + 若 {@link direction} 为 `"right" | "left-right"`，则弹出框将尽可能沿**同一条水平轴线**与锚点对齐。
   *
   * 水平/竖直空间不足时，弹出框位置仍然会进行相应的微调。
   *
   * @default "start"
   */
  align?: "start" | "center";

  /** 弹出框在展开方向上相对于锚点的偏移量（取展开方向为正方向，正值远离锚点） */
  offset?: number;

  /** 弹出框在与展开方向垂直的方向上相对于锚点的偏移量（取向右/向下为正方向） */
  oppositeOffset?: number;
}

/** `usePopoverHost` 的可选参数 */
export interface UsePopoverHostOptions {
  /**
   * 弹出框的显示状态。
   *
   * 缺省时由 composable 自己维护（`visible.value = true` 即弹出）；
   * 显示状态由别处决定时（如候选列表的显隐取决于匹配结果）传自己的 ref 进来。
   */
  visible?: Ref<boolean>;
  /** 刚打开时的额外动作（如表态面板要重新定位页签指示器） */
  onOpen?: () => void;
  /** 最大高度限制（`null` = 不限） */
  maxHeight?: number | null;
  /** {@link PopoverProps.zIndex} */
  zIndex?: Required<PopoverProps>["zIndex"];
  /** {@link PopoverProps.direction} */
  direction?: Required<PopoverProps>["direction"];
  /** {@link PopoverProps.align} */
  align?: Required<PopoverProps>["align"];
  /** {@link PopoverProps.offset} */
  offset?: Required<PopoverProps>["offset"];
  /** {@link PopoverProps.oppositeOffset} */
  oppositeOffset?: Required<PopoverProps>["oppositeOffset"];
}

/**
 * 弹出框宿主（`Popover` 组件）的通用接线。
 *
 * 各弹出框组件（候选列表 `InputList`、表态面板 `AttitudePicker`、贴纸查看器 `StickerPopover`、
 * 资料预览 `LinkPreviewPopover`、右键菜单 `ContextMenu` 等）长成同一个样子：根节点是
 * `<Popover>`，要把锚点等属性透传给它，并且都要对外提供 `updatePos`（跟随锚点重新定位）
 * 与 `close`（收起）两个接口——控制器正是这样调用它们的。
 * 这部分接线集中在这里，各组件只留自己的业务逻辑。
 *
 * 用法：
 * ```ts
 * const { visible, popoverProps, applyOption, updatePos, close } = usePopoverHost();
 * ```
 * 模板里写 `<Popover ref="popoverRef" v-bind="popoverProps">`——
 * `ref` 的名字必须与本 composable 内部取的一致（`popoverRef`），否则拿不到实例。
 */
export function usePopoverHost(options: UsePopoverHostOptions = {}) {
  /** `<Popover>` 的实例（显隐同步、重新定位都要经由它） */
  const popoverRef = useTemplateRef<PopoverInstance>("popoverRef");
  /** 是否显示 */
  const visible = options.visible ?? ref(false);
  /** 透传给 `<Popover>` 的属性（模板里 `v-bind="popoverProps"`） */
  const popoverProps = reactive<PopoverProps>({
    anchorElement: undefined,
    zIndex: options.zIndex ?? DEFAULT_Z_INDEX,
    maxHeight: options.maxHeight ?? null,
    direction: options.direction ?? "up-down",
    align: options.align ?? "start",
    offset: options.offset ?? 0,
    oppositeOffset: options.oppositeOffset ?? 0,
  });

  // 显隐同步：显示状态一变就通知 `Popover`（它据此播放淡入淡出），打开时再量一次高度
  watch(visible, (value) => {
    popoverRef.value?.onPopoverVisibilityChange(value);
    if (value) {
      popoverRef.value?.onPopoverHeightChange();
      options.onOpen?.();
    }
  });

  /**
   * 把选项里与弹出框表现相关的部分（锚点、z-index）透传给 `<Popover>`。
   *
   * 组件在 `setOption` 里调用即可——那是它唯一知道「当前服务的是哪个锚点」的时机。
   */
  function applyOption(option: PopoverBaseOption) {
    popoverProps.anchorElement = option.anchorElement;
    popoverProps.zIndex = option.zIndex ?? options.zIndex ?? DEFAULT_Z_INDEX;
  }

  /** 重新量一次锚点位置（页面滚动 / 缩放时由控制器调用） */
  function updatePos() {
    popoverRef.value?.updatePos();
  }

  /** 收起弹出框 */
  function close() {
    visible.value = false;
  }

  /** 弹出框的根节点（尚未挂载时为 `undefined`）：控制器据此区分「自己的」与「别的」弹出框 */
  function getPopoverElement() {
    return popoverRef.value?.rootElement ?? undefined;
  }

  /** 当前弹出框的锚点元素：控制器据此追踪弹出框之间的嵌套关系 */
  function getAnchorElement() {
    const anchor = popoverProps.anchorElement;
    return anchor ? ("toJSON" in anchor ? undefined : anchor) : undefined;
  }

  return {
    popoverRef,
    visible,
    popoverProps,
    applyOption,
    updatePos,
    close,
    getPopoverElement,
    getAnchorElement,
  };
}
