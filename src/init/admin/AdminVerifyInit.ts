import { createApp, ref, shallowRef, type App, type ShallowRef } from "vue";
import { HorizontalDraggableFrame } from "../../widget/draggable/HorizontalDraggableFrame";
import Countdown from "../../vue/components/Countdown.vue";
import { TimerUtils } from "../../widget/TimerUtils.ts";
import { Utils } from "../../Utils.ts";
import type { Mcmodder } from "../../Mcmodder.ts";
import { InputListPopoverController } from "../../widget/popover/InputListPopoverController.ts";
import { MainText } from "../../widget/MainText.ts";
import TextComparator from "../../vue/components/TextComparator.vue";
import { AdminBaseInit } from "./AdminBaseInit.ts";
import { Values } from "../../Values.ts";
import { ClassEditRules } from "../../editrule/ClassEditRules.ts";
import { ItemEditRules } from "../../editrule/ItemEditRules.ts";
import { TabEditRules } from "../../editrule/TabEditRules.ts";
import VerifyTimeline from "../../vue/components/VerifyTimeline.vue";
import {
  createClassModifiers,
  createItemModifiers,
  createTabModifiers,
  type ClassModifiers,
  type ItemModifiers,
  type TabModifiers,
  type VerifyModifierContext,
} from "./VerifyModifiers.ts";

type ParsedOpinion = Record<ElementOf<typeof Values.suggestionTypes>["id"], number>;

interface VerifyListPayload {
  classID: string;
  userID: string;
  ignoreManager?: string;
  classAddOnly: string;
  typeID: string;
}

export class AdminVerifyInit extends AdminBaseInit {
  private static readonly passButtonSelector = "#verify-pass-btn:not(.edit), #assistant-pass-btn";
  private static readonly refundButtonSelector =
    "#verify-refund-btn:not(.edit), #assistant-refund-btn";
  private static readonly checkButtonSelector = "#assistant-check-btn";
  private static readonly reasonInputSelector = "#verify-reason, #assistant-reason";
  /** 视口宽度低于该值时强制关闭分屏，避免左右两栏都过于狭窄 */
  private static readonly splitScreenMinWidth = 900;

  private readonly splitScreenOnVerify: boolean;
  private readonly lastRefundText: Record<number, string> = {};
  private verifyContainer?: JQuery;
  private verifyWindow?: JQuery;
  private verifyFrame?: JQuery;
  private verifyTable?: JQuery;
  private verifyWindowDivider?: HorizontalDraggableFrame;
  private passButton?: JQuery;
  private refundButton?: JQuery;
  private checkButton?: JQuery;
  private reasonInput?: JQuery;
  private prevHeight = 0;
  private verifyID: number | undefined;
  /** 分屏容器等只需挂载一次的节点是否已创建 */
  private frameMounted = false;
  /** 分屏当前是否实际生效（页面足够宽且配置开启） */
  private splitActive = false;
  /** 待审列表自动查询的定时器句柄，用于重进页面时替换旧定时器 */
  private notifyTimer?: number;
  /** 挂载在审核窗内、仅创建一个实例的正文对比组件（`TextComparator`） */
  private textComparator?: App;
  /** 挂载在审核窗内、仅创建一个实例的审核足迹时间线组件（`VerifyTimeline`） */
  private timeline?: App;
  /** 提交的编辑中，小图标查看组件 */
  private smallIconViewer?: App;
  /** 提交的编辑中，大图标查看组件 */
  private largeIconViewer?: App;
  /** 当前的内容中，小图标查看组件 */
  private prevSmallIconViewer?: App;
  /** 当前的内容中，大图标查看组件 */
  private prevLargeIconViewer?: App;
  /** 正文对比组件的挂载点，每次加载待审项后被重新插回审核按钮之前 */
  private comparatorContainer?: HTMLElement;
  /** 时间线组件的挂载点，每次加载待审项后被重新插回审核按钮之后 */
  private timelineContainer?: HTMLElement;
  /** 正文对比组件当前读取的编辑前后正文（`modifyMainText` 写，`mountTextComparator` 读） */
  private readonly comparatorTextA = shallowRef($());
  private readonly comparatorTextB = shallowRef($());
  /** 传给组件的正文来源，组件据此在原地刷新对比结果 */
  private get comparatorTexts(): { textA: ShallowRef<JQuery>; textB: ShallowRef<JQuery> } {
    return { textA: this.comparatorTextA, textB: this.comparatorTextB };
  }
  private set comparatorTexts(texts: { textA: JQuery; textB: JQuery }) {
    this.comparatorTextA.value = texts.textA;
    this.comparatorTextB.value = texts.textB;
  }
  /** 时间线组件相关参数 */
  private readonly lastRefundElement = shallowRef($());
  private readonly assistantSuggestionElement = shallowRef($());
  private readonly lastSubmission = ref(0);
  /** 分屏是否可用，以及当前页面宽度是否足以启用分屏 */
  private get enableSplit() {
    return this.splitScreenOnVerify && window.innerWidth >= AdminVerifyInit.splitScreenMinWidth;
  }
  private readonly locateButton = $(
    '<a class="mcmodder-verify-locate" title="在待审列表定位本待审项"><i class="fa fa-crosshairs"></i></a>',
  );

  /**
   * 主站通用快捷搜索功能下方的一段待审项基本信息，包括：
   * - 操作类型：[模组/资料/合成表/教程/作者][添加/修改/删除]
   * - 编辑者：只显示昵称，不包含 UID
   * - 最后提交时间：以「YYYY-MM-DD hh:mm:ss (...前)」的格式展示
   */
  private verifyInfo: Record<string, string> = {};

  private verifyClassID: number | undefined;
  private readonly modifierContext: VerifyModifierContext;
  private readonly classModifiers: ClassModifiers;
  private readonly itemModifiers: ItemModifiers;
  private readonly tabModifiers: TabModifiers;

