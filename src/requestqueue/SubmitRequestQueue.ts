import type { GmResponseEvent } from "$";
import type { Mcmodder } from "../Mcmodder";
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
export class SubmitRequestQueue extends WebRequestQueue<boolean> {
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

  override async runTasks(queue: WebRequest[]) {
    this.logger.log("向百科提交编辑");
    const result = await super.runTasks(queue, {});
    this.logger.log("向百科提交编辑 完成");
    return result;
  }

  protected override isSuccessfulRequest(resp: GmResponseEvent<"text", unknown>) {
    const result = super.isSuccessfulRequest(resp);
    if (!result.success) return result;
    const raw = resp.responseText;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      this.logger.fatal(String(error));
      console.error(error);
      return { success: false };
    }
    const state = Number(parsed.state);
    if (state === 109) {
      // 操作太快了, 先坐下来喝杯茶吧~
      this.logger.log("等待重试");
      return {
        success: false,
        retry: 5,
      };
    }
    return { success: true };
  }

  protected override onCallback(
    resp: GmResponseEvent<"text", unknown>,
    index: number,
    webRequestQueue: WebRequest[],
  ) {
    const raw = resp.responseText;
    const state = JSON.parse(raw).state; // `isSuccessfulRequest` 已保证这里不会抛错
    const rawBody = webRequestQueue[index].config.data?.toString();
    let id = "Unknown";
    if (rawBody) {
      try {
        const params = new URLSearchParams(rawBody);
        const item = params.get("data");
        if (item) {
          id = JSON.parse(item)["edit-id"];
        }
      } catch (error) {
        console.warn(error);
      }
    }
    if (state !== 0) {
      this.logger.error(
        `[${id}] 编辑提交失败，返回码: ${state} (${PublicLangData.warning.inform[state]})`,
      );
      return false;
    }
    this.logger.success(`[${id}] 编辑已提交`);
    return true;
  }
}
