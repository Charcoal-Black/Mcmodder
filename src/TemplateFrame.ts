import { AdvancedUEditor } from "./ueditor/AdvancedUEditor.ts";
import { UEditor } from "./ueditor/UEditor.ts";
import { Utils } from "./Utils.ts";
import { Values } from "./Values.ts";
import { ContextMenuPopoverController } from "./widget/popover/ContextMenuPopoverController.ts";
import type { ConfigRepository } from "./config/ConfigRepository.ts";

export class TemplateFrame {
  private configs: ConfigRepository;
  private editor: UEditor;
  private list: Template[];
  private newTitle: JQuery;
  private newDescription: JQuery;
  /** 右键菜单当前是否打开（由控制器经 `onVisibilityChange` 同步） */
  private contextMenuVisible = false;
  /** 最近一次 pointerdown 时菜单是否打开：用于「点击列表项只收起菜单、不加载模板」 */
  private contextMenuWasOpenOnPointerdown = false;
  /** 已登记右键菜单的宿主，避免模板面板重复初始化时重复登记 */
  private contextMenuHost?: HTMLElement;

  constructor(editor: AdvancedUEditor) {
    this.editor = editor;
    this.configs = this.editor.configs;

    // v1.x 旧版本遗留修复
    const legacyList = this.configs.getSettings("templateList");
    if (legacyList) {
      this.configs.setAll("templateList", legacyList);
      this.configs.deleteSettings("templateList");
    }

    // v2.0 去序列化修复
    const legacyList_v2 = this.configs.getAll("templateList") as unknown as string;
    if (typeof legacyList_v2 === "string") {
      this.configs.setAll("templateList", JSON.parse(legacyList_v2));
    }

    // 初始化模板配置
    if (!this.configs.getAll("templateList")?.length) {
      this.configs.setAll("templateList", Values.defaultTemplateList);
    }

    this.list = this.configs.getAll("templateList") ?? [];
    this.newTitle = this.newDescription = $();
  }

  init() {
    $(".group li").remove();
    const groupUl = $(".group ul");
    this.list.forEach((item) => {
      const entry = $(`<li data-tag="${item.id}">
        <p class="title">${item.title}</p>
        <p class="text">${item.description}</p>
      </li>`).appendTo(groupUl);
      if (!item.description) entry.find(".text").hide();
    });
    const groupLi = groupUl.find("li");
    groupUl.on("click", "li", (e) => {
      // 菜单打开时，controller 会先在本轮 click 中把它收起；这一次点击只用于关菜单
      if (this.contextMenuWasOpenOnPointerdown) {
        this.contextMenuWasOpenOnPointerdown = false;
        return;
      }
      this.load(e.currentTarget.getAttribute("data-tag"));
    });
    // $(".group li a").click(e => this.delete((e.currentTarget.parentNode as HTMLElement)?.getAttribute("data-tag")));
    groupUl.prepend(`
      <li class="mcmodder-template-add">
        <input id="mcmodder-template-newtitle" class="form-control title" placeholder="新模板标题... (必填)">
        <input id="mcmodder-template-newdescription" class="form-control" placeholder="新模板介绍...">
        <button id="mcmodder-template-confirm" class="btn btn-sm btn-dark">新建模板</button>
      </li>`);
    $("#mcmodder-template-confirm").click(() => this.add());

    this.newTitle = $("#mcmodder-template-newtitle").hide();
    this.newDescription = $("#mcmodder-template-newdescription").hide();

    $('<input id="mcmodder-template-search" class="form-control" placeholder="搜索..">')
      .insertAfter(".common-template-frame .input-group")
      .bind("change", () => {
        const s: string[] = $(".common-template-frame .form-control").val().trim().split(" ");
        groupLi.each((_, c) => {
          let flag = false;
          const target = $(c);
          if (!target.find("#mcmodder-template-add").length)
            s.forEach((d) => {
              if (!c.textContent.includes(d)) flag = true;
            });
          if (flag) {
            target.hide();
          } else {
            target.show();
          }
        });
      });

    // 右键菜单由全站唯一的 controller 负责：登记宿主后，每次右键重新生成选项
    const host = $(".group").get(0) as HTMLElement | undefined;
    if (host && host !== this.contextMenuHost) {
      this.contextMenuHost = host;
      host.addEventListener(
        "pointerdown",
        () => {
          this.contextMenuWasOpenOnPointerdown = this.contextMenuVisible;
        },
        { capture: true },
      );
      ContextMenuPopoverController.instance.addDynamic(host, (_element, event) => {
        const pointerEvent = event as PointerEvent;
        return {
          type: "contextMenu",
          options: [
            {
              key: "modifyTitle",
              text: "修改标题",
              displayRule: (e) => this.isValidSelection(e),
              callback: (e) => this.onModifyTitle(e),
            },
            {
              key: "modifyDescription",
              text: "修改简介",
              displayRule: (e) => this.isValidSelection(e),
              callback: (e) => this.onModifyDescription(e),
            },
            {
              key: "updateContent",
              text: "更新为当前编辑器内容",
              displayRule: (e) => this.isValidSelection(e),
              callback: (e) => this.onUpdateContent(e),
            },
            {
              key: "delete",
              text: "删除",
              classList: "mcmodder-slim-danger",
              displayRule: (e) => this.isValidSelection(e),
              callback: (e) => this.delete(this.getCurrentSelection(e).attr("data-tag")),
            },
          ],
          x: pointerEvent.clientX,
          y: pointerEvent.clientY,
          event: pointerEvent,
          onVisibilityChange: (visible) => {
            this.contextMenuVisible = visible;
          },
        };
      });
    }
  }