  constructor(parent: Mcmodder) {
    super(parent);

    const assistantViewed = this.configs.getAll("assistantViewed") ?? {};
    Object.values(assistantViewed).forEach((numberList) => {
      const length = numberList.length;
      for (let i = 0; i < length; i++) {
        const el = numberList[i];
        if (typeof el === "number") {
          numberList[i] = [el, 0];
        }
      }
    });
    this.assistantViewed = assistantViewed as Record<
      keyof typeof assistantViewed,
      Exclude<ElementOf<ValueOf<typeof assistantViewed>>, number>[]
    >;

    this.assistantViewedMap = new Map<number, number>();
    this.splitScreenOnVerify = this.configs.getSettings("splitScreenOnVerify") ?? false;

    this.modifierContext = {
      parent: this.parent,
      getVerifyInfo: () => this.verifyInfo,
      getVerifyClassID: () => this.verifyClassID,
      setVerifyClassID: (id) => {
        this.verifyClassID = id;
      },
      appendImgContainer: (element) => this.appendImgContainer(element),
      iconModifier: (content) => this.iconModifier(content),
      getIconViewer: (key) => {
        switch (key) {
          case "small":
            return this.smallIconViewer;
          case "large":
            return this.largeIconViewer;
          case "prevSmall":
            return this.prevSmallIconViewer;
          case "prevLarge":
            return this.prevLargeIconViewer;
        }
      },
      setIconViewer: (key, app) => {
        switch (key) {
          case "small":
            this.smallIconViewer = app;
            break;
          case "large":
            this.largeIconViewer = app;
            break;
          case "prevSmall":
            this.prevSmallIconViewer = app;
            break;
          case "prevLarge":
            this.prevLargeIconViewer = app;
            break;
        }
      },
    };
    this.classModifiers = createClassModifiers(this.modifierContext);
    this.itemModifiers = createItemModifiers(this.modifierContext);
    this.tabModifiers = createTabModifiers(this.modifierContext);
  }

  override getTriggerTitle() {
    return "模组区内容审核";
  }

  run() {
    this.rearrange();

    this.appendUserFilter();

    this.verifyClassID = undefined;
    this.prevHeight = 0;

    // 分屏是否启用随页面宽度实时变化：窄屏时退回原生审核窗
    this.updateSplitState();

    this.singleVerifyObserver.observe($("#connect-frame-sub").get(0), {
      childList: true,
      subtree: true,
    });

    if (!$("#mcmodder-check-verification").length) {
      this.appendCheckButton();
    }

    const interval = this.configs.getSettings("alwaysNotifyVerification") ?? 0;
    if (interval > 0.1) {
      clearInterval(this.notifyTimer);
      this.notifyTimer = window.setInterval(
        () => {
          if ($(".page-header .title").text() != "模组区内容审核") {
            return;
          }
          this.compareAndUpdateVerifyList();
        },
        Math.max(interval * 60 * 1e3, 6e3),
      );
    }
  }

  /** 卸载已失效的分屏容器，并释放挂载在其中的 Vue 组件。 */
  private resetSplitFrame() {
    this.frameMounted = false;
    this.splitActive = false;
    this.prevHeight = 0;
    $("html").removeClass("mcmodder-verify-split");
    this.textComparator?.unmount();
    this.textComparator = undefined;
    this.timeline?.unmount();
    this.timeline = undefined;
    this.smallIconViewer?.unmount();
    this.smallIconViewer = undefined;
    this.largeIconViewer?.unmount();
    this.largeIconViewer = undefined;
    this.prevSmallIconViewer?.unmount();
    this.prevSmallIconViewer = undefined;
    this.prevLargeIconViewer?.unmount();
    this.prevLargeIconViewer = undefined;
    this.verifyWindowDivider?.$instance.remove();
    this.verifyWindowDivider = undefined;
    this.verifyContainer?.remove();
    this.verifyContainer = undefined;
    this.verifyWindow = undefined;
    this.verifyFrame = undefined;
  }

  /** 根据当前页面宽度与配置同步分屏的启用状态。 */
  private updateSplitState() {
    // 分屏窗口所在节点被宿主替换时（重新登录、后台整体刷新），旧的已失效，需要重新挂载
    if (this.frameMounted && this.verifyContainer?.get(0).isConnected === false) {
      this.resetSplitFrame();
    }
    if (!this.enableSplit) {
      this.setSplitActive(false);
      return;
    }
    if (!this.frameMounted && !this.mountSplitFrame()) {
      this.setSplitActive(false);
      return;
    }
    this.setSplitActive(true);
  }

  /**
   * 创建分屏容器（仅创建一次）。
   *
   * @returns 是否创建成功；`#connect-frame` 尚未渲染时返回 `false`。
   */
  private mountSplitFrame() {
    const connectedFrame = document.getElementById("connect-frame");
    if (!connectedFrame) return false;
    this.verifyContainer = $("<div>").appendTo(connectedFrame);
    this.verifyWindow = $('<div id="mcmodder-verify-window">').appendTo(this.verifyContainer);
    this.verifyFrame = $(`<div id="mcmodder-verify-window-frame">`).appendTo(this.verifyWindow);
    this.verifyWindowDivider = new HorizontalDraggableFrame(
      "verifyWindowDivider",
      this.configs,
      {},
      connectedFrame,
    )
      .setHorizontalPos(1)
      .bindRight(this.verifyContainer, true);
    this.frameMounted = true;

    // 打开待审项时打开分屏
    $("#connect-frame-sub").on("click", "tr[data-data]", (e) => {
      const target = $(e.currentTarget);
      if (this.splitActive) {
        this.verifyFrame!.empty()
          .addClass("mcmodder-loading-container")
          .append(`<div class="mcmodder-loading"></div>`);
        this.verifyWindowDivider!.expandIfCollapsed();
      }
      this.mergeChangedOpinions(target);
    });
    return true;
  }

