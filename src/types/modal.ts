/** 已预定义的跨标签页弹窗类型：`键 → 弹窗类`，新增弹窗时在此登记（参见 `src/modal/ModalType.ts`） */
export interface ModalTypeTypes {
  newVerification: import("../modal/types/NewVerificationModal").NewVerificationModal;
  birthdayBlessing: import("../modal/types/BirthdayBlessingModal").BirthdayBlessingModal;
}

/**
 * 跨标签页弹窗广播记录（判别联合）。
 *
 * GM Storage 只能传 JSON，弹窗的 `preConfirm`、`interceptEvents` 等回调无法序列化，
 * 故跨标签页传递的只是「**弹窗类型 + 该类型的业务字段**」，由接收标签页用
 * {@link ModalTypeTypes} 中登记的类重建出真正的弹窗，回调因此得以存活。
 *
 * - `id` —— 本条记录的随机标识，用于日志与去重；
 * - `tabID` —— 发送方标签页标识，「只弹一次」的认领环节需要区分写入者；
 * - `createdAt` —— 发送时间戳（毫秒），超过 `Values.MODAL_BROADCAST_EXPIRE` 即视为过期丢弃；
 * - `type` —— 判别字段，接收端据此收窄出对应的 `payload` 类型。
 */
export type ModalBroadcastRecord = {
  [K in keyof ModalTypeTypes]: {
    id: string;
    tabID: string;
    createdAt: number;
    type: K;
    payload: ModalOption<ModalTypeTypes[K]>;
  };
}[keyof ModalTypeTypes];

/** 某个弹窗类型的 payload 类型：取其 `option` 字段（各弹窗类自行声明，如 `NewVerificationModalOption`） */
export type ModalOption<T extends import("../modal/ModalType.ts").ModalType> = T["option"];

/**
 * 跨标签页请求提示记录。
 *
 * 每次 {@link import("../WebFetchUtils").WebFetchUtils.createRequest} 真正派发请求时写一条，用于让**所有可见的标签页**各自显示一条
 * iziToast 气泡（请求方法 + URL），便于调试与监控。
 *
 * - `id` —— 随机标识，接收端据此本地去重（同一 `id` 只弹一次）；
 * - `tabID` —— 发送方标签页标识，仅用于日志排查；
 * - `createdAt` —— 发送时间戳（毫秒），比 {@link Values.REQUEST_TOAST_EXPIRE} 更旧的记录直接丢弃；
 * - `method` —— 已大写的请求方法名，缺省为 `GET`；
 * - `url` —— 请求地址（原样透传，不做转义）。
 * - `message` —— 请求的附加信息，在启用“网络请求监控”时显示在 URL 旁。
 */
export interface RequestToastRecord {
  id: string;
  tabID: string;
  createdAt: number;
  method: string;
  url: string;
  message: string;
}
