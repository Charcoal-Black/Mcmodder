import { AttitudeSystem } from "../attitude/AttitudeSystem";
import {
  buildAttitudeMessageItem,
  findAttitudeMessageTemplate,
  insertMessageItemByTime,
} from "../attitude/attitudeMessageItem";
import {
  buildDefaultNickname,
  buildFakeTimestamp,
  collectCommentSnippets,
  pickFakeAttitudeType,
} from "../attitude/fakeMessage";
import { Values } from "../Values";
import { Init } from "./Init";
import { Utils } from "../Utils";

/**
 * 消息中心的表态集成：子 tab 徽标与列表顶部合计行在任何消息中心页面都渲染；每条短评类消息显示该短评
 * 获得的自定义表态数量；「短评表态」与「全部」子页签额外注入自定义表态消息列表（克隆原生条目样式），
 * 并把本批未读记录回写为已读。
 */
export class MessageInit extends Init {
  private readonly attitude = AttitudeSystem.for(this.parent);
  private refreshTimer?: number;
  private inboxSignature = "";
  private inboxFetching = false;
  private attitudeStarted = false;
  /** 黑名单预隐藏样式表的 id，便于多次调用时去重 */
  private static readonly BL_STYLE_ID = "mcmodder-blacklist-css";
  /** 已就地替换的条目标记，避免重复处理 */
  private static readonly SWAPPED_ATTR = "data-mcmodder-swapped";
  /** 消息列表的黑名单过滤器；页面重渲染时重建 */
  private blacklistObserver?: MutationObserver;
  /** 移除「早期隐藏」（由 main.ts 在 document-start 注入）的去抖定时器 */
  private revealTimer?: number;

