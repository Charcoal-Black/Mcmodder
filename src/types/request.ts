import type { GmXmlhttpRequestOption } from "$";

/** 队列里的一个 HTTP 请求：只带 `GM_xmlhttpRequest` 的配置，由 `WebRequestQueue` 负责派发 */
export interface WebRequest {
  config: GmXmlhttpRequestOption<"text", unknown>;
}

/** 单个任务的回收结果：静态队列按下标对齐写回，动态队列按成功顺序追加 */
export interface RequestResult<R> {
  /** 请求在 `queue` 中的下标（动态队列里只反映派发时的窗口下标，仅供参考） */
  index?: number;
  /** 请求是否成功拿到响应并解析出结果；失败项不会被回收进 `results` */
  success?: boolean;
  /** {@link WebRequestQueue.onCallback} 的返回值；解析不出有效内容时为 `null` */
  value: R | null;
}

/** 一次运行的执行现场：`WebRequestQueue` 会把它整体备份到 GM 存储，恢复时再拍平回来 */
export interface RequestQueueExecution<T, R, C> {
  /** 当前正在飞的请求索引集合 */
  runningIndex: Set<number>;
  /** 需要处理的所有请求 */
  queue: T[];
  /** 已经处理完成的请求结果 */
  results: RequestResult<R>[];
  /** 派发游标：已处理过的格数（含空槽）；动态队列每轮派发前归零 */
  progress: number;
  /** 子类上下文：启动前由子类提供（或 `runTasks` 传入），随备份一起持久化 */
  ctx: C;
}

/** 落盘形态的现场：`runningIndex` 是 `Set`，JSON 化时拍平成数组，恢复时再还原 */
export type RequestQueueBackup<T, R, C> = Omit<RequestQueueExecution<T, R, C>, "runningIndex"> & {
  runningIndex: number[];
};
