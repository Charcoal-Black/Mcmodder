import { Utils } from "../../Utils.ts";
import type { PopoverElementAccessor, PopoverExpose } from "../../types/props";

/**
 * 弹出框（以 `Popover` 作为 DOM 根组件的组件）的控制器**基类**。
 *
 * # 为什么要按组件类型拆分
 * 弹出框要挂在各种宿主 DOM 上：百科原生表单里的 textarea、UEditor 里的备注框、乃至显示成
 * 按钮的下拉菜单。它们既不是 Vue 组件树的一部分，也没有统一的挂载点，因此需要控制器来：
 * 1. 在 `document.body` 下建一个容器，把弹出框组件挂上去；
 * 2. 在 `window` 上以**捕获阶段**监听事件，命中已登记的元素时调组件的 `setOption` 切换服务对象，
 *    或把事件转交给组件的 `inputEvents` 处理函数。
 *
 * 每种弹出框组件各有一个控制器（`InputListPopoverController` / `AttitudePickerPopoverController` /
 * `StickerViewerPopoverController` / `ContextMenuPopoverController` 等），它们共享本基类提供的
 * 上述机制，彼此只在三处不同：**组件类型**、**触发方式**（点击 / 悬停 / 右键）、
 * **如何把选项交给组件**（`applyOption`）。
 *
 * # 交互元素 ≠ 输入元素
 * `add` 的第一个参数是**交互元素**（被登记、被监听的那个节点）。绝大多数场景它同时也是输入元素；
 * 但也可以通过 `option.inputListBindElement` 另行指定**输入元素**——此时交互元素只负责
 * 「什么时候该弹列表」，文本读写全部发生在输入元素上（见 `DropdownMenuInput.vue`）。
 * 注意事件监听在 `window` 上，判断用的是 `e.composedPath()[0]`，即**实际被命中的最深元素**，
 * 因此挂 `inputListBindElement` 时，登记的必须是那个真正会收到 focus 的节点。
 *
 * # 事件委派的过滤器
 * 转发来的 `focus` / `keydown` 等事件只对「已登记元素」生效（见 `installListeners` 里的循环），
 * 所以宿主可以放心把同一批监听同时用于其它元素。
 */

/** 触发弹出框的方式 */
export type PopoverTrigger = "click" | "pointerover" | "contextmenu";

/** 懒选项回调：触发时才计算选项（第二个参数是本次触发的事件） */
type PopoverOptionResolver<TOption> = (element: HTMLElement, event: Event) => Awaitable<TOption>;

/** 弹出框控制器的构造参数 */
export interface PopoverControllerConfig<
  TOption extends PopoverOption,
  TProps extends TOption,
  TEvents extends Record<string, (e: Event) => void>,
> {
  /** 组件类型标识（仅用于报错信息） */
  type: TOption["type"];
  /** 触发弹出框的事件 */
  trigger: PopoverTrigger;
  /** 已挂载的组件实例 */
  component: PopoverExpose<TProps, TEvents>;
}

/**
 * 在 `body` 下建一个容器，供弹出框组件挂载。
 *
 * 弹出框组件不是宿主页面的一部分（宿主既没有统一的挂载点，也不认得这些组件），
 * 因此统一挂到 `body` 下，由组件自己用 fixed 定位贴到锚点旁边。
 */
export function createPopoverContainer(): HTMLElement {
  return $("<div>").appendTo(document.body).get(0) as HTMLElement;
}

/**
 * 手动派发事件的函数：事件名取自组件的 `inputEvents`，
 * 第二个参数为要传递的事件对象，缺省时按事件名构造一个空的 `Event`。
 */
export type PopoverEventSender<TEvents extends Record<string, (e: Event) => void>> = (
  eventName: keyof TEvents,
  event?: Event,
) => void;

/**
 * 弹出框控制器的基类：只提供与组件类型无关的机制，具体组件由子类给出。
 *
 * 每个子类是一个**单例**（各自持有一份 `instance`），彼此独立：登记关系、当前服务对象、
 * 事件监听都各管各的。
 */
export abstract class PopoverController<
  TOption extends PopoverOption,
  TProps extends TOption,
  TEvents extends Record<string, (e: Event) => void>,
