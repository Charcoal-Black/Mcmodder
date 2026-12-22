import type { GmResponseEvent } from "$";
import type { Mcmodder } from "../Mcmodder";
import { Utils } from "../Utils";
import { McmodderConsole } from "../widget/logger/Console";
import type { Logger } from "../widget/logger/Logger";
import { WebRequestQueue } from "./WebRequestQueue";

interface RankDataRequestQueueCtx {
  /** 待抓取的日期（秒级时间戳），与 `queue` 下标一一对应；已存过的日期留作空洞 */
  times: number[];
}

/** 字节贡献从 2017-06-02 开始记录 */
const RANK_DATA_START_TIME = 1496332800;
const DAY = 24 * 60 * 60;

/**
 * 抓取「贡献排行榜」的每日数据，供中心页的贡献曲线使用。
 *
 * 每一天都要单独请求一次 `rank.html?starttime=t&endtime=t`，一次补全历史可能要跑上千个请求，
 * 所以交给 {@link WebRequestQueue}：并发 / 限速 / 断点续传全部复用，`ctx.times` 让每个请求
 * 知道自己是哪一天（结果按 `queue` 下标对齐，中断重来也能接上）。
 *
 * 已经存过的日期在 `prepare` 里就留成空洞，不会重复请求。
 */
export class RankDataRequestQueue extends WebRequestQueue<void, RankDataRequestQueueCtx> {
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
    maxConcurrent = 6,
    minInterval = 750,
    logger: Logger = new McmodderConsole(),
  ) {
    super(parent, id, maxConcurrent, minInterval, logger);
  }

  /**
   * 抓取 `[startTime, endTime]` 之间（按天取整）的贡献数据并逐日写进 `rankData`。
   *
   * 备份的衔接交给 {@link WebRequestQueue.executeWithBackup}：有备份就从断点续跑，
   * 否则按日期范围打洞出请求表。
   *
   * @param startTime 起始日期（秒级时间戳），早于站点开始记录的部分会被夹到 2017-06-02
   * @param endTime 结束日期（秒级时间戳），晚于「昨天」的部分会被夹掉（当天数据还不完整）
   */
  async run(startTime: number, endTime: number) {
    await this.executeWithBackup(() => {
      const times: number[] = [];
      // 当天数据不完整，只抓到昨天为止
      const lastTime = Math.min(endTime, Date.now() / 1e3 - DAY);
      for (let t = Math.max(startTime, RANK_DATA_START_TIME); t <= lastTime; t += DAY) {
        times.push(t);
      }
      this.logger.log(`共 ${times.length.toLocaleString()} 天的贡献数据待抓取`);

      // 与 times 等长的请求表：已存过的日期留空，下标必须保持一一对应
      const requestList = new Array<WebRequest>(times.length);
      let skipped = 0;
      times.forEach((t, index) => {
        if (this.parent.configRepository.get("rankData", this.getStorageKey(t))) {
          skipped++;
          return;
        }
        requestList[index] = {
          config: {
            url: `${this.parent.hostname}/rank.html?starttime=${t}&endtime=${t}`,
            method: "GET",
            headers: { "Content-Type": "text/html; charset=UTF-8" },
          },
        };
      });
      if (skipped) this.logger.log(`${skipped.toLocaleString()} 天的数据已存在，跳过`);

      this.setQueue(requestList);
      // 日期挂在现场上：`onCallback` 只有下标，靠它反查是哪一天
      this.ctx = { times };
    });

    this.logger.success("贡献数据保存完成");
  }

  /**
   * 解析当天的排行榜，落盘成 `rankData` 里的一项。
   *
   * 返回 `void` 而不是解析结果：数据已经写进存储，没必要再把上千天的列表一起留在
   * `results` 里（它也会跟着备份一起落盘）。
   */
  protected override onCallback(resp: GmResponseEvent<"text", unknown>, index: number) {
    const t = this.execution!.ctx.times[index];
    const rawData: RankUserStorage[] = [];
    // 把 src 改写成 data-src，避免解析时把页面里的图片都拉一遍
    const doc = $("<html>").html(resp.responseText.replaceAll("src=", "data-src="));
    doc.find(".rank-list-block:nth-child(1) li").each((_, e) => {
      rawData.push({
        value: Number($(e).attr("data-content").split("字节")[0].replaceAll(",", "")),
        user: Number($("a", e).attr("href").split("center.mcmod.cn/")[1].split("/")[0]),
      });
    });
    const data = JSON.stringify(rawData);
    this.parent.configRepository.set("rankData", this.getStorageKey(t), data);
    Utils.commonMsg(
      `成功保存${Utils.getFormattedChineseDate((t - DAY) * 1e3)}的贡献数据~ (${Utils.getFormattedSize(data.length)})`,
    );
  }

  /** 某天数据在 `rankData` 里的键；沿用旧实现的一天误差（`t` 实际对应前一天） */
  private getStorageKey(t: number) {
    return (t - DAY).toString();
  }
}