  /**
   * 切换分屏的启用状态。
   *
   * 禁用时把待审项内容还给原生审核窗，启用时再取回分屏窗，避免宽度变化时丢失当前审核内容。
   */
  private setSplitActive(active: boolean) {
    if (active) {
      if (!this.frameMounted || this.splitActive) return;
      this.splitActive = true;
      $("html").addClass("mcmodder-verify-split");
      this.verifyWindowDivider?.$instance.show();
      this.verifyFrame = $("#mcmodder-verify-window-frame");
      const nativeFrame = $("#verify-window-frame");
      // 窄屏期间打开的待审项内容仍在原生审核窗内，此时需要迁移到分屏窗
      if (nativeFrame.find(".verify-info-table").length) {
        this.handleSplitMutation(nativeFrame);
      }
      this.verifyWindowDivider?.updateHorizontalPos();
      this.updateVerifyWindowHeight();
      this.locateButton.show();
    } else {
      if (this.splitActive) {
        // 搬回原生审核窗前展开分屏排版时折叠的第一段，避免原生审核窗默认隐藏内容
        const firstParagraph = this.verifyFrame?.find("> p:first-child()");
        if (firstParagraph?.attr("data-mcmodder-split-header")) {
          firstParagraph.attr("hide", "0").next().show();
          firstParagraph.find("span").html("[折叠]");
        }
        const nativeFrame = $("#verify-window-frame");
        if (nativeFrame.length) {
          if (this.verifyFrame?.hasClass("mcmodder-loading-container")) {
            // 加载中的占位符不需要搬回原生审核窗
            this.verifyFrame.empty().removeClass("mcmodder-loading-container");
          } else {
            this.moveChildren(this.verifyFrame, nativeFrame);
          }
          this.verifyFrame = nativeFrame;
        }
        this.splitActive = false;
        this.prevHeight = 0;
      }
      $("html").removeClass("mcmodder-verify-split");
      this.verifyContainer?.hide();
      this.verifyWindowDivider?.$instance.hide();
      this.locateButton.hide();
    }
  }

  /**
   * 用原生 DOM 搬运子节点，避免 jQuery 在插入时重新执行内容中的 `<script>`。
   * 审核内容可能在原生审核窗与分屏窗之间来回搬运，重复执行脚本会产生副作用。
   */
  private moveChildren(from: JQuery | undefined, to: JQuery | undefined) {
    const fromNode = from?.get(0);
    const toNode = to?.get(0);
    if (!fromNode || !toNode) return;
    Array.from(fromNode.childNodes).forEach((node) => toNode.appendChild(node));
  }

  /** 把原生审核窗中已加载的待审项内容搬进分屏窗，并做一次分屏排版。 */
  private handleSplitMutation(nativeFrame: JQuery) {
    if (!this.verifyFrame) return;
    // 分屏窗可能处于收起状态（例如窄屏下打开待审项后拉宽窗口），此时需要展开
    this.verifyWindowDivider?.expandIfCollapsed();
    this.verifyFrame.empty().removeClass("mcmodder-loading-container");
    this.moveChildren(nativeFrame, this.verifyFrame);
    const firstParagraph = this.verifyFrame.find("> p:first-child()");
    // 内容可能已经排版过（例如宽度恢复后从原生审核窗搬回），避免重复插入展开按钮
    if (!firstParagraph.attr("data-mcmodder-split-header")) {
      firstParagraph.next().hide();
      firstParagraph
        .append("<span>[展开]</span>")
        .attr({
          "data-mcmodder-split-header": "1",
          hide: "1",
        })
        .click((e) => {
          const t = $(e.currentTarget);
          if (t.attr("hide") === "1") {
            t.attr("hide", "0").next().show();
            t.find("span").html("[折叠]");
          } else {
            t.attr("hide", "1").next().hide();
            t.find("span").html("[展开]");
          }
        });
    }
    this.verifyFrame.find("> hr").remove();
    this.verifyFrame.find(".verify-action-btns br").remove();
    this.verifyFrame.find(".assistant-action-btns br").remove();
    // 内容从原生审核窗搬入分屏窗后，待审项所在容器的实际高度会变化，需要重算分屏窗高度
    this.updateVerifyWindowHeight();
  }

  /** 分屏窗由 sticky 吸顶；此处仅在接近容器底部时收缩其高度，并补偿内部滚动位置。 */
  private updateVerifyWindowHeight() {
    const container = this.verifyContainer;
    const verifyWindow = this.verifyWindow;
    if (!this.splitActive || !container?.is(":visible") || !verifyWindow) return;
    const verifyWindowElement = verifyWindow.get(0);
    const top = document.scrollingElement?.scrollTop;
    const bottom = container.prop("scrollHeight") as number;
    if (top != undefined) {
      const height = Math.min(bottom - top, screen.height);
      verifyWindow.css("height", height + "px");
      if (height < this.prevHeight) {
        const scrollTopMax = verifyWindowElement.scrollHeight - verifyWindowElement.clientHeight;
        if (scrollTopMax - verifyWindowElement.scrollTop < 100) {
          const shift = this.prevHeight - height;
          verifyWindowElement.scrollBy({ top: shift });
        }
      }
      this.prevHeight = height;
    }
  }

  /** 当前是否处于审核页面（后台为 SPA，resize 监听需要自行判断）。 */
  private isVerifyPage() {
    return (
      $("#connect-frame > div.page-header > h1.title").first().text() === this.getTriggerTitle()
    );
  }

  override firstRun() {
    window.addEventListener(
      "resize",
      Utils.animationThrottle(() => {
        if (!this.isVerifyPage()) return;
        this.updateSplitState();
        this.updateVerifyWindowHeight();
      }),
      {
        passive: true,
      },
    );
    window.addEventListener(
      "scroll",
      Utils.animationThrottle(() => this.updateVerifyWindowHeight()),
      {
        passive: true,
      },
    );
    $(document).on("click", ".mcmodder-verify-locate", () => {
      if (this.verifyID === undefined) {
        Utils.commonMsg("待审项 ID 获取失败...", false);
        return;
      }
      const tr = this.getEntry(this.verifyID);
      if (tr.length) {
        Utils.highlight(tr, "gold", 2e3, true);
      } else {
        Utils.commonMsg("在当前显示的待审列表中找不到本待审项...", false);
      }
    });

    this.initAssistantViewed();
    $(document)
      .on("click", ".mcmodder-compare-icon", (e) => {
        $(e.currentTarget).toggleClass("large");
      })
      .on("click", ".assistant-action-btns .action-btn", (e) => {
        const data = (e.currentTarget as HTMLElement).dataset.data;
        if (!data) {
          return;
        }
        const id = Number(JSON.parse(data).verifyID);
        this.markEntryAsViewed(id);
        this.getEntry(id).addClass("mcmodder-verify-commented");
      })
      .keydown((e) =>
        setTimeout(() => {
          // 由于swal自身的特性，直接检测会导致连续触发二次确认按钮，这里使用setTimeout
          if (this.parent.isMobileClient) {
            return;
          }
          if (this.parent.configRepository.isKeyMatchConfig("keybindVerifyCheck", e)) {
            e.stopPropagation();
            this.checkButton?.click();
          } else if (this.parent.configRepository.isKeyMatchConfig("keybindVerifyPass", e)) {
            e.stopPropagation();
            this.passButton?.click();
          } else if (this.parent.configRepository.isKeyMatchConfig("keybindVerifyRefund", e)) {
            e.stopPropagation();
            this.refundButton?.click();
          } else if (this.parent.configRepository.isKeyMatchConfig("keybindVerifyReason", e)) {
            e.preventDefault();
            this.reasonInput?.focus();
          }
        }, 10),
      );
  }

