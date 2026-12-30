import { watch } from "vue";
import { Utils } from "../../Utils";
import { Values } from "../../Values";
import { CommentInit } from "../CommentInit";
import { CenterBaseInit } from "./CenterBaseInit";

export class CenterHomeInit extends CenterBaseInit {
  static readonly maxRecentlyVisitedLength = 100;
  private chartMode: 1 | 2 = 1;

  private optionData: any;
  private tempData: any;
  private chartOriginalData: any;

  private getByteChartOption() {
    return {
      calendar: [
        {
          range: parseInt($("#center-editchart-select .filter-option-inner-inner").text()),
        },
      ],
      series: [
        {
          data: this.optionData,
        },
      ],
      visualMap: [
        {
          inRange: {
            color: ["#66CAC6", "#0078F0", "#3411B9", "#B711A9", "#680B2D", "#000000"],
          },
          range: [0, this.configs.getSettings("maxByteColorValue")],
          max: this.configs.getSettings("maxByteColorValue"),
        },
      ],
      tooltip: [
        {
          formatter: (e: any) => {
            const t = e.data[0];
            let i = "";
            return (
              this.tempData[t] &&
                (i = ` <b>${this.tempData[t].toLocaleString()}字节</b> (约${parseFloat(
                  (this.tempData[t] / 3).toFixed(1),
                ).toLocaleString()}汉字)`),
              "<p>" + e.marker + t.substring(5) + i + "</p>"
            );
          },
        },
      ],
    };
  }

  private toggleUserBlacklist(uid: number) {
    const userBlacklist = this.configs.getSettingsAsNumberList("userBlacklist") ?? [];
    if (userBlacklist.includes(uid)) {
      this.configs.setSettings("userBlacklist", userBlacklist.filter((e) => e != uid).join(","));
      Utils.commonMsg(`已将 UID:${uid} 从用户黑名单中移除~`);
    } else {
      userBlacklist.push(uid);
      this.configs.setSettings("userBlacklist", userBlacklist.join(","));
      if (this.configs.getSettingsAsNumberList("userFavList")?.includes(uid)) {
        Utils.commonMsg(`您已成为 UID:${uid} 的黑粉！`);
      } else {
        Utils.commonMsg(`已将 UID:${uid} 加入用户黑名单~`);
      }
    }
  }

  private toggleUserFavlist(uid: number) {
    if (!this.center.pageProfile) {
      throw new Error("当前页面的用户档案数据尚未初始化...");
    }
    const userFavList = this.configs.getSettingsAsNumberList("userFavList") ?? [];
    if (userFavList.includes(uid)) {
      this.configs.setSettings("userFavList", userFavList.filter((e) => e != uid).join(","));
      if (!this.configs.getSettings("rememberVisited")) {
        this.configs.deleteAllProfile(this.center.getPageUID());
      }
      Utils.commonMsg(`已将 UID:${uid} 移出我的收藏列表~`);
    } else {
      userFavList.push(uid);
      this.configs.setSettings("userFavList", userFavList.join(","));
      // 顺带记录对方的生日，失败不影响收藏本身
      void this.web.recordProfile(uid, { profile: this.center.pageProfile, withBirthday: true });
      if (this.configs.getSettingsAsNumberList("userBlacklist")?.includes(uid)) {
        Utils.commonMsg(`您已成为 UID:${uid} 的黑粉！`);
      } else {
        Utils.commonMsg(`已将 UID:${uid} 加入我的收藏列表~`);
      }
    }
  }

  private async initPageProfileData() {
    const uid = this.center.getPageUID();
    // 个人主页直接解析当前文档，不额外请求；结果同时进入会话缓存，供其他调用方复用
    this.center.pageProfile =
      (await this.web.getProfile(uid)) ??
      Utils.parseCenterProfileDocument($(document), $(document), uid);
  }

  private calculateAge() {
    const profile = this.center.pageProfile;
    if (!profile) {
      throw new Error("当前页面的用户档案数据尚未初始化...");
    }
    return Math.floor((Date.now() - profile.regTime) / (24 * 60 * 60 * 1000));
  }

