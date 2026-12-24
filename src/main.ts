// 必须放在所有其它 import 之前：ESM 的依赖会先于本模块体求值，
// 这里要赶在 Values 的静态初始化（会读 GM_info）之前完成 dev 期自检。
import "./devCheck";

/**
 * 消息中心：在站点渲染列表之前先把它藏起来。
 *
 * # 为什么必须在 main.ts 里做
 * `MessageInit.run()` 要等宿主 jQuery 就绪后才执行，而站点的消息列表由内联脚本更早
 * 渲染出来 —— 那段空档里原始昵称/表态会被绘制出来，之后无论替换做得多快都会闪一下。
 *
 * 这里在 `document-start` 阶段直接读 GM 配置并注入一条隐藏规则，不依赖 jQuery；
 * 列表一旦出现就是隐藏状态，等 `MessageInit` 替换完成后再移除（见 `removeEarlyHide`）。
 * 另设 3 秒兜底，避免脚本后续异常导致列表一直空白。
 */
const EARLY_HIDE_STYLE_ID = "mcmodder-early-hide";

function injectEarlyHideForMessagePage() {
  // 只在消息中心注入，其他页面零开销
  if (!/^\/message\/?(?:[?#]|$)/.test(window.location.pathname)) return;

  // 第一步：**同步、无条件**注入隐藏样式。
  // 3 MB 的脚本解析执行要 200 ms 左右，等读完 GM 配置再注入就晚了 ——
  // 站点早在这段时间里把列表画出来了。所以先藏，再判断该不该藏。
  let style: HTMLStyleElement | undefined;
  try {
    const existing = document.getElementById(EARLY_HIDE_STYLE_ID);
    if (existing === null) {
      style = document.createElement("style");
      style.id = EARLY_HIDE_STYLE_ID;
      style.textContent = ".message-list{visibility:hidden!important}";
      const target = document.head ?? document.documentElement;
      if (target !== null) {
        target.appendChild(style);
      } else {
        // document-start 极早期 documentElement 也可能还没建好，等它出现
        const observer = new MutationObserver(() => {
          const late = document.head ?? document.documentElement;
          if (late === null) return;
          late.appendChild(style!);
          observer.disconnect();
        });
        observer.observe(document, { childList: true, subtree: true });
        window.setTimeout(() => observer.disconnect(), 1000);
      }
    }
  } catch (error) {
    console.warn("[mcmodder][early] 早期隐藏注入失败", error);
    return;
  }

  // 兜底：无论后面发生什么，3 秒后都要放出来
  window.setTimeout(() => document.getElementById(EARLY_HIDE_STYLE_ID)?.remove(), 3000);

  // 第二步：读配置判断有没有过滤规则。没有规则就把刚藏的放回去。
  try {
    const raw = GM_getValue("mcmodderSettings") as string | undefined;
    const settings = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const hasUserRule =
      Boolean(settings.blacklistFilterMessage) &&
      String(settings.userBlacklist ?? "").trim() !== "";
    const hasTypeRule = String(settings.hiddenAttitudeTypes ?? "").trim() !== "";
    if (!hasUserRule && !hasTypeRule) {
      document.getElementById(EARLY_HIDE_STYLE_ID)?.remove();
    }
  } catch (error) {
    // 读配置失败就不要一直藏着
    document.getElementById(EARLY_HIDE_STYLE_ID)?.remove();
    console.warn("[mcmodder][early] 读取配置失败，已取消早期隐藏", error);
  }
}

injectEarlyHideForMessagePage();

import { GM_getValue, GM_addValueChangeListener, unsafeWindow as gmUnsafeWindow } from "$";
import { Mcmodder } from "./Mcmodder";
import bbsCss from "./css/bbs.css?raw";

(() => {
  try {
    const isHomePage =
      location.hostname.includes("mcmod.cn") &&
      (location.pathname === "/" ||
        location.pathname === "/v4/" ||
        location.pathname === "/index.html");

    if (isHomePage) {
      const settings = JSON.parse(GM_getValue("mcmodderSettings") || "{}");
      const useSupabase = settings.useSupabase_v2 !== false;
      const fetchCustom = settings.fetchCustomSplashes !== false;
      const rate = typeof settings.customSplashRate === "number" ? settings.customSplashRate : 50;

      if (useSupabase && fetchCustom && Math.random() * 100 < rate) {
        const cached = GM_getValue("mcmodderCustomSplashes");
        let splashList: Array<{ content?: string }> = [];
        if (cached) {
          try {
            splashList = JSON.parse(cached);
          } catch {
            /* ignore */
          }
        }
        if (Array.isArray(splashList) && splashList.length > 0) {
          const item = splashList[Math.floor(Math.random() * splashList.length)];
          if (item && item.content) {
            const content = item.content;
            type SplashWindow = Window &
              typeof globalThis & {
                __mcmodder_custom_splash__?: string;
                __mcmodder_console_patched__?: boolean;
              };
            const targetWin = (gmUnsafeWindow ?? window) as SplashWindow;
            targetWin.__mcmodder_custom_splash__ = content;

            const applyConsoleOverride = () => {
              if (targetWin.__mcmodder_console_patched__) return;
              const origConsoleLog = targetWin.console.log;
              if (typeof origConsoleLog !== "function") return;

              targetWin.__mcmodder_console_patched__ = true;
              targetWin.console.log = function (...args: unknown[]) {
                if (args.length >= 1 && typeof args[0] === "string" && args[0].includes("%c")) {
                  return origConsoleLog.apply(targetWin.console, [
                    `%c ${content}`,
                    args[1] || "color:#6699FF;",
                  ]);
                }
                return origConsoleLog.apply(targetWin.console, args);
              };
            };

            applyConsoleOverride();
            document.addEventListener("DOMContentLoaded", applyConsoleOverride);
            window.addEventListener("load", applyConsoleOverride);

            const observer = new MutationObserver(() => {
              const ooops = document.querySelector(".ooops");
              const splash = document.querySelector(".splash span");

              if (ooops) {
                const textEl = ooops.querySelector(".text");
                const shadowEl = ooops.querySelector(".shadow");
                if (textEl && textEl.textContent) {
                  textEl.textContent = content;
                  if (shadowEl) shadowEl.textContent = content;
                  observer.disconnect();
                }
              } else if (splash && splash.textContent) {
                splash.textContent = content;
                observer.disconnect();
              }
            });

            observer.observe(document.documentElement, {
              childList: true,
              subtree: true,
            });
          }
        }
      }
    }
  } catch {
    // 自定义启动横幅失败不能影响脚本启动
  }

  let nightMode = false;
  try {
    const settings = JSON.parse(GM_getValue("mcmodderSettings") || "{}");
    nightMode = !!settings.nightMode;
  } catch {
    /* ignore */
  }
  const splashStyle = document.createElement("style");
  // 遮罩，防止显示百科原网页闪烁
  splashStyle.id = "mcmodder-splash-screen";
  splashStyle.textContent = `html { background: ${nightMode ? "#111" : "#fff"} !important; } body { visibility: hidden !important; }`;
  if (document.documentElement != null) {
    document.documentElement.appendChild(splashStyle);
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      if (document.documentElement != null) {
        document.documentElement.appendChild(splashStyle);
      }
    });
  }
  const initBbsDarkMode = () => {
    let settings: Record<string, unknown> = {};
    try {
      settings = JSON.parse(GM_getValue("mcmodderSettings") || "{}");
    } catch {
      /* ignore */
    }
    if (!settings.bbsNightMode) {
      clearScreenCover();
      return;
    }
    const updateClass = (cfg: Record<string, unknown>) => {
      const isNight = cfg.adaptableNightMode
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
        : !!cfg.nightMode;
      if (isNight) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    };
    updateClass(settings);
    GM_addValueChangeListener(
      "mcmodderSettings",
      (_key: string, _oldValue?: string, newValue?: string) => {
        try {
          const newSettings = JSON.parse(newValue || "{}");
          updateClass(newSettings);
        } catch {
          // 配置变更通知解析失败时保持当前状态
        }
      },
    );
    if (settings.adaptableNightMode) {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        try {
          const currentSettings = JSON.parse(GM_getValue("mcmodderSettings") || "{}");
          updateClass(currentSettings);
        } catch {
          /* ignore */
        }
      });
    }
    const style = document.createElement("style");
    style.textContent = bbsCss;
    document.documentElement.appendChild(style);
    const moveStyleToBottom = () => {
      if (document.head) {
        document.head.appendChild(style);
      }
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", moveStyleToBottom, {
        once: true,
      });
    } else {
      moveStyleToBottom();
    }
    const cleanInlineStyles = () => {
      const mn = document.querySelector(".yudilistl .mn");
      if (mn) {
        (mn as HTMLElement).style.background = "";
      }
      try {
        for (let i = 0; i < document.styleSheets.length; i++) {
          const sheet = document.styleSheets[i];
          try {
            const rules = sheet.cssRules || sheet.rules;
            if (!rules) continue;
            for (let j = 0; j < rules.length; j++) {
              const rule = rules[j] as CSSStyleRule;
              if (
                rule.selectorText &&
                (rule.selectorText.includes(".ts") || rule.selectorText.includes("separatorline"))
              ) {
                if (
                  rule.style.getPropertyPriority("background") === "important" ||
                  rule.style.getPropertyPriority("background-color") === "important"
                ) {
                  rule.style.removeProperty("background");
                  rule.style.removeProperty("background-color");
                }
              }
            }
          } catch {
            // 跨域样式表的 cssRules 不可读
          }
        }
      } catch {
        /* ignore */
      }
      const cleanBbsElements = () => {
        const els = document.querySelectorAll(
          ".tl .ts th, .tl .ts td, #separatorline th, #separatorline td",
        );
        els.forEach((el) => {
          (el as HTMLElement).style.setProperty(
            "background",
            "var(--mcmodder-color-background-dark1)",
            "important",
          );
        });
        document
          .querySelectorAll(
            'tr[style*="background"], td[style*="background"], div[style*="background"], span[style*="background"], table[style*="background"]',
          )
          .forEach((el) => {
            const bg =
              (el as HTMLElement).style.background || (el as HTMLElement).style.backgroundColor;
            if (
              bg &&
              (bg.includes("#fff") ||
                bg.includes("rgb(255, 255, 255)") ||
                bg.includes("#FFF") ||
                bg.includes("FFFFFF") ||
                bg.includes("255,255,255"))
            ) {
              (el as HTMLElement).style.background = "";
              (el as HTMLElement).style.backgroundColor = "";
            }
          });
      };
      cleanBbsElements();
      setTimeout(cleanBbsElements, 100);
      setTimeout(cleanBbsElements, 500);
      setTimeout(cleanBbsElements, 1000);
      const observer = new MutationObserver(cleanBbsElements);
      observer.observe(document.body || document.documentElement, {
        childList: true,
        subtree: true,
      });
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", cleanInlineStyles, {
        once: true,
      });
    } else {
      cleanInlineStyles();
    }
    clearScreenCover();
  };
  let screenCoverCleared = false;
  const clearScreenCover = () => {
    if (screenCoverCleared) return;
    screenCoverCleared = true;
    splashStyle.textContent = `body { animation: mcmodder-fadein .3s ease forwards; } @keyframes mcmodder-fadein { from { opacity: 0; } to { opacity: 1; } }`;
    setTimeout(() => splashStyle.remove(), 300);
  };
  // 兜底：任何启动阶段卡住（第三方 CDN、jQuery 未就绪、初始化异常）都不能让页面一直黑屏。
  // 遮罩只负责首屏防闪烁，超时后先放行页面；后续初始化完成时会再走一次幂等的 clearScreenCover。
  setTimeout(() => clearScreenCover(), 3000);
  const init = () => {
    if (window.location.hostname === "bbs.mcmod.cn") {
      initBbsDarkMode();
    } else if (typeof jQuery === "undefined" && document.body != null) {
      // 已被封禁
      if (document.body.innerText.includes("您已被系统封禁")) {
        document.body.innerHTML +=
          '若遇封IP，请在向作者反馈时发送下列内容，并告知具体封禁时间（精确到秒）以及被封禁时已打开的百科页面数量。下列内容可能包含敏感信息，可考虑私信发送。<textarea id="mcmodder-log-export" style="min-height: 800px; min-width: 100%;">';
        (document.getElementById("mcmodder-log-export") as HTMLTextAreaElement).value =
          GM_getValue("mcmodderSettings") +
          "\n" +
          GM_getValue("scheduleRequestList") +
          "\n" +
          GM_getValue("mcmodderLogger");
      }
      // 后台跳转到登录
      else if (
        window.location.href.startsWith("https://admin.mcmod.cn/") &&
        document.body.innerHTML === '{"state":107}'
      ) {
        document.body.innerHTML += `
          <br><a target="_blank" href="https://www.mcmod.cn/login/">登录 (主网址)</a>
          <br><a target="_blank" href="https://www1.mcmod.cn/login/">登录 (备用网址)</a>
        `;
      }
      clearScreenCover();
    } else {
      // 启动若等待第三方 CDN，离线时防闪烁遮罩会一直挡住页面
      try {
        new Mcmodder();
      } catch (error) {
        console.error("Mcmodder 启动失败：", error);
        clearScreenCover();
      }
    }
  };
  const tryInit = () => {
    if (window.location.hostname === "bbs.mcmod.cn") {
      init();
    } else if (typeof jQuery !== "undefined") {
      init();
    } else {
      window.addEventListener("load", init, { once: true });
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", tryInit, { once: true });
  } else {
    tryInit();
  }
})();