  private readonly singleVerifyObserver = new MutationObserver((mutationList) => {
    for (const mutation of mutationList) {
      const verifyInfoTable = Array.from(mutation.addedNodes).find(
        (c) =>
          c.nodeType === Node.ELEMENT_NODE &&
          (c as HTMLElement).classList.contains("verify-info-table") &&
          !(c as HTMLElement).hasAttribute("data-mcmodder-verify-processed"),
      );
      if ((mutation.target as HTMLElement).id === "verify-window-frame" && verifyInfoTable) {
        // 当所有详情已全部加载完成
        if (this.splitActive) {
          this.handleSplitMutation($(mutation.target));
        } else {
          this.verifyFrame = $("#verify-window-frame");
        }
        this.onVerifyContentsLoaded();
      } else {
        const table = Array.from(mutation.addedNodes).filter(
          (node) => (node as Element).id === "verify-list-table",
        )[0];
        if (table) {
          $(table)
            .children("tbody")
            .children()
            .each((_, e) => {
              this.checkEntry(e);
              this.addUserLink(e);
            });
        }
      }
    }
  });

  /** 每次审核信息全部加载完成后所触发的回调。 */
  private onVerifyContentsLoaded() {
    // 标记已处理，避免内容在分屏窗与原生审核窗之间搬动时被误判为新加载
    this.verifyFrame!.find(".verify-info-table").attr("data-mcmodder-verify-processed", "1");

    // 定位
    try {
      this.verifyID = this.verifyFrame!.find("#verify-pass-btn, #assistant-pass-btn").data(
        "data",
      ).verifyID;
      const p = $(`<p>本待审项 ID = </p>`).prependTo(this.verifyFrame!);
      const id = $(`<span class="mcmodder-slim-dark">${this.verifyID}</span>`).appendTo(p);
      Utils.addClickCopyEvent(id, "本待审项 ID ", this.verifyID);
      this.locateButton.appendTo(p);
    } catch (e) {
      Utils.commonMsg("读取待审项 ID 失败: " + String(e), false);
    }

    // 解析基本信息
    this.verifyInfo = this.parseVerifyInfo();

    // if (info["操作类型"] === "资料修改") {
    //   const tr = $(`#verify-row-${ verifyID }-tr`);
    //   const td = tr.children("td:nth-child(2)");
    //   const itemLink = td.children("a.ignore-parent").attr("href");
    //   itemID = McmodderUtils.abstractIDFromURL(itemLink, "item");
    // }

    // 初始化按钮
    this.modifyButton();

    this.verifyTable = $(".verify-info-table");
    const tbody = this.verifyTable.children("tbody");
    const contents = this.parseVerifyInfoTable(tbody);

    this.parseAndModifyTable(contents);

    // 表内的正文已被搬运到审核窗内，组件可挂载（或复用）了
    this.mountTextComparator();

    // 审核足迹时间线同理
    this.mountTimeline();

    // 附言缓存
    this.cacheMessage();
  }

  private appendImgContainer(e: Element) {
    const recipeContainer = $(`<div class="mcmodder-verify-imgcontainer">`).insertBefore(e);
    $(e).appendTo(recipeContainer);
  }

  /** 解析待审项的基本信息。 */
  private parseVerifyInfo() {
    let currentPos = 0;
    const verifyInfo: Record<string, string> = {};
    const verifyInfoText = this.verifyFrame!.children("p")
      .filter((_, p) => p.textContent.startsWith("操作类型"))
      .get(0).firstChild as Text;
    verifyInfoText.data.split("，").forEach((text) => {
      const colon = text.indexOf("：");
      if (colon < 0) return;
      const key = text.slice(0, colon);
      const value = text.slice(colon + 1);
      verifyInfo[key] = value;

      // 添加用户个人主页链接
      if (key === "编辑者" && this.verifyID !== undefined) {
        const uid = this.getEditor(this.verifyID);
        const mid = verifyInfoText.splitText(currentPos + key.length + 1);
        mid.splitText(value.length);
        const link = document.createElement("a");
        link.innerText = value;
        link.target = "_blank";
        link.href = Utils.getCenterURL(uid);
        mid.replaceWith(link);
      }
      currentPos += text.length + 1;
    });
    return verifyInfo;
  }

  /** 为按钮与附言输入框添加快捷键提示，并为附言输入框绑定快捷输入配置。 */
  private modifyButton() {
    this.passButton = this.verifyFrame!.find(AdminVerifyInit.passButtonSelector);
    this.refundButton = this.verifyFrame!.find(AdminVerifyInit.refundButtonSelector);
    this.checkButton = this.verifyFrame!.find(AdminVerifyInit.checkButtonSelector);
    this.reasonInput = this.verifyFrame!.find(AdminVerifyInit.reasonInputSelector);

    if (!this.parent.isMobileClient) {
      this.passButton.append(" " + Utils.keyToHTML(this.configs.getSettings("keybindVerifyPass")!));
      this.refundButton.append(
        " " + Utils.keyToHTML(this.configs.getSettings("keybindVerifyRefund")!),
      );
      this.checkButton.append(
        " " + Utils.keyToHTML(this.configs.getSettings("keybindVerifyCheck")!),
      );
      this.reasonInput.attr(
        "placeholder",
        `填写附言或退回理由.... (按下 ${Utils.keyToString(
          this.configs.getSettings("keybindVerifyReason")!,
        )} 以快速聚焦)`,
      );
    }

    InputListPopoverController.instance.add(this.reasonInput.get(0) as HTMLInputElement, {
      type: "inputList",
      delimiter: "；",
      hideBeforeInput: true,
      suggestionManager: {
        configs: this.configs,
        configKey: "verifyReasons",
      },
      zIndex: 999, // swal2 = 1000, sidebar = 500, .model = 999（但是已经被脚本的 #verify-window 覆写成 998）
    });
  }

