export interface Attitude {
  /** 脚本内部使用的类型标识（与站点 `data-type` 一致） */
  type: string;
  /** 站点显示的中文名（`li` 的 `title`） */
  name: string;
  /** FontAwesome 图标类名（不含 `fa`/`fas` 前缀拼接，直接匹配 `class` 字符串里的片段） */
  iconClass: string;
  /**
   * 根据情绪表达和含义对表态的分类。
   * - `"positive"`: 正面表态，收到时会提醒
   * - `"neutral"`: 中性表态，收到时会提醒（其中部分表态在百科曾经的某次调整之前不会），
   *   但是其含义可能存在争议
   * - `"negative"`: 负面表态，收到时不会提醒
   */
  category: "positive" | "neutral" | "negative";
}

/** 一条短评的自定义表态聚合结果 */
export interface AttitudeRecord {
  /** `attitude_type` → 数量 */
  counts: AttitudeCounts;
  /** 我点过的 `attitude_type`；未认证时为空 */
  mine: string[];
}

/** 我收到的表态统计（页头提醒、消息中心徽标与合计行共用） */
export interface AttitudeStats {
  /** 未读条数 */
  unread: number;
  /** 我收到的表态总条数 */
  total: number;
}

/** 写一条表态所需的短评上下文 */
export interface AttitudeTarget {
  commentId: string;
  toUid: number;
  toUsername: string;
  commentText: string;
  sourceUrl: string;
  /** 短评节点：顶层 `.comment-row` 或楼中楼 `.comment-reply-row` */
  row: HTMLElement;
}

export type MapKeyHandler<V, K> = (data: V) => K | K[];