  private getCurrentSelection(e: PointerEvent) {
    // 右键事件在回调执行时已结束派发，`currentTarget` 会被置空，必须用 `target` 向上找
    return $(e.target as Element).closest(".group li");
  }

  private isValidSelection(e: PointerEvent) {
    return !this.getCurrentSelection(e).hasClass("mcmodder-template-add");
  }

  private syncTemplateConfig() {
    this.configs.setAll("templateList", this.list);
  }

  private add() {
    if (this.newTitle.val()) {
      this.list.push({
        id: Utils.randStr(),
        title: this.newTitle.val(),
        description: this.newDescription.val(),
        content: this.editor.editor.getContent(),
      });
      this.syncTemplateConfig();
      this.editor.$outerFrame?.find(".edui-for-mctemplate .edui-button-body").click();
    } else {
      this.newTitle.show();
      this.newDescription.show();
    }
  }

  private onModifyTitle(e: PointerEvent) {
    const selection = this.getCurrentSelection(e);
    const data = this.list.filter((e) => e.id === selection.attr("data-tag"))[0];
    const title = selection.find(".title").first();
    const input = $(
      `<input id="mcmodder-template-title" class="form-control title" placeholder="新模板标题... (必填)">`,
    )
      .val(data.title)
      .blur(() => {
        const newTitle = input.val().trim();
        data.title = newTitle;
        input.replaceWith($(`<p class="title">`).text(newTitle));
        this.syncTemplateConfig();
      })
      .click((e) => {
        e.stopPropagation();
      })
      .keyup((e) => {
        if (e.key === "Enter") input.blur();
      });
    title.replaceWith(input);
    input.focus();
  }

  private onModifyDescription(e: PointerEvent) {
    const selection = this.getCurrentSelection(e);
    const data = this.list.filter((e) => e.id === selection.attr("data-tag"))[0];
    const text = selection.find("p.text").first();
    const input = $(
      `<input id="mcmodder-template-description" class="form-control" placeholder="新模板介绍...">`,
    )
      .val(data.description)
      .blur(() => {
        const newDescription = input.val().trim();
        data.description = newDescription;
        const textNode = $(`<p class="text">`).text(newDescription);
        if (!newDescription) textNode.hide();
        input.replaceWith(textNode);
        this.syncTemplateConfig();
      })
      .click((e) => {
        e.stopPropagation();
      })
      .keyup((e) => {
        if (e.key === "Enter") input.blur();
      });
    text.replaceWith(input);
    input.focus();
  }

  private onUpdateContent(e: PointerEvent) {
    const selection = this.getCurrentSelection(e);
    const data = this.list.filter((e) => e.id === selection.attr("data-tag"))[0];
    data.content = this.editor.editor.getContent();
    this.configs.setAll("templateList", this.list);
    Utils.commonMsg(`${data.title} 内容已更新~`);
  }

  private delete(id: string | null) {
    this.list = this.list.filter((item) => item.id != id);
    this.configs.setAll("templateList", this.list);
    this.editor.$outerFrame?.find(".edui-for-mctemplate .edui-button-body").click();
  }

  private load(id: string | null) {
    const matched = this.list.filter((item) => id === item.id)[0];
    if (matched) {
      if ($(".common-template-frame .input-group input").prop("checked")) {
        this.editor.editor.execCommand("insertHtml", matched.content);
      } else {
        this.editor.editor.setContent(matched.content);
        this.editor.editor.fireEvent("saveScene"); // 快照，供撤销，百科原生无此步骤
      }
      swal.close();
      this.editor.$body?.keyup();
    }
  }
}
