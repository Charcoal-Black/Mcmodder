import { GM_cookie, GM_getValue, GM_setValue } from "$";
import { createApp } from "vue";
import { AdvancementID } from "../advancement/AdvancementUtils";
import type { ConfigRepository } from "../config/ConfigRepository";
import type { Mcmodder } from "../Mcmodder";
import { Utils } from "../Utils";
import ProfileSelector from "../vue/components/ProfileSelector.vue";

export class ProfileController {
  private static readonly PROFILE_FETCH_COOLDOWN_MS = 10 * 60 * 1000;
  private static readonly PROFILE_FETCH_COOLDOWN_KEY = "mcmodderProfileFetchCooldown";

  private readonly parent: Mcmodder;
  private readonly configs: ConfigRepository;
  private profileSelectorContainer = $("<div>");
  private profileSelector?: InstanceType<typeof ProfileSelector>;

  constructor(parent: Mcmodder) {
    this.parent = parent;
    this.configs = parent.configRepository;
  }

  /**
   * 切换当前账号，即改写标识登录状态的 `_uuid` cookie
   *
   * `_uuid` 为 HttpOnly cookie，只能通过油猴的 `GM_cookie` 接口改写
   *
   * @returns 是否切换成功，失败时已向用户提示
   */
  async switchProfile(uid: number): Promise<boolean> {
    const profile = uid ? this.configs.getAllProfile(uid) : undefined;
    const expirationDate = profile?.expirationDate;
    if (expirationDate !== undefined && expirationDate >= 0 && Date.now() >= expirationDate) {
      window.open(`${this.parent.hostname}/login/`);
      return false;
    }
    const success = profile
      ? await Utils.setUuidCookie(profile.uuid, profile.expirationDate)
      : await Utils.deleteUuidCookie();
    if (!success) {
      Utils.commonMsg(
        "切换账号失败：无法改写 `_uuid` cookie。该 cookie 为 HttpOnly cookie，" +
          "需要油猴测试版 (Tampermonkey beta) 并在设置中允许脚本访问 HttpOnly cookie ~",
        false,
      );
      return false;
    }
    this.parent.currentUsername = profile ? profile.nickname : "";
    this.parent.currentUID = uid;
    return true;
  }

  private readProfileFetchCooldowns(): Record<string, number> {
    try {
      const raw = GM_getValue(ProfileController.PROFILE_FETCH_COOLDOWN_KEY);
      if (typeof raw === "string" && raw) return JSON.parse(raw) as Record<string, number>;
    } catch {
      // 损坏的冷却记录按空表处理
    }
    return {};
  }

  /**
   * 记录当前登录账号的档案（含生日），未登录时跳过。
   *
   * 以前只有访问自己的个人主页时才会记录；现在任意页面启动都会检查一次，
   * 切到新账号后不必先回个人主页，账号切换与页头面板也能立刻拿到数据。
   * 已有记录时不再重复请求，仍由个人主页负责刷新（那里信息最全）。
   *
   * 生日字段为 `undefined`（旧版本记录 / 上次抓取失败）时也会补抓一次：
   * 老用户升级后档案里本来就有其它信息，只靠「档案是否已存在」判断会永远补不上生日。
   *
   * @param force 为 `true` 时即使已有记录也重新记录（自己的个人主页用它刷新）。
   */
  async recordCurrentProfile(force = false) {
    const uid = this.parent.currentUID;
    // 未登录（页头取不到自己的 UID）时无事可记
    if (!uid) return;

    // 先把自己的账号登记进 `myProfiles`：收藏 / 串门排序要排除自己，账号切换也依赖它
    const myProfiles = this.configs.getSettingsAsNumberList("myProfiles") ?? [];
    if (!myProfiles.includes(uid)) {
      myProfiles.push(uid);
      this.configs.setSettings("myProfiles", myProfiles.join(","));
    }

    // 生日已获取（数字或 `null`）才算记录完整
    const existingProfile = this.configs.getAllProfile(uid);
    if (!force && existingProfile.birthday !== undefined) return;

    if (!force) {
      const now = Date.now();
      const cooldowns = this.readProfileFetchCooldowns();
      if ((cooldowns[uid] ?? 0) > now) return;
      // 发起请求前先写入冷却时间戳，避免并发打开多标签页时重复触发三项请求
      cooldowns[uid] = now + ProfileController.PROFILE_FETCH_COOLDOWN_MS;
      GM_setValue(ProfileController.PROFILE_FETCH_COOLDOWN_KEY, JSON.stringify(cooldowns));
    }

    try {
      // 已有本地档案、仅缺生日时只补抓社群生日，不再重复请求个人主页摘要与详情
      if (!force && existingProfile.nickname && existingProfile.birthday === undefined) {
        const birthday = await this.parent.web.fetchBirthday(uid);
        if (birthday === undefined) return;
        this.configs.setProfile("birthday", birthday, uid);
        if (birthday !== null && Utils.getDaysUntilBirthday(birthday) === 0) {
          this.parent.scheduleRequestUtils.run("birthdayBlessing");
        }
        return;
      }

      // 生日只在社群个人中心页可见，所以这里会在还没有成功获取过社群生日设置状态的情况下
      // 额外发一次社群请求
      const profile = await this.parent.web.getProfile(uid, existingProfile.birthday === undefined);
      if (!profile) return;
      await this.fillLoginCookie(profile);
      if (
        this.configs.getSettings("customAdvancements") &&
        profile.editByte >= 1e3 &&
        profile.editAvg >= 120
      ) {
        this.parent.advutils.addProgress(AdvancementID.MASTER_EDITOR);
      }
      this.configs.setAllProfile(profile, uid);
      // 旧版本升级用户此前没有生日记录，补抓完成前当天的计划任务可能已经跑过并排到次日；
      // 若今天正好是账号的生日，补抓完成后立即补跑一次，避免错过当天的祝福
      if (profile.birthday != null && Utils.getDaysUntilBirthday(profile.birthday) === 0) {
        this.parent.scheduleRequestUtils.run("birthdayBlessing");
      }
    } catch (error) {
      console.error("记录当前账号档案失败...", error);
    }
  }

  /** 读取 `_uuid` 登录 cookie，把标识与到期时间补进账号档案 */
  private fillLoginCookie(profile: Profile) {
    return new Promise<void>((resolve) => {
      // 油猴需在设置里允许访问 HttpOnly cookie；拿不到就只记录档案本身
      if (typeof GM_cookie === "undefined") {
        resolve();
        return;
      }
      GM_cookie.list({ name: "_uuid" }, (cookies, error) => {
        if (!error && cookies?.length) {
          profile.uuid = cookies[0].value;
          profile.expirationDate = cookies[0].expirationDate ? cookies[0].expirationDate * 1e3 : -1;
        }
        resolve();
      });
    });
  }

  fireProfileSelectFrame() {
    swal.fire({
      title: "切换当前账号",
      html: `<div class="profile-option-container"></div>`,
      showConfirmButton: false,
    });
    if (!this.profileSelector) {
      this.profileSelector = createApp(ProfileSelector, {
        parent: this.parent,
      }).mount(this.profileSelectorContainer.get(0)) as InstanceType<typeof ProfileSelector>;
    }
    this.profileSelectorContainer.appendTo(".profile-option-container");
  }
}