> {
  /**
   * 跨控制器共享的「交互元素 → 已登记的组件类型」表：同一元素不允许登记到多个控制器，
   * 否则多个弹出框会抢同一个触发点。
   */
  private static readonly registeredTypes = new WeakMap<HTMLElement, PopoverOption["type"]>();
  /**
   * 所有已创建的弹出框组件（用于在 {@link inPopover} 中追溯弹出框之间的嵌套关系：
   * 点击落在别的弹出框里时，要顺着它绑定的锚点逐层找回本弹出框）。
   */
  private static readonly apps = new Set<PopoverElementAccessor>();

  /** 统一的中止信号：`abort()` 一次即摘掉本控制器注册的所有 `window` 监听 */
  private readonly ac = new AbortController();
  /** 捕获阶段监听的公共选项（捕获是为了在事件到达目标前就拦截到，`focus` 不冒泡） */
  private readonly opt = {
    capture: true,
    signal: this.ac.signal,
  };

  /** 弹出框组件的实例（由子类在构造时挂载好） */
  protected readonly app: PopoverExpose<TProps, TEvents>;
  /** 组件类型标识（仅用于报错信息） */
  protected readonly type: TOption["type"];
  /** 触发弹出框的事件 */
  protected readonly trigger: PopoverTrigger;

  /** 已登记的「交互元素 → 选项」映射（用 WeakMap，元素被移除后自动失效） */
  private readonly optionMap = new WeakMap<HTMLElement, TOption>();
  /**
   * 已登记的「交互元素 → 选项」懒映射，交互元素首次触发时才异步加载，
   * 加载完成后从此中移出，并将结果存回 {@link optionMap}
   */
  private readonly lazyOptionMap = new WeakMap<HTMLElement, PopoverOptionResolver<TOption>>();
  /**
   * 「每次触发都重新计算」的选项映射（右键菜单用）：与 {@link lazyOptionMap} 不同，
   * 解析结果只写回 {@link optionMap} 供显隐通知使用，下一次触发仍会重新调用。
   */
  private readonly dynamicOptionMap = new WeakMap<HTMLElement, PopoverOptionResolver<TOption>>();
  /**
   * 正在异步计算懒映射的交互元素，此过程中该交互元素无法重复触发事件，计算完成后将交互元素移出
   */
  private readonly pendingOptionSet = new WeakSet<HTMLElement>();

  /** 当前服务的交互元素（`null` 表示当前没有弹出框在服务） */
  private activeTarget: HTMLElement | null = null;
  /** 悬停离开后的关闭延时（仅悬停型控制器用到） */
  private timeout: number | null = null;

  protected constructor(config: PopoverControllerConfig<TOption, TProps, TEvents>) {
    this.app = config.component;
    this.type = config.type;
    this.trigger = config.trigger;
    PopoverController.apps.add(this.app);
    this.installListeners();
  }

  /**
   * 把本控制器需要的事件监听挂到 `window` 上。
   *
   * 悬停型的监听（`pointerover` / `pointerout`）不在这里——它们只对「悬停触发」的控制器有意义，
   * 由相应子类在自己的构造函数里追加。
   */
  private installListeners() {
    // 任何已登记元素被点击 → 切换弹出框的当前服务对象
    // 先前为监听 focus，但是已经获得焦点的元素在失焦前无法再次被聚焦，导致当弹出框并非因锚点失焦而隐藏时，
    // 再次点击锚点不会让弹出框重新出现，因此现在改为监听 click 以优化交互
    window.addEventListener(
      "click",
      async (e) => {
        const closest = this.getClosestWithOption(e);
        if (closest !== undefined) {
          const { target, option } = closest;
          const success = await this.serve("click", target, option, e);
          if (success) {
            return;
          }
        }

        if (!this.inPopover(e)) {
          this.closeActive();
        }
      },
      this.opt,
    );

    // 右键型弹出框（目前只有右键菜单）额外监听 contextmenu：命中已登记元素才拦截浏览器菜单
    if (this.trigger === "contextmenu") {
      window.addEventListener(
        "contextmenu",
        async (e) => {
          const closest = this.getClosestWithOption(e);
          if (closest === undefined) {
            // 在弹出框内部右键时只拦住浏览器菜单，不关闭弹出框
            if (this.inPopover(e)) {
              e.preventDefault();
            } else {
              this.closeActive();
            }
            return;
          }

          // 必须在 await 之前同步阻止默认菜单
          e.preventDefault();
          const { target, option } = closest;
          const success = await this.serve("contextmenu", target, option, e);
          if (!success && !this.inPopover(e)) {
            this.closeActive();
          }
        },
        this.opt,
      );
    }

    // 页面滚动时重新量锚点位置（列表是 fixed 定位，需跟随输入框）
    window.addEventListener(
      "scroll",
      // 有时弹出框的位置更新优先级要先于锚点跟随父元素的位置更新，导致弹出框的更新出现延迟，
      // 这里下调优先级（不填则缺省为 0）
      Utils.animationThrottle(() => {
        this.app.updatePos();
      }, 1),
      {
        passive: true,
        ...this.opt,
      },
    );

    // 窗口尺寸变化同理
    window.addEventListener(
      "resize",
      Utils.animationThrottle(() => {
        this.app.updatePos();
      }),
      {
        passive: true,
        ...this.opt,
      },
    );

    // 把组件的 inputEvents 转发到 window
    for (const [eventName, event] of Object.entries(this.app.inputEvents)) {
      window.addEventListener(
        eventName,
        (e) => {
          const target = e.composedPath()[0] as HTMLElement;
          const option = this.optionMap.get(target);
          // 禁用元素上的一切输入都不再转发：否则弹出框仍可能收到事件并改写内容
          if (option !== undefined && !this.isDisabled(target, option)) {
            event(e);
          }
        },
        this.opt,
      );
    }
  }

  /**
   * 交互元素是否处于禁用态。
   *
   * 原生表单控件的 `disabled`（含 `fieldset` 继承来的 `:disabled`）直接检查 DOM；
   * 不体现为原生属性的禁用态则由选项的 {@link PopoverBaseOption.isDisabled} 给出。
   */
  private isDisabled(target: HTMLElement, option: TOption) {
    return option.isDisabled?.() === true || target.matches(":disabled");
  }

  /**
   * 挂上「悬停触发」所需的监听：鼠标移入已登记元素即弹出，移出后延时关闭。
   *
   * 只有悬停型的控制器才需要它（点击型的控制器不会用到这里的延时与移入弹出框后的取消关闭逻辑）。
   */
  protected installHoverListeners() {
    window.addEventListener(
      "pointerover",
      async (e) => {
        // 鼠标移入弹出框：取消待关闭状态
        if (this.timeout !== null && this.inPopover(e)) {
          window.clearTimeout(this.timeout);
          this.timeout = null;
        }

        // 沿事件路径找最近的已登记元素，链接内部嵌套的图片 / 文本同样能触发
        const closest = this.getClosestWithOption(e);
        if (closest === undefined) {
          return;
        }
        const { target, option } = closest;
        if (this.pendingOptionSet.has(target)) {
          return;
        }

        const success = await this.serve("pointerover", target, option, e);
        if (success && this.timeout !== null) {
          window.clearTimeout(this.timeout);
          this.timeout = null;
        }
      },
      this.opt,
    );

    window.addEventListener(
      "pointerout",
      (e) => {
        if (this.activeTarget === null) {
          return;
        }

        const related = e.relatedTarget;
        const popoverElement = this.app.getPopoverElement();
        // 在锚点内部或弹出框内部移动时不关闭（子元素之间的 pointerout 都属于这种情况）
        if (
          related instanceof Node &&
          (this.activeTarget.contains(related) || popoverElement?.contains(related))
        ) {
          if (popoverElement?.contains(related) && this.timeout !== null) {
            window.clearTimeout(this.timeout);
            this.timeout = null;
          }
          return;
        }

        const target = e.target;
        if (!(target instanceof Node)) {
          return;
        }
        // 只处理「从锚点或弹出框内部离开」的事件
        if (!this.activeTarget.contains(target) && !popoverElement?.contains(target)) {
          return;
        }

        if (this.timeout !== null) {
          window.clearTimeout(this.timeout);
        }
        this.timeout = window.setTimeout(() => {
          this.closeActive();
          this.timeout = null;
        }, 300);
      },
      this.opt,
    );
  }

  /** 已登记的「交互元素 → 选项」查询（动态/懒映射里的选项也算） */
  private hasOption(target: HTMLElement) {
    return (
      this.dynamicOptionMap.get(target) ??
      this.optionMap.get(target) ??
      this.lazyOptionMap.get(target)
    );
  }

  /** 沿事件路径由内向外找出第一个已登记的交互元素 */
  private getClosestWithOption(ev: Event) {
    const eventTargets = ev.composedPath();
    for (const target of eventTargets) {
      if (!(target instanceof HTMLElement)) {
        continue;
      }
      // 更内层的元素已由别的弹出框负责时不能越过它触发外层：
      // 例如表态结果条里的贴纸图片属于贴纸查看器，外层的表态用户列表不应同时弹出
      const registeredType = PopoverController.registeredTypes.get(target);
      if (registeredType !== undefined && registeredType !== this.type) {
        return;
      }
      if (this.pendingOptionSet.has(target)) {
        return;
      }
      const option = this.hasOption(target);
      if (option !== undefined) {
        return {
          option,
          target,
        };
      }
    }
  }

  /**
   * 事件是否发生在**本控制器**的弹出框内部。
   *
   * 除了直接命中本弹出框，还接受「经由锚点嵌套」的情形：事件发生在别的弹出框里，
   * 而那个弹出框的锚点又落在本弹出框内，同样算作在本弹出框内
   * （锚点还可能落在第三个弹出框里，因此沿「弹出框 → 其锚点」逐层向外追溯，
   * 直到某个元素不属于任何弹出框为止）。
   */
  private inPopover(e: Event) {
    const ownElement = this.app.getPopoverElement();
    if (ownElement === undefined) {
      return false;
    }

    /** 已追溯过的弹出框，防止锚点互相引用造成死循环 */
    const visited = new Set<HTMLElement>();
    // 第一层从事件路径定位（影子 DOM 里 contains 不可靠），之后沿锚点在 DOM 树上追溯
    let popover = PopoverController.findPopoverInPath(e.composedPath());
    while (popover !== undefined) {
      const element = popover.getPopoverElement();
      if (element === ownElement) {
        return true;
      }
      if (element === undefined || visited.has(element)) {
        return false;
      }
      visited.add(element);
      const anchor = popover.getAnchorElement();
      popover = anchor === undefined ? undefined : PopoverController.findPopoverContaining(anchor);
    }
    return false;
  }

  /** 找出事件路径中包含的**最内层**弹出框（`undefined` 表示事件不在任何弹出框内） */
  private static findPopoverInPath(path: EventTarget[]): PopoverElementAccessor | undefined {
    let closest: PopoverElementAccessor | undefined;
    let closestIndex = Infinity;
    for (const app of PopoverController.apps) {
      const element = app.getPopoverElement();
      if (element === undefined) {
        continue;
      }
      const index = path.indexOf(element);
      if (index !== -1 && index < closestIndex) {
        closest = app;
        closestIndex = index;
      }
    }
    return closest;
  }

  /** 找出 DOM 中包含指定节点的**最内层**弹出框（`undefined` 表示不在任何弹出框内） */
  private static findPopoverContaining(node: Node): PopoverElementAccessor | undefined {
    let closest: PopoverElementAccessor | undefined;
    let closestElement: HTMLElement | undefined;
    for (const app of PopoverController.apps) {
      const element = app.getPopoverElement();
      if (element === undefined || !element.contains(node)) {
        continue;
      }
      // 弹出框之间可以嵌套（外层弹出框里打开了内层弹出框），取包含层级最深的那个
      if (closestElement === undefined || closestElement.contains(element)) {
        closest = app;
        closestElement = element;
      }
    }
    return closest;
  }

  /**
   * 切换弹出框的服务对象，并令弹出框显示。
   *
   * 现在弹出框的显示状态均由弹出框组件自身的 setOption 实现，即只要服务对象切换就立即显示，
   * 以后如果有需要，可以拆分逻辑。
   */
  private async serve(
    eventName: string,
    target: HTMLElement,
    option: TOption | PopoverOptionResolver<TOption>,
    event: Event,
  ) {
    // 非本控制器触发方式的事件只用于「是否关闭」判断，不解析选项
    if (eventName !== this.trigger) {
      return false;
    }

    if (option instanceof Function) {
      const dynamic = this.dynamicOptionMap.has(target);
      this.pendingOptionSet.add(target);
      try {
        option = await option(target, event);
      } finally {
        this.pendingOptionSet.delete(target);
      }
      // 动态选项每次触发都要重新计算，只把结果写回供显隐通知使用
      if (!dynamic) {
        this.lazyOptionMap.delete(target);
      }
      this.optionMap.set(target, option);
    }
    // 禁用中的交互元素不允许打开弹出框（弹出框不在锚点内，原生 disabled 拦不住它）
    if (this.isDisabled(target, option)) {
      return false;
    }
    if (option.closeWhenClickAgain && this.activeTarget === target) {
      return false;
    }
    // 从别的锚点切过来：先通知旧锚点「已收起」，再让新锚点接管
    if (this.activeTarget !== null && this.activeTarget !== target) {
      this.notifyVisibility(this.activeTarget, false);
    }
    this.activeTarget = target;
    this.applyOption(option, target, event);
    this.notifyVisibility(target, true);
    return true;
  }

  /** 关闭当前正在服务的弹出框 */
  private closeActive() {
    if (this.activeTarget === null) return;
    const target = this.activeTarget;
    // 先清掉服务对象，避免回调里再次触发时重复关闭
    this.activeTarget = null;
    this.app.close();
    this.notifyVisibility(target, false);
  }

  /**
   * 若弹出框正在服务指定元素（或其内部元素），关闭它。
   *
   * 供宿主在**控件被禁用**、被移除等「弹出框不应再跟它走」的时候主动收起：
   * 弹出框不在锚点内部，原生 `disabled` 拦不住它，控制器也感知不到响应式状态的变化。
   */
  closeIfServing(target: HTMLElement) {
    if (
      this.activeTarget !== null &&
      (this.activeTarget === target || this.activeTarget.contains(target))
    ) {
      this.closeActive();
    }
  }

  /**
   * 通知某个已登记的交互元素「弹出框相对它开/关了」。
   *
   * 选项统一从映射表里取：懒映射尚未解析时还没有选项，自然也无从通知。
   */
  private notifyVisibility(target: HTMLElement, visible: boolean) {
    this.optionMap.get(target)?.onVisibilityChange?.(visible);
  }

  /**
   * 把选项交给组件（各组件的 `setOption` 入参不同，由子类实现）。
   *
   * @param option 已解析出的选项。
   * @param target 当前服务的交互元素。
   * @param event 本次触发弹出框的原始事件。
   */
  protected abstract applyOption(option: TOption, target: HTMLElement, event: Event): void;

  /**
   * 给一个元素登记弹出框选项。
   *
   * @param e **交互元素**：被监听 focus / 键盘 / 输入事件的那个节点。
   * @param option 行为选项；各类型的专属选项见各自的 `*Option` 接口
   *               （如 `inputListBindElement` 另行指定**输入元素**，缺省即 `e` 本身）。
   * @returns 一个手动派发事件的函数——用于「交互元素收不到该事件」时主动触发（如点击按钮时补发 `input`）。
   * @throws 同一元素登记到**其它**控制器时抛错（同一元素不允许登记到多个控制器）。
   */
  add(
    e: HTMLElement,
    option: TOption | PopoverOptionResolver<TOption>,
  ): PopoverEventSender<TEvents> {
    return this.register(e, option, false);
  }

  /**
   * 登记一个「每次触发都重新计算选项」的交互元素。
   *
   * 适用于选项依赖本次事件、无法一次算好的场景——右键菜单就是典型：菜单条目、打开位置
   * 都来自这一次 `contextmenu` 事件。与 {@link add} 传入函数不同，这里的结果不会被缓存。
   *
   * @param e 交互元素（被监听 `contextmenu` 的宿主容器）。
   * @param option 每次触发时调用的解析函数，第二个参数为本次事件。
   */
  addDynamic(e: HTMLElement, option: PopoverOptionResolver<TOption>): PopoverEventSender<TEvents> {
    return this.register(e, option, true);
  }

  /** {@link add} / {@link addDynamic} 的公共登记逻辑 */
  private register(
    e: HTMLElement,
    option: TOption | PopoverOptionResolver<TOption>,
    dynamic: boolean,
  ): PopoverEventSender<TEvents> {
    const registered = PopoverController.registeredTypes.get(e);
    if (registered !== undefined && registered !== this.type) {
      throw new Error(`元素已绑定弹出框事件（${registered}）。`);
    }
    PopoverController.registeredTypes.set(e, this.type);
    // 同一控制器重复登记（如模板面板反复初始化）时以新选项为准
    this.optionMap.delete(e);
    this.lazyOptionMap.delete(e);
    this.dynamicOptionMap.delete(e);
    if (dynamic) {
      this.dynamicOptionMap.set(e, option as PopoverOptionResolver<TOption>);
    } else if (option instanceof Function) {
      this.lazyOptionMap.set(e, option);
    } else {
      this.optionMap.set(e, option);
    }
    return (eventName, event) => {
      const resolved = this.optionMap.get(e);
      if (resolved !== undefined) {
        const handler = this.app.inputEvents[eventName];
        if (typeof handler === "function") {
          handler(event ?? new Event(String(eventName)));
        }
      }
    };
  }

  /** 摘掉本控制器注册的所有 `window` 监听（组件本身不销毁） */
  abort() {
    this.ac.abort();
  }
}