  async run() {
    // 个人数据拓展
    await this.initPageProfileData();
    const age = this.calculateAge();
    const centerTotal = $(".center-total > ul");
    const averageByte = centerTotal
      .contents()
      .filter((_, content) => content.nodeType === Node.COMMENT_NODE)
      .get(0);
    if (this.configs.getSettings("centerMainExpand")) {
      centerTotal.addClass("mcmodder-center-main-expand");
      $("<li>")
        .addClass("edit-avg")
        .html($(averageByte.textContent.replace(" 次", " 字节")).html())
        .insertBefore(centerTotal.find("li:nth-child(4)"));
      $(
        `<li><span class="title">科龄</span><span class="text">${age.toLocaleString()} 天</span></li>`,
      ).appendTo(centerTotal);
    }
    averageByte.remove();
    $("#mcmodder-editnum").val(this.center.pageProfile!.editNum);
    $("#mcmodder-editbyte").val(this.center.pageProfile!.editByte);
    $("#mcmodder-editnum, #mcmodder-editbyte").removeAttr("disabled").removeAttr("placeholder");

    const adminList = $(".admin-list");
    const adminBlock = adminList.parent();
    const adminContainer = $(`<div class="mcmodder-admin-container" />`).appendTo(adminBlock);
    adminList.appendTo(adminContainer);

    adminList.each((_, c) => {
      const title = $(c).find(".title");
      const text = title.text();
      if (text.startsWith("开发者")) title.addClass("mcmodder-admin-developer");
      else if (text.startsWith("编辑员")) title.addClass("mcmodder-admin-editor");
      else if (text.startsWith("管理员")) title.addClass("mcmodder-admin-admin");
    });

    // 模组区域压缩
    if (this.configs.getSettings("centerMainExpand"))
      $(".admin-list ul").each((_, e) => {
        if (e.clientHeight > 4e2 && e.parentElement) {
          $(e).attr("style", "max-height: 400px; overflow: hidden;");
          $(
            '<a class="mcmodder-slim-dark" style="width: 100%; display: inline-block; text-align: center;">轻触展开</a>',
          )
            .appendTo(e.parentElement)
            .click((f) => {
              const target = f.currentTarget;
              const adminList = $(target).parent().find("ul").get(0) as HTMLElement;
              target.innerHTML = adminList.style.maxHeight === "400px" ? "轻触收起" : "轻触展开";
              adminList.style.maxHeight = adminList.style.maxHeight === "unset" ? "400px" : "unset";
              if (adminList.style.maxHeight === "400px")
                target.scrollIntoView({ behavior: "smooth", block: "center" });
            });
        }
      });

    if (this.center.isMyPage()) {
      // 自己的账号：登记 myProfiles 并刷新档案（含登录信息与生日）
      this.parent.profile.recordCurrentProfile(true);
    } else if (this.configs.doesProfileDataExist(this.center.getPageUID())) {
      const newProfile = this.center.pageProfile;
      if (newProfile) {
        if (this.center.isFavPage()) {
          const oldProfile = this.configs.getAllProfile(this.center.getPageUID());
          if (oldProfile.lastUpdated) {
            const updateDiff = Date.now() - oldProfile.lastUpdated;
            const byteDiff = newProfile.editByte - oldProfile.editByte;
            const numDiff = newProfile.editNum - oldProfile.editNum;
            const avgDiff = newProfile.editAvg - oldProfile.editAvg;
            (
              [
                [byteDiff, "byte"],
                [numDiff, "num"],
                [avgDiff, "avg"],
              ] as [number, string][]
            ).forEach((value) => {
              if (value[0]) {
                centerTotal.find(`.edit-${value[1]} .text`).append(`
                <span class="changed badge-row" data-toggle="tooltip" data-original-title="与 ${Utils.getFormattedTime(
                  updateDiff,
                )} 前所记录的用户数据相比的变化量">
                  <span class="text-${value[0] > 0 ? "success" : "danger"}">${
                    value[0] > 0 ? "+" : ""
                  }${value[0].toLocaleString()}</span>
                </span>`);
              }
            });
          }
        }
        this.configs.setAllProfile(newProfile, this.center.getPageUID());
      }
    }

    // 字数统计表
    // 使用前需要在贡献榜页面保存数据
    if (this.configs.getSettings("byteChart") && !this.configs.getSettings("supabaseByteChart")) {
      const rawData = this.configs.getAll("rankData") ?? {};
      this.optionData = [
        [0, "center"],
        [1, "mcmod"],
        [2, "cn"],
      ];
      this.tempData = {};
      Object.keys(rawData).forEach((t) => {
        const d = new Date(Number(t) * 1e3);
        const f = `${d.getFullYear()}-${(1 + d.getMonth())
          .toString()
          .padStart(2, "0")}-${d.getDate().toString().padStart(2, "0")}`;
        const r = JSON.parse(rawData[t]);
        r.forEach((i: any) => {
          if (i.user == this.center.getPageUID()) {
            this.optionData.push([f, parseInt(i.value)]);
            this.tempData[f] = parseInt(i.value);
          }
        });
      });
    }

    // 切换年份时切换回次数统计模式
    $(document.body).on("change", "#center-editchart-select select", () => {
      if (this.chartMode === 2) {
        $(".mcmodder-byte-chart").click();
      }
    });

    // 夜间模式支持
    if (this.configs.getSettings("nightMode"))
      $(".post-block img").bind("load", (e) => {
        const img = e.currentTarget as HTMLImageElement;
        if (img.src === Values.assets.mcmod.imagesNone && this.parent.isNightMode) {
          img.src = Values.assets.nightMode.imagesNone;
        } else if (img.src === Values.assets.nightMode.imagesNone && !this.parent.isNightMode) {
          img.src = Values.assets.mcmod.imagesNone;
        }
      });

    // 图表
    const editChartContainer = document.getElementById("center-editchart-obj");
    if (editChartContainer) {
      const editChartObserver = new MutationObserver((mutationList) => {
        mutationList.forEach((mutation) => {
          const addedNode = mutation.addedNodes[0];
          if ((addedNode.firstChild as HTMLElement)?.tagName === "CANVAS") {
            const id = editChartContainer.getAttribute("_echarts_instance_");
            const editChart = echarts.getInstanceById(id);
            this.parent.echartsUtils.centerEditChart = editChart;
            this.parent.echartsUtils.setChartFont(editChart);
            this.editChartInit();
          }
        });
      });
      editChartObserver.observe(editChartContainer, { childList: true });
    }

    // 更新物品提示
    this.parent.page.updateItemTooltip();

    // 留言板区域
    setTimeout(() => new CommentInit(this.parent).run(), 1e3);

    // 用户收藏&屏蔽
    if (!this.center.isMyPage()) {
      $("div.bbs-link").append(`
        <p align="right"><a id="mcmodder-user-favlist" class="mcmodder-slim-light" /></p>
        <p align="right"><a id="mcmodder-user-blacklist" class="mcmodder-slim-danger" /></p>
      `);
      $("#mcmodder-user-favlist").click(() => this.toggleUserFavlist(this.center.getPageUID()));
      $("#mcmodder-user-blacklist").click(() => this.toggleUserBlacklist(this.center.getPageUID()));

      if (this.configs.getSettings("rememberVisited") && age >= 7) {
        let recentlyVisited =
          this.configs.getSettings("recentlyVisited")?.split(",").map(Number) || [];
        if (recentlyVisited.length >= CenterHomeInit.maxRecentlyVisitedLength) {
          recentlyVisited = recentlyVisited.slice(-CenterHomeInit.maxRecentlyVisitedLength + 1);
        }
        recentlyVisited.push(this.center.getPageUID());
        this.configs.setSettings("recentlyVisited", recentlyVisited.join(","));
        this.configs.setAllProfile(this.center.pageProfile!, this.center.getPageUID());
      }
    }

    // 响应式更新按钮文案
    (
      [
        ["userFavList", "favlist", "收藏"],
        ["userBlacklist", "blacklist", "屏蔽"],
      ] as const
    ).forEach((params) => {
      watch(
        () => this.configs.getSettingsRefAsNumberList(params[0]).value,
        (userList) => {
          const btn = $(`#mcmodder-user-${params[1]}`);
          if (userList.includes(this.center.getPageUID())) {
            btn.text(`取消${params[2]}该用户`);
          } else {
            btn.text(`${params[2]}该用户`);
          }
        },
        { immediate: true },
      );
    });
  }