  canRun() {
    // 站内链接既有 `/message/` 也有 `/message?category=...`，两种形态都要命中
    return /\/message\/?(?:[?#]|$)/.test(this.parent.href);
  }

  run() {
    this.bindCommentJumpHints();
    const hasFilterRules = this.startBlacklistObserver();
    // 没有过滤规则时列表不需要改写，立刻解锁（否则会白等扩展/脚本的兜底超时）。
    // 有规则时交给 swapIfBlacklisted —— 它每处理一条就重置 250ms 去抖，
    // 等改写稳定后才解锁；这里提前 scheduleReveal 会导致消息还没异步加载完就放出来，
    // 用户能看到「旧头像 -> 新头像」的替换过程。
    if (!hasFilterRules) this.scheduleReveal();

    if (this.configs.getSettings("lieqi")) {
      $(".content-comment-attitude > i").attr("class", "fas fa-surprise");
      $(".content-comment-attitude").each((_, c) => {
        $(c).contents().last().get(0).textContent = "猎奇";
      });
    }

    if (!this.attitude.enabled) {
      this.parent.supabaseUtils.onClientReady(() => this.startAttitude());
      return;
    }
    this.startAttitude();
  }

  private startAttitude() {
    if (this.attitudeStarted || !this.attitude.enabled) return;
    this.attitudeStarted = true;
    this.scheduleRefresh();

    // 进消息中心即视为已看到提醒：页头红点归零
    void this.attitude.acknowledgeNew().then(() => this.parent.messageBell.refreshBellNotify());
  }

  /**
   * 消息中心条目文本里带有「（10436楼）」或「（14楼的第1条回复）」，
   * 在跳转前把楼层/回复序号写进目标链接的 query，目标页据此缩小二分查找范围。
   *
   * 用委托绑定覆盖站点后续 AJAX 渲染的条目；`mousedown` 兼顾中键/新标签页打开。
   */
  private bindCommentJumpHints() {
    $(document)
      .off("mousedown.mcmodderCommentJump click.mcmodderCommentJump")
      .on(
        "mousedown.mcmodderCommentJump click.mcmodderCommentJump",
        ".message-list a[href*='#comment-']",
        (event) => this.decorateCommentJumpLink(event.currentTarget as HTMLAnchorElement),
      );
  }

  private decorateCommentJumpLink(link: HTMLAnchorElement) {
    const text = $(link).closest("li").text();
    if (!text) return;

    const url = new URL(link.href, window.location.href);
    if (!/^#comment-\d+$/.test(url.hash)) return;

    // 取最后一条匹配：条目正文可能引用其他楼层，通知摘要里的标识通常在末尾
    const replyMatches = [...text.matchAll(/[（(]\s*(\d+)\s*楼\s*的第\s*(\d+)\s*条回复\s*[）)]/g)];
    const reply = replyMatches[replyMatches.length - 1];
    const floorMatches = reply ? [] : [...text.matchAll(/[（(]\s*(\d+)\s*楼\s*[）)]/g)];
    const floor = floorMatches[floorMatches.length - 1];
    if (!reply && !floor) return;

    url.searchParams.delete(Values.commentJump.floorParam);
    url.searchParams.delete(Values.commentJump.replyParam);
    if (reply) {
      url.searchParams.set(Values.commentJump.floorParam, reply[1]);
      url.searchParams.set(Values.commentJump.replyParam, reply[2]);
    } else if (floor) {
      url.searchParams.set(Values.commentJump.floorParam, floor[1]);
    }
    link.href = url.toString();
  }

  /** 站点列表的增删改合并到一次刷新（自身注入也会触发，靠签名去重） */
  private scheduleRefresh() {
    if (this.refreshTimer !== undefined) window.clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => void this.refresh(), 120);
  }

  private async refresh() {
    this.refreshTimer = undefined;
    // 合计与未读徽标不依赖子 tab
    await this.renderStats();
    if (!$(".message-list").length) return;
    await this.renderCommentCounts();
    if (this.isInboxTab()) await this.renderInbox();
  }

  /** 可注入表态消息条目的子页签：「全部」（不带 `type`）与「短评表态」 */
  private isInboxTab() {
    const type = new URLSearchParams(window.location.search).get("type");
    return !type || type === "attitude";
  }

  /** 每条短评类消息在尾部显示该短评获得的自定义表态数量 */
  private async renderCommentCounts() {
    const items: { $item: JQuery; commentId: string }[] = [];
    $(".message-list > ul > li").each((_, li) => {
      const $item = $(li);
      if ($item.hasClass("mcmodder-attitude-message")) return;
      const commentId = $item
        .find(".content-reply > a[href*='#comment-']")
        .first()
        .attr("href")
        ?.match(/#comment-(\d+)/)?.[1];
      if (commentId) items.push({ $item, commentId });
    });
    if (items.length === 0) return;
  }

  /** 「短评表态」子 tab：注入表态消息列表 */
  private async renderInbox() {
    if (this.inboxFetching) return;
    const authKey = this.attitude.getAuthKey();
    if (!authKey) {
      this.renderUnauthNotice();
      return;
    }

    const unreadOnly = $("#message-unread").prop("checked") ?? false;
    const signature = [
      unreadOnly,
      this.nativeItemCount(),
      $(".message-list > ul > li.mcmodder-attitude-message").length > 0,
      $(".message-list > .mcmodder-attitude-summary").length > 0,
    ].join("|");
    if (signature === this.inboxSignature) return;

    this.inboxFetching = true;
    try {
      const rows = await this.parent.supabaseUtils.fetchAttitudeInboxList(authKey, {
        limit: Values.attitude.inboxPageSize,
        unreadOnly,
      });
      if (!rows) return;

      this.renderInboxItems(rows, rows[0]?.total ?? rows.length);

      // 已读回写放在渲染之后：本批条目保持未读样式显示，只更新云端状态
      const unreadIds = rows.filter((item) => !item.is_read).map((item) => item.id);
      if (unreadIds.length) {
        await this.parent.supabaseUtils.markAttitudesRead(authKey, unreadIds);
        // 未读已清零：立即刷新合计与徽标（绕过缓存）
        await this.renderStats(true);
      }

      this.inboxSignature = [unreadOnly, this.nativeItemCount(), rows.length > 0, true].join("|");
    } finally {
      this.inboxFetching = false;
    }
  }

  /**
   * 隐藏黑名单用户在消息中心发的表态 / 短评通知。
   *
   * # 为什么要用 MutationObserver 而不是定时过滤
   * `refresh()` 有 120ms 去抖、且只在云端表态启用时才调度 —— 用它过滤会让条目
   * 先被绘制几帧再消失（肉眼可见的闪烁）。`MutationObserver` 的回调排在**微任务**，
   * 早于本次渲染，因此在同一帧内就能把条目摘掉，用户看不到它出现过。
   *
   * 发送者 uid 从头像 / 昵称链接反解（`https://center.mcmod.cn/<uid>/`）；
   * 站点原生条目与脚本注入的表态条目结构相同，一套选择器覆盖两者。
   * 仅隐藏本机显示，云端记录与未读统计不受影响。
   */
  private startBlacklistObserver() {
    const filterByUser = this.configs.getSettings("blacklistFilterMessage");
    const blacklist = filterByUser
      ? (this.configs.getSettingsAsNumberList("userBlacklist") ?? []).filter(
          (uid) => Number.isInteger(uid) && uid > 0,
        )
      : [];
    const hasTypeFilter = this.hiddenAttitudeTypes.length > 0;
    if (blacklist.length === 0 && !hasTypeFilter) return false;

    // 1. CSS 预隐藏：仅在「伪装替换」模式下启用 —— 元素插入的同一帧先藏起来，
    //    等 JS 替换完内容并改掉主页链接后，规则自动失效、条目重新显示。
    //    关闭替换时走「直接删除」路径，不需要这层 CSS（否则条目会一直藏着）。
    {
      // 只匹配**发送者**链接（头像 / 昵称），不能用裸的 `a[href*=...]` ——
      // 消息条目里还有短评链接 `.content-reply > a`，它指向短评作者的主页；
      // 若那个作者在黑名单里，整条消息会被误隐藏，而发送者其实是正常的。
      const selectors: string[] = blacklist.flatMap((uid) => [
        `.message-list > ul > li:has(.avatar a[href*="center.mcmod.cn/${uid}/"])`,
        `.message-list > ul > li:has(.username b a[href*="center.mcmod.cn/${uid}/"])`,
      ]);
      // 命中「隐藏类型」的条目同样要预隐藏，否则它会在替换前先绘制一帧原始表情。
      // 只匹配站点原生表态（`.content-comment-attitude`），脚本注入的自定义表态不动。
      for (const type of this.hiddenAttitudeTypes) {
        const iconClass = Values.nativeAttitudes.find((item) => item.type === type)?.iconClass;
        if (iconClass === undefined) continue;
        selectors.push(`.message-list > ul > li:has(.content-comment-attitude i.fas.${iconClass})`);
      }
      if (selectors.length > 0) {
        // `Utils.addStyle` 的 id 是去重语义（存在即跳过），而这里每次 `run()` 都可能
        // 生成不同规则（黑名单/隐藏类型会变），必须先移除旧标签再写入。
        document.getElementById(MessageInit.BL_STYLE_ID)?.remove();
        Utils.addStyle({
          value: `${selectors.join(",")}{display:none!important;}`,
          id: MessageInit.BL_STYLE_ID,
        });
      }
    }

    // 2. 处理已渲染的条目
    this.swapBlacklisted(blacklist);

    // 3. 观察器绑 `document.body`。
    //
    //    不能绑 `.message-list`：`run()` 执行时列表往往还没渲染（脚本自己注入的表态条目
    //    更是在异步请求之后），绑不到就再也不会建起来 —— 而 CSS 预隐藏已经生效，
    //    结果就是条目被藏住、永远等不到替换。绑 body 则从页面起点开始观察，
    //    列表何时出现都能捕获。
    this.blacklistObserver?.disconnect();
    this.blacklistObserver = new MutationObserver((mutations) => {
      let touched = false;
      for (const mutation of mutations) {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType !== Node.ELEMENT_NODE) return;
          const $node = $(node as HTMLElement);
          if ($node.is("li")) {
            this.swapIfBlacklisted($node, blacklist);
            touched = true;
          }
          const $inner = $node.find("li");
          if ($inner.length > 0) {
            $inner.each((_, li) => this.swapIfBlacklisted($(li), blacklist));
            touched = true;
          }
        });
      }
      if (touched) this.scheduleReveal();
    });
    this.blacklistObserver.observe(document.body, { childList: true, subtree: true });
    return true;
  }

