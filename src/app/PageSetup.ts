import { AdvancementID } from "../advancement/AdvancementUtils";
import type { Mcmodder } from "../Mcmodder";
import { Utils } from "../Utils";
import { Values } from "../Values";
import { DraggableFrame } from "../widget/draggable/DraggableFrame";
import { LinkPreviewPopoverController } from "../widget/popover/LinkPreviewPopoverController";
import { Swiper } from "../widget/Swiper";

interface ScreenAttachedFrameData {
  node: HTMLElement;
  parentPosY: number;
  parentHeight: number;
}

export class PageSetup {
  private readonly parent: Mcmodder;
  /** 已登记资料链接预览的链接（`updateItemTooltip` 会被多次调用，避免重复登记） */
  private readonly linkPreviewRegistered = new WeakSet<HTMLAnchorElement>();
  private screenAttachedFrames: ScreenAttachedFrameData[] = [];

  constructor(parent: Mcmodder) {
    this.parent = parent;
  }

  redirectToV4() {
    if (
      this.parent.configRepository.getSettings("forceV4") &&
      this.parent.href === `${this.parent.hostname}/`
    ) {
      window.location.href = `${this.parent.hostname}/v4/`;
    }
  }

  migrateLegacySettings() {
    // v2.2- 自定义字体配置兼容
    const useNotoSans = this.parent.configRepository.getSettings("useNotoSans");
    if (useNotoSans) {
      this.parent.configRepository.deleteSettings("useNotoSans");
      this.parent.configRepository.setSettings("customFont", 2);
    }
  }

  removeAds() {
    // 关闭主页&整合包区广告
    $("span")
      .filter((_, e) => $(e).attr("style") === Values.adTitleCss)
      .html("<a>× 广告</a>")
      .find("a")
      .click((e) => {
        $(e.currentTarget).parent().parent().hide();
      });
  }

  loadItemTypes() {
    this.parent.itemTypeList = this.parent.configRepository.getSettings("itemCustomTypeList") ?? [];
    if (typeof this.parent.itemTypeList === "string") {
      this.parent.configRepository.setSettings("itemCustomTypeList", Values.itemCustomTypeList);
      this.parent.itemTypeList = Values.itemCustomTypeList;
    }
    this.parent.itemTypeList = this.parent.itemTypeList!.concat(Values.itemDefaultTypeList);
  }

  setupFreezeAdvancements() {
    if (!this.parent.configRepository.getSettings("freezeAdvancements")) return;
    $(".common-task-tip").attr({
      id: "task-mcmodder-frozen",
      class: "mcmodder-task-tip",
    });
  }

  setupAprilFools() {
    if (!this.parent.configRepository.getSettings("enableAprilFools")) return;
    if (this.parent.href.includes("/author/22957.html")) {
      $("div.author-user-avatar img").attr(
        "src",
        "https://i.mcmod.cn/editor/upload/20230331/1680246648_2_vWiM.gif",
      );
    }
  }

  setupTableLeftAlign() {
    if (this.parent.configRepository.getSettings("tableLeftAlign")) {
      const f = (e: Element) => {
        const c = $(e).next();
        if (c.attr("class") === "figcaption")
          c.css("width", e.getBoundingClientRect().width + "px");
      };
      $(".common-text .figure .lazy").each((_, _e) => {
        const e = _e as HTMLImageElement;
        if (e.complete) {
          f(e);
        } else {
          e.onload = () => f(e);
        }
      });
    } else Utils.addStyle(".common-text .figure {align-items: center;}");
  }

  setupContentBlocks() {
    $(
      ".mold, .progress-list, .class-item-type li, .post-block, .tag li, .mcver li a, .tools-list li a, .edit-tools span, .comment-row, .comment-channel-list li a, .class-relation-list .relation li, .btn, .mcmodder-gui-alert, .edit-tools > span, .center-sub-menu a, .center-content.admin-list a, .center-card-block.badges, .center-card-border, .modlist-block, .common-center .maintext .item-give, .common-center .post-row .postname .tool li a",
    ).addClass("mcmodder-content-block");
    $(".common-nav .line").html('<i class="fa fa-chevron-right" />');
    $(".oredict-ad, .worldgen-list-ad").remove();
  }

  setupTextArea(): JQuery {
    const textArea = $(".text-area.common-text, .item-content.common-text, .post-row");
    // 去除正文异常背景
    if (!this.parent.configRepository.getSettings("disableAutoStyleFix")) {
      textArea
        .find("*")
        .filter((_i, c) => $(c).css("background-color") === "rgb(255, 255, 255)")
        .css("background-color", "");
      textArea
        .find("span")
        .filter((_i, c) => $(c).css("color") === "rgb(0, 0, 0)")
        .css("color", "");
    }

    // Swiper 调整
    $(".swiper-container").each((_, _container) => {
      const container = $(_container);
      new Swiper(container);
    });
    return textArea;
  }

  setupCustomAdvancements() {
    if (!this.parent.isV4 || !this.parent.configRepository.getSettings("customAdvancements")) {
      return;
    }
    // 更新自定义成就
    const completed = this.parent.configRepository.getProfile("completed");
    if (!completed) return;
    completed.split(",")?.forEach((sid) => {
      const id = Number(sid);
      const data = this.parent.advutils.getData(id);
      Utils.showTaskTip(
        data.image || "",
        PublicLangData.center.task.list[data.lang].title,
        PublicLangData.center.task.list[data.lang].content,
        "",
        data.range,
        "",
      );
    });
    this.parent.configRepository.setProfile("completed", "");
  }