  /** 将展示待审项详细信息的表格解析为行标题与内容的键值对，便于后续处理。 */
  private parseVerifyInfoTable(tbody: JQuery) {
    const contents: Record<string, VerifyContent> = {};

    const pick = (el: JQuery) => {
      const text = el.find(".verify-copy-text");
      return text.length === 0 ? el : text;
    };

    tbody.contents().each((_, e) => {
      const row = $(e);
      const rowText = e.firstChild?.textContent;
      if (!rowText) return;
      const currentCell = row.children("td:nth-child(2)");
      const previousCell = row.children("td:nth-child(3)");

      contents[rowText] = {
        row,
        title: rowText,
        currentCell,
        previousCell,
        currentText: row.children("td:nth-child(2)").find(".verify-copy-text"),
        previousText: row.children("td:nth-child(3)").find(".verify-copy-text"),
        current: pick(currentCell),
        previous: pick(previousCell),
      };
    });

    return contents;
  }

  private iconModifier(content: VerifyContent) {
    content.row.find("img").each((_, _img) => {
      const img = _img as HTMLImageElement;
      img.classList.add("mcmodder-compare-icon", "mcmodder-iconbg");
      const work = () => {
        const size = img.width;
        switch (size) {
          case 32:
            img.classList.add("item-32px");
            break;
          case 36:
            img.classList.add("buff-36px");
            break;
          case 128:
            img.classList.add("item-128px");
            break;
          case 144:
            img.classList.add("buff-144px");
            break;
        }
      };
      if (img.complete) work();
      else img.onload = () => work();
    });
  }

  private parseAndModifyTable(contents: Record<string, VerifyContent>) {
    const data: McmodClassEditorInnerData | McmodItemEditorInnerData | McmodTabEditorInnerData = {};
    const type = this.verifyInfo["操作类型"];
    const isClass = type.startsWith("模组");
    const isItem = type.startsWith("资料");
    const isTab = type.startsWith("合成表");
    const isAdd = type.endsWith("添加");
    let hasText = false;

    Object.values(contents).forEach((content) => {
      const rowText = content.title;
      if (rowText.includes("介绍") || rowText.includes("正文")) {
        this.modifyMainText(content, data as McmodClassEditorInnerData | McmodItemEditorInnerData);
        hasText = true;
      }
      if (isClass) {
        this.classModifiers[rowText as ValueOf<typeof Values.classEditFields>]?.(
          content,
          data as McmodClassEditorInnerData,
        );
      } else if (isItem) {
        this.itemModifiers[rowText as ValueOf<typeof Values.itemEditFields>]?.(
          content,
          data as McmodItemEditorInnerData,
        );
      } else if (isTab) {
        this.tabModifiers[rowText as ValueOf<typeof Values.tabEditFields>]?.(
          content,
          data as McmodTabEditorInnerData,
        );
      }
    });

    // 若没有出现正文栏，则隐藏文本对比
    if (!hasText) {
      this.comparatorTexts = {
        textA: $(),
        textB: $(),
      };
    }

    let result;
    if (isClass) {
      result = ClassEditRules.check(data as McmodClassEditorInnerData, isAdd);
    } else if (isItem) {
      result = ItemEditRules.check(data as McmodItemEditorInnerData, isAdd);
    } else if (isTab) {
      result = TabEditRules.check(data as McmodTabEditorInnerData, isAdd);
    } else {
      return;
    }

    this.displayCheckResult(result);
  }

  /** 查错提示的级别与展示样式，与百科原生编辑页一致。 */
  private static readonly checkResultClassName = {
    error: {
      text: "text-danger",
      // 原生为 window-close，times-rectangle 外形相近，但是这两者都因未知原因而不会显示
      icon: "fa-times-circle",
    },
    warning: {
      text: "text-warning",
      icon: "fa-warning",
    },
    info: {
      text: "text-info",
      icon: "fa-wrench",
    },
  } as const satisfies Record<keyof VerifyCheckResult, { text: string; icon: string }>;

  /** 根据表格内容来对模组添加类的待审项做出简单的快速查错。 */
  private displayCheckResult(result: VerifyCheckResult) {
    const warnContainer = $('<div class="mcmodder-verify-simplecheck">').insertBefore(
      this.verifyTable!,
    );
    (Object.keys(AdminVerifyInit.checkResultClassName) as (keyof VerifyCheckResult)[]).forEach(
      (level) => {
        result[level].forEach((message) => {
          $(
            `<p class="${AdminVerifyInit.checkResultClassName[level].text}">
              <i class="fa ${AdminVerifyInit.checkResultClassName[level].icon}" />${Utils.escapeHTML(message)}
            </p>`,
          ).appendTo(warnContainer);
        });
      },
    );
  }

  /**
   * 对正文行的修改：移除百科原生的正文复制快捷键，向组件提供本次的编辑前后正文。
   *
   * 组件只挂载一次（见 {@link mountTextComparator}），此处仅替换它读取的正文节点，
   * 由组件自行重算对比结果——重建组件会丢失用户已选的对比模式，并留下一个废弃的组件实例。
   */
  private modifyMainText(
    content: VerifyContent,
    data: McmodClassEditorInnerData | McmodItemEditorInnerData,
  ) {
    // 正文对比
    this.verifyFrame!.find(".verify-copy-btn")
      .parent()
      .filter((_, c) => $(c).css("position") === "absolute")
      .remove(); // 移除原版复制按钮

    let textA = content.previous;
    let textB = content.current;
    const commonTextA = textA.find(".common-text");
    const commonTextB = textB.find(".common-text");
    if (commonTextA.length) textA = commonTextA;
    if (commonTextB.length) textB = commonTextB;
    this.comparatorTexts = { textA, textB };
    data.content = commonTextB.html();

    // comparatorTexts 的 diff 是异步的，这里确保 diff 完成后再添加链接标注，
    // 避免链接标注元素错误地参与 diff
    setTimeout(() => {
      new MainText(this.parent, textA);
      new MainText(this.parent, textB);
    }, 0);
  }