  /** 处理已渲染列表里所有命中黑名单的条目 */
  private swapBlacklisted(blacklist: number[]) {
    const $items = $(".message-list > ul > li");
    $items.each((_, li) => {
      this.swapIfBlacklisted($(li), blacklist);
    });
    // 即使一条都没命中也要调度解锁 —— 否则列表会一直藏着等兜底
    if ($items.length > 0) this.scheduleReveal();
  }

  /**
   * 把命中黑名单的条目**就地替换**成假内容，而不是删掉再补齐。
   *
   * 替换后把发送者主页链接改成 `javascript:void(0)` —— 这一步既断开了与真实用户的
   * 关联，也让 `startBlacklistObserver` 里那条按主页链接匹配的隐藏规则自动失效，
   * 于是条目在替换完成的瞬间重新显示，用户只看到替换后的内容。
   */
  private swapIfBlacklisted($item: JQuery, blacklist: number[]) {
    // 只处理**站点原生**消息。
    // `.mcmodder-attitude-message` 是脚本自己注入的自定义表态消息（🚀 / 贴纸等），
    // 属于用户自己的表态记录，不能被黑名单或类型过滤动到；`.mcmodder-attitude-summary`
    // 是统计行，同样跳过。
    if ($item.is(".mcmodder-attitude-message, .mcmodder-attitude-summary")) return;
    if ($item.attr(MessageInit.SWAPPED_ATTR) !== undefined) return;

    // 先判断发送者是否在黑名单：命中则整条替换（下面还会把表态类型一并换成正面），
    // 不能先走类型过滤，否则黑名单用户的表态会被直接删掉、看不到替换效果。
    const declaredUid = Number($item.attr("data-mcmodder-from-uid"));
    const $links = $item.find(".avatar a[href], .username b a[href]");
    const hrefUid = Number(
      ($links.first().attr("href") ?? "").match(/center\.mcmod\.cn\/(\d+)/)?.[1],
    );
    const uid = Number.isInteger(declaredUid) && declaredUid > 0 ? declaredUid : hrefUid;
    const hitBlacklist = Number.isInteger(uid) && blacklist.includes(uid);

    const hiddenTypes = this.hiddenAttitudeTypes;
    const originalType =
      hiddenTypes.length > 0 || hitBlacklist ? this.resolveAttitudeType($item) : undefined;
    // 表态类型命中「隐藏」清单时也走替换：把徽标换成正面类型，条目本身保留，
    // 这样列表数量不变、也看不到被屏蔽的表情。
    const hitHiddenType = originalType !== undefined && hiddenTypes.includes(originalType as never);

    if (!hitBlacklist && !hitHiddenType) return;

    $item.attr(MessageInit.SWAPPED_ATTR, "1");

    const nickname = buildDefaultNickname();
    const fakeType = pickFakeAttitudeType(hiddenTypes);

    // 头像与链接先统一换掉（CSS 的 `:has(...)` 因此不再命中，条目自动显示）
    $item.find(".avatar img").attr({ src: Utils.getIdenticonURL(nickname), alt: nickname });
    $links.attr("href", "javascript:void(0);");

    // 重建为「表态」形态。
    //
    // 留言类消息原本是「QQ 酱 在我的个人主页留言 + 正文」，一眼就能看出被替换过；
    // 改成「QQ 酱 表示很 ❤️有爱 + 真实短评摘要」，与站点原生的表态通知同构。
    // 这也让不同类型的消息（留言 / 短评回复 / 表态）替换后外观统一。
    this.rewriteAsAttitudeMessage($item, nickname, fakeType, blacklist);

    // 时间换成最近几小时内的随机时刻
    $item.find(".content-tools > li").first().text(buildFakeTimestamp());

    this.scheduleReveal();
  }

