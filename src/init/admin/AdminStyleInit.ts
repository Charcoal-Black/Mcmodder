import { Utils } from "../../Utils";
import { AdminBaseInit } from "./AdminBaseInit";

export class AdminStyleInit extends AdminBaseInit {
  override getTriggerTitle() {
    return "样式管理";
  }

  private readonly styleEditObserver = new MutationObserver((mutationList) => {
    for (const mutation of mutationList) {
      if (
        !(mutation.addedNodes.length > 7 || mutation.removedNodes.length > 7) ||
        $(".item-list-table").length
      )
        return;
      $(
        import.meta.glob("../../html/adminStylePreview.html", {
          query: "?raw",
          import: "default",
          eager: true,
        })["../../html/adminStylePreview.html"],
      ).insertBefore($(".table-condensed").get(1));
      Utils.addStyle({
        value: import.meta.glob("../../css/adminStylePreview.css", {
          query: "?raw",
          import: "default",
          eager: true,
        })["../../css/adminStylePreview.css"],
        id: "mcmodder-admin-stylepreview-static",
      });
      Utils.addStyle({ value: "", id: "mcmodder-admin-stylepreview" });

      if (this.configs.getSettings("itemListStyleFix")) {
        const h = $("#connect-frame-sub script").html() + "//end";
        $("#itemlist-head-th").val(
          h
            .split('$("#itemlist-head-th").val("')[1]
            .split('");$("#itemlist-body-th").val("')[0]
            .replaceAll("\\n", "\n"),
        );
        $("#itemlist-body-th").val(
          h
            .split('");$("#itemlist-body-th").val("')[1]
            .split('");$("#itemlist-body-td").val("')[0]
            .replaceAll("\\n", "\n"),
        );
        $("#itemlist-body-td").val(
          h
            .split('");$("#itemlist-body-td").val("')[1]
            .split('");//end')[0]
            .replaceAll("\\n", "\n"),
        );
      }
      $("#connect-frame-sub textarea").addClass("mcmodder-monospace");
      if (this.configs.getSettings("itemListStylePreview")) {
        $("textarea.style-box").change(() => this.generatePreview());
      }
      $("textarea.style-box").trigger("change");
    }
  });

  override run() {
    this.styleEditObserver.observe($("div#connect-frame-sub").get(0), {
      childList: true,
    });
  }

  private generatePreview() {
    const removeComments = (c: string) =>
      $(c)
        .val()
        .replace(/<!--[\s\S]*?-->/g, "");
    const titleStyle = removeComments("#itemlist-head-th");
    const categoryStyle = removeComments("#itemlist-body-th");
    const itemListStyle = removeComments("#itemlist-body-td");
    const css = `
      .item-list-table.item-list-table-1 thead th {
        ${titleStyle}
      }
      .item-list-table.item-list-table-1 tbody th {
        ${categoryStyle}
      }
      .item-list-table.item-list-table-1 tbody td {
        ${itemListStyle}
      }
      .item-list-table.item-list-table-1 tbody td th {
        ${categoryStyle}
      }
    `;
    $("#mcmodder-admin-stylepreview").html(css);
  }
}
