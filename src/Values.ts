import { GM_getValue, GM_info, GM_openInTab } from "$";
import defaultEditReasons from "./assets/json/input/EditReason.json";
import defaultVerifyReasons from "./assets/json/input/VerifyReason.json";
import { arrayToMap, omitKey, reverseMap } from "./CollectionUtils";
import { Utils } from "./Utils";

export class Values {
  static readonly menuCommands = {
    settings: function () {
      GM_openInTab("https://center.mcmod.cn/#/setting/", { active: true });
    },
    structureEditor: function () {
      GM_openInTab(`${Values.hostname}/mcmodder/structureeditor/`, {
        active: true,
      });
    },
    jsonHelper: function () {
      GM_openInTab(`${Values.hostname}/mcmodder/jsonhelper/`, { active: true });
    },
    /**
     * 强制刷新百科图床的图片缓存。
     *
     * `i.mcmod.cn` 的图片是静态路径 + `Cache-Control: max-age=31536000`（一年），
     * 换图后 URL 不变，浏览器与 CDN 会继续使用旧缓存。此命令做两件事：
     *
     * 1. **当前页可见图**：给 URL 追加时间戳参数，强制立刻重新拉取（`src` 与
     *    内联样式的 `background-image` 都处理）；
     * 2. **列表页预取**：从页面上的 `/item/<id>.html` 链接收集物品 ID，对每个 ID
     *    的 32×32 与 128×128 图标用 `fetch(..., { cache: "reload" })` 重新请求 ——
     *    这会把新图写回**原 URL** 的缓存，因此之后打开物品详情页时 128×128 也是新图。
     *
     * 只处理 `i.mcmod.cn/` 下的图片，其余（站点静态资源、第三方 CDN）不动。
     */
    refreshImages: async function () {
      const stamp = Date.now();
      /** 只处理百科图床的图片 */
      const isMcmodImage = (value: string) => value.includes("i.mcmod.cn/");
      /**
       * 追加时间戳绕过缓存。
       *
       * **必须保留原有 query**：物品图标的 `?v=<编辑次数>` 不是可丢弃的参数，
       * 无 query 的路径往往是另一份占位图（体积和内容都不同）。
       */
      const bust = (value: string) => `${value}${value.includes("?") ? "&" : "?"}_=${stamp}`;

      let visible = 0;

      $("img").each((_, node) => {
        const $img = $(node);
        // lazyload 的图真实地址在 data-src / data-original，直接写回 src 跳过懒加载
        for (const attr of ["data-src", "data-original", "src"] as const) {
          const value = $img.attr(attr);
          if (!value || !isMcmodImage(value)) continue;
          $img.attr("src", bust(value));
          visible += 1;
          return;
        }
      });

      // 内联样式里的背景图：按 url(...) 逐个替换
      $("[style*='i.mcmod.cn']").each((_, node) => {
        const element = node as HTMLElement;
        const current = element.style.backgroundImage;
        if (!current || !current.includes("i.mcmod.cn/")) return;
        const replaced = current.replace(/url\((['"]?)([^)'"]+)\1\)/g, (match, quote, url) =>
          isMcmodImage(url) ? `url(${quote}${bust(url)}${quote})` : match,
        );
        if (replaced !== current) {
          element.style.backgroundImage = replaced;
          visible += 1;
        }
      });

      // 收集本页的物品图标：记下每个物品 ID 对应的 query（通常是 `?v=<编辑次数>`）。
      // 详情页的 128×128 与列表页的 32×32 共用同一个 query，带上它才能命中详情页的 URL。
      const iconQueries = new Map<number, string>();
      $("img").each((_, node) => {
        const $img = $(node);
        for (const attr of ["data-src", "data-original", "src"] as const) {
          const value = $img.attr(attr);
          if (!value || !value.includes("/item/icon/")) continue;
          const match = value.match(/\/item\/icon\/\d+x\d+\/\d+\/(\d+)\.png(\?[^"' ]*)?/);
          if (match) iconQueries.set(Number(match[1]), match[2] ?? "");
          return;
        }
      });
      // 兜底：页面上有物品链接但图标还没加载时，至少把 ID 收进来（无 query）
      $("a[href*='/item/']").each((_, node) => {
        const match = $(node)
          .attr("href")
          ?.match(/\/item\/(\d+)\.html/);
        if (match) {
          const id = Number(match[1]);
          if (!iconQueries.has(id)) iconQueries.set(id, "");
        }
      });

      if (visible === 0 && iconQueries.size === 0) {
        Utils.commonMsg("当前页面没有需要刷新的百科图片", false);
        return;
      }

      Utils.commonMsg(`已刷新 ${visible} 处可见图片，正在预取 ${iconQueries.size} 个物品的图标…`);

      // 预热两种尺寸：32×32 用于列表，128×128 用于详情页；各自带上记录的 query
      const sizes = [32, 128];
      let prefetched = 0;
      let failed = 0;
      const queue = [...iconQueries].flatMap(([id, query]) =>
        sizes.map(
          (size) =>
            `https://i.mcmod.cn/item/icon/${size}x${size}/${Math.floor(id / 1e4)}/${id}.png${query}`,
        ),
      );
      // 分批并发，避免瞬间几十个请求被图床限流
      const batchSize = 6;
      for (let i = 0; i < queue.length; i += batchSize) {
        await Promise.all(
          queue.slice(i, i + batchSize).map(async (url) => {
            try {
              // no-cors：不读响应内容，只为让新图写回该 URL 的 HTTP 缓存
              await fetch(url, { cache: "reload", mode: "no-cors" });
              prefetched += 1;
            } catch (_error) {
              failed += 1;
            }
          }),
        );
      }

      const suffix = failed > 0 ? `，${failed} 个失败` : "";
      Utils.commonMsg(`完成：刷新 ${visible} 处，预取 ${prefetched} 个图标${suffix}`);
    },
    exportLogs: function () {
      $("html")
        .empty()
        .html(
          '若遇封IP，请在向作者反馈时发送下列内容，并告知具体封禁时间（精确到秒）以及被封禁时已打开的百科页面数量。下列内容可能包含敏感信息，可考虑私信发送。<textarea id="mcmodder-log-export" style="min-height: 800px; min-width: 100%;">',
        );
      $("#mcmodder-log-export").val(
        GM_getValue("mcmodderSettings") +
          "\n" +
          GM_getValue("scheduleRequestList") +
          "\n" +
          GM_getValue("mcmodderLogger"),
      );
    },
  } as const;

  static readonly hostname = window.location.href.startsWith("https://www1.mcmod.cn/")
    ? "https://www1.mcmod.cn"
    : "https://www.mcmod.cn";

  /** 短评跨页跳转：消息中心把楼层/回复序号写进目标链接的 query，目标页据此缩小查找范围 */
  static readonly commentJump = {
    floorParam: "mcmodder-comment-floor",
    replyParam: "mcmodder-comment-reply",
  } as const;

  static readonly assets = {
    almanacs: "https://i.mcmod.cn/editor/upload/20250731/1753943312_179043_WEbO.png",
    progress1: "https://i.mcmod.cn/editor/upload/20241008/1728389750_179043_rcRM.png",
    progress2: "https://i.mcmod.cn/editor/upload/20241018/1729266514_179043_vZVb.png",
    sprite: "https://i.mcmod.cn/editor/upload/20241019/1729313235_179043_fNWH.png",
    cake: "https://i.mcmod.cn/editor/upload/20250802/1754100170_179043_DWqe.png",
    candle: "https://i.mcmod.cn/editor/upload/20250802/1754100652_179043_shqU.png",
    bg: [
      "https://s21.ax1x.com/2025/01/05/pE9Avh4.jpg",
      "https://s41.ax1x.com/2026/11/27/pnXRkwV.jpg",
      "https://s41.ax1x.com/2026/11/27/pnXRAoT.jpg",
      "https://s41.ax1x.com/2026/11/27/pnXRVFU.jpg",
      "https://s41.ax1x.com/2026/11/27/pnXReW4.jpg",
      "https://s41.ax1x.com/2026/11/27/pnXRul9.png",
      "https://s41.ax1x.com/2026/12/03/pnxAOWq.png",
      "https://s41.ax1x.com/2026/12/03/pnxALYn.png",
      "https://s41.ax1x.com/2026/12/03/pnxAjS0.png",
    ],
    mcmod: {
      js: {
        bootstrap: "/static/public/js/bootstrap.min.js",
        bootstrapSelect: "/static/public/js/bootstrap-select.min.js",
        sortable: "/static/public/js/jquery.sortable.min.js",
        tableSorter: "/plugs/tablesorter/js/jquery.tablesorter.min.js",
        three: "/static/public/plug/three/three.min.js",
        threeOrbitControls: "/static/public/plug/three/three.orbit-controls.min.js",
        threeTween: "/static/public/plug/three/three.tween.min.js",
        structureBrowser: "/static/public/js/item/mc.structure_browser.functions.js",
        item: "/static/public/js/item/mc.item.functions.js",
      },
      css: {
        bootstrapSelect: "/static/public/css/bootstrap-select.min.css",
        item: "/static/public/css/item/item.frame.css",
        structureBrowser: "/static/public/css/item/structure_browser.frame.css",
      },
      aprilFools: {
        mcr: "https://i.mcmod.cn/editor/upload/20230331/1680246648_2_vWiM.gif",
      },
      imagesNone: `${this.hostname}/pages/class/images/none.jpg`,
      loading: `${this.hostname}/static/public/images/loading-colourful.gif`,
      iconStyleSample: "https://i.mcmod.cn/editor/upload/20210506/1620236406_2_BaUm.png",
      emptyItemIcon32x: "https://i.mcmod.cn/item/icon/32x32/0.png",
      emptyItemIcon128x: "https://i.mcmod.cn/item/icon/128x128/0.png",
      level: {
        levelup: "/static/public/sound/task/levelup.ogg",
        challengeComplete: "/static/public/sound/task/challenge_complete.ogg",
      },
    },
    js: {
      markdownit: "https://cdnjs.cloudflare.com/ajax/libs/markdown-it/11.0.1/markdown-it.min.js",
      /**
       * 经确认，此 pangu 版本 (4.0.7) 最适合百科情境，更新的版本都不一定更适合，不要随意改动此版本号。
       * @see https://github.com/Charcoal-Black/Mcmodder/pull/135
       */
      pangu: "https://cdn.jsdelivr.net/npm/pangu@4.0.7/dist/browser/pangu.min.js",
      turndown: "https://cdnjs.cloudflare.com/ajax/libs/turndown/7.2.1/turndown.min.js",
    },
    nightMode: {
      bg: [
        "https://s41.ax1x.com/2026/05/13/peXw6Sg.png",
        "https://s41.ax1x.com/2026/11/18/pnH0uQJ.png",
        "https://s41.ax1x.com/2026/11/27/pnXRFe0.jpg",
        "https://s41.ax1x.com/2026/11/27/pnXRZYF.jpg",
        "https://s41.ax1x.com/2026/11/27/pnXRnSJ.png",
        "https://s41.ax1x.com/2026/12/03/pnxAqFs.png",
      ],
      imagesNone: "https://i.mcmod.cn/editor/upload/20241213/1734019784_179043_sDxX.jpg",
    },
    font: {
      link: {
        2: "https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@100..900&display=swap",
        3: "https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap",
      },
      fontFamily: {
        1: '"-apple-system", "Segoe UI", "Roboto", "Ubuntu", "Arial", "Helvetica", sans-serif',
        2: '"Noto Sans SC", sans-serif',
        3: '"Inter", sans-serif',
      },
    },
    icon: {
      fileUpload: (
        import.meta.glob("./assets/icons/fileUpload.svg", {
          query: "?raw",
          eager: true,
        })["./assets/icons/fileUpload.svg"] as { default: string }
      ).default,
    },
    storage: {
      configName: "mcmodderJsonStorage",
      indexes: {
        mcmodderItemData: [
          "id",
          "registerName",
          "metadata",
          "name",
          "englishName",
          "creativeTabName",
          "branch",
          "OredictList",
        ],
        mcmodderRecipeData: ["gui_id"],
      },
      keys: {
        mcmodderItemData: [
          "id",
          "itemType",
          "registerName",
          "metadata",
          "smallIcon",
          "largeIcon",
          "name",
          "englishName",
          "creativeTabName",
          "branch",
          "type",
          "jumpTo",
          "jumpParent",
          "generalTo",
          "generalParent",
          "generalNum",
          "OredictList",
          "harvestTools",
          "maxStackSize",
          "maxDurability",
        ],
        mcmodderRecipeData: [
          "in_id",
          "out_id",
          "in_num",
          "out_num",
          "in_chance",
          "out_chance",
          "power_num",
          "gui_id",
        ],
      },
    },
  } as const;

  /**
   * 自定义表态（短评）相关常量。
   *
   * 请求批量上限（`maxCountsPerRequest` / `maxResolvePerRequest`）须与服务端一致：
   * `mcmodder_attitude_counts` 与 `mcmodder_attitude_stickers_by_ids` 均为 200。
   */
  static readonly attitude = {
    devilAngry: {
      type: "devil-angry",
      title: "恶魔安格瑞",
      icon: (
        import.meta.glob("./assets/attitude/devilAngry.svg", {
          query: "?raw",
          eager: true,
        })["./assets/attitude/devilAngry.svg"] as { default: string }
      ).default,
    },
    emojiDataUrl:
      "https://cdn.jsdelivr.net.cn/npm/emoji-picker-element-data@1/zh/emojibase/data.json",
    /** Twemoji 官方 SVG 目录（`<codepoint>.svg`） */
    emojiSvgUrl: "https://cdn.jsdelivr.net.cn/gh/jdecked/twemoji@v15.0.3/assets/svg/",
    /** Twemoji COLR 字体覆盖到 Emoji 15.0，选择器据此裁剪超出部分 */
    emojiVersion: 15.0,
    /** 选择面板「最近使用」保留的 emoji 个数 */
    recentEmojisLimit: 12,
    /**
     * 表态贴纸：图片本体上传到百科图床（站点 UEditor 图片接口），云端只登记归属，
     * 表态类型为 `sticker:<贴纸 id>`；每日新建数量由服务端限制。
     */
    sticker: {
      /** 表态类型前缀：`sticker:<贴纸 id>`（服务端 `attitude-put` 按同一前缀解析） */
      prefix: "sticker:",
      /** 百科图床（站点 UEditor 图片上传接口） */
      uploadUrl: "https://center.mcmod.cn/ueditor/php/controller.php?action=uploadimage",
      /** 本地图片体积上限（字节）：与站点 UEditor 默认的 `imageMaxSize` 一致 */
      maxUploadBytes: 2 * 1024 * 1024,
      /** 可选图片来源：`<input accept>` 与服务端按扩展名判定的图床白名单对齐 */
      uploadAccept: "image/png,image/jpeg,image/gif,image/bmp",
      /** 「我的贴纸」列表与今日额度的缓存有效期 */
      listCacheTtl: 30 * 1000,
      /** 贴纸广场单页条数 */
      plazaPageSize: 24,
      /** 单次 `resolve` 携带的贴纸 id 上限（与服务端一致） */
      maxResolvePerRequest: 200,
    },
    /** 表态消息中心单页条数 */
    inboxPageSize: 20,
    /** 表态消息未读数缓存有效期（页头提醒与消息中心徽标共用） */
    unreadCacheTtl: 60 * 1000,
    /**
     * 表态提醒检查结果的复用窗口：同一浏览器连续开页时去重，检查本身只在进入页面时发起一次。
     *
     * 这是「每次导航都可能发一次请求」的关口：取 1 分钟，红点最多滞后 1 分钟，同时把活跃浏览时的
     * 检查次数压到每分钟一次（原先 20 秒等于每次导航都发）。
     */
    remindCacheTtl: 60 * 1000,
    countsCacheTtl: 60 * 1000,
    countsDebounce: 300,
    maxCountsPerRequest: 200,
  } as const;

  static readonly mcmodderVersion = GM_info.script.version || "Unknown";
  static readonly MAX_REQUEST_COUNT = 10000;
  /**
   * 已排定时刻允许领先当前时间的最大倍数（以 {@link MAX_REQUEST_COUNT} 为单位）。
   *
   * `lastRequestTime` 是持久化在 `mcmodderSettings` 里的全局发包游标，会跨刷新、跨重装、跨标签页
   * 沿用。一旦它异常地领先当前时间（例如由旧版本留下的畸形数据、云端同步覆盖了本地设置等），
   * 新排进来的请求就会各自等上几小时，直接把整条发包队列堵死 —— 表现为「装上脚本后长时间不请求」，
   * 积压再在恢复后一并涌出。
   *
   * 读到的值领先得比这还多，就认定它已不可信，直接丢弃并以当前时间重新起算，而不是照着它继续排期。
   *
   * @warning 该阈值必须**严格大于** {@link MAX_REQUEST_COUNT} 对应的队列上限，否则恢复逻辑会先把
   *   所有超限情形吃掉，令 `WebFetchUtils.updateRequestTime` 的排队上限形同虚设。
   *   2 表示「领先超过两倍上限」才判定为脏数据，与上限之间留有充足间隔。
   */
  static readonly REQUEST_SCHEDULE_MAX_DRIFT_FACTOR = Values.MAX_REQUEST_COUNT * 2;
  static readonly MAX_RECIPE_LENGTH = 100;
  /**
   * 跨标签页弹窗广播的过期时长（毫秒）：无人可见的标签页所发记录保留这么久，
   * 期间任意标签页变为可见即补弹，超时则丢弃（避免陈旧通知在很久之后突然弹出）。
   */
  static readonly MODAL_BROADCAST_EXPIRE = 60 * 1000;
  /**
   * 跨标签页请求提示通道的记录条数上限：GM Storage 中的记录数组最多保留这么多条，
   * 超出时从最旧的开始丢弃（防止长时间挂机后无上限增长）。
   */
  static readonly REQUEST_TOAST_BUFFER_SIZE = 50;
  /**
   * 跨标签页请求提示记录的过期时长（毫秒）：写入与补弹时都会剔除比这更旧的记录，
   * 避免切回标签页时弹出早已过时的请求。
   */
  static readonly REQUEST_TOAST_EXPIRE = 60 * 1000;
  /** 本标签页从隐藏变为可见时，最多补弹多少条积压的请求提示（其余丢弃） */
  static readonly REQUEST_TOAST_FLUSH_COUNT = 15;
  /**
   * 本标签页「已处理记录 id」集合的容量：只增不删的数组每次写入都会把全部记录重新送达，
   * 靠这个集合做本地去重，容量取略大于 {@link Values.REQUEST_TOAST_BUFFER_SIZE} 即可。
   */
  static readonly REQUEST_TOAST_DEDUP_SIZE = 100;
  /** 单条请求提示的自动消失时长（毫秒） */
  static readonly REQUEST_TOAST_TIMEOUT = 5 * 1000;

  static get headerContainerHeight() {
    return $(".top-main, .header-container, #top").get(0)?.getBoundingClientRect()?.height || 50;
  }

  static get errorMessage() {
    return typeof PublicLangData != "undefined" ? PublicLangData.warning.inform : {};
  }

  static readonly iconMap = {
    后台管理: "fa fa-university",
    文件管理: "fa fa-upload",
    社群管理: "fa fa-university",
    我的收藏: "fa fa-star",
    待审列表: "fa fa-mortar-board",
    用户等级: "fa fa-line-chart",
    短评动态: "fa fa-bell",
    成就进度: "fa fa-calendar-check-o",
    物品背包: "fa fa-suitcase",
    设置中心: "fa fa-gear",
    退出登录: "fa fa-sign-out",
    社群主页: "fa fa-home",
    修改信息: "fa fa-gear",
    我的主题: "fa fa-file-text",
    我的回复: "fa fa-reply-all",
    社群积分: "fa fa-bar-chart",
    社群等级: "fa fa-line-chart",
    社群任务: "fa fa-calendar-check-o",
    社群勋章: "fa fa-trophy",
  } as const;

  static readonly adTitleCss =
    "position: absolute;color: #555;border-radius: 5px;border: 1px solid #555;font-size: 12px;padding: 0 2px;left:5px;top:5px;bottom:auto;right:auto;background:RGBA(255,255,255,.45);";

  static readonly maxLevel = 30;
  static readonly expRequisition = [
    0,
    20,
    20,
    200,
    240,
    480,
    960,
    1728,
    2918,
    4597,
    6698,
    8930,
    10716,
    11252,
    9752,
    5851,
    6437,
    7080,
    7787,
    8567,
    9423,
    10366,
    11402,
    12543,
    13796,
    15177,
    16694,
    18363,
    20200,
    22219,
    24442,
    Number.MAX_SAFE_INTEGER - 3e5,
  ];
  static readonly formatColors = [
    "000000",
    "0000AA",
    "00AA00",
    "00AAAA",
    "AA0000",
    "AA00AA",
    "FFAA00",
    "AAAAAA",
    "555555",
    "5555FF",
    "55FF55",
    "55FFFF",
    "FF5555",
    "FF55FF",
    "FFFF55",
    "FFFFFF",
  ];
  static readonly ueButton1 = [
    "fullscreen",
    "emotion",
    "undo",
    "redo",
    "insertunorderedlist",
    "insertorderedlist",
    "link",
    "unlink",
    "insertimage",
    "justifyleft",
    "justifycenter",
    "justifyright",
    "justifyjustify",
    "indent",
    "removeformat",
    "formatmatch",
    "inserttable",
    "deletetable",
    "bold",
    "italic",
    "underline",
    "horizontal",
    "forecolor",
    "spechars",
    "superscript",
    "subscript",
    "mctitle",
  ];
  static readonly ueButton2 = [
    "window-maximize",
    "smile-o",
    "rotate-left",
    "rotate-right",
    "list-ul",
    "list-ol",
    "link",
    "unlink",
    "image",
    "align-left",
    "align-center",
    "align-right",
    "align-justify",
    "indent",
    "eraser",
    "paint-brush",
    "table",
    "trash",
    "bold",
    "italic",
    "underline",
    "minus",
    "font",
    "book",
    "superscript",
    "subscript",
    "header",
  ];
  /**
   * 站点 UEditor 的接口入口：`action=` 后接动作名。短评工具栏上只暴露了图片上传，
   * 附件上传（`uploadfile`）与附件列表（`listfile`）都是站点未在界面上给出的隐藏入口，
   * 后者用于找回上传后没拿到地址的文件，见 `src/ueditor/UploadFileButton.ts`。
   */
  static readonly ueditorActionUrl = "/ueditor/php/controller.php?action=";
  /**
   * 「上传文件」按钮可选的文件类型：与站点 UEditor 服务端的 `fileAllowFiles` 对齐，
   * 只用于文件选择框的过滤，最终是否放行仍由服务端判定。
   */
  static readonly ueditorFileAccept =
    ".png,.jpg,.jpeg,.gif,.bmp,.flv,.swf,.mkv,.avi,.rm,.rmvb,.mpeg,.mpg,.ogg,.ogv,.mov,.wmv,.mp4,.webm,.mp3,.wav,.mid,.rar,.zip,.tar,.gz,.7z,.bz2,.cab,.iso,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.pdf,.txt,.md,.xml";
  /** 站点 UEditor 服务端的 `fileMaxSize`：超过它的文件只作提示、照常尝试上传 */
  static readonly ueditorFileMaxSize = 1024000;
  /** 资料图标的体积限制 */
  static readonly iconFileMaxSize = 1572864;
  static readonly adminIDList = [
    2, 8, 9, 208, 331, 7926, 7949, 10167, 12422, 14115, 17038, 21294, 29797, 672797,
  ];
  static readonly ignoredContextFormatters = [
    "h1=",
    "h2=",
    "h3=",
    "h4=",
    "h5=",
    "ban:",
    "mark:",
    "icon:",
  ];
  static readonly supportedImageSuffix = ["png", "jpg", "jpeg", "gif", "bmp", "svg", "webp"];
  static readonly importableKeys: (keyof Item)[] = [
    "name",
    "englishName",
    "registerName",
    "metadata",
    "OredictList",
    "type",
    "maxStackSize",
    "maxDurability",
    "smallIcon",
    "largeIcon",
  ];
  //用于 < 26.1的版本列表
  static readonly allVersionList = [
    [],
    [],
    [5],
    [2],
    [2, 3, 7],
    [2],
    [4], // 1.6-
    [2, 4, 5, 8, 9, 10],
    [0, 8, 9],
    [0, 4], // 1.7 ~ 1.9
    [0, 1, 2],
    [0, 1, 2],
    [0, 1, 2],
    [0, 1, 2], // 1.11 ~ 1.13
    [0, 1, 2, 3, 4],
    [0, 1, 2],
    [0, 1, 2, 3, 4, 5], // 1.14 ~ 1.16
    [0, 1],
    [0, 1, 2],
    [0, 1, 2, 3, 4], // 1.17 ~ 1.19
    [0, 1, 2, 3, 4, 5, 6],
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], // 1.20 ~ 1.21
  ];
  // 26.1 以后的版本列表 YY.D.H
  static readonly newVersionList = [
    [[], [0, 1, 2, 3, 4]], // 26: 26.0(none), 26.1([0, 1, 2, 3, 4])
  ];

  static readonly editTypes = {
    "1": "模组",
    "2": "日志",
    "3": "资料",
    "4": "合成表",
    "5": "教程",
    "8": "作者",
  } as const;

  static readonly editActionTypes = [
    { type: "1", id: "class_add", name: "模组添加" },
    { type: "1", id: "class_edit", name: "模组编辑" },
    { type: "2", id: "version_add", name: "日志添加" },
    { type: "2", id: "version_edit", name: "日志编辑" },
    { type: "3", id: "item_add", name: "资料添加" },
    { type: "3", id: "item_edit", name: "资料编辑" },
    { type: "4", id: "tab_add", name: "合成表添加" },
    { type: "4", id: "tab_edit", name: "合成表编辑" },
    { type: "4", id: "tab_delete", name: "合成表删除" }, // 合成表是唯一可删除的类型
    { type: "5", id: "post_add", name: "教程添加" },
    { type: "5", id: "post_edit", name: "教程编辑" },
    { type: "8", id: "author_add", name: "作者添加" }, // 一般不会出现，作者通常随模组收录而自动添加，站内此入口也是隐藏的
    { type: "8", id: "author_edit", name: "作者编辑" },
  ] as const satisfies {
    type: keyof typeof Values.editTypes;
    id: string;
    name: string;
  }[];

  static readonly editActionIDMap = arrayToMap(this.editActionTypes, "id");
  static readonly editActionTypeMap = arrayToMap(this.editActionTypes, "type");

  static readonly suggestionTypes = [
    { index: 0, id: "pass", name: "建议通过", abbr: "通过", className: "text-success" },
    { index: 1, id: "check", name: "轻微问题", abbr: "检查", className: "text-warning" },
    { index: 2, id: "refund", name: "建议退回", abbr: "退回", className: "text-danger" },
    { index: 3, id: "waiting", name: "正在确认", abbr: "等待", className: "" },
  ] as const satisfies {
    index: number;
    id: string;
    name: string;
    abbr: string;
    className: string;
  }[];

  static readonly suggestionIDMap = arrayToMap(this.suggestionTypes, "id");

  static readonly suggestionAbbrMap = arrayToMap(this.suggestionTypes, "abbr");

  static readonly classEditFields = {
    activity: "参与活动",
    api: "运作方式",
    author: "作者/团队",
    category: "模组元素",
    cfprojectid: "CurseForge Project ID",
    content: "模组介绍",
    "cover-data": "模组封面",
    "cover-delete": "删除封面",
    ename: "次要名称",
    intro: "简介",
    keys: "追加关键词",
    license: "开源许可",
    link: "相关链接",
    mcversion: "支持MC版本",
    "mode-1": "运行环境",
    "mode-2": "运行环境",
    modid: "MODID",
    mrprojectid: "Modrinth Project ID",
    name: "主要名称",
    platform: "支持平台",
    relation: "模组关系",
    sname: "缩写名称",
    source: "开源状态",
    status: "官方状态",
    tag: "模组标签",
  } as const satisfies Record<keyof McmodClassEditorInnerData, string>;

  static readonly classEditVerifyTableFields = {
    mode: "运行环境" as const,
    ...omitKey(this.classEditFields, ["mode-1", "mode-2"]),
  };

  static readonly versionEditFields = {
    content: "日志正文",
    mcversion: "MC版本",
    name: "MOD版本号",
    updatetime: "更新日期",
  } as const satisfies Partial<Record<keyof McmodVersionEditorInnerData, string>>;

  static readonly versionEditVerifyTableFields = this.versionEditFields;

  static readonly itemEditFields = {
    content: "资料介绍",
    "cover-data": "资料封面",
    "cover-delete": "删除封面",
    name: "主要名称",
    ename: "次要名称",
    type: "资料分类",
    category: "资料类型",
    "icon-32x-data": "小图标",
    "icon-32x-lock": "锁定小图标",
    "icon-32x-delete": "删除小图标",
    "icon-128x-data": "大图标",
    "icon-128x-lock": "锁定大图标",
    "icon-128x-delete": "删除大图标",
    tool: "完整采集工具",
    oredict: "矿物词典",
    regname: "注册名",
    damage: "最大耐久",
    maxstack: "最大叠加",
    metadata: "元数据",
  } as const satisfies Partial<Record<keyof McmodItemEditorInnerData, string>>;

  static readonly itemEditVerifyTableFields = this.itemEditFields;

  static readonly tabEditFields = {
    visualization: "合成表可视化",
    startver: "开始版本",
    endver: "结束版本",
    orderly: "摆放要求",
    others: "模组要求",
    text: "备注",
    source: "合成表源数据",
  } as const;

  static readonly tabEditVerifyTableFields = this.tabEditFields;

  static readonly postEditFields = {
    copyright: "著作权",
    content: "教程正文",
    "cover-data": "教程封面",
    "cover-delete": "删除封面",
    relation: "关联分区",
    owned: "教程权限",
    name: "教程标题",
  } as const satisfies Partial<Record<keyof McmodPostEditorInnerData, string>>;

  static readonly postEditVerifyTableFields = this.postEditFields;

  static readonly authorEditFields = {
    "avatar-type": "头像",
    "avatar-value": "头像",
    content: "作者介绍",
    link: "相关连接",
    member: "团队成员",
    name: "名称",
    team: "是否为团队",
  } as const satisfies Partial<Record<keyof McmodAuthorEditorInnerData, string>>;

  static readonly authorEditVerifyTableFields = {
    avatar: "头像" as const,
    ...omitKey(this.authorEditFields, ["avatar-type", "avatar-value"]),
  };

  static readonly loaderID = {
    Forge: "1",
    Fabric: "2",
    Quilt: "11",
    NeoForge: "13",
    Rift: "3",
    LiteLoader: "4",
    NilLoader: "14",
    Cleanroom: "15",
    JavaAgent: "17",
    Sandbox: "9",
    数据包: "5",
    内容包: "16",
    行为包: "8",
    命令方块: "6",
    文件覆盖: "7",
    其他: "10",
  } as const;

  static readonly reversedLoaderID = reverseMap(this.loaderID);

  static readonly loaderSupportVersions = {
    "1": [
      ">=1.21.4",
      "1.21.4",
      "1.21.3",
      "1.21.1",
      "1.21",
      "1.20.6",
      "1.20.4",
      "1.20.3",
      "1.20.2",
      "1.20.1",
      "1.20",
      "1.19.4",
      "1.19.3",
      "1.19.2",
      "1.19.1",
      "1.19",
      "1.18.2",
      "1.18.1",
      "1.18",
      "1.17.1",
      "1.16.5",
      "1.16.4",
      "1.16.3",
      "1.16.2",
      "1.16.1",
      "1.15.2",
      "1.15.1",
      "1.15",
      "1.14.4",
      "1.14.3",
      "1.14.2",
      "1.13.2",
      "1.12.2",
      "1.12.1",
      "1.12",
      "1.11.2",
      "1.11",
      "1.10.2",
      "1.10",
      "1.9.4",
      "1.9",
      "1.8.9",
      "1.8.8",
      "1.8",
      "1.7.10",
      "1.7.2",
      "1.6.4",
      "1.6.2",
      "1.5.2",
      "1.4.7",
      "1.4.3",
      "1.4.2",
      "1.3.2",
      "1.2.5",
      "远古版本",
    ],
    "2": [
      ">=1.21.4",
      "1.21.4",
      "1.21.3",
      "1.21.2",
      "1.21.1",
      "1.21",
      "1.20.6",
      "1.20.5",
      "1.20.4",
      "1.20.3",
      "1.20.2",
      "1.20.1",
      "1.20",
      "1.19.4",
      "1.19.3",
      "1.19.2",
      "1.19.1",
      "1.19",
      "1.18.2",
      "1.18.1",
      "1.18",
      "1.17.1",
      "1.17",
      "1.16.5",
      "1.16.4",
      "1.16.3",
      "1.16.2",
      "1.16.1",
      "1.16",
      "1.15.2",
      "1.15.1",
      "1.15",
      "1.14.4",
      "1.14.3",
      "1.14.2",
      "1.14.1",
      "1.14",
    ],
    "11": [
      ">=1.21.4",
      "1.21.4",
      "1.21.3",
      "1.21.2",
      "1.21.1",
      "1.21",
      "1.20.6",
      "1.20.5",
      "1.20.4",
      "1.20.3",
      "1.20.2",
      "1.20.1",
      "1.20",
      "1.19.4",
      "1.19.3",
      "1.19.2",
      "1.19.1",
      "1.19",
      "1.18.2",
      "1.18.1",
      "1.18",
      "1.17.1",
      "1.17",
      "1.16.5",
      "1.16.4",
      "1.16.3",
      "1.16.2",
      "1.16.1",
      "1.16",
      "1.15.2",
      "1.15.1",
      "1.15",
      "1.14.4",
      "1.14.3",
      "1.14.2",
      "1.14.1",
      "1.14",
    ],
    "13": [
      ">=1.21.4",
      "1.21.4",
      "1.21.3",
      "1.21.2",
      "1.21.1",
      "1.21",
      "1.20.6",
      "1.20.5",
      "1.20.4",
      "1.20.3",
      "1.20.2",
      "1.20.1",
    ],
    "3": ["1.13.2", "1.13.1", "1.13"],
    "4": [
      "1.12.2",
      "1.12.1",
      "1.12",
      "1.11.2",
      "1.11",
      "1.10.2",
      "1.10",
      "1.9.4",
      "1.9",
      "1.8.9",
      "1.8",
      "1.7.10",
      "1.7.2",
      "1.6.4",
      "1.6.2",
      "1.5.2",
      "1.4.7",
      "1.4.2",
      "1.3.2",
    ],
    "15": ["1.12.2"],
    "9": ["1.18.2", "1.18.1", "1.18"],
    "6": [">=1.4.2"],
    "5": [">=1.13"],
  } as const;

  static readonly authorPositionMap = {
    owner: "所有者",
    programmer: "程序",
    artist: "美术",
    sound: "音效",
    planner: "策划",
    writer: "文案",
    builder: "建筑",
    contributor: "贡献者",
    mascot: "吉祥物",
    other: "其他",
  } as const;

  static readonly reversedAuthorPositionMap = reverseMap(this.authorPositionMap);

  static readonly licenseTypeMap = {
    source: "源码",
    asset: "资产",
    artifact: "构建",
  } as const;

  static readonly reversedLicenseTypeMap = reverseMap(this.licenseTypeMap);

  static readonly classCategories = [
    { index: 0, name: "科技", type: 0, value: "1,1" },
    { index: 1, name: "魔法", type: 0, value: "1,2" },
    { index: 2, name: "冒险", type: 0, value: "1,3" },
    { index: 3, name: "农业", type: 0, value: "1,4" },
    { index: 4, name: "装饰", type: 0, value: "1,5" },
    { index: 5, name: "实用", type: 0, value: "1,23" },
    { index: 6, name: "辅助", type: 0, value: "1,24" },
    { index: 7, name: "魔改", type: 0, value: "1,21" },
    { index: 8, name: "LIB", type: 0, value: "1,7" },
    { index: 9, name: "资源", type: 1, value: "0,8" },
    { index: 10, name: "世界", type: 1, value: "0,9" },
    { index: 11, name: "群系", type: 1, value: "0,10" },
    { index: 12, name: "结构", type: 1, value: "0,35" },
    { index: 13, name: "生物", type: 1, value: "0,11" },
    { index: 14, name: "能源", type: 1, value: "0,12" },
    { index: 15, name: "存储", type: 1, value: "0,13" },
    { index: 16, name: "物流", type: 1, value: "0,14" },
    { index: 17, name: "道具", type: 1, value: "0,15" },
    { index: 18, name: "安全", type: 1, value: "0,6" },
    { index: 19, name: "红石", type: 1, value: "0,16" },
    { index: 20, name: "食物", type: 1, value: "0,17" },
    { index: 21, name: "模型", type: 1, value: "0,18" },
    { index: 22, name: "关卡", type: 1, value: "0,34" },
    { index: 23, name: "指南", type: 1, value: "0,19" },
    { index: 24, name: "破坏", type: 1, value: "0,20" },
    { index: 25, name: "Meme", type: 1, value: "0,22" },
    { index: 26, name: "中式", type: 1, value: "0,25" },
    { index: 27, name: "日式", type: 1, value: "0,26" },
    { index: 28, name: "西式", type: 1, value: "0,27" },
    { index: 29, name: "恐怖", type: 1, value: "0,28" },
    { index: 30, name: "建材", type: 1, value: "0,29" },
    { index: 31, name: "生存", type: 1, value: "0,30" },
    { index: 32, name: "指令", type: 1, value: "0,31" },
    { index: 33, name: "优化", type: 1, value: "0,32" },
    { index: 34, name: "国创", type: 1, value: "0,33" },
  ] as const;

  static readonly classCategoryNameMap = arrayToMap(this.classCategories, "name");

  static readonly classCategoryValueMap = arrayToMap(this.classCategories, "value");

  static readonly licenseName = {
    ARR: "All Rights Reserved（非许可协议）",
    "BSD-1-Clause": "1-clause BSD License",
    "AFL-3.0": "Academic Free License v. 3.0",
    "APL-1.0": "Adaptive Public License 1.0",
    "Apache-2.0": "Apache License, Version 2.0",
    "Apache-1.1": "Apache Software License, version 1.1",
    "APSL-2.0": "Apple Public Source License 2.0",
    "Artistic-1.0-Perl": "Artistic License (Perl) 1.0",
    "Artistic-1.0": "Artistic License 1.0",
    "Artistic-2.0": "Artistic License 2.0",
    AAL: "Attribution Assurance License",
    "BlueOak-1.0.0": "Blue Oak Model License",
    "BSL-1.0": "Boost Software License 1.0",
    "BSD-2-Clause-Patent": "BSD+Patent",
    "BSD-3-Clause-Open-MPI": "BSD-3-Clause-Open-MPI",
    CC0: "CC0",
    "CC-BY-4.0": "CC BY 4.0",
    "CC-BY-SA-4.0": "CC BY-SA 4.0",
    "CC-BY-NC-4.0": "CC BY-NC 4.0",
    "CC-BY-NC-SA-4.0": "CC BY-NC-SA 4.0",
    "CC-BY-ND-4.0": "CC BY-ND 4.0",
    "CC-BY-NC-ND-4.0": "CC BY-NC-ND 4.0",
    "CECILL-2.1": "Cea Cnrs Inria Logiciel Libre License, version 2.1",
    "CERN-OHL-P-2.0": "CERN Open Hardware Licence Version 2 – Permissive",
    "CERN-OHL-S-2.0": "CERN Open Hardware Licence Version 2 – Strongly Reciprocal",
    "CERN-OHL-W-2.0": "CERN Open Hardware Licence Version 2 – Weakly Reciprocal",
    "MIT-CMU": "CMU License",
    "CDDL-1.1": "COMMON DEVELOPMENT AND DISTRIBUTION LICENSE (CDDL)",
    "CDDL-1.0": "Common Development and Distribution License 1.0",
    "CPAL-1.0": "Common Public Attribution License Version 1.0",
    "CPL-1.0": "Common Public License Version 1.0",
    "CATOSL-1.1": "Computer Associates Trusted Open Source License 1.1",
    "CAL-1.0": "Cryptographic Autonomy License",
    "CUA-OPL-1.0": "CUA Office Public License",
    curl: "curl License",
    "EPL-1.0": "Eclipse Public License -v 1.0",
    "EPL-2.0": "Eclipse Public License version 2.0",
    "eCos-2.0": "eCos License version 2.0",
    "ECL-1.0": "Educational Community License, Version 1.0",
    "ECL-2.0": "Educational Community License, Version 2.0",
    "EFL-1.0": "Eiffel Forum License, version 1",
    "EFL-2.0": "Eiffel Forum License, Version 2",
    Entessa: "Entessa Public License Version. 1.0",
    EUDatagrid: "EU DataGrid Software License",
    "EUPL-1.2": "European Union Public Licence, version 1.2",
    Fair: "Fair License",
    "Frameworx-1.0": "Frameworx License 1.0",
    "AGPL-3.0": "GNU Affero General Public License version 3",
    "GPL-3.0": "GNU General Public License version 3",
    "GPL-2.0": "GNU General Public License version 2",
    "GPL-1.0": "GNU General Public License, version 1",
    "LGPL-3.0": "GNU Lesser General Public License version 3",
    "LGPL-2.1": "GNU Lesser General Public License version 2.1",
    "LGPL-2.0": "GNU Library General Public License version 2",
    HPND: "Historical Permission Notice and Disclaimer",
    "IPL-1.0": "IBM Public License Version 1.0",
    ICU: "ICU License",
    Intel: "Intel Open Source License",
    IPA: "IPA Font License",
    ISC: "ISC License",
    JOSL: "Jabber Open Source License",
    Jam: "JAM License",
    "LPPL-1.3c": "LaTeX Project Public License, Version 1.3c",
    "BSD-3-Clause-LBNL": "Lawrence Berkeley National Labs BSD Variant License",
    "LiLiQ-P-1.1": "Licence Libre du Québec – Permissive version 1.1",
    "LiLiQ-Rplus-1.1": "Licence Libre du Québec – Réciprocité forte version 1.1",
    "LiLiQ-R-1.1": "Licence Libre du Québec – Réciprocité version 1.1",
    LANLBV: "Los Alamos National Labs BSD-3 Variant",
    "LPL-1.02": "Lucent Public License Version 1.02",
    "LPL-1.0": "Lucent Public License, Plan 9, version 1.0",
    "MS-PL": "Microsoft Public License",
    "MS-RL": "Microsoft Reciprocal License",
    MirOS: "MirOS Licence",
    "MIT-0": "MIT No Attribution License",
    MCVWL: "MITRE Collaborative Virtual Workspace License",
    Motosoto: "Motosoto Open Source License",
    "MPL-2.0": "Mozilla Public License 2.0",
    "MPL-1.1": "Mozilla Public License 1.1",
    "MPL-1.0": "Mozilla Public License, version 1.0",
    "MulanPSL-2.0": "Mulan Permissive Software License v2",
    Multics: "Multics License",
    "NASA-1.3": "NASA Open Source Agreement v1.3",
    Naumen: "NAUMEN Public License",
    NOKIA: "Nokia Open Source License Version 1.0a",
    "NPOSL-3.0": "Non-Profit Open Software License version 3.0",
    NTP: "NTP License",
    OGTSL: "Open Group Test Suite License",
    "OLFL-1.3": "Open Logistics Foundation License v1.3",
    "OSL-2.1": "Open Software License 2.1",
    "OSL-1.0": "Open Software License, version 1.0",
    "OLDAP-2.8": "OpenLDAP Public License Version 2.8",
    "OSC-1.0": "OSC License 1.0",
    "OSET-PL-2.1": "OSET Public License version 2.1",
    "PHP-3.0": "PHP License 3.0",
    "PHP-3.01": "PHP License 3.01",
    "Python-2.0": "Python License, Version 2",
    "RPSL-1.0": "RealNetworks Public Source License Version 1.0",
    "RPL-1.5": "Reciprocal Public License 1.5",
    "RPL-1.1": "Reciprocal Public License, version 1.1",
    "OFL-1.1": "SIL OPEN FONT LICENSE",
    "SimPL-2.0": "Simple Public License",
    SISSL: "Sun Industry Standards Source License",
    "SPL-1.0": "Sun Public License, Version 1.0",
    "BSD-2-Clause": "2-Clause BSD License",
    "BSD-3-Clause": "3-Clause BSD License",
    "CNRI-Python": "CNRI portion of the multi-part Python License",
    "EUPL-1.1": "European Union Public License, version 1.1",
    MIT: "MIT License",
    NGPL: "Nethack General Public License",
    "OCLC-2.0": "OCLC Research Public License 2.0 License",
    "OSL-3.0": "Open Software License 3.0",
    PostgreSQL: "PostgreSQL License",
    "QPL-1.0": "Q Public License Version",
    RSCPL: "Ricoh Source Code Public License",
    Sleepycat: "Sleepycat License",
    "Watcom-1.0": "Sybase Open Source Licence",
    "UPL-1.0": "Universal Permissive License Version 1.0",
    NCSA: "University of Illinois/NCSA Open Source License",
    Unlicense: "Unlicense",
    "VSL-1.0": "Vovida Software License v. 1.0",
    "W3C-20150513": "W3C® Software and Document license",
    wxWindows: "wxWindows Library Licence",
    Xnet: "X.Net, Inc. License",
    Zlib: "zlib/libpng License",
    "Unicode-3.0": "UNICODE LICENSE V3",
    "Unicode-DFS-2016": "Unicode, Inc. License Agreement – Data Files and Software",
    "UCL-1.0": "Upstream Compatibility License v1.0",
    WordNet: "WordNet",
    WTFPL: "WTFPL License",
    "0BSD": "Zero-Clause BSD",
    "ZPL-2.0": "Zope Public License 2.0",
    "ZPL-2.1 ": "Zope Public License 2.1",
    other: "其他",
  } as const;

  static readonly reversedLicenseMap = reverseMap(this.licenseName);

  static readonly siteMap = {
    official: "官方",
    curseforge: "CurseForge",
    modrinth: "Modrinth",
    mcbbs: "MCBBS",
    klpbbs: "KLPBBS",
    minebbs: "MineBBS",
    mczwlt: "红石中继站",
    mcbbs_co: "MCBBS纪念版",
    mcbbs_co_archives: "MCBBS纪念版-帖子存档",
    sourceforge: "SourceForge",
    minecraft_forum: "Minecraft Forum",
    planetminecraft: "Planetminecraft",
    mcpedl: "MCPEDL",
    spigotmc: "SpigotMC",
    wiki: "WIKI",
    github: "GitHub",
    gitlab: "GitLab",
    gitee: "Gitee",
    gitea: "Gitea",
    gitpod: "Gitpod",
    gitcode: "GitCode",
    bitbucket: "Bitbucket",
    maven: "Maven",
    crowdin: "Crowdin",
    mastodon: "Mastodon",
    baidupan: "百度网盘",
    aliyundrive: "阿里云盘",
    quark: "夸克网盘",
    weiyun: "微云",
    lanzouyun: "蓝奏云",
    hecaiyun: "和彩云",
    ctyun: "天翼云",
    cowtransfer: "奶牛快传",
    google_drive: "Google Drive",
    onedrive: "OneDrive",
    dropbox: "Dropbox",
    mediafire: "MediaFire",
    bilibili: "B站",
    weibo: "微博",
    tieba: "贴吧",
    zhihu: "知乎",
    bcy: "半次元",
    ftb: "FTB",
    patreon: "Patreon",
    bmc: "Buy Me a Coffee",
    kofi: "ko-fi",
    afdian: "爱发电",
    kook: "KOOK",
    discord: "Discord",
    twitter: "Twitter",
    youtube: "YouTube",
    reddit: "Reddit",
    other: "其他",
  } as const;

  static readonly reversedSiteMap = reverseMap(this.siteMap);

  static readonly authorSiteMap = {
    official: "官方",
    mcmod: "MC百科",
    curseforge: "CurseForge",
    modrinth: "Modrinth",
    mcbbs: "MCBBS",
    klpbbs: "KLPBBS",
    minebbs: "MineBBS",
    mczwlt: "红石中继站",
    mcbbs_co: "MCBBS纪念版",
    bilibili: "B站",
    weibo: "微博",
    tieba: "贴吧",
    zhihu: "知乎",
    douban: "豆瓣",
    xiaohongshu: "小红书",
    music163: "网易云音乐",
    soundcloud: "SoundCloud",
    bcy: "半次元",
    pixiv: "Pixiv",
    steam: "Steam",
    tiktok: "Tiktok",
    flickr: "Flickr",
    vk: "VK",
    github: "GitHub",
    gitlab: "GitLab",
    gitee: "Gitee",
    gitea: "Gitea",
    gitpod: "Gitpod",
    gitcode: "GitCode",
    bitbucket: "Bitbucket",
    maven: "Maven",
    crowdin: "Crowdin",
    mastodon: "Mastodon",
    codeberg: "Codeberg",
    cnb: "cnb.cool",
    ftb: "FTB",
    patreon: "Patreon",
    bmc: "Buy Me a Coffee",
    kofi: "ko-fi",
    afdian: "爱发电",
    kook: "KOOK",
    discord: "Discord",
    facebook: "FaceBook",
    twitter: "Twitter",
    twitch: "Twitch",
    youtube: "YouTube",
    reddit: "Reddit",
    linkedin: "LinkedIn",
    instagram: "Instagram",
    spotify: "Spotify",
    stackoverflow: "StackOverFlow",
    minecraft_forum: "Minecraft Forum",
    sourceforge: "SourceForge",
    planetminecraft: "Planetminecraft",
    mcpedl: "MCPEDL",
    wiki: "WIKI",
    other: "其他",
  } as const;

  static readonly reversedAuthorSiteMap = reverseMap(this.authorSiteMap);

  static readonly mcVersionMap = {
    "1": "远古版本",
    "2": "1.2.5",
    "3": "1.4.7",
    "4": "1.5.2",
    "5": "1.6.2",
    "6": "1.6.4",
    "7": "1.7.2",
    "8": "1.7.4",
    "9": "1.7.5",
    "10": "1.7.8",
    "11": "1.7.9",
    "12": "1.7.10",
    "13": "1.8",
    "14": "1.8.8",
    "15": "1.8.9",
    "16": "1.9",
    "17": "1.9.4",
    "18": "1.10",
    "19": "1.10.2",
    "20": "1.11",
    "21": "1.11.2",
    "22": "1.3.2",
    "23": "1.12",
    "24": "1.12.1",
    "25": "1.12.2",
    "26": "1.13",
    "27": "1.13.2",
    "28": "1.13.1",
    "29": "1.14",
    "30": "1.14.1",
    "31": "1.14.2",
    "32": "1.14.3",
    "33": "1.14.4",
    "34": "1.10.1",
    "35": "1.11.1",
    "36": "1.15",
    "37": "1.15.1",
    "38": "1.15.2",
    "39": "1.16",
    "40": "1.4.3",
    "41": "1.16.1",
    "42": "1.16.2",
    "43": "1.16.3",
    "44": "1.16.4",
    "45": "1.16.5",
    "46": "1.17",
    "47": "1.17.1",
    "48": "1.18",
    "49": "1.18.1",
    "50": "1.18.2",
    "51": "1.4.2",
    "52": "1.19",
    "53": "1.19.1",
    "54": "1.19.2",
    "55": "1.19.3",
    "56": "1.20",
    "57": "1.19.4",
    "58": "1.20.1",
    "59": "1.20.2",
    "60": "1.20.3",
    "61": "1.20.4",
    "62": "1.20.5",
    "63": "1.20.6",
    "64": "1.21",
    "65": "1.21.1",
    "66": "1.21.2",
    "67": "1.21.3",
    "68": "1.21.4",
    "69": "1.21.5",
    "70": "1.21.6",
    "71": "1.21.7",
    "72": "1.21.8",
    "73": "1.21.9",
    "74": "1.21.10",
    "75": "1.21.11",
    "76": "26.1",
    "77": "26.1.1",
    "78": "26.1.2",
    "79": "26.2",
    "80": "26.3",
    "81": "1.5.1",
    "82": "1.6.1",
    "83": "1.4.4",
    "84": "1.4.5",
    "85": "1.4.6",
    "86": "26.4",
  } as const;

  static readonly reversedMcVersionMap = reverseMap(this.mcVersionMap);

  static readonly modEnvironmentModeMap = {
    "0": "待考证",
    "1": "需装",
    "2": "可选",
    "3": "无效",
  } as const;

  static readonly reversedModEnvironmentModeMap = reverseMap(this.modEnvironmentModeMap);

  static readonly modPlatformMap = {
    "1": "JAVA版 (JAVA Edition)",
    "2": "基岩版 (Bedrock Edition)",
  } as const;

  static readonly reversedModPlatformMap = reverseMap(this.modPlatformMap);

  static readonly modRelationTypeMap = {
    "1": "前置",
    "2": "拓展",
    "3": "联动",
  } as const;

  static readonly reversedModRelationTypeMap = reverseMap(this.modRelationTypeMap);

  static readonly modSourceMap = {
    "0": "不显示",
    "1": "开源",
    "2": "闭源",
  } as const;

  static readonly reversedModSourceMap = reverseMap(this.modSourceMap);

  static readonly modStatusMap = {
    "0": "不确定",
    "1": "活跃",
    "2": "半弃坑",
    "3": "停更",
  } as const;

  /**
   * @warning 仅指定枚举映射关系，*不*是编辑器里的选项显示顺序！
   *
   * 编辑器中的显示顺序为 `0, 4, 1, 2, 3`。
   */
  static readonly postCopyrights = [
    { id: "0", label: "无声明", name: "无声明" },
    { id: "1", label: "CC: BY-NC", name: "署名 (BY) - 非商业性使用 (NC)" },
    { id: "2", label: "CC: BY-NC-SA", name: "署名 (BY) - 非商业性使用 (NC) - 相同方式共享 (SA)" },
    { id: "3", label: "CC: BY-NC-ND", name: "署名 (BY) - 非商业性使用 (NC) - 禁止演绎 (ND)" },
    { id: "4", label: "未经授权禁止转载", name: "未经授权禁止转载" },
  ] as const;

  static readonly postCopyrightIDMap = arrayToMap(this.postCopyrights, "id");

  static readonly reversedModStatusMap = reverseMap(this.modStatusMap);

  static readonly nativeAttitudes = [
    { type: "up", name: "勤勉", iconClass: "fa-thumbs-up", category: "positive" },
    { type: "grintears", name: "欢乐", iconClass: "fa-grin-tears", category: "positive" },
    { type: "heart", name: "有爱", iconClass: "fa-heart", category: "positive" },
    { type: "flushed", name: "震惊", iconClass: "fa-flushed", category: "positive" },
    { type: "cry", name: "大哭", iconClass: "fa-sad-cry", category: "neutral" },
    { type: "meh", name: "无语", iconClass: "fa-meh", category: "neutral" },
    { type: "down", name: "怠惰", iconClass: "fa-thumbs-down", category: "negative" },
    { type: "lemon", name: "酸酸", iconClass: "fa-lemon", category: "neutral" },
    { type: "horsehead", name: "疑问", iconClass: "fa-horse-head", category: "negative" },
    { type: "heartbroken", name: "心碎", iconClass: "fa-heart-broken", category: "neutral" },
    { type: "angry", name: "安格瑞", iconClass: "fa-angry", category: "negative" },
    { type: "tired", name: "难受", iconClass: "fa-tired", category: "neutral" },
    { type: "snowflake", name: "雪飘风萧", iconClass: "fa-snowflake", category: "neutral" },
    { type: "handshake", name: "握爪", iconClass: "fa-handshake", category: "positive" },
  ] as const satisfies Attitude[];

  static readonly nativeAttitudeIconMap = arrayToMap(this.nativeAttitudes, "iconClass");

  static readonly nativeAttitudeNameMap = arrayToMap(this.nativeAttitudes, "name");

  static readonly nativeAttitudeTypeMap = arrayToMap(this.nativeAttitudes, "type");

  static readonly searchOption = [
    { reg: /^添加模组/, label: "添加模组", exclude: "中的" },
    { reg: /^添加整合包/, label: "添加整合包", exclude: "中的" },
    { reg: /^添加.+教程/, label: "添加教程" },
    { reg: /^编辑模组/, label: "编辑模组", exclude: "中的" },
    { reg: /^编辑整合包/, label: "编辑整合包", exclude: "中的" },
    { reg: /^编辑.+个人作者\/开发团队。/, label: "编辑作者" },
    { reg: /^编辑.+教程。/, label: "编辑教程" },
    {
      reg: /^在.+中添加.+/,
      label: "添加资料",
      exclude: "更新日志。",
      exclude2: "合成表",
    },
    { reg: /^在.+中添加.+更新日志。/, label: "添加日志" },
    {
      reg: /^编辑.+中的.+/,
      label: "编辑资料",
      exclude: "更新日志。",
      exclude2: "合成表",
    },
    { reg: /^编辑.+中的.+更新日志。/, label: "编辑日志" },
    { reg: /^在资料.+中添加一张合成表。/, label: "添加合成表" },
    { reg: /^编辑资料.+中的一张合成表。/, label: "编辑合成表" },
    { reg: /^删除资料.+中的一张合成表。/, label: "删除合成表" },
  ];

  static readonly userItemList = [
    { lang: "knowledge_fragment", id: 0 },
    { lang: "technique_crystal", id: 1, isCustom: true },
    { lang: "memory_cube", id: 2, isCustom: true },
    { lang: "canning_civilization", id: 3, isCustom: true },
    { lang: "wisdom_singularity", id: 4, isCustom: true },
    { lang: "mr_torcherino", id: 5 },
    { lang: "red_button", id: 6, isCustom: true },
    { lang: "medal_of_friendship", id: 7, isCustom: true },
    { lang: "test_1", id: 8, isCustom: true },
    { lang: "vanilla", id: 9, isCustom: true },
  ];

  static readonly nonItemTypeList = {
    // 综合类型
    class: { text: "模组", icon: "fa-cubes" },
    modpack: { text: "整合包", icon: "fa-file-zip-o" },
    author: { text: "个人作者", icon: "fa-user" },
    authors: { text: "开发团队", icon: "fa-users" },
    oredict: { text: "矿物词典/物品标签", icon: "fa-tag" },
  } as const;

  static readonly itemDefaultTypeList = [
    // 默认资料类型
    {
      classID: 0,
      typeID: 1,
      text: "物品/方块",
      icon: "\ue604",
      color: "#1b9100",
    },
    {
      classID: 0,
      typeID: 2,
      text: "群系/群落",
      icon: "\ue61e",
      color: "#e69a37",
    },
    {
      classID: 0,
      typeID: 3,
      text: "世界/维度",
      icon: "\ue62c",
      color: "#975a0a",
    },
    {
      classID: 0,
      typeID: 4,
      text: "生物/实体",
      icon: "\ue643",
      color: "#0c55b9",
    },
    {
      classID: 0,
      typeID: 5,
      text: "附魔/魔咒",
      icon: "\ue6b2",
      color: "#a239e4",
    },
    {
      classID: 0,
      typeID: 6,
      text: "BUFF/DEBUFF",
      icon: "\ue608",
      color: "#e4393f",
    },
    {
      classID: 0,
      typeID: 7,
      text: "多方块结构",
      icon: "\ue662",
      color: "#810914",
    },
    {
      classID: 0,
      typeID: 8,
      text: "自然生成",
      icon: "\ue627",
      color: "#d91baf",
    },
    {
      classID: 0,
      typeID: 9,
      text: "绑定热键",
      icon: "\ue600",
      color: "#3a6299",
    },
    {
      classID: 0,
      typeID: 10,
      text: "游戏设定",
      icon: "\ue628",
      color: "#4382d8",
    },
  ] as const satisfies ItemCustomTypeList;

  static readonly itemTypeIDMap = arrayToMap(this.itemDefaultTypeList, "typeID");

  static readonly itemCustomTypeList: ItemCustomTypeList = [
    {
      classID: 683,
      typeID: 103,
      text: "工具属性",
      icon: "fa-shapes",
      color: "#c300ff",
    },
    {
      classID: 3725,
      typeID: 205,
      text: "工具属性",
      icon: "fa-shapes",
      color: "#c300ff",
    },
    {
      classID: 10374,
      typeID: 230,
      text: "工具属性",
      icon: "fa-shapes",
      color: "#c300ff",
    },
    {
      classID: 1111,
      typeID: 165,
      text: "元素/要素",
      icon: "fa-mortar-pestle",
      color: "#90f",
    },
    {
      classID: 1111,
      typeID: 159,
      text: "新版已移除",
      icon: "fa-clock-o",
      color: "#b56f34",
    },
    {
      classID: 1111,
      typeID: 301,
      text: "交易",
      icon: "fa-shopping-cart",
      color: "#ffd700",
    },
    {
      classID: 1111,
      typeID: 163,
      text: "技能",
      icon: "fa-star-of-david",
      color: "#6cf",
    },
    {
      classID: 4869,
      typeID: 240,
      text: "版本更新移除",
      icon: "fa-clock-o",
      color: "#490404",
    },
    {
      classID: 1269,
      typeID: 277,
      text: "技能/能力",
      icon: "fa-magic",
      color: "#32d4a9",
    },
    {
      classID: 513,
      typeID: 131,
      text: "工具能力",
      icon: "fa-tools",
      color: "#f4d329",
    },
    {
      classID: 513,
      typeID: 190,
      text: "成就",
      icon: "fa-star",
      color: "#00e5f0",
    },
    {
      classID: 4869,
      typeID: 283,
      text: "成就/进度",
      icon: "fa-star",
      color: "#e5ff04",
    },
    {
      classID: 10145,
      typeID: 310,
      text: "成就/进度",
      icon: "fa-star",
      color: "#f60",
    },
    {
      classID: 2021,
      typeID: 191,
      text: "编辑规范",
      icon: "fa-book",
      color: "#000",
    },
    {
      classID: 12850,
      typeID: 246,
      text: "材料类型",
      icon: "fa-sitemap",
      color: "#0a9",
    },
    {
      classID: 23974,
      typeID: 319,
      text: "材料类型",
      icon: "fa-sitemap",
      color: "#0a9",
    },
  ];

  static readonly defaultGuiBound: RecipeJsonFrameGuiBound[] = [
    { guiID: "minecraft:crafting", mcmodID: 1 },
    { guiID: "minecraft:smelting", mcmodID: 2 },
    { guiID: "minecraft:blasting", mcmodID: 797 },
    { guiID: "minecraft:smoking", mcmodID: 923 },
    { guiID: "minecraft:campfire_smoking", mcmodID: 1083 },
    { guiID: "minecraft:stonecutting", mcmodID: 421 },
    { guiID: "minecraft:smithing", mcmodID: 1222 }, // TODO 1.19- 使用 ID=404 的 GUI
    { guiID: "minecraft:brewing", mcmodID: 282 },
  ];

  static readonly defaultTemplateList = [
    {
      id: "general_armor",
      title: "套装/盔甲/铠甲/XX套",
      description: "适用于将“头盔”、“胸甲”、“护腿”、“靴子”综合到同一个父资料中一起介绍时使用。",
      content: (
        import.meta.glob("./html/defaultTemplate.html", {
          query: "?raw",
          eager: true,
        })["./html/defaultTemplate.html"] as { default: string }
      ).default,
    },
  ];

  static readonly defaultInputSuggestion: Record<string, InputSimplifiedSuggestion[]> = {
    editReasons: defaultEditReasons,
    verifyReasons: defaultVerifyReasons,
  };
}