  /**
   * 把一条消息改写成「XX 表示很 <表情>」+ 短评摘要。
   *
   * 站点原生表态条目的结构：
   * ```html
   * <span class="username"><b><a>昵称</a></b>表示很<span class="content-comment-attitude">…</span></span>
   * <span class="content-reply"><a>短评摘要</a></span>
   * ```
   * 这里重建这两块，其余（头像、时间、工具条）由调用方处理。
   */
  private rewriteAsAttitudeMessage(
    $item: JQuery,
    nickname: string,
    attitudeType: string,
    blacklist: number[],
  ) {
    const info = Values.nativeAttitudes.find((attitude) => attitude.type === attitudeType);
    if (info === undefined) return;

    // 1. 昵称部分：`<b><a>QQ酱xxx</a></b>表示很 <表情徽标>`
    const $username = $item.find(".username").first();
    if ($username.length > 0) {
      $username.empty();
      $username.append(
        $("<b>").append($("<a>").attr({ href: "javascript:void(0);" }).text(nickname)),
        document.createTextNode("表示很"),
        $('<span class="badge badge-light content-comment-attitude"></span>')
          .append($("<i>").addClass(`fas ${info.iconClass}`))
          .append(document.createTextNode(info.name)),
      );
    }

    // 2. 内容部分：整块重建为一条真实短评摘要。
    //
    //    不能只改 `<a>` 的文本 —— 留言类消息的正文常常分散在 `<a>` 与后面的
    //    「（51楼）」里，只换 a 会留下「测试1234（51楼）」这种原样残渣。
    //    整块清空后重新拼，楼层提示、原文一并消失。
    const snippets = collectCommentSnippets(blacklist);
    // 站点有两种正文容器：
    // - `.content-reply`：表态 / 短评引用类消息（带引用气泡）
    // - `.content-new`：留言类消息（普通正文，没有气泡）
    // 只换文字不够 —— `content-new` 的外观就是"一段留言"，跟"对某条短评表态"
    // 完全不同。所以连容器 class 一起改造成表态引用的形态，并补一个楼层提示，
    // 让替换后的条目与站点原生表态消息同构。
    // 一条消息可能同时存在多个内容容器（表态引用 + 留言正文），
    // 只改第一个会留下另一个 —— 它会原样显示原文，href 还指向原发送者。
    // 因此全部清掉，只在原位置重建一个。
    const $contents = $item.find(".content-new, .content-reply");
    if ($contents.length > 0 && snippets.length > 0) {
      const snippet = snippets[Math.floor(Math.random() * snippets.length)];
      // 优先沿用素材自带的真实楼层，没有才随手编一个
      const floor = snippet.floor ?? 1000 + Math.floor(Math.random() * 19000);
      const $rebuilt = $("<span>")
        .attr("class", "content-reply bd-callout text-muted")
        .append(
          $("<a>").attr({ href: "javascript:void(0);" }).text(snippet.text),
          $("<span>")
            .attr({ title: `${floor}楼`, class: "text-muted small" })
            .text(`（${floor}楼）`),
        );
      // 插在第一个内容容器的位置，再移除全部旧的
      $contents.first().before($rebuilt);
      $contents.remove();
    }

    // 工具条里的「查看」指向原短评（`center.mcmod.cn/<发送者UID>/#comment-…`），
    // 留着会暴露被替换的发送者，直接去掉。
    $item.find(".content-tools a").remove();
  }

