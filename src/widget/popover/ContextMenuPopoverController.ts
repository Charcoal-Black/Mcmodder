import { createApp } from "vue";
import type { ComponentExposed } from "vue-component-type-helpers";
import { PopoverController, createPopoverContainer } from "./PopoverController.ts";
import ContextMenu from "../../vue/components/ContextMenu.vue";

/**
 * 右键菜单的控制器：**全站只有一个实例**。
 *
 * 与其它弹出框不同，右键菜单的选项（条目与打开位置）取决于每一次 `contextmenu` 事件，
 * 因此宿主通过 {@link PopoverController.addDynamic} 登记容器，由本控制器在右键时重新计算选项。
 */
export class ContextMenuPopoverController extends PopoverController<
  ContextMenuOption,
  ContextMenuOption,
  Record<string, never>
> {
  constructor() {
    super({
      type: "contextMenu",
      trigger: "contextmenu",
      component: createApp(ContextMenu).mount(createPopoverContainer()) as ComponentExposed<
        typeof ContextMenu
      >,
    });
  }

  protected override applyOption(option: ContextMenuOption) {
    this.app.setOption(option);
  }

  /** 单例（`instance` 访问时懒创建） */
  private static m_instance: ContextMenuPopoverController | undefined;

  static get instance(): ContextMenuPopoverController {
    if (this.m_instance === undefined) {
      this.m_instance = new ContextMenuPopoverController();
    }
    return this.m_instance;
  }
}
