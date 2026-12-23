import { Utils } from "../Utils";
import { MainText } from "../widget/MainText";
import { Init } from "./Init";
import { ItemTabInit } from "./ItemTabInit";
import { quickEdit } from "../QuickEdit.ts";

export class ItemPageInit extends Init {
  canRun() {
    return (
      this.parent.href.includes("/item/") &&
      this.parent.href.includes(".html") &&
      !this.parent.href.includes("/diff/") &&
      !this.parent.href.includes("/list/")
    );
  }

  run() {
    const itemTexts = $(".item-text");
    const isSingle = itemTexts.length === 1;
    const isGeneral = !isSingle && !itemTexts.first().children(".item-give").length;
    $("span.name > h5").each((i, _c) => {
      // 快速复制主/次要名称
      const c = $(_c);
      let s = Utils.escapeHTML(c.text());
      const skipLinkList = $(".item-skip-list ul a");
      if ((!i && isGeneral) || isSingle) {
        const l = $("meta[name=keywords]").attr("content").split(",");
        const ename = Utils.escapeHTML(l[1]);
        const t = `</a>${this.renderEname(ename)}`;
        if (ename) s = ("<a>" + s).replace(` (${ename})`, t);
        else s = `<a>${s}</a>`;
      } else if (skipLinkList.length) {
        const l = Utils.escapeHTML(skipLinkList.eq(isGeneral ? i - 1 : i).text());
        if (l === s) s = `<a>${s}</a>`;
        else {
          const ename = s.replace(l + " (", "").replace(/\)$/, "");
          s = `<a>${l}</a>${this.renderEname(ename)}`;
        }
      } else {
        // 极端情况，例如：综合资料只有 1 个子资料，此时主/次要名称拆分方式不一定准确
        const { name, englishName } = Utils.parseItemFullName(s);
        s = `<a>${name}</a>${this.renderEname(englishName)}`;
      }
      c.html(s);
      if (this.configs.getSettings("fastCopyName")) {
        Utils.addClickCopyEvent(c.find("a"), "物品名称");
      }
    });

    // 快速编辑
    const lv: number = this.configs.getProfile("lv");
    const permission: Permission = this.configs.getProfile("permission");
    if (Utils.canSubmitWithoutCaptcha(lv, permission)) {
      const classID = Utils.abstractIDFromURL($(".common-nav .item").eq(1).attr("href"), "class");
      $(".maintext .tool .fa-pen-square").each((_, e) => {
        const btn = $(e).parent("a");
        const li = btn.parent("li");
        const id = Utils.abstractIDFromURL(btn.attr("href"), "item/edit");
        const li2 = $("<li>").insertAfter(li);
        const btn2 = $('<a target="_blank"><i class="fas fa-rocket"></i>快速编辑</a>');
        let loading = false;
        const text = btn2
          .contents()
          .filter((_, e) => e.nodeType === Node.TEXT_NODE)
          .get(0) as unknown as Text;
        btn2.appendTo(li2).click(async () => {
          if (loading) return;
          loading = true;
          text.textContent = "加载中...";
          await quickEdit(this.parent, id, classID);
          loading = false;
          text.textContent = "快速编辑";
        });
      });
    }

    // 矿物词典
    /* if (this.configs.getSettings("mcmodderUI")) */ $(".item-dict").each((_, c) => {
      if ($(c).contents().length) {
        const od = $(c).text().slice(6).split(",\u00a0");
        $(c).html("[矿物词典/物品标签] ");
        od.forEach((e) =>
          $(`<a href="${Utils.getOredictURL(e.split(" (")[0])}" target="_blank">${e}</a>`).appendTo(
            c,
          ),
        );
      }
    });

    $(".maintext .table")
      .filter((_, c) => $(c).css("width") === "100%")
      .css("width", "unset");
    const autoFoldTable = this.configs.getSettings("autoFoldTable");
    if (autoFoldTable) {
      $(".table.table-bordered.text-nowrap tbody")
        .filter((_, c) => $(c).children().length >= autoFoldTable)
        .find("tr:first-child() th:last-child()")
        .append(' [<a class="collapsetoggle">隐藏</a>]')
        .find(".collapsetoggle")
        .click((e) => {
          const button = $(e.currentTarget);
          const container = button.parent().parent().parent();
          const target = container.find("tr:not(tr:first-child())");
          if (button.text() === "显示") {
            target.show();
            button.text("隐藏");
          } else {
            target.hide();
            button.text("显示");
          }
        })
        .trigger("click");
    }

    const isCompactable = $("div.item-skip-list").length && $("div.item-content").length < 2;
    if (!isCompactable)
      $(".item-data").each((_, _c) => {
        const c = $(_c);
        c.insertBefore(c.parent().find(".item-content").children().first());
        const n = c.parents(".item-text").find(".name h5 > a").text();
        $(`<th colspan="2" align="center">${n}</th>`).insertBefore(
          c.find("tbody").children().first(),
        );
        c.parent()
          .find("i")
          .filter((_, e) => e.textContent === "暂无简介，欢迎协助完善。")
          .parent()
          .css({
            float: "unset",
            display: "block",
          });
      });

    // 根据ID快速跳转
    const h = $("span.name > h5").parent().get(0);
    if (/* this.configs.get("mcmodderUI") && */ h) {
      const s = $('<span class="small badge-row mcmodder-item-flip">').appendTo(h);
      const isTabPage = this.parent.href.includes("/tab/") ? "tab/" : "";
      const itemId = parseInt(this.parent.href.split("item/" + isTabPage)[1]);
      if (itemId > 1)
        s.append(
          `<a href="/item/${isTabPage}${itemId - 1}.html" class="text-danger"><i class="fas fa-arrow-left" />${itemId - 1}</a>`,
        );
      s.append(
        `<a href="/item/${isTabPage + (itemId + 1)}.html" class="text-success">${itemId + 1}<i class="fas fa-arrow-right" /></a>`,
      );
    }

    if (isCompactable && this.configs.getSettings("compactedChild")) {
      // 综合子资料紧凑化
      Utils.addStyle("table.table-bordered.righttable td {padding: 0rem;}");
      $(".col-lg-12.right > hr").remove();
      $("table.table-bordered.righttable").each((_, e) => {
        const target = $(e);
        target.find("tr").first().remove();
        const mainTr = target.find("tr:first-child()");
        target.find("tr:not(tr:first-child())").each((_, tr) => {
          mainTr.append(tr.innerHTML);
          tr.remove();
        });
        target.find("img").first().hide();
        $('<a class="mcmodder-largeicon-control">轻触展开大图标</a>')
          .appendTo(target.find("img").first().parent())
          .click((e) => {
            const target = $(e.currentTarget);
            const largeIcon = target.parent().find("img").first();
            if (Utils.isNodeHidden(largeIcon)) {
              target.html("轻触收起大图标");
              largeIcon.show();
            } else {
              target.html("轻触展开大图标");
              largeIcon.hide();
            }
          });
        target.parents(".item-row").find(".common-fuc-group").hide();
        target.parents(".maintext").find(".item-text .item-info-table").hide();
      });
    }

    $(".item-content").each((_, e) => {
      new MainText(this.parent, e);
    });

    new ItemTabInit(this.parent).run();
  }

  private renderEname(ename: string) {
    return `<span class="item-h5-ename">${
      // this.configs.get("mcmodderUI") ?
      `<a>${ename}</a>` // :
      // `(<a>${ ename }</a>)`
    }</span>`;
  }
}
