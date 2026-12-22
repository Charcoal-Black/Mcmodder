import type { Mcmodder } from "../../Mcmodder";
import { Utils } from "../../Utils";
import { ModalType } from "../ModalType";

/** 「生日祝福」弹窗的跨标签页 payload：账号信息、蛋糕蜡烛数与祝福文案 */
interface BirthdayBlessingModalOption {
  /** 过生日的账号 UID */
  uid: number;
  /** 账号昵称 */
  nickname: string;
  /**
   * 蛋糕上要点亮的蜡烛数量（1\~120）。
   *
   * ~你知道吗：截至这句话被敲下的这一刻，光棱已经 881 岁了~
   */
  candles: number;
  /** 随机挑选的祝福文案 */
  blessing: string;
}

/**
 * 生日祝福弹窗：在用户生日当天送上蛋糕与祝福。
 *
 * 由 `birthdayBlessing` 计划任务在零点触发，经 `ModalBroadcaster` 广播出去，
 * 最终由当前可见的标签页弹出 —— 生日当天零点用户大概率待在别的标签页里，
 * 直接在触发它的后台标签页弹窗就白弹了。
 */
export class BirthdayBlessingModal extends ModalType {
  override option: BirthdayBlessingModalOption;

  /**
   * ~老实插蜡烛，很枯燥吧~
   *
   * 蛋糕顶面是个压扁的菱形（`top` 半轴 25、`left` 半轴 55），用它的内切椭圆当烛台：
   * 两根半轴各除以 √2，蜡烛沿椭圆均匀排成一圈；只有一根时直接插在正中央。
   */
  private putCandles(count: number) {
    const pos: [top: number, left: number][] = [];
    if (count <= 0) return pos;

    const centerTop = 25;
    const centerLeft = 55;
    if (count === 1) {
      pos.push([centerTop, centerLeft]);
      return pos;
    }

    // 菱形 |top - 25| / 25 + |left - 55| / 55 <= 1 的内切椭圆
    const radiusTop = 25 / Math.SQRT2;
    const radiusLeft = 55 / Math.SQRT2;
    for (let i = 0; i < count; i++) {
      // 从正上方开始顺时针均匀排一圈
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
      pos.push([
        centerTop + Math.round(Math.sin(angle) * radiusTop),
        centerLeft + Math.round(Math.cos(angle) * radiusLeft),
      ]);
    }

    // 将靠下方的蜡烛往后排，保证图层不会乱掉
    return pos.sort((a, b) => a[0] - b[0]);
  }

  /**
   * @param parent 全局上下文。
   * @param option 账号信息、蜡烛数与祝福文案。
   */
  constructor(parent: Mcmodder, option: BirthdayBlessingModalOption) {
    super(parent);
    this.option = option;
  }

  show() {
    const { nickname, candles, blessing } = this.option;
    const candleHTML: string[] = [];
    this.putCandles(candles).forEach(([top, left]) => {
      candleHTML.push(`<i class="mcmodder-candle" style="top: ${top}px; left: ${left}px"></i>`);
    });
    swal.fire({
      html: `
        <span
          class="swal2-icon-text mcmodder-cake"
          title="蛋糕是个谎言 - 生日快乐限定"
        >${candleHTML.join("")}</span>
        <h2 class="swal2-title">生日快乐！</h2>
        今天是你的生日，<b>${Utils.escapeHTML(nickname)}</b>~<br>
        ${blessing}
      `,
      confirmButtonText: "好耶，收下啦",
    });
  }
}
