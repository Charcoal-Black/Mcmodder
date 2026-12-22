import { quickEdit } from "../QuickEdit";
import { Utils } from "../Utils";
import { Init } from "./Init";

export class ItemListInit extends Init {
  canRun() {
    return this.parent.href.includes("/item/list/");
  }
  run() {
    if (this.configs.getSettings("moveAds")) {
      $(".center .adsbygoogle").insertAfter(".center .item-list-table");
    }

    // 考虑到其他模组的资料列表也可能被挂载到当前模组下，这里不能直接读 `location`
    $(".item-list-switch-quickedit").click(() => {
      setTimeout(() => {
        $(".item-list-table").each((_, table) => {
          const classID = Number(
            [...table.classList].filter((e) => e.startsWith("item-list-table-"))[0]?.split("-")[3],
          );
          if (!Number.isFinite(classID) || classID <= 0) return;
          $(table)
            .find(".item-list-type-right li")
            .each((_, _item) => {
              const item = $(_item);
              const quickEdits = item.find(".quickedit");
              if (quickEdits.length < 2) return;
              quickEdits.first().html('<i class="fas fa-pen-square">').attr("title", "编辑资料");
              quickEdits.last().html('<i class="fas fa-table">').attr("title", "添加合成表");
              const id = Utils.abstractIDFromURL(quickEdits.eq(0).attr("href"), "item/edit");
              if (!Number.isInteger(id) || id <= 0) return;
              const btn = $('<a class="quickedit" target="_blank" title="快速编辑">');
              const icon = $('<i class="fas fa-rocket">').appendTo(btn);
              let loading = false;
              btn
                .click(async () => {
                  if (loading) return;
                  loading = true;
                  icon.removeClass("fa-rocket").addClass("fa-pulse fa-spinner");
                  await quickEdit(this.parent, id, classID);
                  loading = false;
                  icon.addClass("fa-rocket").removeClass("fa-pulse fa-spinner");
                })
                .insertAfter(quickEdits.first());
            });
        });
      }, 0);
    });
  }
}