  /**
   * 移除 `main.ts` 在 document-start 注入的「早期隐藏」。
   *
   * 用去抖：每次处理条目就重置，等插入稳定后才放出列表；这样列表一次性显示为
   * 替换后的结果，不会出现「原始内容先闪一下」。
   */
  private scheduleReveal() {
    if (this.revealTimer !== undefined) window.clearTimeout(this.revealTimer);
    this.revealTimer = window.setTimeout(() => {
      // 先等列表里的头像图片加载完再解锁。
      // 替换时直接改了 `img.src`，新图是异步下载的；若这时就解除隐藏，
      // 会先看到旧图 / 空白，等新图到位再切换 —— 也就是「能看出头像在替换」。
      const images = document.querySelectorAll<HTMLImageElement>(".message-list img");
      let waiting = false;
      images.forEach((img) => {
        if (img.complete) return;
        waiting = true;
        img.addEventListener("load", () => this.scheduleReveal(), { once: true });
        img.addEventListener("error", () => this.scheduleReveal(), { once: true });
      });
      if (waiting) return;

      this.revealTimer = undefined;
      // 前置脚本（userscript 形态）注入的样式
      document.getElementById("mcmodder-early-hide")?.remove();
      // 前置扩展（content_scripts.css 形态）的解锁开关 —— 扩展样式不落在 DOM 里，
      // 只能靠 html 上的属性让它失效
      document.documentElement.setAttribute("data-mcmodder-release", "1");
    }, 250);
  }

  private isAttitudeType(type: string): type is ElementOf<typeof Values.nativeAttitudes>["type"] {
    return Values.nativeAttitudes.some((attitude) => attitude.type === type);
  }

