import { createApp } from "vue";
import type { Mcmodder } from "../Mcmodder";
import { Utils } from "../Utils";
import { Values } from "../Values";
import FavUser from "../vue/components/FavUser.vue";

export class HeaderSetup {
  private readonly parent: Mcmodder;

  constructor(parent: Mcmodder) {
    this.parent = parent;
  }

  setupPersonalMenu() {
    const insertPos = $(".header-user .header-layer-block:first-child()");
    if (!insertPos.length) return;

    const myProfile = this.parent.configRepository.getAllProfile() as Partial<Profile>;
    const avatar = myProfile.avatar
      ? `<a href="${Utils.getCenterURL(this.parent.currentUID)}" target="_blank">
        <img alt="${myProfile.nickname}" src="${myProfile.avatar}">
      </a>`
      : $(".header-user-avatar").html();
    const nickname = myProfile.nickname || $(".header-user-name").text();
    const lv = myProfile.lv
      ? `<span class="mcmodder-profile-lv common-user-lv lv-${myProfile.lv}">Lv.${myProfile.lv}</span>`
      : "";
    const myAvatar = $(
      `<div class="mcmodder-profile">${avatar}<p>${nickname} ${lv}</p></div>`,
    ).insertBefore(insertPos);

    const favUserOuterContainer = $(`
      <div class="mcmodder-favuser-outercontainer" />
    `).insertAfter(myAvatar);
    const favUserApp = createApp(FavUser, {
      parent: this.parent,
    }).mount(favUserOuterContainer.get(0)) as InstanceType<typeof FavUser>;
    if (!favUserApp.isEmpty()) {
      $(".header-layer-block").addClass("with-favuser");
    }

    const iconMap: Record<string, string> = Values.iconMap;
    $(".header-user .header-layer-block li a").each((_, _c) => {
      const c = $(_c);
      const text = c.text();
      c.replaceWith(
        `<a${
          c.text() === "退出登录"
            ? ` id="common-logout-btn"`
            : ` href="${c.prop("href")}" target="_blank"`
        }><i class="${iconMap[text] ?? ""}"/><span>${text}</span><i class="fa fa-chevron-right" /></a>`,
      );
    });
  }

  setupNightSwitch() {
    if (this.parent.configRepository.getSettings("adaptableNightMode")) return;
    $(
      '<button id="mcmodder-night-switch" data-toggle="tooltip" data-original-title="夜间模式"><i class="fa fa-lightbulb-o"></i></button>',
    )
      .appendTo(".header-container .header-search, .top-right")
      .click(() => this.parent.appearance.switchNightMode());
  }

  setupProfileSwitch() {
    $(
      `<button id="mcmodder-profile-switch" data-toggle="tooltip" data-original-title="切换账号 (按住 Shift 快捷切换)">
      <i class="fa fa-low-vision"></i>
    </button>`,
    )
      .appendTo(".header-container .header-search")
      .click(async (e) => {
        if (Utils.isKeyMatch({ shiftKey: true }, e)) {
          // 按住 Shift 以快捷切换至上一个状态
          const currentUID = this.parent.currentUID;
          const lastUID = this.parent.configRepository.getSettings("lastUid") ?? 0;
          if (!(await this.parent.profile.switchProfile(lastUID))) return;
          Utils.commonMsg("已快捷切换至" + (lastUID ? ` UID:${lastUID} ` : "未登录状态") + " ~");
          this.parent.configRepository.setSettings("lastUid", currentUID);
          return;
        }
        this.parent.profile.fireProfileSelectFrame();
      });
  }

  setupPageWidthSwitch() {
    $(
      `<button id="mcmodder-pagewidth-switch" data-toggle="tooltip" data-original-title="宽窄屏切换">
      <i class="fa fa-${this.parent.appearance.preferredWiderScreen ? "compress" : "expand"}"></i>
    </button>`,
    )
      .appendTo(".header-container .header-search")
      .click(() => {
        this.parent.configRepository.setSettings(
          "preferredWiderScreen",
          !this.parent.appearance.preferredWiderScreen,
        );
      });
  }

  setupHeaderScroll() {
    if (!this.parent.isV4) return;
    window.addEventListener(
      "scroll",
      Utils.animationThrottle(() => {
        // 个人目录不会超出屏幕右边界
        const header = $(".header-user").get(0).getBoundingClientRect();
        const menuWidth = 400;
        if (
          header.x + header.width / 2 + menuWidth / 2 >=
          window.innerWidth - Values.headerContainerHeight
        ) {
          $(".header-panel").addClass("mcmodder-header-panel-fixed");
        } else {
          $(".header-panel").removeClass("mcmodder-header-panel-fixed");
        }
      }),
      { passive: true },
    );
    window.dispatchEvent(new Event("resize"));
  }

  copyright() {
    $(".copyleft")
      .last()
      .append(`<br>☆ MCMODDER v${Values.mcmodderVersion} ☆ ——MC百科编审辅助工具`);
    $(".sidebar-plan .space").last().append(`<br>mcmodder-v${Values.mcmodderVersion}`);
  }
}
