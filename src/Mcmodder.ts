import { GM_cookie, GM_getValue, GM_openInTab, GM_setValue } from "$";
import { BackgroundPool } from "./background/BackgroundPool";
import { AdvancementID, AdvancementUtils } from "./advancement/AdvancementUtils";
import { ConfigUtils } from "./config/ConfigUtils";
import { DraggableFrame } from "./widget/draggable/DraggableFrame";
import { AdvancementLoader } from "./loader/AdvancementLoader";
import { MemuCommandLoader } from "./loader/MenuCommandLoader";
import { ScheduleRequestLoader } from "./loader/ScheduleRequestLoader";
import { StorageBufferLoader } from "./loader/StorageBufferLoader";
import { StyleLoader } from "./loader/StyleLoader";
import { ScheduleRequestUtils } from "./schedulerequest/ScheduleRequestUtils";
import { StorageBuffer } from "./StorageBuffer";
import { ModalBroadcaster } from "./modal/ModalBroadcaster";
import { RequestToastBroadcaster } from "./widget/toast/RequestToastBroadcaster";
import { LinkPreviewPopoverController } from "./widget/popover/LinkPreviewPopoverController";
import { AdvancedUEditor } from "./ueditor/AdvancedUEditor";
import { UEditor } from "./ueditor/UEditor";
import { Utils } from "./Utils";
import { Values } from "./Values";
import { Init } from "./init/Init";
import { InitLoader } from "./loader/InitLoader";
import { GeneralEditInit } from "./init/GeneralEditInit";
import { EditorInit } from "./init/EditorInit";
import { Swiper } from "./widget/Swiper";
import { SupabaseUtils } from "./supabase/SupabaseUtils";
import { AttitudeSystem } from "./attitude/AttitudeSystem";
import { Splash3D } from "./widget/Splash3D";
import { EchartsUtils } from "./echarts/EChartsUtils";
import { createApp, watch } from "vue";
import FavUser from "./vue/components/FavUser.vue";
import ProfileSelector from "./vue/components/ProfileSelector.vue";
import { ConfigRepository } from "./config/ConfigRepository.ts";
import { WebFetchUtils } from "./WebFetchUtils.ts";

interface ScreenAttachedFrameData {
  node: HTMLElement;
  parentPosY: number;
  parentHeight: number;
}

export class Mcmodder {
  web: WebFetchUtils;
  configRepository: ConfigRepository;
  currentUID: number;
  currentUsername: string;
  advutils: AdvancementUtils;
  scheduleRequestUtils: ScheduleRequestUtils;
  storageBuffer: StorageBuffer;
  modalBroadcaster: ModalBroadcaster;
  requestToastBroadcaster: RequestToastBroadcaster;
  initList: Init[] = [];
  readonly isV4: boolean;
  readonly isMac: boolean;
  readonly isMobileClient: boolean;
  href: string;
  ueditorFrame: UEditor[];
  screenAttachedFrame: ScreenAttachedFrameData[];
  cfgutils: ConfigUtils;
  supabaseUtils: SupabaseUtils;
  /** 自定义表态系统（全站单例：短评页与消息中心共用同一份计数缓存与未读统计） */
  attitudeSystem: AttitudeSystem;
  echartsUtils: EchartsUtils;
  splash3D?: Splash3D;
  preferredWiderScreen = false;
  isNightMode = false;
  title = "";
  css = "";
  itemTypeList?: ItemCustomTypeList;
  readonly hostname: string;
  private msgAlertCount = 0;
  /** 站点自身的未读消息数（页头铃铛的基底，自定义表态数在此之上叠加） */
  private msgSiteCount = 0;
  private readonly titleNode = $("title");
  /** 已登记资料链接预览的链接（`updateItemTooltip` 会被多次调用，避免重复登记） */
  private readonly linkPreviewRegistered = new WeakSet<HTMLAnchorElement>();
  private readonly elementColorDictionary: Map<HTMLElement, string> = new Map();
  private readonly elementColorCache: Map<string, string> = new Map();
  /** 当前页面是否已经由本脚本写入过背景（夜间模式切换时需要据此替换或撤销） */
  private backgroundApplied = false;
  /** 写入背景前 body 上的内联背景，撤销时原样恢复 */
  private originalBodyBackground: { background: string; backgroundSize: string } | null = null;