  /**
   * 挂载正文对比组件：整个会话内只挂一次，切换待审项时只换它读取的正文（见 {@link modifyMainText}）。
   *
   * 审核窗在每次加载待审项时都被清空（见 `run` 中挂载的分屏点击处理），组件的挂载点因此会
   * 脱离文档——此时把**同一个节点**插回原位即可，Vue 仍绑定在它上面，无需重建组件。
   */
  private mountTextComparator() {
    if (this.textComparator === undefined) {
      this.comparatorContainer = document.createElement("div");
      this.textComparator = createApp(TextComparator, {
        parent: this.parent,
        ...this.comparatorTexts,
      });
      this.textComparator.mount(this.comparatorContainer);
    }
    const insertPos = this.verifyFrame!.find(".verify-action-btns, .assistant-action-btns")
      .parent()
      .children()
      .first();
    $(insertPos).before(this.comparatorContainer!);
  }

  private mountTimeline() {
    this.lastRefundElement.value = this.verifyFrame!.find(
      '[style="color:#FFF;background:indianred;font-size:12px;display:inline;word-break:break-all;"]',
    );
    const lastSubmissionText = this.verifyInfo["最后提交时间"].match(
      /\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}/,
    );
    if (lastSubmissionText === null) {
      throw new Error("`lastSubmissionText` is null");
    }
    this.lastSubmission.value = Utils.parseUTC8Time(lastSubmissionText[0]);
    this.assistantSuggestionElement.value = this.verifyFrame!.find(".assistant-sug");

    if (this.timeline === undefined) {
      this.timelineContainer = document.createElement("div");
      this.timelineContainer.classList.add("mcmodder-verify-timeline");
      this.timeline = createApp(VerifyTimeline, {
        lastRefundElement: this.lastRefundElement,
        lastSubmission: this.lastSubmission,
        assistantSuggestionElement: this.assistantSuggestionElement,
      });
      this.timeline.mount(this.timelineContainer);
    }

