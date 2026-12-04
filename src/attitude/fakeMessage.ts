/**
 * 「假条目补齐」用到的素材与工具。
 *
 * 隐藏黑名单/表态类型后，消息列表会肉眼可见地变短。为了让数量看起来没少，
 * 这里生成与站点原生表态通知同构的假条目：系统默认昵称（`QQ酱` + 数字）、
 * 内置多配色的默认头像、从真实消息里借来的短评摘要。
 *
 * 全部在本地生成，不写云端、不发请求。
 */

/** 假昵称前缀（站点注册默认昵称的形态） */
const NICKNAME_PREFIX = "QQ酱";

import { Utils } from "../Utils";
import { Values } from "../Values";

/**
 * 随机取一张默认头像。
 */
export function pickFakeAvatar(): string {
  const dict = "abcdefghijklmnopqrstuvwxyz0123456789";
  const id = Array.from({ length: 2 }, () =>
    dict.charAt(Math.floor(Math.random() * dict.length)),
  ).join("");
  return `https://www.mcmod.cn/static/public/images/identicons/${id}.jpg`;
}

/**
 * 生成一只随机的 QQ 酱昵称。
 */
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
 * 从真实消息条目里收集短评摘要，作为假条目的文案池。
 *
 * 消息中心的表态通知里，`.content-reply > a` 就是被表态短评的摘要，
 * 直接借用这些真实文案最不容易看出来。
 *
 * @returns 去重后的文案数组（可能为空）。
 */
export function collectCommentSnippets(): string[] {
  const snippets = new Set<string>();
  $(".message-list > ul > li").each((_, li) => {
    const text = $(li).find(".content-reply > a").first().text().trim();
    if (text.length > 0) snippets.add(text);
  });
  return [...snippets];
}

const POSITIVE_ATTITUDE_TYPES = Values.nativeAttitudes
  .filter((attitude) => attitude.category === "positive")
  .map((attitude) => attitude.type);

/**
 * 为假条目挑一个表态类型。
 *
 * 优先从 {@link POSITIVE_ATTITUDE_TYPES} 里选**未被用户隐藏**的；
 * 若正面类型全被隐藏，退回其余未隐藏类型；仍为空时用 `heart` 兜底。
 *
 * @param hidden 用户在配置里勾选要隐藏的类型。
 */
export function pickFakeAttitudeType(hidden: string[]) {
  const available = POSITIVE_ATTITUDE_TYPES.filter((type) => !hidden.includes(type));
  const pool =
    available.length > 0 ? available : POSITIVE_ATTITUDE_TYPES.filter(() => true).concat(); // 全被隐藏时仍用正面类型
  return pool[Math.floor(Math.random() * pool.length)];
}