  private editChartInit() {
    const editChart = this.parent.echartsUtils.centerEditChart;
    // editChart.setOption({
    //   tooltip: [{
    //     backgroundColor: "var(--mcmodder-color-background)",
    //   }],
    //   calendar: [{
    //     dayLabel: { color: "var(--mcmodder-color-text)" },
    //     yearLabel: { color: "var(--mcmodder-color-text-dark2)" },
    //     monthLabel: { color: "var(--mcmodder-color-text-dark1)" },
    //     itemStyle: {
    //       color: "var(--mcmodder-color-background-transparent)", // "#3330",
    //       borderColor: "var(--mcmodder-color-background-dark1)"
    //     }
    //   }]
    // });
    if (this.configs.getSettings("enableAprilFools")) {
      const d = editChart.getOption();
      d.series[0].data = (d.series[0].data as [number, number][]).map((t) => {
        if (t[0] < 3) return t;
        return [t[0], t[1] + Math.round(Math.random() * 120)];
      });
      editChart.setOption(d);
    }
    $('<button class="mcmodder-byte-chart btn btn-light">转为字数统计</button>')
      .appendTo($(".edit-chart-frame").first())
      .click((e) => {
        this.switchDisplayMode(e);
      });
    if (this.configs.getSettings("supabaseByteChart")) {
      this.parent.supabaseUtils.onClientReady(() => {
        if (!this.configs.getSettings("supabaseByteChart")) return;
        if (!this.optionData && !this.tempData) void this.fetchRemoteByteData();
      });
    }
    this.parent.appearance.updateNightMode();
  }