  constructor() {
    this.isV4 = typeof fuc_topmenu_v4 === "function";
    this.isMac = Utils.isMac();
    this.isMobileClient = Utils.isMobileClient();
    const headerUserName = $(".header-user-name a, .name.top-username a, .profilebox").first();
    this.currentUsername = headerUserName.text() || "";
    const win =
      typeof (globalThis as any).unsafeWindow !== "undefined"
        ? (globalThis as any).unsafeWindow
        : window;
    (win as any).__mcmodder_username__ = this.currentUsername;
    this.currentUID =
      Number(headerUserName.attr("href")?.split("//center.mcmod.cn/")[1]?.split("/")[0]) || 0;
    this.ueditorFrame = [];
    this.href = window.location.href;
    MemuCommandLoader.run();
    this.title = this.titleNode.html().replace(" - MC百科|最大的Minecraft中文MOD百科", "");
    this.hostname = Values.hostname;

    this.screenAttachedFrame = [];

    this.storageBuffer = new StorageBuffer(this);
    StorageBufferLoader.run(this.storageBuffer);

    this.modalBroadcaster = new ModalBroadcaster(this);
    this.requestToastBroadcaster = new RequestToastBroadcaster(this);

    this.configRepository = new ConfigRepository(this);
    this.web = new WebFetchUtils(this, this.configRepository);

    // 图池要在 StyleLoader 生成背景 CSS 之前读进内存（那里是同步流程）
    BackgroundPool.init(this.configRepository);

    this.echartsUtils = new EchartsUtils(this);

    this.cfgutils = new ConfigUtils(this);

    this.advutils = new AdvancementUtils(this);
    AdvancementLoader.run(this.advutils);

    this.scheduleRequestUtils = new ScheduleRequestUtils(this);
    ScheduleRequestLoader.run(this.scheduleRequestUtils);

    this.supabaseUtils = new SupabaseUtils(this);

    this.attitudeSystem = AttitudeSystem.for(this);

    InitLoader.run(this, this.initList);

    StyleLoader.run(this);

    this.main();
  }

  private callEditor() {
    if ($(".edit-tools").length || /\/sandbox\/[0-9]+.html/.test(this.href)) {
      setTimeout(() => new AdvancedUEditor(editor, this), 3e2);
    } else {
      setTimeout(() => new UEditor(editor, this), 3e2);
    }
  }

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

