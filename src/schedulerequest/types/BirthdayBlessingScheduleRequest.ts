import { Utils } from "../../Utils";
import { ScheduleRequestType } from "../ScheduleRequestType";
import type { ScheduleRequestUtils } from "../ScheduleRequestUtils";

/**
 * 生日祝福：每天零点检查一次，若「今天」正好是当前登录账号的生日，
 * 就送上一个生日祝福弹窗（每年只弹一次）。
 *
 * 生日来自 `Profile.birthday`（访问个人主页、收藏等途径记录，固定按 UTC+8 解析），
 * 未登录或还没有生日记录时什么都不做；本任务不依赖任何配置项。
 *
 * 弹窗经 `ModalBroadcaster` 广播，由当前可见的标签页弹出：生日当天零点用户
 * 大概率待在别的标签页里，直接在触发它的后台标签页弹窗就白弹了。
 */
export class BirthdayBlessingScheduleRequest extends ScheduleRequestType {
  override readonly priority = 10;

  /** 祝福文案池 */
  private static readonly blessings = [
    "愿你的模组永不崩溃，愿你的人生永无空指针~",
    "新的一岁，编辑愉快，“有爱”满满！",
    "今天所有的苦力怕都绕着你走~",
    "愿你今天的每次提交都一次过审！",
    "生日快乐！记得给自己贴一条“勤勉”标签~",
    "又长大了一岁，“百科最靓的仔”！",
  ] as const;

  /**
   * 检查生日。
   *
   * 排期用 `Utils.getStartTime(new Date())`（默认 `num = 1`，即**次日零点**），
   * 从而每天检查一次；生日当天任意时刻打开页面时，过期的待办都会立即补跑。
   */
  run(list: ScheduleRequestUtils) {
    list.create(Utils.getStartTime(new Date()), "birthdayBlessing", this.parent.currentUID);
    this.checkBirthday();
  }

  /**
   * 若今天是当前登录账号的生日则送上祝福。
   *
   * 用「今天是生日 + 记录过的祝福日期」双重判定，保证每年只弹一次
   * （多个标签页同时到点、当天反复刷新都不会重复弹）。
   */
  private checkBirthday() {
    const uid = this.parent.currentUID;
    if (!uid) return;
    const profile = this.configs.getAllProfile(uid);
    const birthday = profile.birthday;
    if (birthday === undefined || birthday === null) return;
    const now = Date.now();
    if (Utils.getDaysUntilBirthday(birthday, now) !== 0) return;
    // 记录哪一天的生日已经祝福过
    const today = Utils.getStartTime(new Date(now), 0);
    if (profile.birthdayBlessed === today) return;
    this.configs.setProfile("birthdayBlessed", today, uid);

    const utc8Offset = 8 * 60 * 60 * 1000;
    const years =
      new Date(now + utc8Offset).getUTCFullYear() -
      new Date(birthday + utc8Offset).getUTCFullYear();
    const blessings = BirthdayBlessingScheduleRequest.blessings;
    this.parent.modalBroadcaster.send("birthdayBlessing", {
      uid,
      nickname: profile.nickname || `UID:${uid}`,
      // 蛋糕上最多摆 9 根蜡烛，只是蛋糕的极限，不是花海的极限
      candles: Utils.clamp(years, 1, 120),
      blessing: blessings[Math.floor(Math.random() * blessings.length)],
    });
  }
}