    $(this.timelineContainer!).insertAfter(
      this.verifyFrame!.find(".verify-action-btns, .assistant-action-btns"),
    );
  }

  /**
   * 将所填写的附言自动暂存在 {@link lastRefundText} 中（仅限当前会话，不持久储存）。
   * 下次打开同待审项时，自动读取并重新填充在附言输入框内。
   */
  private cacheMessage() {
    const verifyId = Number(
      JSON.parse($("#verify-pass-btn, #assistant-pass-btn").attr("data-data")).verifyID,
    );
    $("#verify-reason, #assistant-reason")
      .val(this.lastRefundText[verifyId] ?? "")
      .focusout((e) => {
        this.lastRefundText[verifyId] = (e.currentTarget as HTMLInputElement).value;
        if (e.currentTarget.id === "assistant-reason" && this.verifyID) {
          this.markEntryAsViewed(this.verifyID);
        }
      });
  }

  /** 将审核模块向上移动，常用提示下沉 */
  private rearrange() {
    const containerWidgets = $(".container-widget").children();
    containerWidgets.eq(1).insertAfter(containerWidgets.eq(-1));
  }

  /** 新增一个只显示指定用户待审项的选项 */
  private appendUserFilter() {
    const widget = $(".verify-user-filter").first().parents(".panel");
    $("<hr>").appendTo(widget);
    const p = $("<p>").appendTo(widget);
    const a = $("<a>")
      .attr({
        class: "ignore-parent",
        "data-page": "pageVerifyMod-list",
      })
      .text("显示所有指定 UID 的人: ")
      .appendTo(p);
    const input = $("<input>")
      .addClass("form-control mcmodder-verify-userfilter")
      .appendTo(p)
      .change(() => {
        const value = input.val().trim() as string;
        const ids = value
          .split(",")
          .map((id) => Number(id.trim()))
          .filter((id) => Number.isInteger(id) && id > 0)
          .join(",");
        if (ids.length === 0) {
          if (value.length > 0) {
            Utils.commonMsg(
              "输入的 UID 不合法，必须是正整数，输入多个 UID 时请使用单个半角逗号分隔~",
              false,
            );
          }
          a.removeClass("verify-user-filter");
          return;
        }
        a.addClass("verify-user-filter").attr({
          "data-uid": ids,
          "data-data": JSON.stringify({
            ...this.parseCurrentVerifyListConfig(),
            classID: "-1",
            typeID: "0",
            userID: ids,
          }),
        });
      })
      .keydown((ev) => {
        if (ev.key === "Enter") {
          setTimeout(() => a.click(), 0);
        }
      });
  }

  /** 添加“一键查询待审项”快捷按钮 */
  private appendCheckButton() {
    $(
      '<button class="btn" id="mcmodder-check-verification" data-toggle="tooltip" data-original-title="快捷统计全部所管理模组区域的待审项数目，并予以高亮提示！对资深编辑员不适用。">一键查询待审项</button>',
    )
      .insertAfter(".selectJump.bs3")
      .click(() => this.getVerificationCount());
    const autoVerifyDelay = this.configs.getSettings("autoVerifyDelay");
    if (autoVerifyDelay && autoVerifyDelay >= 1e-2) {
      const title = $(`<span class="mcmodder-verify-autocheck">距离自动查询: </span>`).insertAfter(
        "#mcmodder-check-verification",
      );
      const text = $("<span>").appendTo(title).get(0);
      createApp(Countdown, {
        parent: this.parent,
        dataGetter: TimerUtils.DATAGETTER_SCHEDULE(
          "autoCheckVerify",
          this.parent.currentUID,
          this.parent.scheduleRequestUtils,
        ),
      }).mount(text);
    }
  }

  private async getVerificationCount() {
    this.parent.scheduleRequestUtils.run("autoCheckVerify");
  }

  private isVerifyListPayload(data: unknown): data is VerifyListPayload {
    return (
      data !== null &&
      typeof data === "object" &&
      "classID" in data &&
      "userID" in data &&
      "classAddOnly" in data &&
      "typeID" in data
    );
  }

  /** 获取当前的待审列表是在何种配置下加载的 */
  private parseCurrentVerifyListConfig() {
    // 优先直接复用百科原生“战术刷新”按钮的配置
    let data;
    try {
      data = JSON.parse($("#refresh-btn").attr("data-data"));
    } catch (error) {
      console.warn("[Mcmodder] 待审列表配置解析错误：", error);
    }
    if (this.isVerifyListPayload(data)) return data;

    // fallback 到常规推导，正常情况下应该不会走到这一步，这里以防万一而保留
    const typeID = $("#verify-type-list").val() as string;
    const classAddOnly = $("#ignore-manager").is(":checked") ? "1" : "0";
    const userlink = $("#connect-frame-sub .select-row")
      .first()
      .children()
      .last()
      .find("a")
      .first()
      .prop("href") as string;
    const userID = userlink?.slice(24, -1) ?? "0";
    let classID = $("#class-version-list").val() as string;
    if ((classID === "0" && typeID !== "0") || userID !== "0") {
      classID = "-1";
    }
    const ignoreManager = "1";
    return userlink
      ? {
          classID,
          userID,
          ignoreManager,
          classAddOnly,
          typeID,
        }
      : {
          classID,
          typeID,
          classAddOnly,
          userID,
        };
  }

  /** 以当前的待审项筛选配置，向后端请求一次最新的待审列表。 */
  private async fetchVerifyList() {
    const config = this.parseCurrentVerifyListConfig();
    if (
      (config.classID === "0" && config.userID === "0" && config.typeID === undefined) ||
      config.typeID === "0"
    ) {
      return;
    }
    const resp = await this.parent.web.createRequest(
      {
        url: "https://admin.mcmod.cn/frame/pageVerifyMod-list/",
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        data: $.param({ data: JSON.stringify(config) }),
      },
      "更新待审列表",
    );
    const state = JSON.parse(resp.responseText)?.state;
    if (state === undefined || state > 0) {
      Utils.commonMsg(
        "待审列表自动更新失败，请检查登录状态和网络环境，或是检查控制台报错...",
        false,
      );
      console.error("返回状态异常: ", resp);
      return;
    }
    const html = $(JSON.parse(resp.responseText).html);
    return html;
  }

  /** 获取展示待审项行元素中「意见变化」的元素。 */
  private getOpinions(elem: JQuery) {
    return elem
      .find("td:nth-child(2) b.text")
      .filter((e) => !$(e).parents(".mcmodder-verify-changedopinions").length);
  }

  /** 获取并解析待审项行元素中「退回次数」的元素。 */
  private getRefundCount(elem: JQuery) {
    const texts = elem
      .find("td:nth-child(2)")
      .contents()
      .filter((_, e) => Utils.isTextNode(e))
      .toArray() as unknown[] as Text[];
    for (const text of texts) {
      const data = text.data;
      if (data.match(/\[🔍被退回\d+次\]/)) {
        return Number(data.match(/.d+/));
      }
    }
    return 0;
  }

  /**
   * 解析元素所展示的各意见数量。
   *
   * @param elem 展示意见数量（「助理意见」或「意见变化」）的元素（不是行元素！）
   * @returns 各意见数量（通过/退回/检查/等待）
   */
  private parseOpinions(elem: JQuery): ParsedOpinion {
    const data = elem.toArray().map((e) => e.textContent);
    const result: ParsedOpinion = {
      pass: 0,
      check: 0,
      refund: 0,
      waiting: 0,
    };
    data.forEach((e) => {
      const value = Number(e.slice(0, -2));
      const name = e.slice(-2);
      const key = Utils.getKeyValueOfObject(Values.suggestionAbbrMap, name);
      if (key !== undefined) {
        result[key.id] = value;
      }
    });
    return result;
  }

  /**
   * 根据已解析的各意见数量渲染可用于展示的节点。
   * 展示效果范例：“1通过、2退回、3检查、4等待”。
   *
   * @param data 已解析的各意见数量（通过/退回/检查/等待）
   * @param showPositiveSign 若数值为正，则在数值前额外插入一个 “+” 号
   * @returns 渲染得到的节点
   */
  private renderOpinions(data: ParsedOpinion, showPositiveSign = false) {
    const result: Node[] = [];
    let first = true;
    for (const key of Utils.getKeys(data)) {
      if (data[key] === 0) {
        continue;
      }
      const value = data[key];
      const type = Values.suggestionIDMap[key];
      const name = type["name"];
      const className = type["className"];
      if (!first) {
        result.push(document.createTextNode("、"));
      } else {
        first = false;
      }
      const span = document.createElement("b");
      span.classList.add("text");
      if (className != undefined) {
        span.classList.add(className);
      }
      span.innerText = `${showPositiveSign && value > 0 ? "+" : ""}${value}${name}`;
      result.push(span);
    }
    return $(result);
  }

  /**
   * 自动根据当前的待审项筛选配置，向后端请求一次最新的待审列表，并对比两个待审列表之间有何不同。
   *
   * - 当前页面和最新的待审项均存在，但助理意见数量发生变化的项目，以蓝底+下划线高亮。
   * - 当前页面存在，但最新的待审项缺失的项目，以红底+删除线高亮。
   */
  private async compareAndUpdateVerifyList() {
    const latestHTML = await this.fetchVerifyList();
    if (latestHTML === undefined) {
      return;
    }
    const table = $("#verify-list-table > tbody");
    const latest = latestHTML.find("tbody").children();
    const current = table.children();
    const latestID = latest.toArray().map((e) => [this.getVerifyID(e), e] as [number, Element]);
    const currentID = current.toArray().map((e) => [this.getVerifyID(e), e] as [number, Element]);
    const latestMap = new Map(latestID);
    const currentMap = new Map(currentID);
    const deleted: number[] = [],
      inserted: number[] = [];
    latestMap.forEach((e, id) => {
      if (!currentMap.has(id)) inserted.push(id);
      else {
        const latestElement = $(e);
        const currentElement = $(currentMap.get(id)!);
        const latestOpinion = this.parseOpinions(this.getOpinions(latestElement));
        const currentOpinion = this.parseOpinions(this.getOpinions(currentElement));
        const changed: ParsedOpinion = {
          pass: 0,
          check: 0,
          refund: 0,
          waiting: 0,
        };
        let sum = 0;
        for (const i of Utils.getKeys(changed)) {
          changed[i] = latestOpinion[i] - currentOpinion[i];
          sum += Math.abs(changed[i]);
        }
        currentElement.find(".mcmodder-verify-changedopinions").remove();
        if (sum) {
          const rendered = $(
            `<span class="mcmodder-verify-changedopinions">[意见变化：<span></span>]</span>`,
          ).appendTo(currentElement.find("td:nth-child(2)"));
          this.renderOpinions(changed, true).appendTo(rendered.children());
          currentElement.addClass("mcmodder-verify-newopinion");
        }
        currentElement.removeClass(".mcmodder-verify-deletedentry");
      }
    });
    currentMap.forEach((_, id) => {
      if (!latestMap.has(id)) deleted.push(id);
    });
    inserted.forEach((id) => {
      const e = latestMap.get(id)!;
      table.append(e);
      this.checkEntry(e);
      this.addUserLink(e);
    });
    deleted.forEach((id) => {
      const e = currentMap.get(id)!;
      e.classList.add("mcmodder-verify-deletedentry");
    });
  }

  /**
   * 将 DOM 中已经标注好的「意见变化」数据合并到「助理意见」中。
   *
   * - 调用前：[助理意见：x通过，y退回，z检查] [意见变化：+a通过，-b退回，-z检查，+c等待]
   * - 调用后：[助理意见：x+a通过，y-b退回，c等待]
   *
   * @param target 要更新意见变化数据的行元素
   * */
  private mergeChangedOpinions(target: JQuery) {
    const changed = target.find(".mcmodder-verify-changedopinions");
    const changedText = changed.find("b.text");
    const parsedChanged = this.parseOpinions(changedText);
    const td = changed.parents("td").first();
    const tr = td.parents().first();
    const current = this.parseOpinions(this.getOpinions(tr));
    target.removeClass("mcmodder-verify-newopinion");
    const targetText = "[📚 助理意见：";
    for (const i of Utils.getKeys(current)) {
      current[i] += parsedChanged[i];
    }
    changed.remove();
    const node = td
      .contents()
      .filter(
        (_, e) => e.nodeType === Node.TEXT_NODE && (e as unknown as Text).data === targetText,
      )[0];
    if (node !== undefined) {
      while (node.nextSibling !== null) {
        node.nextSibling.remove();
      }
      node.previousSibling?.remove();
      node.remove();
    }
    $("<br>").appendTo(td);
    $(document.createTextNode(targetText)).appendTo(td);
    this.renderOpinions(current).appendTo(td);
    $(document.createTextNode("]")).appendTo(td);
  }

  /** 根据日期分类的已提交意见的待审项 ID 列表。 */
  private readonly assistantViewed;
  /**
   * 与 {@link assistantViewed} 组合使用，存储根据日期分类的已提交意见的待审项 ID 集合与最近一次
   * 提交意见时的该待审项已经被审核员退回的次数，便于快速查重与获取退回次数。已经提交过意见的
   * 待审项如果后来被退回并被重新提交，那么标记会被自动隐藏，等到下次提交意见才会被重新标记。
   */
  private readonly assistantViewedMap;

  /** 从本地配置加载已提交意见的待审项列表，并同步给 {@link assistantViewed} 和 {@link assistantViewedMap}。 */
  private initAssistantViewed() {
    const keys = Object.keys(this.assistantViewed).map(Number);
    const time = Utils.getStartTime(Date.now(), 0);
    keys.forEach((date) => {
      if (time - date > 30 * 24 * 60 * 60 * 1e3) {
        delete this.assistantViewed[date];
      } else {
        this.assistantViewed[date].forEach(([id, refund]) => {
          this.assistantViewedMap.set(id, refund);
        });
      }
    });
  }

  /**
   * 标记待审项为已提交意见，并向 {@link assistantViewed} 和 {@link assistantViewedMap} 同步。
   *
   * @param id 要标记的待审项的数字 ID
   */
  private markEntryAsViewed(id: number) {
    const entry = this.getEntry(id);
    const refund = this.getRefundCount(entry);
    const record: [number, number] = [id, refund];
    const date = Utils.getStartTime(Date.now(), 0);
    if (this.assistantViewed[date] === undefined) {
      this.assistantViewed[date] = [record];
    } else {
      this.assistantViewed[date].push(record);
    }
    this.assistantViewedMap.set(id, refund);
    this.configs.setAll("assistantViewed", this.assistantViewed);
  }

  /** 获取行元素对应待审项的数字 ID。 */
  private getVerifyID(elem: JQuery | Node) {
    return Number($(elem).attr("id")?.split("-")[2]);
  }

  /** 获取待审项的数字 ID 反搜行元素。 */
  private getEntry(id: number | string) {
    return $(`#verify-row-${id}-tr`);
  }

  /** 检查行元素对应待审项是否已被标记为已提交意见。若是，则添加绿底斜体标记。 */
  private checkEntry(elem: JQuery | Node) {
    elem = $(elem);
    const id = this.getVerifyID(elem);
    const refund = this.getRefundCount(elem);
    const prevRefund = this.assistantViewedMap.get(id) ?? -1;
    if (refund <= prevRefund) {
      elem.addClass("mcmodder-verify-commented");
    }
  }

  /** 给行元素中所显示的用户昵称旁插入个人中心的快捷跳转按钮。 */
  private addUserLink(elem: JQuery | Node) {
    const userFilter = $(elem).find(".user-online-state");
    const uid = this.getEditor(elem);
    const link = Utils.getCenterURL(uid);
    $(`
      <span class="ignore-parent" style="display:inline-block;">
        <a href="${link}" target="_blank">
          <i title="查看个人主页" class="fa fa-home"></i>
        </a>
      </span>
    `).insertAfter(userFilter);
  }

  /**
   * 获取待审项目的编辑者 UID。
   *
   * @param elem 要查询的待审项目所对应的行元素或数字 ID
   */
  private getEditor(elem: JQuery | Node | number | string) {
    if (typeof elem === "number" || typeof elem === "string") {
      elem = this.getEntry(elem);
    }
    const userFilter = $(elem).find(".verify-user-filter");
    const uid = Number(userFilter.data("uid"));
    return uid;
  }
}
