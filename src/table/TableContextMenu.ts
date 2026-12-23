import { ContextMenuPopoverController } from "../widget/popover/ContextMenuPopoverController.ts";
import { McmodderEditableTable } from "./EditableTable.ts";
import { getElementIndex } from "./TableDom.ts";
import { DeleteMultipleRowCommand } from "./command/DeleteMultipleRowCommand.ts";
import { DeleteRowCommand } from "./command/DeleteRowCommand.ts";
import { InsertRowCommand } from "./command/InsertRowCommand.ts";
import { PasteCommand } from "./command/PasteCommand.ts";
import type { DataWorkspace } from "./DataWorkspace.ts";
import type { TableAcceptable } from "../types/table";

/**
 * 表格/卡片共用右键菜单：内置行编辑操作 + 宿主追加的自定义条目。
 * 菜单条目在每次右键时动态读取，因此宿主可在挂载后继续 `addContextMenuItem`。
 */
export class TableContextMenu<T extends TableAcceptable> {
  readonly items: ContextMenuItemOption[] = [];

  constructor(private readonly workspace: DataWorkspace<T>) {}

  /** 追加一个右键菜单项，支持链式注册 */
  addContextMenuItem(option: ContextMenuItemOption) {
    this.items.push(option);
    return { addContextMenuItem: this.addContextMenuItem.bind(this) };
  }

  /** 在指定容器上装配内置菜单项并注册动态右键解析 */
  init(root: HTMLElement) {
    const { workspace } = this;

    const isPointerOnAnyRow = () => workspace.hoveringIndex.value !== null;
    const hasSelection = () => !!workspace.selectedRowCount.value;
    const isCopyboardEmpty = () => workspace.isClipboardEmpty();

    this.addContextMenuItem({
      key: "newRow",
      text: "新建行",
      displayRule: () =>
        !workspace.isLoading.value && workspace.editable.value && !workspace.rows.value.length,
      callback: () => workspace.execute(new InsertRowCommand(workspace.ctx, 0)),
    })
      .addContextMenuItem({
        key: "insertRowUpper",
        text: "在此行上方插入行",
        displayRule: () =>
          !workspace.isLoading.value && workspace.editable.value && isPointerOnAnyRow(),
        callback: (e) =>
          workspace.execute(new InsertRowCommand(workspace.ctx, getElementIndex(e?.target))),
      })
      .addContextMenuItem({
        key: "insertRowLower",
        text: "在此行下方插入行",
        displayRule: () =>
          !workspace.isLoading.value && workspace.editable.value && isPointerOnAnyRow(),
        callback: (e) =>
          workspace.execute(new InsertRowCommand(workspace.ctx, getElementIndex(e?.target) + 1)),
      })
      .addContextMenuItem({
        key: "copyRow",
        text: "复制行",
        displayRule: () =>
          !workspace.isLoading.value && workspace.editable.value && isPointerOnAnyRow(),
        callback: (e) => workspace.copyRow([getElementIndex(e.target)]),
      })
      .addContextMenuItem({
        key: "copyMultipleRow",
        text: "复制所有选中行",
        shortcut: McmodderEditableTable.copyKey,
        displayRule: () => !workspace.isLoading.value && workspace.editable.value && hasSelection(),
        callback: () => workspace.copyRow(workspace.getSelection()),
      })
      .addContextMenuItem({
        key: "pasteRowUpper",
        text: "粘贴在其上方",
        displayRule: () =>
          !workspace.isLoading.value &&
          workspace.editable.value &&
          isPointerOnAnyRow() &&
          !isCopyboardEmpty(),
        callback: (e) =>
          workspace.execute(new PasteCommand(workspace.ctx, getElementIndex(e?.target))),
      })
      .addContextMenuItem({
        key: "pasteRowLower",
        text: "粘贴在其下方",
        displayRule: () =>
          !workspace.isLoading.value &&
          workspace.editable.value &&
          isPointerOnAnyRow() &&
          !isCopyboardEmpty(),
        callback: (e) =>
          workspace.execute(new PasteCommand(workspace.ctx, getElementIndex(e?.target) + 1)),
      })
      .addContextMenuItem({
        key: "deleteRow",
        text: "删除该行",
        displayRule: () =>
          !workspace.isLoading.value && workspace.editable.value && isPointerOnAnyRow(),
        callback: (e) =>
          workspace.execute(new DeleteRowCommand(workspace.ctx, getElementIndex(e?.target))),
      })
      .addContextMenuItem({
        key: "deleteMultipleRow",
        text: "删除所有选中行",
        displayRule: () => !workspace.isLoading.value && workspace.editable.value && hasSelection(),
        callback: () =>
          workspace.execute(new DeleteMultipleRowCommand(workspace.ctx, workspace.getSelection())),
      });

    ContextMenuPopoverController.instance.addDynamic(root, (_element, event) => {
      const pointerEvent = event as PointerEvent;
      return {
        type: "contextMenu",
        options: this.items,
        x: pointerEvent.clientX,
        y: pointerEvent.clientY,
        event: pointerEvent,
      };
    });
  }
}
