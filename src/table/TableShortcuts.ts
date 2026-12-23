import { Utils } from "../Utils.ts";
import { McmodderEditableTable } from "./EditableTable.ts";
import type { DataWorkspace } from "./DataWorkspace.ts";
import type { TableAcceptable } from "../types/table.ts";

/**
 * 绑定表格/卡片共用的文档级快捷键：
 * Ctrl+Z 撤销、Ctrl+Y / Ctrl+Shift+Z 重做、Ctrl+S 保存、Ctrl+A 全选、Ctrl+C 复制，
 * 以及 Shift 按下进入连续多选模式。绑定返回解绑函数，组件卸载时必须调用。
 *
 * 快捷键属于视图层交互（独立 `GenericTable` 与 `GenericViewer` 各自绑定一次），
 * 具体动作全部落在响应式工作区 `DataWorkspace` 上。
 */
export function bindTableShortcuts<T extends TableAcceptable>(workspace: DataWorkspace<T>) {
  /**
   * 用命名引用而非匿名函数，卸载时才能 `off` 掉，否则整个组件作用域（含全表数据）
   * 会被 `document.body` 的事件链表一直持有。
   */
  function onBodyKeydown(e: JQueryKeyEventObject) {
    // 撤销 Ctrl+Z
    if (Utils.isKeyMatch(McmodderEditableTable.undoKey, e) && !e.shiftKey) {
      e.preventDefault();
      workspace.undo();
    }

    // 重做 Ctrl+Y (Ctrl+Shift+Z)
    else if (
      Utils.isKeyMatch(McmodderEditableTable.redoKey, e) ||
      Utils.isKeyMatch(McmodderEditableTable.redoKey2, e)
    ) {
      e.preventDefault();
      workspace.redo();
    }

    // 保存 Ctrl+S
    else if (Utils.isKeyMatch(McmodderEditableTable.saveKey, e)) {
      e.preventDefault();
      workspace.saveAll();
    }

    // 全选 Ctrl+A
    else if (Utils.isKeyMatch(McmodderEditableTable.selectAllKey, e)) {
      e.preventDefault();
      workspace.selectAll(!e.shiftKey);
    }

    // 复制 Ctrl+C
    else if (Utils.isKeyMatch(McmodderEditableTable.copyKey, e)) {
      e.preventDefault();
      workspace.copyRow(workspace.getSelection());
    }

    // 选中行
    else if (e.key === "Shift") {
      if (workspace.editable.value) {
        workspace.isShiftKeyPressed.value = true;
        if (workspace.hoveringIndex.value !== null) {
          workspace.switchSelectState(workspace.hoveringIndex.value);
        }
      }
    }
  }

  /** 文档级 keyup → Shift 抬起清除多选标记（同 `onBodyKeydown`，需在卸载时解绑） */
  function onBodyKeyup(e: JQueryKeyEventObject) {
    if (e.key === "Shift") workspace.isShiftKeyPressed.value = false;
  }

  $(document.body).on("keydown", onBodyKeydown).on("keyup", onBodyKeyup);
  return () => {
    $(document.body).off("keydown", onBodyKeydown).off("keyup", onBodyKeyup);
  };
}