  updateItemTooltip() {
    // 鼠标悬浮预览介绍
    if (this.configRepository.getSettings("hoverDescription")) {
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
            parent: this,
            href,
            sourceUrl,
            kind,
            id,
          });
        });
    }
    Utils.updateAllTooltip();
  }

  notifyUnreadMessage(count: number) {
    this.msgAlertCount = count;
    const redNum = $(".mcmodder-rednum");
    if (count) {
      const text = count.toLocaleString();
      redNum.text(text).show();
    } else {
      redNum.hide();
    }
    this.updateTitleNode();
  }

  /**
   * 刷新页头铃铛未读数：站点消息数 + 未确认的自定义表态数（表态数走 `attitude-inbox` 的增量
   * `check`，只在进入页面时调用一次）。
   */
  async refreshBellNotify() {
    const count = await this.attitudeSystem.getNewCount();
    if (count === undefined) return;
    this.notifyUnreadMessage(this.msgSiteCount + count);
  }

  /** 只按缓存数据重画铃铛（站点刷新消息数时用，不发请求） */
  private applyBellNotify() {
    this.notifyUnreadMessage(this.msgSiteCount + this.attitudeSystem.getCachedNewCount());
  }

  updateTitleNode(count = this.msgAlertCount) {
    if (count) {
      const text = count.toLocaleString();
      this.titleNode.html(`[${text} 条新消息!] ${this.title} - MC 百科`);
    } else {
      this.titleNode.html(this.title + " - MC 百科");
    }
  }

  private onEditorSetup() {
    if (!editor._setup_old) {
      editor._setup_old = editor._setup;
      editor._setup = (a: any) => {
        editor._setup_old(a);
        new EditorInit(this).run();
      };
    }
  }

  editorLoad() {
    new GeneralEditInit(this).run();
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

  static readonly ID_SPLASH_COMPARE = "mcmodder-splash-compare";
  static readonly URL_PUBLIC_SPLASH_LIST =
    "https://github.com/Charcoal-Black/Mcmodder/blob/master/splashes.json";
  static readonly URL_PUBLIC_SPLASH_LIST_RAW =
    "https://raw.githubusercontent.com/Charcoal-Black/Mcmodder/master/splashes.json";
  static readonly URL_ALTERNATIVE_PUBLIC_SPLASH_LIST_RAW =
    "https://hub.gitmirror.com/raw.githubusercontent.com/Charcoal-Black/Mcmodder/master/splashes.json";
  static readonly URL_JSON_POST = "https://bbs.mcmod.cn/forum.php?mod=viewthread&tid=1281";

  updateScreenAttachedFrame(node: HTMLElement) {
    const parent = node.parentElement;
    if (!parent) return;
    this.screenAttachedFrame = this.screenAttachedFrame.filter((e) => e.node != node);
    this.screenAttachedFrame.push({
      node: node,
      parentPosY: Utils.getAbsolutePos(parent).y,
      parentHeight: parent.getBoundingClientRect().height,
    });
    // this.screenAttachedFrame = $(".mcmodder-screenattached");
  }

  /**
   * 切换当前账号，即改写标识登录状态的 `_uuid` cookie
   *
   * `_uuid` 为 HttpOnly cookie，只能通过油猴的 `GM_cookie` 接口改写
   *
   * @returns 是否切换成功，失败时已向用户提示
   */
  async switchProfile(uid: number): Promise<boolean> {
    const profile = uid ? this.configRepository.getAllProfile(uid) : undefined;
    const success = profile
      ? await Utils.setUuidCookie(profile.uuid, profile.expirationDate)
      : await Utils.deleteUuidCookie();
    if (!success) {
      Utils.commonMsg(
        "切换账号失败：无法改写 `_uuid` cookie。该 cookie 为 HttpOnly cookie，" +
          "需要油猴测试版 (Tampermonkey beta) 并在设置中允许脚本访问 HttpOnly cookie ~",
        false,
      );
      return false;
    }
    this.currentUsername = profile ? profile.nickname : "";
    this.currentUID = uid;
    return true;
  }

  /**
   * 记录当前登录账号的档案（含生日），未登录时跳过。
   *
   * 以前只有访问自己的个人主页时才会记录；现在任意页面启动都会检查一次，
   * 切到新账号后不必先回个人主页，账号切换与页头面板也能立刻拿到数据。
   * 已有记录时不再重复请求，仍由个人主页负责刷新（那里信息最全）。
   *
   * 生日字段为 `undefined`（旧版本记录 / 上次抓取失败）时也会补抓一次：
   * 老用户升级后档案里本来就有其它信息，只靠「档案是否已存在」判断会永远补不上生日。
   *
   * @param force 为 `true` 时即使已有记录也重新记录（自己的个人主页用它刷新）。
   */
  /** 自动补抓当前账号档案/生日的跨标签页冷却时间（失败或并发时避免每页重复请求） */
  private static readonly PROFILE_FETCH_COOLDOWN_MS = 10 * 60 * 1000;
  private static readonly PROFILE_FETCH_COOLDOWN_KEY = "mcmodderProfileFetchCooldown";

  private readProfileFetchCooldowns(): Record<string, number> {
    try {
      const raw = GM_getValue(Mcmodder.PROFILE_FETCH_COOLDOWN_KEY);
      if (typeof raw === "string" && raw) return JSON.parse(raw) as Record<string, number>;
    } catch {
      // 损坏的冷却记录按空表处理
    }
    return {};
  }

  async recordCurrentProfile(force = false) {
    const uid = this.currentUID;
    // 未登录（页头取不到自己的 UID）时无事可记
    if (!uid) return;

    // 先把自己的账号登记进 `myProfiles`：收藏 / 串门排序要排除自己，账号切换也依赖它
    const myProfiles = this.configRepository.getSettingsAsNumberList("myProfiles") ?? [];
    if (!myProfiles.includes(uid)) {
      myProfiles.push(uid);
      this.configRepository.setSettings("myProfiles", myProfiles.join(","));
    }

    // 生日已获取（数字或 `null`）才算记录完整
    const existingProfile = this.configRepository.getAllProfile(uid);
    if (!force && existingProfile.birthday !== undefined) return;

    if (!force) {
      const now = Date.now();
      const cooldowns = this.readProfileFetchCooldowns();
      if ((cooldowns[uid] ?? 0) > now) return;
      // 发起请求前先写入冷却时间戳，避免并发打开多标签页时重复触发三项请求
      cooldowns[uid] = now + Mcmodder.PROFILE_FETCH_COOLDOWN_MS;
      GM_setValue(Mcmodder.PROFILE_FETCH_COOLDOWN_KEY, JSON.stringify(cooldowns));
    }

    try {
      // 已有本地档案、仅缺生日时只补抓社群生日，不再重复请求个人主页摘要与详情
      if (!force && existingProfile.nickname) {
        const birthday = await this.web.fetchBirthday(uid);
        if (birthday === undefined) return;
        this.configRepository.setProfile("birthday", birthday, uid);
        if (birthday != null && Utils.getDaysUntilBirthday(birthday) === 0) {
          this.scheduleRequestUtils.run("birthdayBlessing");
        }
        return;
      }

      // 生日只在社群个人中心页可见，所以这里会额外发一次社群请求
      const profile = await this.web.getProfile(uid, true);
      if (!profile) return;
      await this.fillLoginCookie(profile);
      if (
        this.configRepository.getSettings("customAdvancements") &&
        profile.editByte >= 1e3 &&
        profile.editAvg >= 120
      ) {
        this.advutils.addProgress(AdvancementID.MASTER_EDITOR);
      }
      this.configRepository.setAllProfile(profile, uid);
      // 旧版本升级用户此前没有生日记录，补抓完成前当天的计划任务可能已经跑过并排到次日；
      // 若今天正好是账号的生日，补抓完成后立即补跑一次，避免错过当天的祝福
      if (profile.birthday != null && Utils.getDaysUntilBirthday(profile.birthday) === 0) {
        this.scheduleRequestUtils.run("birthdayBlessing");
      }
    } catch (error) {
      console.error("记录当前账号档案失败...", error);
    }
  }

  /** 读取 `_uuid` 登录 cookie，把标识与到期时间补进账号档案 */
  private fillLoginCookie(profile: Profile) {
    return new Promise<void>((resolve) => {
      // 油猴需在设置里允许访问 HttpOnly cookie；拿不到就只记录档案本身
      if (typeof GM_cookie === "undefined") {
        resolve();
        return;
      }
      GM_cookie.list({ name: "_uuid" }, (cookies, error) => {
        if (!error && cookies?.length) {
          profile.uuid = cookies[0].value;
          profile.expirationDate = cookies[0].expirationDate ? cookies[0].expirationDate * 1e3 : -1;
        }
        resolve();
      });
    });
  }

  private profileSelectorContainer = $("<div>");
  private profileSelector?: InstanceType<typeof ProfileSelector>;

  fireProfileSelectFrame() {
    swal.fire({
      title: "切换当前账号",
      html: `<div class="profile-option-container"></div>`,
      showConfirmButton: false,
    });
    if (!this.profileSelector) {
      this.profileSelector = createApp(ProfileSelector, {
        parent: this,
      }).mount(this.profileSelectorContainer.get(0)) as InstanceType<typeof ProfileSelector>;
    }
    this.profileSelectorContainer.appendTo(".profile-option-container");
  }

  updateSplashListData() {
    const splashes_old: string[] = GM_getValue("mcmodderSplashList").split("\n");
    const splashes: string[] = [],
      count: [string, number][] = [];
    let flag: boolean;
    splashes_old.pop();
    for (let i = 1; i < splashes_old.length; i++) {
      flag = true;
      count.forEach((e, f) => {
        if (e[0] === splashes_old[i]) {
          flag = false;
          count[f][1]++;
        }
      });
      if (flag) count.push([splashes_old[i], 1]);
    }
    count.forEach((e) => splashes.push(`0,${e[0]},${e[1]}`));
    GM_setValue("mcmodderSplashList_v2", splashes.join("\n"));
    GM_setValue("mcmodderSplashList", "");
  }

  applyCustomFont(font: Settings["customFont"]) {
    $("#mcmodder-style-font").remove();
    switch (font) {
      case 1: {
        Utils.addStyle({
          value: `* {font-family: ${Values.assets.font.fontFamily[font]};}`,
          id: "mcmodder-style-font",
        });
        break;
      }
      case 2:
      case 3: {
        $(`
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="${Values.assets.font.link[font]}" rel="stylesheet">
        `).appendTo("head");
        Utils.addStyle({
          value: `* {font-family: ${Values.assets.font.fontFamily[font]};}`,
          id: "mcmodder-style-font",
        });
        break;
      }
    }
  }

  async trackSplash() {
    const win =
      typeof (globalThis as any).unsafeWindow !== "undefined"
        ? (globalThis as any).unsafeWindow
        : window;
    if ((win as any).__mcmodder_splash_tracked__) return;
    if ((win as any).__mcmodder_custom_splash__) {
      (win as any).__mcmodder_splash_tracked__ = true;
      return;
    }

    let splashText = (win as any).__mcmodder_orig_splash__ || "";
    if (!splashText) {
      if (this.href === `${this.hostname}/`) splashText = $(".ooops .text").first().text();
      else if (this.href === `${this.hostname}/v4/`) splashText = $(".splash span").first().text();
    }
    if (!splashText) return;

    (win as any).__mcmodder_splash_tracked__ = true;
    splashText = splashText.replace(this.currentUsername || "百科酱", "%s");
    const splashes: string[] = GM_getValue("mcmodderSplashList_v2")?.split("\n") || [];
    let flag = 0,
      index = -1;
    splashes.forEach((e, i) => {
      const d = e.split(",");
      if (d[1] === splashText) {
        flag = Number(d[2]) + 1;
        d[2] = flag.toString();
        index = i;
      }
    });
    if (!flag) splashes.push(`${Date.now()},${splashText},1`);
    else splashes[index] = splashes[index].slice(0, splashes[index].lastIndexOf(",") + 1) + flag;
    GM_setValue("mcmodderSplashList_v2", splashes.join("\n"));
    if (flag)
      Utils.commonMsg(`该标语在本地累计已出现 ${flag.toLocaleString()} 次~ 内容为: ${splashText}`);
    else Utils.commonMsg(`成功记录新的闪烁标语~ 内容为: ${splashText}`);

    if (this.configRepository.getSettings("supabaseSplash")) {
      if (!this.supabaseUtils.hasClient() || !this.currentUID) return;
      const resp = await this.supabaseUtils.invoke<SupabaseTrackSplashResponse>(
        "track_splash_v2",
        {
          body: {
            auth_key: this.configRepository.getProfile("auth_key"),
            splash_text: splashText,
          },
        },
        (errorMsg) => {
          if (this.isV4) Utils.commonMsg(errorMsg, false);
          else
            (swal as any)({
              type: "error",
              title: "遇到问题",
              text: errorMsg,
              buttons: false,
              timer: 3e3,
            });
        },
      );
      if (!resp) return;
      let msg: string;
      if (resp.count == 1) {
        msg = "此标语是首次收录！";
      } else {
        msg = `此标语已是第 ${resp.count.toLocaleString()} 次收录`;
        if (resp.last_visited_user_id) {
          const last = Date.parse(resp.last_visited_at);
          const time = Date.now() - last;
          const formattedTime = Utils.getFormattedTime(time);
          const username = resp.last_visited_user_name;
          const userID = resp.last_visited_user_id;
          const user = userID
            ? userID > 0
              ? `用户 ${username} (UID:${resp.last_visited_user_id}) `
              : "匿名用户"
            : "未登录用户";
          msg += `，上一次由${user}于 ${formattedTime} 前记录`;
        }
        msg += "~";
      }
      if (this.isV4) Utils.commonMsg(msg);
      else
        (swal as any)({
          type: "success",
          title: "标语已上传",
          text: msg,
          buttons: false,
          timer: 3e3,
        });
    }
  }

  tableFix() {
    $("table [align]")
      .each((_, c) => {
        $(c).css("text-align", $(c).attr("align"));
      })
      .removeAttr("align");
    $("table [valign]")
      .each((_, c) => {
        $(c).css("vertical-align", $(c).attr("valign"));
      })
      .removeAttr("valign");
    Utils.addStyle("th {text-align: center;}");
  }

  updateNightMode() {
    // 以配置为唯一事实来源，把 isNightMode 同步回来。
    // 夜间模式自适应（跟随系统）会在 main() 中直接写配置而不经过 switchNightMode()，
    // 跨标签页同步也会只改配置；若此处不刷新字段，依赖 isNightMode 的代码
    // （UEditor iframe、部分图表回调）就会与页面实际的 dark 状态脱节。
    const nightMode = !!this.configRepository.getSettings("nightMode");
    this.isNightMode = nightMode;
    const icon = $("#mcmodder-night-switch i");
    if (nightMode) {
      icon.removeClass("on");
      if ($("#item-cover-preview-img").first().attr("src") === Values.assets.mcmod.imagesNone) {
        $("#item-cover-preview-img").attr("src", Values.assets.nightMode.imagesNone);
      }
      this.echartsUtils.enableNightStyle();
      $("html").addClass("dark");
      this.ueditorFrame.forEach((e) => {
        e.$document?.find("html").addClass("dark");
      });
      this.elementColorDictionary.forEach((color, e) => {
        const darkenColor = this.elementColorCache.get(color);
        e.style.setProperty("color", darkenColor!);
      });
    } else {
      icon.addClass("on");
      if ($("#item-cover-preview-img").first().attr("src") === Values.assets.nightMode.imagesNone) {
        $("#item-cover-preview-img").attr("src", Values.assets.mcmod.imagesNone);
      }
      this.echartsUtils.disableNightStyle();
      $("html").removeClass("dark");
      this.ueditorFrame.forEach((e) => {
        e.$document?.find("html").removeClass("dark");
      });
      this.elementColorDictionary.forEach((_color, e) => {
        e.style.setProperty("color", this.elementColorDictionary.get(e)!);
      });
    }
    this.updateBackground();
  }

  /**
   * 应用 / 撤销页面背景。
   *
   * 地址由 {@link BackgroundPool.resolve} 决定（图池优先，池空回落到内置默认图）。
   * 当前主题没有可用背景时（旧版配置为 `none` 且图池为空），不动页面原有背景；
   * 若之前是本脚本写上去的，则撤掉。
   */
  private updateBackground() {
    const slot = this.isNightMode ? "night" : "day";
    const body = $("body");
    if (BackgroundPool.resolve(slot, this.configRepository) === null) {
      if (this.backgroundApplied) {
        body.css(this.originalBodyBackground ?? { background: "", "background-size": "" });
        this.backgroundApplied = false;
        this.originalBodyBackground = null;
      }
      return;
    }
    // 是否覆盖页面自带的背景：默认否（保守），只替换原本没有背景的页面；
    // 用户可在设置里开启，强制用脚本背景覆盖站点/其他脚本设置的背景。
    const overrideExisting = this.configRepository.getSettings("backgroundOverrideExisting");
    if (!overrideExisting && !this.backgroundApplied && body.css("background-image") !== "none") {
      return;
    }
    if (!this.backgroundApplied) {
      this.originalBodyBackground = {
        background: document.body.style.background,
        backgroundSize: document.body.style.backgroundSize,
      };
    }
    body.css({
      background: "var(--mcmodder-image-background)",
      "background-size": "cover",
    });
    this.backgroundApplied = true;
  }

  updatePageWidth() {
    const icon = $("#mcmodder-pagewidth-switch i");
    if (this.configRepository.getSettings("preferredWiderScreen")) {
      this.preferredWiderScreen = true;
      Utils.addStyle({
        value: `.col-lg-12.mcmodder-class-page, .col-lg-12.common-center {width: 100%; margin: 0; margin-top: calc(6 * var(--mcmodder-width-padding-1));}`,
        id: "mcmodder-pagewidth-controller",
      });
      icon.attr("class", "fa fa-compress");
    } else {
      this.preferredWiderScreen = false;
      $("#mcmodder-pagewidth-controller").remove();
      icon.attr("class", "fa fa-expand");
    }
  }

  /** 切换表态 emoji 的 Twemoji 渲染（`html.mcmodder-attitude-twemoji` 为样式开关，无需重载） */
  updateAttitudeFont() {
    $("html").toggleClass(
      "mcmodder-attitude-twemoji",
      !!this.configRepository.getSettings("attitudeTwemoji"),
    );
  }

  switchNightMode() {
    // 只写配置，由 updateNightMode() 依据配置同步 isNightMode 与页面状态；
    // 这里显式再调一次，避免依赖 Vue watcher 的异步时机。
    this.configRepository.setSettings("nightMode", !this.isNightMode);
    this.updateNightMode();
  }

  copyright() {
    $(".copyleft")
      .last()
      .append(`<br>☆ MCMODDER v${Values.mcmodderVersion} ☆ ——MC百科编审辅助工具`);
    $(".sidebar-plan .space").last().append(`<br>mcmodder-v${Values.mcmodderVersion}`);
  }

  /**
   * # 副作用挂载
   * 这里是少数用 `watch` 监听配置变化驱动全局行为的入口（夜间模式、宽窄屏切换）。
   * 新增「配置变化 → 全局行为」的关联时，优先考虑在此追加 watch。
   */
  private watchRef() {
    this.configRepository.watchSettingsRef("nightMode", () => this.updateNightMode());
    this.configRepository.watchSettingsRef("preferredWiderScreen", () => this.updatePageWidth());
    this.configRepository.watchSettingsRef("attitudeTwemoji", () => this.updateAttitudeFont());
    // 设置面板增删图片后重新应用背景（当前主题被禁用时会撤掉脚本写入的背景）
    watch(BackgroundPool.revision, () => this.updateBackground());
  }

  main() {
    if (this.configRepository.getSettings("forceV4") && this.href === `${this.hostname}/`) {
      window.location.href = `${this.hostname}/v4/`;
    }

    // v2.2- 自定义字体配置兼容
    const useNotoSans = this.configRepository.getSettings("useNotoSans");
    if (useNotoSans) {
      this.configRepository.deleteSettings("useNotoSans");
      this.configRepository.setSettings("customFont", 2);
    }

    watch(
      () => this.configRepository.getSettingsRef("customFont", 0 as const).value,
      (newValue) => this.applyCustomFont(newValue),
      {
        immediate: true,
      },
    );

    // 关闭主页&整合包区广告
    $("span")
      .filter((_, e) => $(e).attr("style") === Values.adTitleCss)
      .html("<a>× 广告</a>")
      .find("a")
      .click((e) => {
        $(e.currentTarget).parent().parent().hide();
      });

    // 自定义物品类型
    this.itemTypeList = this.configRepository.getSettings("itemCustomTypeList") ?? [];
    if (typeof this.itemTypeList === "string") {
      this.configRepository.setSettings("itemCustomTypeList", Values.itemCustomTypeList);
      this.itemTypeList = Values.itemCustomTypeList;
    }
    this.itemTypeList = this.itemTypeList!.concat(Values.itemDefaultTypeList);

    // 闪烁标语追踪系统升级
    if (GM_getValue("mcmodderSplashList")) {
      this.updateSplashListData();
    }

    // 闪烁标语追踪器
    if (
      this.href === `${this.hostname}/` ||
      this.href === `${this.hostname}/v4/` ||
      this.href === "https://play.mcmod.cn/"
    ) {
      this.trackSplash();
      setTimeout(() => this.trackSplash(), 3e2);
    }

    // 后台抓取并更新云端自定义标语列表缓存
    if (
      this.configRepository.getSettings("useSupabase_v2") &&
      this.configRepository.getSettings("fetchCustomSplashes")
    ) {
      this.supabaseUtils
        .fetchCustomSplashes()
        .then((list) => {
          if (list && Array.isArray(list)) {
            GM_setValue("mcmodderCustomSplashes", JSON.stringify(list));
          }
        })
        .catch(() => {});
    }
    if (
      this.configRepository.getSettings("splashStyle") === 1 &&
      (this.href === `${this.hostname}/` || this.href === `${this.hostname}/v4/`)
    ) {
      this.splash3D = new Splash3D(this);
      this.splash3D.init();
    }
    // 冻结进度
    if (this.configRepository.getSettings("freezeAdvancements")) {
      $(".common-task-tip").attr({
        id: "task-mcmodder-frozen",
        class: "mcmodder-task-tip",
      });
    }

    // 愚人节特性
    if (this.configRepository.getSettings("enableAprilFools")) {
      if (this.href.includes("/author/22957.html")) {
        $("div.author-user-avatar img").attr(
          "src",
          "https://i.mcmod.cn/editor/upload/20230331/1680246648_2_vWiM.gif",
        );
      }
    }

    // 表格修复
    if (this.configRepository.getSettings("tableFix")) {
      this.tableFix();
    }

    if (this.configRepository.getSettings("tableLeftAlign")) {
      // StyleLoader CSS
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
    $(
      ".mold, .progress-list, .class-item-type li, .post-block, .tag li, .mcver li a, .tools-list li a, .edit-tools span, .comment-row, .comment-channel-list li a, .class-relation-list .relation li, .btn, .mcmodder-gui-alert, .edit-tools > span, .center-sub-menu a, .center-content.admin-list a, .center-card-block.badges, .center-card-border, .modlist-block, .common-center .maintext .item-give, .common-center .post-row .postname .tool li a",
    ).addClass("mcmodder-content-block");
    $(".common-nav .line").html('<i class="fa fa-chevron-right" />');
    $(".oredict-ad, .worldgen-list-ad").remove();
    // 个人菜单
    if (/* this.configRepository.getSettings("mcmodderUI") */ true) {
      const insertPos = $(".header-user .header-layer-block:first-child()");
      if (insertPos.length) {
        const myProfile = this.configRepository.getAllProfile() as Partial<Profile>;
        const avatar = myProfile.avatar
          ? `<a href="${Utils.getCenterURL(this.currentUID)}" target="_blank">
            <img alt="${myProfile.nickname}" src="${myProfile.avatar}">
          </a>`
          : $(".header-user-avatar").html();
        const nickname = myProfile.nickname || $(".header-user-name").text();
        const lv = myProfile.lv
          ? `<span class="mcmodder-profile-lv common-user-lv lv-${myProfile.lv}">Lv.${myProfile.lv}</span>`
          : "";
        const myAvatar = $(
          `<div class="mcmodder-profile">${avatar}<p>${nickname} ${lv}</p></div>`,
        ).insertBefore(insertPos);

        // const hoverListener = $(".header-user-info.hover");
        // const cover = $(`<div class="header-panel-cover">`).insertBefore(myAvatar.parent());
        // cover.bind("pointerover", _e => {
        //   hoverListener.trigger("mouseout");
        // })

        const favUserOuterContainer = $(`
          <div class="mcmodder-favuser-outercontainer" />
        `).insertAfter(myAvatar);
        const favUserApp = createApp(FavUser, {
          parent: this,
        }).mount(favUserOuterContainer.get(0)) as InstanceType<typeof FavUser>;
        if (!favUserApp.isEmpty()) {
          $(".header-layer-block").addClass("with-favuser");
        }

        $(".header-user .header-layer-block li a").each((_, _c) => {
          const c = $(_c);
          const text = c.text();
          c.replaceWith(
            `<a${
              c.text() === "退出登录"
                ? ` id="common-logout-btn"`
                : ` href="${c.prop("href")}" target="_blank"`
            }><i class="${(Values.iconMap as any)[text]}"/><span>${text}</span><i class="fa fa-chevron-right" /></a>`,
          );
        });
      }
    }

    const textArea = $(".text-area.common-text, .item-content.common-text, .post-row");
    if (/* this.configRepository.getSettings("mcmodderUI") */ true) {
      // 去除正文异常背景
      if (!this.configRepository.getSettings("disableAutoStyleFix")) {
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
    }

    // 夜间模式正文颜色自动适配
    if (!this.configRepository.getSettings("disableAutoStyleFix")) {
      textArea.find("*").each((_, _e) => {
        const e = _e as HTMLElement;
        const css = (e as HTMLElement).style.getPropertyValue("color");
        if (css) {
          const color = Utils.parseRGB(css);
          if (!color) return;
          const colorStr = Utils.RGBToColor(color);
          const nightColorStr = Utils.reverseColorBrightness(color);
          this.elementColorDictionary.set(e, colorStr);
          this.elementColorCache.set(colorStr, nightColorStr);
        }
      });
    }

    if (this.configRepository.getSettings("adaptableNightMode")) {
      const scheme = window.matchMedia("(prefers-color-scheme: dark)");
      this.configRepository.setSettings("nightMode", scheme.matches);
      scheme.addEventListener("change", () => {
        this.configRepository.setSettings("nightMode", scheme.matches);
      });
    }

    this.updateNightMode();
    this.updatePageWidth();
    this.updateAttitudeFont();

    if (!this.configRepository.getSettings("adaptableNightMode")) {
      $(
        '<button id="mcmodder-night-switch" data-toggle="tooltip" data-original-title="夜间模式"><i class="fa fa-lightbulb-o"></i></button>',
      )
        .appendTo(".header-container .header-search, .top-right")
        .click(() => this.switchNightMode());
    }

    $(`<button id="mcmodder-profile-switch" data-toggle="tooltip" data-original-title="切换账号 (按住 Shift 快捷切换)">
      <i class="fa fa-low-vision"></i>
    </button>`)
      .appendTo(".header-container .header-search")
      .click(async (e) => {
        if (Utils.isKeyMatch({ shiftKey: true }, e)) {
          // 按住 Shift 以快捷切换至上一个状态
          const currentUID = this.currentUID;
          const lastUID = this.configRepository.getSettings("lastUid") ?? 0;
          if (!(await this.switchProfile(lastUID))) return;
          Utils.commonMsg("已快捷切换至" + (lastUID ? ` UID:${lastUID} ` : "未登录状态") + " ~");
          this.configRepository.setSettings("lastUid", currentUID);
          return;
        }
        this.fireProfileSelectFrame();
      });

    this.preferredWiderScreen = this.configRepository.getSettings("preferredWiderScreen") ?? false;
    $(`<button id="mcmodder-pagewidth-switch" data-toggle="tooltip" data-original-title="宽窄屏切换">
      <i class="fa fa-${this.preferredWiderScreen ? "compress" : "expand"}"></i>
    </button>`)
      .appendTo(".header-container .header-search")
      .click(() => {
        this.configRepository.setSettings("preferredWiderScreen", !this.preferredWiderScreen);
      });

    if (this.currentUID /* && this.configRepository.getSettings("mcmodderUI") */) {
      $(
        '<button id="mcmodder-message-center" data-toggle="tooltip" data-original-title="消息中心"><i class="fa fa-bell-o"></i></button>',
      )
        .appendTo(".header-container .header-search")
        .click(() => {
          GM_openInTab(`${this.hostname}/message/`, { active: true });
          this.msgSiteCount = 0;
          this.notifyUnreadMessage(0);
          // 表态消息同样清空未读并确认提醒
          void this.attitudeSystem
            .markAllRead()
            .then(() => this.attitudeSystem.acknowledgeNew())
            .then(() => this.refreshBellNotify());
        });
    }

    this.msgSiteCount = Number($(".header-user-msg b").text());
    if (/* this.configRepository.getSettings("mcmodderUI") */ true) {
      $(".header-user-msg").remove();
      $(`<div class="mcmodder-rednum">`).appendTo("#mcmodder-message-center");
      this.applyBellNotify();
      // 自定义表态提醒：进入页面时检查一次，结果与站点消息数叠加
      if (this.currentUID) void this.refreshBellNotify();
    }

    if (typeof editor != "undefined") this.callEditor();
    else
      this.generalEditorObserver.observe(document.body, {
        childList: true,
        subtree: true,
      });

    // TODO: 取消锁定导航栏

    if (this.isV4 /* && this.configRepository.getSettings("mcmodderUI") */) {
      window.addEventListener(
        "scroll",
        Utils.animationThrottle(() => {
          // 个人目录不会超出屏幕右边界
          const header = $(".header-user").get(0).getBoundingClientRect();
          const menuWidth = 400;
          if (
            header.x + header.width / 2 + menuWidth / 2 >=
            window.innerWidth - Values.headerContainerHeight
          ) {
            $(".header-panel").addClass("mcmodder-header-panel-fixed");
          } else {
            $(".header-panel").removeClass("mcmodder-header-panel-fixed");
          }
        }),
        {
          passive: true,
        },
      );
      window.dispatchEvent(new Event("resize"));
    }

    if (this.isV4 && this.configRepository.getSettings("customAdvancements")) {
      // 更新自定义成就
      const completed = this.configRepository.getProfile("completed");
      if (completed) {
        completed.split(",")?.forEach((sid) => {
          const id = Number(sid);
          const data = this.advutils.getData(id);
          Utils.showTaskTip(
            data.image || "",
            PublicLangData.center.task.list[data.lang].title,
            PublicLangData.center.task.list[data.lang].content,
            "",
            data.range,
            "",
          );
          // playSound();
        });
      }
      this.configRepository.setProfile("completed", "");
    }

    // 实时通讯
    const autoNotifyDelay = this.configRepository.getSettings("alwaysNotify");
    if (
      !window.location.href.includes("https://admin.mcmod.cn/") &&
      typeof fuc_topmenu_sync != "undefined" &&
      autoNotifyDelay &&
      autoNotifyDelay >= 0.1
    )
      setInterval(
        () => {
          this.web
            .createRequest(
              {
                url: `${this.hostname}/frame/CommonHeader/`,
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                  "X-Requested-With": "XMLHttpRequest",
                  Origin: this.hostname,
                  Referer: window.location.href,
                  Priority: "u=0",
                  Pragma: "no-cache",
                  "Cache-Control": "no-cache",
                },
                data: "version=4.0",
              },
              "实时通讯",
            )
            .then((resp) => {
              try {
                const data = JSON.parse(resp.responseText);
                const siteCount =
                  data.state || !data.user.login || !data.user.msg_count ? 0 : data.user.msg_count;
                this.msgSiteCount = siteCount;
                // 站点刷新消息数时叠加已缓存的新表态数，不额外请求云端
                this.applyBellNotify();
              } catch (e) {
                if (e instanceof SyntaxError) {
                  console.error("Failed to parse data: " + resp.responseText);
                }
              }
            });
        },
        Math.max(autoNotifyDelay * 1e3 * 60, 6e3),
      );

    // 只要是未记录信息的用户，打开任意页面时都自动记录当前登录账号的档案
    this.recordCurrentProfile();

    this.initList.filter((init) => init.canRun()).forEach((init) => init.run());

    const areaLeft = $(".left");
    const areaRight = $(".class-info-right");
    if (areaLeft.length && areaRight.length) {
      setTimeout(() => {
        const heightLeft = areaLeft.get(0).getBoundingClientRect().height;
        const heightRight = areaRight.get(0).getBoundingClientRect().height;
        $(".col-lg-12.right").css("min-height", `${Math.max(heightLeft, heightRight)}px`);
      }, 1e3);
    }

    if (
      this.href.startsWith(this.hostname) &&
      !this.href.includes("tools/cbcreator") &&
      this.configRepository.getSettings("enableLive2D")
    ) {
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
        `<link rel="stylesheet" type="text/css" href="${this.hostname}/live2d/waifu.css">`,
      ).appendTo("head");

      $(`
        <script src="${this.hostname}/live2d/waifu-tips.js" />
        <script src="${this.hostname}/live2d/live2d.js" />
        <script type="text/javascript">initModel("${this.hostname}/live2d/")</script>
      `).appendTo("body");

      $(document).on("click", ".waifu-tool .fui-cross", () => {
        $.cookie("mcmodgirl_hide", null, { path: "/" });
        this.configRepository.setSettings("enableLive2D", false);
      });
      if (this.configRepository.getSettings("customAdvancements"))
        $(document).on("click", ".waifu", () => {
          this.advutils.addProgress(AdvancementID.CLICK_GIRL_100_TIMES);
        });
    }

    $(".common-background").remove();
    $("#key").css("color", "var(--mcmodder-color-text)");

    window.addEventListener(
      "scroll",
      Utils.throttle(() => {
        this.screenAttachedFrame.forEach((e) => {
          e.node.style.top =
            Math.max(0, window.scrollY - e.parentPosY + Values.headerContainerHeight) + "px";
        });
      }, 16),
      {
        passive: true,
      },
    );

    this.updateItemTooltip();
    document.addEventListener("pointerover", (e) => {
      const target = e.target;
      if (!(target instanceof HTMLElement && target.classList.contains("tooltip"))) {
        return;
      }
      target.remove();
    });

    this.watchRef();
    this.copyright();
    this.updateTitleNode();
  }
}
