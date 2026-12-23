import { watch } from "vue";
import { BackgroundPool } from "../background/BackgroundPool";
import type { ConfigRepository } from "../config/ConfigRepository";
import type { Mcmodder } from "../Mcmodder";
import { Utils } from "../Utils";
import { Values } from "../Values";

export class AppearanceController {
  private readonly parent: Mcmodder;
  private readonly configs: ConfigRepository;
  private readonly elementColorDictionary = new Map<HTMLElement, string>();
  private readonly elementColorCache = new Map<string, string>();
  private backgroundApplied = false;
  private originalBodyBackground: { background: string; backgroundSize: string } | null = null;
  preferredWiderScreen = false;

  constructor(parent: Mcmodder) {
    this.parent = parent;
    this.configs = parent.configRepository;
  }

  watchCustomFont() {
    watch(
      () => this.configs.getSettingsRef("customFont", 0 as const).value,
      (newValue) => this.applyCustomFont(newValue),
      { immediate: true },
    );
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

  collectTextColors(textArea: JQuery) {
    if (this.configs.getSettings("disableAutoStyleFix")) return;
    textArea.find("*").each((_, _e) => {
      const e = _e as HTMLElement;
      const css = e.style.getPropertyValue("color");
      if (!css) return;
      const color = Utils.parseRGB(css);
      if (!color) return;
      const colorStr = Utils.RGBToColor(color);
      const nightColorStr = Utils.reverseColorBrightness(color);
      this.elementColorDictionary.set(e, colorStr);
      this.elementColorCache.set(colorStr, nightColorStr);
    });
  }

  updateNightMode() {
    // 以配置为唯一事实来源，把 isNightMode 同步回来。
    // 夜间模式自适应（跟随系统）会在启动时直接写配置而不经过 switchNightMode()，
    // 跨标签页同步也会只改配置；若此处不刷新字段，依赖 isNightMode 的代码
    // （UEditor iframe、部分图表回调）就会与页面实际的 dark 状态脱节。
    const nightMode = !!this.configs.getSettings("nightMode");
    this.parent.isNightMode = nightMode;
    const icon = $("#mcmodder-night-switch i");
    if (nightMode) {
      icon.removeClass("on");
      $(".cover img").each((_, _img) => {
        const img = $(_img);
        if (img.prop("src") === Values.assets.mcmod.imagesNone) {
          img.prop("src", Values.assets.nightMode.imagesNone);
        }
      });
      this.parent.echartsUtils.enableNightStyle();
      $("html").addClass("dark").attr("data-theme", "dark");
      this.parent.ueditorFrame.forEach((e) => {
        e.$document?.find("html").addClass("dark");
      });
      this.elementColorDictionary.forEach((color, e) => {
        const darkenColor = this.elementColorCache.get(color);
        e.style.setProperty("color", darkenColor!);
      });
    } else {
      icon.addClass("on");
      $(".cover img").each((_, _img) => {
        const img = $(_img);
        if (img.prop("src") === Values.assets.nightMode.imagesNone) {
          img.prop("src", Values.assets.mcmod.imagesNone);
        }
      });
      this.parent.echartsUtils.disableNightStyle();
      $("html").removeClass("dark").removeAttr("data-theme");
      this.parent.ueditorFrame.forEach((e) => {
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
    const slot = this.parent.isNightMode ? "night" : "day";
    const body = $("body");
    if (BackgroundPool.resolve(slot, this.configs) === null) {
      if (this.backgroundApplied) {
        body.css(this.originalBodyBackground ?? { background: "", "background-size": "" });
        this.backgroundApplied = false;
        this.originalBodyBackground = null;
      }
      return;
    }
    // 是否覆盖页面自带的背景：默认否（保守），只替换原本没有背景的页面；
    // 用户可在设置里开启，强制用脚本背景覆盖站点/其他脚本设置的背景。
    const overrideExisting = this.configs.getSettings("backgroundOverrideExisting");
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
    if (this.configs.getSettings("preferredWiderScreen")) {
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
      !!this.configs.getSettings("attitudeTwemoji"),
    );
  }

  switchNightMode() {
    // 只写配置，由 updateNightMode() 依据配置同步 isNightMode 与页面状态；
    // 这里显式再调一次，避免依赖 Vue watcher 的异步时机。
    this.configs.setSettings("nightMode", !this.parent.isNightMode);
    this.updateNightMode();
  }

  initAdaptableNightMode() {
    if (!this.configs.getSettings("adaptableNightMode")) return;
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    this.configs.setSettings("nightMode", scheme.matches);
    scheme.addEventListener("change", () => {
      this.configs.setSettings("nightMode", scheme.matches);
    });
  }

  /**
   * # 副作用挂载
   * 这里是少数用 `watch` 监听配置变化驱动全局行为的入口（夜间模式、宽窄屏切换）。
   * 新增「配置变化 → 全局行为」的关联时，优先考虑在此追加 watch。
   */
  watchSettings() {
    this.configs.watchSettingsRef("nightMode", () => this.updateNightMode());
    this.configs.watchSettingsRef("preferredWiderScreen", () => this.updatePageWidth());
    this.configs.watchSettingsRef("attitudeTwemoji", () => this.updateAttitudeFont());
    // 设置面板增删图片后重新应用背景（当前主题被禁用时会撤掉脚本写入的背景）
    watch(BackgroundPool.revision, () => this.updateBackground());
  }
}
