export interface SupabaseErrorResponse {
  error?: string;
}

export interface SupabaseTrackSplashResponse {
  count: number;
  last_visited_user_id: number;
  last_visited_user_name: string;
  last_visited_at: string;
}

export interface SupabaseByteChartResponse {
  data: [string, number][];
}

export interface SupabaseAuthenticatorResponse {
  user_id: number;
  user_name: string;
  auth_key: string;
}

export interface SupabaseSyncSettingsResponse {
  last_modified: string;
  mcmodder_settings?: string;
  user_profile?: string;
  template_list?: string;
}

export interface SupabaseCustomSplash {
  id?: number;
  content: string;
  author_id?: number;
  author_name?: string;
}

export interface SupabaseUploadSplashResponse {
  message?: string;
  error?: string;
  data?: unknown;
}

export interface SupabaseGetCustomSplashesResponse {
  splashes?: SupabaseCustomSplash[];
  error?: string;
}

/** 单条表态的聚合计数：`attitude_type` → 数量 */
export type AttitudeCounts = Record<string, number>;

/**
 * RPC `mcmodder_attitude_counts` 的一行：某短评下某类型的聚合计数。
 *
 * 行序（`order by min(id)`）即「各类别首次表态的时间序」，客户端按行序构造展示顺序；服务端不返回
 * 聚合对象，避免 json 聚合打乱键序。
 */
export interface SupabaseAttitudeCountRow {
  comment_id: string;
  attitude_type: string;
  total: number;
  /** 我是否点过该类型（未认证时恒为 false） */
  mine: boolean;
}

/** RPC `mcmodder_attitude_user_counts` 的一行：某用户收到的某类型表态数量（行序同 `SupabaseAttitudeCountRow`） */
export interface SupabaseAttitudeUserCountRow {
  attitude_type: string;
  total: number;
}

/** RPC `mcmodder_attitude_reactors` 的一行：某短评下某类型的表态者 + 同条件下的总人数 */
export interface SupabaseAttitudeReactorRow {
  uid: number;
  username?: string;
  avatar?: string;
  created_at: string;
  /** 同条件下的总人数（服务端 `count(*) over ()`） */
  total: number;
}

/** RPC `mcmodder_attitude_sticker_quota` 的一行：今日贴纸额度（东八区自然日） */
export interface SupabaseAttitudeStickerQuotaRow {
  used_today: number;
  daily_limit: number;
  remaining: number;
}

/** RPC `mcmodder_attitude_inbox_list` 的一行：一条表态消息 + 符合条件的总条数 */
export interface SupabaseAttitudeInboxListRow extends SupabaseAttitudeInboxItem {
  /** 与 `unreadOnly` 对应的总条数（服务端 `count(*) over ()`） */
  total: number;
}

/** RPC `mcmodder_attitude_inbox_stats` 的一行：我收到的表态统计 */
export interface SupabaseAttitudeStatsRow {
  /** 未读条数 */
  unread: number;
  /** 总条数 */
  total: number;
}

/** RPC `mcmodder_attitude_inbox_check` 的一行：`since_id` 之后的新表态数量与我的最新记录 id */
export interface SupabaseAttitudeCheckRow {
  new_count: number;
  latest_id: number;
}

/** `attitude-put`（Edge，写操作）的响应：目标短评的最新聚合计数与我的表态类型 */
export interface SupabaseAttitudePutResponse {
  counts?: AttitudeCounts;
  mine?: string[];
  error?: string;
}

/** 一张自定义表态贴纸（图片本体在百科图床，云端只登记归属与创建时间） */
export interface SupabaseAttitudeSticker {
  id: number;
  uid: number;
  image_url: string;
  /** 原始文件名（展示用，服务端截断） */
  name?: string;
  created_at: string;
  /** 共享到贴纸广场的时间；null/undefined = 未共享 */
  shared_at?: string | null;
  /** 是否我上传的（“我的贴纸”集合行；广场行同义） */
  is_mine?: boolean;
  /** 是否我收藏的（“我的贴纸”集合行 / 广场行） */
  is_favorite?: boolean;
  /** 收藏人数（广场行；其他来源可能缺省） */
  favorite_count?: number;
}

/** 贴纸广场的排序方式：latest = 最新共享，favorites = 收藏人数最多 */
export type StickerPlazaSort = "latest" | "favorites";

/** RPC `mcmodder_attitude_sticker_plaza` 的一行：广场贴纸 + 收藏人数 + 分页总数 */
export interface SupabaseAttitudeStickerPlazaRow extends SupabaseAttitudeSticker {
  /** 该贴纸被多少用户收藏（服务端聚合 `sticker_likes`） */
  favorite_count: number;
  /** 与当前过滤条件对应的总条数（服务端 `count(*) over ()`） */
  total: number;
}

/** RPC `mcmodder_attitude_sticker_favorite` 的一行：操作后的收藏状态与收藏人数 */
export interface SupabaseAttitudeStickerFavoriteRow {
  id: number;
  is_favorite: boolean;
  favorite_count: number;
}

/** 贴纸上传额度（东八区自然日） */
export interface SupabaseAttitudeStickerQuota {
  limit?: number;
  used?: number;
  remaining?: number;
}

/** `attitude-sticker`（Edge）的 `put` 响应：登记的贴纸与最新额度 */
export interface SupabaseAttitudeStickerPutResponse {
  sticker?: SupabaseAttitudeSticker;
  quota?: SupabaseAttitudeStickerQuota;
  error?: string;
}

/** 表态消息中心的一条记录（RPC `mcmodder_attitude_inbox_list` 的行去掉 `total`） */
export interface SupabaseAttitudeInboxItem {
  id: number;
  comment_id: string;
  attitude_type: string;
  from_uid: number;
  from_username?: string;
  from_avatar?: string;
  comment_text?: string;
  source_url?: string;
  is_read: boolean;
  created_at: string;
}
