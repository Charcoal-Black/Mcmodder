import { Mcmodder } from "../Mcmodder";
import { McmodderConsole } from "../widget/logger/Console";
import type { Logger } from "../widget/logger/Logger";
import { WebRequestQueue } from "./WebRequestQueue";

/**
 * 提交类请求队列：只负责把请求发出去，不解析响应（批量提交编辑等场景）。
 *
 * 结果类型 `R` 取 `Record<string, never>`，`onCallback` 返回空对象占位——基类只回收
 * 「`success` 且 `value` 非空」的结果，返回 `null` 会让请求白跑一趟（备份计数也会停住）。
 * 默认串行（并发 1）、间隔 2s，避免连续提交触发站点限流。
 */
export class SubmitRequestQueue extends WebRequestQueue<Record<string, never>, void> {
  /**
   * @param parent 组合根
   * @param id 队列标识，决定备份的存储键
   * @param maxConcurrent 最大并发数
   * @param minInterval 单个请求派发前的最小等待（ms）
   * @param logger 进度输出目标
   */
  constructor(
    parent: Mcmodder,
    id: string,
    maxConcurrent = 1,
    minInterval = 2000,
    logger: Logger = new McmodderConsole(),
  ) {
    super(parent, id, maxConcurrent, minInterval, logger);
  }

  protected override onCallback(
    /* _resp: GmResponseEvent<"text", unknown>, _index: number, _queue: WebRequest[] */
  ) {
    return {};
  }
}