  /**
   * 解析消息条目的表态类型。
   *
   * 三条来源依次尝试：脚本注入条目上的 `data` 属性 → 条目内图标类的反查 →
   * 表态标识元素的中文名反查。只有**表态类**消息才参与判断（存在
   * `.content-comment-attitude` 或带 `data-mcmodder-attitude-type`），
   * 避免普通短评正文里的同名词被误判。
   */
  private resolveAttitudeType($item: JQuery) {
    const own = $item.attr("data-mcmodder-attitude-type");
    if (own !== undefined) {
      if (this.isAttitudeType(own)) return own;
      console.warn(`[Mcmodder] 短评提醒表态类型解析失败... (${own})`);
      return undefined;
    }

    const $badge = $item.find(".content-comment-attitude").first();
    if (!$badge.length) return undefined;

    const iconClass = $badge.find("i").first().attr("class");
    const iconType = Utils.getKeyValueOfObject(Values.nativeAttitudeIconMap, iconClass);
    if (iconType !== undefined) return iconType.type;

    const name = $badge.attr("title") ?? $badge.text();
    return Utils.getKeyValueOfObject(Values.nativeAttitudeNameMap, name)?.type;
  }

  /** 配置里要隐藏的表态类型 */
  private get hiddenAttitudeTypes() {
    return this.configs.getSettings("hiddenAttitudeTypes")?.filter(this.isAttitudeType) ?? [];
  }

  private nativeItemCount() {
    return $(".message-list > ul > li").not(".mcmodder-attitude-message").length;
  }

  /** 表态合计与未读徽标（徽标只在有未读时渲染，合计行只在列表存在时渲染；统计走 `AttitudeSystem.getStats` 的 GM 缓存） */
  private async renderStats(force = false) {
    const stats = await this.attitude.getStats(force);
    if (!stats) return;

    // 内容不变时不改 DOM，避免与本页的 MutationObserver 形成注入/刷新循环
    // 徽标只显示未读数；未读为 0 时整个徽标（绿点）不渲染
    const badgeClass = "badge mcmodder-attitude-total badge-danger";
    const badgeTitle = `未读 ${stats.unread} 条`;
    const badgeText = String(stats.unread);
    const $link = $('.message-submenu a[href*="type=attitude"]').first();
    const $badge = $link.children(".mcmodder-attitude-total");
    if (stats.unread === 0) {
      $badge.remove();
    } else if (
      $badge.attr("class") !== badgeClass ||
      $badge.attr("title") !== badgeTitle ||
      $badge.text() !== badgeText
    ) {
      $badge.remove();
      $("<span></span>")
        .attr({ class: badgeClass, title: badgeTitle })
        .text(badgeText)
        .appendTo($link);
    }

    if (!$(".message-list").length) return;
    const summaryText = `自定义表态：共 ${stats.total} 条（未读 ${stats.unread}）`;
    const $summary = $(".message-list > .mcmodder-attitude-summary");
    if (stats.total === 0) {
      $summary.remove();
    } else if ($summary.length) {
      if ($summary.text() !== summaryText) $summary.text(summaryText);
    } else {
      $('<div class="mcmodder-attitude-summary"></div>')
        .text(summaryText)
        .prependTo(".message-list");
    }
  }

  /** 未完成云端认证时给出可操作提示（否则该子页签只会静默无内容） */
  private renderUnauthNotice() {
    if (!this.isInboxTab()) return;
    if ($(".message-list > .mcmodder-attitude-notice").length) return;
    $('<div class="mcmodder-attitude-notice text-muted"></div>')
      .text("完成云端认证后即可在消息中心查看自定义表态消息（个人中心 - 设置）。")
      .prependTo(".message-list");
  }

  private renderInboxItems(items: SupabaseAttitudeInboxItem[], total: number) {
    const $list = this.ensureMessageList();
    if (!$list.length) return;
    $list.children("li.mcmodder-attitude-message, li.mcmodder-attitude-more-hint").remove();
    if (items.length === 0) return;

    const $template = findAttitudeMessageTemplate();
    items.forEach((item) =>
      insertMessageItemByTime($list, buildAttitudeMessageItem($template, item)),
    );

    if (total > items.length) {
      $('<li class="mcmodder-attitude-more-hint text-muted"></li>')
        .text(`共 ${total} 条自定义表态，仅显示最近 ${items.length} 条`)
        .appendTo($list);
    }
    $(".message-list > .message-empty").hide();

    void this.attitude.hydrateStickers($list);
  }

  private ensureMessageList() {
    const $existing = $(".message-list > ul").first();
    return $existing.length ? $existing : $("<ul></ul>").appendTo(".message-list");
  }
}
