import { GM_getValue, GM_setValue } from "$";
import type { ConfigRepository } from "../config/ConfigRepository";
import type { Mcmodder } from "../Mcmodder";
import { Utils } from "../Utils";
import { Splash3D } from "../widget/Splash3D";

interface SplashWindow extends Window {
  __mcmodder_splash_tracked__?: boolean;
  __mcmodder_custom_splash__?: string;
  __mcmodder_orig_splash__?: string;
}

type LegacySwalOption = SweetAlertOption & { buttons?: boolean; timer?: number };

const globalWithUnsafeWindow = globalThis as typeof globalThis & {
  unsafeWindow?: SplashWindow;
};

function showLegacySwal(option: LegacySwalOption) {
  (swal as unknown as (option: LegacySwalOption) => void)(option);
}

export class SplashController {
  private readonly parent: Mcmodder;
  private readonly configs: ConfigRepository;
  private splash3D?: Splash3D;

  constructor(parent: Mcmodder) {
    this.parent = parent;
    this.configs = parent.configRepository;
  }

  init() {
    if (GM_getValue("mcmodderSplashList")) {
      this.updateSplashListData();
    }

    if (
      this.parent.configRepository.getSettings("enableSplashTracker") &&
      (this.parent.href === `${this.parent.hostname}/` ||
        this.parent.href === `${this.parent.hostname}/v4/` ||
        this.parent.href === "https://play.mcmod.cn/")
    ) {
      this.trackSplash();
      setTimeout(() => this.trackSplash(), 3e2);
    }

    if (
      this.configs.getSettings("useSupabase_v2") &&
      this.configs.getSettings("fetchCustomSplashes")
    ) {
      this.parent.supabaseUtils.onClientReady(() => {
        if (!this.configs.getSettings("fetchCustomSplashes")) return;
        this.parent.supabaseUtils
          .fetchCustomSplashes()
          .then((list) => {
            if (list && Array.isArray(list)) {
              GM_setValue("mcmodderCustomSplashes", JSON.stringify(list));
            }
          })
          .catch(() => {});
      });
    }

    if (
      this.configs.getSettings("splashStyle") === 1 &&
      (this.parent.href === `${this.parent.hostname}/` ||
        this.parent.href === `${this.parent.hostname}/v4/`)
    ) {
      this.splash3D = new Splash3D(this.parent);
      this.splash3D.init();
    }
  }

  updateSplashListData() {
    const splashes_old: string[] = GM_getValue("mcmodderSplashList").split("\n");
    const splashes: string[] = [],
      count: [string, number][] = [];
    let flag: boolean;
    splashes_old.pop();
    for (let i = 1; i < splashes_old.length; i++) {
      flag = true;
      count.forEach((e, f) => {
        if (e[0] === splashes_old[i]) {
          flag = false;
          count[f][1]++;
        }
      });
      if (flag) count.push([splashes_old[i], 1]);
    }
    count.forEach((e) => splashes.push(`0,${e[0]},${e[1]}`));
    GM_setValue("mcmodderSplashList_v2", splashes.join("\n"));
    GM_setValue("mcmodderSplashList", "");
  }

  trackSplash() {
    const win = (globalWithUnsafeWindow.unsafeWindow ?? window) as SplashWindow;
    if (win.__mcmodder_splash_tracked__) return;
    if (win.__mcmodder_custom_splash__) {
      win.__mcmodder_splash_tracked__ = true;
      return;
    }

    let splashText = win.__mcmodder_orig_splash__ || "";
    if (!splashText) {
      if (this.parent.href === `${this.parent.hostname}/`)
        splashText = $(".ooops .text").first().text();
      else if (this.parent.href === `${this.parent.hostname}/v4/`)
        splashText = $(".splash span").first().text();
    }
    if (!splashText) return;

    win.__mcmodder_splash_tracked__ = true;
    splashText = splashText.replace(this.parent.currentUsername || "百科酱", "%s");
    const splashes: string[] = GM_getValue("mcmodderSplashList_v2")?.split("\n") || [];
    let flag = 0,
      index = -1;
    splashes.forEach((e, i) => {
      const d = e.split(",");
      if (d[1] === splashText) {
        flag = Number(d[2]) + 1;
        d[2] = flag.toString();
        index = i;
      }
    });
    if (!flag) splashes.push(`${Date.now()},${splashText},1`);
    else splashes[index] = splashes[index].slice(0, splashes[index].lastIndexOf(",") + 1) + flag;
    GM_setValue("mcmodderSplashList_v2", splashes.join("\n"));
    if (flag)
      Utils.commonMsg(`该标语在本地累计已出现 ${flag.toLocaleString()} 次~ 内容为: ${splashText}`);
    else Utils.commonMsg(`成功记录新的闪烁标语~ 内容为: ${splashText}`);

    if (this.configs.getSettings("supabaseSplash") && this.parent.currentUID) {
      this.parent.supabaseUtils.onClientReady(() => void this.uploadSplashTracking(splashText));
    }
  }

  private async uploadSplashTracking(splashText: string) {
    if (!this.configs.getSettings("supabaseSplash") || !this.parent.currentUID) return;
    const resp = await this.parent.supabaseUtils.invoke<SupabaseTrackSplashResponse>(
      "track_splash_v2",
      {
        body: {
          auth_key: this.configs.getProfile("auth_key"),
          splash_text: splashText,
        },
      },
      (errorMsg) => {
        if (this.parent.isV4) Utils.commonMsg(errorMsg, false);
        else
          showLegacySwal({
            type: "error",
            title: "遇到问题",
            text: errorMsg,
            buttons: false,
            timer: 3e3,
          });
      },
    );
    if (!resp) return;
    let msg: string;
    if (resp.count == 1) {
      msg = "此标语是首次收录！";
    } else {
      msg = `此标语已是第 ${resp.count.toLocaleString()} 次收录`;
      if (resp.last_visited_user_id) {
        const last = Date.parse(resp.last_visited_at);
        const time = Date.now() - last;
        const formattedTime = Utils.getFormattedTime(time);
        const username = resp.last_visited_user_name;
        const userID = resp.last_visited_user_id;
        const user = userID
          ? userID > 0
            ? `用户 ${username} (UID:${resp.last_visited_user_id}) `
            : "匿名用户"
          : "未登录用户";
        msg += `，上一次由${user}于 ${formattedTime} 前记录`;
      }
      msg += "~";
    }
    if (this.parent.isV4) Utils.commonMsg(msg);
    else
      showLegacySwal({
        type: "success",
        title: "标语已上传",
        text: msg,
        buttons: false,
        timer: 3e3,
      });
  }
}
