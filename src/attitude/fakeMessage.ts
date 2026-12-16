/**
 * 「假条目补齐」用到的素材与工具。
 *
 * 黑名单用户的消息会被就地替换成"QQ酱 + 默认头像"的形态，这里提供替换所需的
 * 昵称、头像、时间、表态类型与短评文案。
 *
 * 全部在本地生成，不写云端、不发请求。
 */

import { GM_getValue, GM_setValue } from "$";
import { Utils } from "../Utils";
import { Values } from "../Values";

/** 假昵称前缀（站点注册默认昵称的形态） */
const NICKNAME_PREFIX = "QQ酱";

/** 短评素材缓存键 */
const COMMENT_SNIPPET_KEY = "mcmodderCommentSnippets_v5";
/** 素材缓存上限（条） */
const COMMENT_SNIPPET_LIMIT = 300;

/** 一条短评素材：正文 +（可选的）真实楼层号 */
export interface CommentSnippet {
  text: string;
  /** 消息里给出的楼层号，如「（11474楼）」→ 11474；没有则为 undefined */
  floor?: number;
}

/** 生成一个随机的 QQ 酱昵称 */
export function buildDefaultNickname(): string {
  const suffix = Math.floor(3 + Math.random() * 1499998);
  return `${NICKNAME_PREFIX}${suffix}`;
}

/**
 * 生成一条假消息的时间文本（与站点格式一致：`YYYY-MM-DD HH:mm:ss`）。
 *
 * 取最近 `maxMinutesAgo` 分钟内的随机时刻，避免总是同一个时间戳。
 */
export function buildFakeTimestamp(maxMinutesAgo = 180): string {
  const offsetMs = Math.floor(Math.random() * maxMinutesAgo * 60_000);
  const date = new Date(Date.now() - offsetMs);
  return Utils.getFormattedDateTime(date);
}

/**
 * 从消息中心收集短评素材。
 *
 * 消息中心里被引用 / 回复的短评基本都是「我的短评」，语感最贴近真实；
 * 条目本身还带真实楼层（`（11474楼）`），一并收下来，替换时沿用真实楼层
 * 而不是随手编一个。
 *
 * 两种正文容器都要扫：
 * - `.content-reply`：表态 / 短评引用类消息
 * - `.content-new`：留言类消息
 *
 * 结果写回缓存并跨会话保留，避免「这一页没有短评消息时池子为空」。
 */
export function collectCommentSnippets(blacklist: number[] = []): CommentSnippet[] {
  const cached = GM_getValue(COMMENT_SNIPPET_KEY);
  const map = new Map<string, CommentSnippet>();
  if (Array.isArray(cached)) {
    (cached as CommentSnippet[]).forEach((item) => {
      if (item?.text) map.set(item.text, item);
    });
  }

  $(".message-list > ul > li").each((_, li) => {
    const $li = $(li);
    // 已被替换过的条目内容已是假数据，没有采集价值
    if ($li.attr("data-mcmodder-swapped") !== undefined) return;
    // 黑名单用户的正文绝对不能进池子 —— 否则会被当作"我的短评"贴到别的消息上，
    // 等于把被屏蔽者的原文又显示了一遍。
    const senderHref = $li.find(".avatar a[href], .username b a[href]").first().attr("href") ?? "";
    const senderUid = Number(senderHref.match(/center\.mcmod\.cn\/(\d+)/)?.[1]);
    if (Number.isInteger(senderUid) && blacklist.includes(senderUid)) return;

    // **只采集 `.content-reply`**（引用型）。
    //
    // 消息中心里两种正文容器的语义不同：
    // - `.content-reply`：别人表态 / 回复时**引用的我的短评** → 正是需要的素材
    // - `.content-new`：**对方发来的留言正文** → 不是我的内容，采进来会当成
    //   我的短评贴到别处，等于把别人的话冒名发布
    const $anchor = $li.find(".content-reply > a").first();
    if ($anchor.length === 0) return;
    const text = $anchor.text().trim();
    if (text.length === 0) return;

    // 楼层来自同一容器里的 `<span title="11474楼">（11474楼）</span>`
    const $floor = $anchor.parent().children("span[title$='楼']").first();
    const floorText = $floor.attr("title") ?? $floor.text();
    const match = floorText?.match(/(\d+)\s*楼/);
    map.set(text, { text, floor: match ? Number(match[1]) : undefined });
  });

  const result = [...map.values()];
  if (result.length > 0) {
    GM_setValue(COMMENT_SNIPPET_KEY, result.slice(-COMMENT_SNIPPET_LIMIT));
  }
  return result;
}

/**
 * 替换时**不采用**的类型。
 *
 * 站点把它们归在 `positive` 里，但语义上不适合当作"正面"呈现：
 * - `flushed`（震惊）：本身是中性反应，放在替换后的条目上会显得突兀
 */
const EXCLUDED_FAKE_TYPES = new Set(["flushed"]);

const POSITIVE_ATTITUDE_TYPES = Values.nativeAttitudes
  .filter((attitude) => attitude.category === "positive" && !EXCLUDED_FAKE_TYPES.has(attitude.type))
  .map((attitude) => attitude.type);

/**
 * 为替换后的条目挑一个表态类型。
 *
 * 优先从 {@link POSITIVE_ATTITUDE_TYPES} 里选**未被用户隐藏**的。
 *
 * @param hidden 用户在配置里勾选要隐藏的类型。
 */
export function pickFakeAttitudeType(hidden: string[]) {
  const available = POSITIVE_ATTITUDE_TYPES.filter((type) => !hidden.includes(type));
  const pool = available.length > 0 ? available : POSITIVE_ATTITUDE_TYPES;
  return pool[Math.floor(Math.random() * pool.length)];
}
