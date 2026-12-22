import { EditorInit } from "../init/EditorInit";
import { GeneralEditInit } from "../init/GeneralEditInit";
import type { Mcmodder } from "../Mcmodder";
import { AdvancedUEditor } from "../ueditor/AdvancedUEditor";
import { UEditor } from "../ueditor/UEditor";

export class EditorController {
  private readonly parent: Mcmodder;
  private readonly generalEditorObserver = new MutationObserver((mutationList) => {
    for (const mutation of mutationList) {
      if (
        (mutation.target as HTMLElement).id === "edui1_iframeholder" &&
        mutation.addedNodes.length
      ) {
        this.callEditor();
        this.generalEditorObserver.disconnect();
      }
    }
  });

  constructor(parent: Mcmodder) {
    this.parent = parent;
  }

  private callEditor() {
    if ($(".edit-tools").length || /\/sandbox\/[0-9]+.html/.test(this.parent.href)) {
      setTimeout(() => new AdvancedUEditor(editor, this.parent), 3e2);
    } else {
      setTimeout(() => new UEditor(editor, this.parent), 3e2);
    }
  }

  private onEditorSetup() {
    if (!editor._setup_old) {
      editor._setup_old = editor._setup;
      editor._setup = (a: unknown) => {
        editor._setup_old(a);
        new EditorInit(this.parent).run();
      };
    }
  }

  start() {
    if (typeof editor != "undefined") this.callEditor();
    else
      this.generalEditorObserver.observe(document.body, {
        childList: true,
        subtree: true,
      });
  }

  editorLoad() {
    new GeneralEditInit(this.parent).run();
    if (!$("#editor-frame").length) return;
    if (typeof editor === "undefined") {
      const editorObserver = new MutationObserver((mutationList) => {
        for (const mutation of mutationList) {
          if ((mutation.target as Element).id === "editor-frame" && mutation.removedNodes.length) {
            this.onEditorSetup();
          }
        }
      });
      editorObserver.observe($("#editor-frame").get(0), { childList: true });
    } else {
      this.onEditorSetup();
    }
  }
}