  private async switchDisplayMode(e: JQueryKeyEventObject) {
    const target = e.currentTarget;
    const editChart = this.parent.echartsUtils.centerEditChart;
    if (this.chartMode === 1) {
      if (!this.optionData || !this.tempData) {
        Utils.setButtonLoadingState(target);
        await this.fetchRemoteByteData();
        Utils.cancelButtonLoadingState(target);
        if (!this.optionData || !this.tempData) {
          return;
        }
      }
      $(target).parent().find(".title-sub").text("历史成功完成改动操作的字数");
      this.chartOriginalData = editChart.getOption();
      editChart.setOption(this.getByteChartOption());
      target.innerHTML = "转为次数统计";
      this.chartMode = 2;
    } else {
      editChart.setOption(
        Object.assign(this.chartOriginalData, {
          calendar: [
            {
              range: parseInt($("#center-editchart-select .filter-option-inner-inner").text()),
            },
          ],
        }),
      );
      $(target).parent().find(".title-sub").html("历史成功完成改动操作的次数");
      target.innerHTML = "转为字数统计";
      this.chartMode = 1;
    }
  }

  private async fetchRemoteByteData() {
    if (!this.parent.supabaseUtils.hasClient()) return;
    const resp = await this.parent.supabaseUtils.invoke<SupabaseByteChartResponse>(
      "get_byte_data",
      {
        body: {
          user_id: this.center.getPageUID(),
        },
      },
    );
    if (!resp) return;
    this.optionData = resp.data;
    this.tempData = {};
    resp.data.forEach((e) => {
      this.tempData[e[0]] = e[1];
    });
  }
}
