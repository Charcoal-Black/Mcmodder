import { GM_openInTab } from "$";
import type { Mcmodder } from "../Mcmodder";

export class MessageBell {
  private readonly parent: Mcmodder;
  private alertCount = 0;
  private siteCount = 0;
  private readonly titleNode = $("title");

  constructor(parent: Mcmodder) {
    this.parent = parent;
  }

  notifyUnreadMessage(count: number) {
    this.alertCount = count;
    const redNum = $(".mcmodder-rednum");
    if (count) {
      const text = count.toLocaleString();
      redNum.text(text).show();
    } else {
      redNum.hide();
    }
    this.updateTitleNode();
  }

  /**
   * 刷新页头铃铛未读数：站点消息数 + 未确认的自定义表态数（表态数走 `attitude-inbox` 的增量
   * `check`，只在进入页面时调用一次）。
   */
  async refreshBellNotify() {
    const count = await this.parent.attitudeSystem.getNewCount();
    if (count === undefined) return;
    this.notifyUnreadMessage(this.siteCount + count);
  }

  /** 只按缓存数据重画铃铛（站点刷新消息数时用，不发请求） */
  private applyBellNotify() {
    this.notifyUnreadMessage(this.siteCount + this.parent.attitudeSystem.getCachedNewCount());
  }

  updateTitleNode(count = this.alertCount) {
    if (count) {
      const text = count.toLocaleString();
      this.titleNode.html(`[${text} 条新消息!] ${this.parent.title} - MC 百科`);
    } else {
      this.titleNode.html(this.parent.title + " - MC 百科");
    }
  }

  private clearOnOpen() {
    GM_openInTab(`${this.parent.hostname}/message/`, { active: true });
    this.siteCount = 0;
    this.notifyUnreadMessage(0);
    // 表态消息同样清空未读并确认提醒；SDK 尚未就绪时等客户端创建后再执行
    this.parent.supabaseUtils.onClientReady(() => this.clearAttitudeUnread());
  }

  private clearAttitudeUnread() {
    void this.parent.attitudeSystem
      .markAllRead()
      .then(() => this.parent.attitudeSystem.acknowledgeNew())
      .then(() => this.refreshBellNotify());
  }

  initHeaderBell() {
    if (this.parent.currentUID) {
      $(
        '<button id="mcmodder-message-center" data-toggle="tooltip" data-original-title="消息中心"><i class="fa fa-bell-o"></i></button>',
      )
        .appendTo(".header-container .header-search")
        .click(() => this.clearOnOpen());
    }

    this.siteCount = Number($(".header-user-msg b").text());
    $(".header-user-msg").remove();
    $(`<div class="mcmodder-rednum">`).appendTo("#mcmodder-message-center");
    this.applyBellNotify();
    // 自定义表态提醒：进入页面时检查一次，结果与站点消息数叠加
    if (this.parent.currentUID) void this.refreshBellNotify();
  }

  startRealtimeNotify() {
    const autoNotifyDelay = this.parent.configRepository.getSettings("alwaysNotify");
    if (
      !window.location.href.includes("https://admin.mcmod.cn/") &&
      typeof fuc_topmenu_sync != "undefined" &&
      autoNotifyDelay &&
      autoNotifyDelay >= 0.1
    ) {
      setInterval(
        () => {
          this.parent.web
            .createRequest(
              {
                url: `${this.parent.hostname}/frame/CommonHeader/`,
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                  "X-Requested-With": "XMLHttpRequest",
                  Origin: this.parent.hostname,
                  Referer: window.location.href,
                  Priority: "u=0",
                  Pragma: "no-cache",
                  "Cache-Control": "no-cache",
                },
                data: "version=4.0",
              },
              "实时通讯",
            )
            .then((resp) => {
              try {
                const data = JSON.parse(resp.responseText);
                const siteCount =
                  data.state || !data.user.login || !data.user.msg_count ? 0 : data.user.msg_count;
                this.siteCount = siteCount;
                // 站点刷新消息数时叠加已缓存的新表态数，不额外请求云端
                this.applyBellNotify();
              } catch (e) {
                if (e instanceof SyntaxError) {
                  console.error("Failed to parse data: " + resp.responseText);
                }
              }
            });
        },
        Math.max(autoNotifyDelay * 1e3 * 60, 6e3),
      );
    }
  }
}