  setupColumnHeight() {
    const areaLeft = $(".left");
    const areaRight = $(".class-info-right");
    if (!areaLeft.length || !areaRight.length) return;
    setTimeout(() => {
      const heightLeft = areaLeft.get(0).getBoundingClientRect().height;
      const heightRight = areaRight.get(0).getBoundingClientRect().height;
      $(".col-lg-12.right").css("min-height", `${Math.max(heightLeft, heightRight)}px`);
    }, 1e3);
  }

  setupLive2D() {
    if (
      !this.parent.href.startsWith(this.parent.hostname) ||
      this.parent.href.includes("tools/cbcreator") ||
      !this.parent.configRepository.getSettings("enableLive2D")
    ) {
      return;
    }
    const waifuFrame = $(`<div class="waifu">
      <div class="waifu-tips" style="opacity: 0;"></div>
      <canvas id="live2d" width="220" height="260" class="live2d"></canvas>
      <ul class="waifu-tool">
        <li name="menu" page="pageHome" class="active">
          <span data-original-title="返回主页" data-toggle="tooltip" class="fui-home"></span>
        </li>
        <li>
          <span data-original-title="赶走" data-toggle="tooltip" class="fui-cross"></span>
        </li>
      </ul>
    </div>`).prependTo("body");
    new DraggableFrame(waifuFrame);

    $(
      `<link rel="stylesheet" type="text/css" href="${this.parent.hostname}/live2d/waifu.css">`,
    ).appendTo("head");

    $(`
      <script src="${this.parent.hostname}/live2d/waifu-tips.js" />
      <script src="${this.parent.hostname}/live2d/live2d.js" />
      <script type="text/javascript">initModel("${this.parent.hostname}/live2d/")</script>
    `).appendTo("body");

    $(document).on("click", ".waifu-tool .fui-cross", () => {
      $.cookie("mcmodgirl_hide", null, { path: "/" });
      this.parent.configRepository.setSettings("enableLive2D", false);
    });
    if (this.parent.configRepository.getSettings("customAdvancements")) {
      $(document).on("click", ".waifu", () => {
        this.parent.advutils.addProgress(AdvancementID.CLICK_GIRL_100_TIMES);
      });
    }
  }

  setupPageChrome() {
    $(".common-background").remove();
    $("#key").css("color", "var(--mcmodder-color-text)");
  }

  updateScreenAttachedFrame(node: HTMLElement) {
    const parent = node.parentElement;
    if (!parent) return;
    this.screenAttachedFrames = this.screenAttachedFrames.filter((e) => e.node != node);
    this.screenAttachedFrames.push({
      node: node,
      parentPosY: Utils.getAbsolutePos(parent).y,
      parentHeight: parent.getBoundingClientRect().height,
    });
  }

  setupScreenAttachedScroll() {
    window.addEventListener(
      "scroll",
      Utils.throttle(() => {
        this.screenAttachedFrames.forEach((e) => {
          e.node.style.top =
            Math.max(0, window.scrollY - e.parentPosY + Values.headerContainerHeight) + "px";
        });
      }, 16),
      { passive: true },
    );
  }

  updateItemTooltip() {
    // 鼠标悬浮预览介绍
    if (this.parent.configRepository.getSettings("hoverDescription")) {
      // 这些区域站点自带悬浮预览，先摘掉其事件，避免与本脚本的弹出框叠加
      $(".common-imglist li, .item-list-type-right span, .relation a").off();
      $("a")
        .filter((_, e) => {
          const href = (e as HTMLAnchorElement).href;
          return (
            /\/\/www1?\.mcmod\.cn\/item\/[0-9]*\.html/.test(href) ||
            /\/\/www1?\.mcmod\.cn\/class\/[0-9]*\.html/.test(href)
          );
        })
        .filter((_, e) => {
          const c = $(e);
          if (c.closest(".mcmodder-popover").length) return false;
          if (c.closest(".modlist-block .title").length) return false;
          if (c.parent().hasClass("item-table-hover")) return false;
          return true;
        })
        .each((_, e) => {
          const link = e as HTMLAnchorElement;
          if (this.linkPreviewRegistered.has(link)) return;
          this.linkPreviewRegistered.add(link);

          const $link = $(link);
          // 站点可能已经初始化过 tooltip，先销毁它，避免两套悬浮框同时出现
          if (typeof $link.tooltip === "function" && $link.data("bs.tooltip")) {
            $link.tooltip("dispose");
          }
          $link.removeAttr("title data-toggle data-original-title data-html data-placement");

          const href = link.href;
          const kind = href.includes("/item/") ? "item" : "class";
          const id = Utils.abstractIDFromURL(href, kind);
          if (!id) return;
          const sourceUrl = new URL(href).pathname.replace(/^\//, "");
          LinkPreviewPopoverController.instance.add(link, {
            type: "linkPreview",
            anchorElement: link,
            parent: this.parent,
            href,
            sourceUrl,
            kind,
            id,
          });
        });
    }
    Utils.updateAllTooltip();
  }

  setupTooltipCleanup() {
    document.addEventListener("pointerover", (e) => {
      const target = e.target;
      if (!(target instanceof HTMLElement && target.classList.contains("tooltip"))) {
        return;
      }
      target.remove();
    });
  }
}
