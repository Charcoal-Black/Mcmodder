import { Utils } from "../Utils";
import { Init } from "./Init";

export class BirthdayInit extends Init {
  private readonly peopleList = $("#people-list");
  private readonly upcomingList = $("#birthday-upcoming-list");
  private readonly calGrid = $("#cal-grid");

  canRun() {
    return this.parent.href.includes("/tools/birthday");
  }

  /** 给收藏用户打上收藏标记（头像描边 + 星标 / 图钉 / 爱心） */
  private markAsFav(item: JQuery) {
    item.addClass("user-fav");
    const avatar = item.hasClass("avatar") ? item : item.find(".avatar");
    avatar
      .addClass("mcmodder-favuser-avatar")
      .addClass(Utils.getFavUserAvatarIcon(this.configs.getSettings("favUserDisplayStyle") ?? 0));
  }

  /**
   * 自己的账号列表，当前登录的账号排在最前。
   *
   * `myProfiles` 是按记录顺序追加的，当前账号未必在首位；这里把它提到最前面，
   * 这样同一天过生日时自己总在同一天的第一位。
   */
  private getMyProfileList() {
    const myProfiles = this.configs.getSettingsAsNumberList("myProfiles") ?? [];
    const index = myProfiles.indexOf(this.parent.currentUID);
    if (index > 0) {
      myProfiles.splice(index, 1);
      myProfiles.unshift(this.parent.currentUID);
    }
    return myProfiles;
  }

  /**
   * 已展示用户的排序 / 标记优先级：自己（含切换过的其它账号）> 收藏 > 其它。
   *
   * 返回越小越靠前；原生名单里的其它用户统一为 2。
   */
  private getPriority(uid: number, myProfileList: number[], userFavList: number[]) {
    if (myProfileList.includes(uid)) return 0;
    if (userFavList.includes(uid)) return 1;
    return 2;
  }

  /** 给展示项打上自身的标记（自己有单独的样式，不再叠加收藏样式） */
  private markAsMine(item: JQuery) {
    item.addClass("user-my");
  }

  private sortPeopleList() {
    const userFavList = this.configs.getSettingsAsNumberList("userFavList") ?? [];
    const recentlyVisited = this.configs.getSettingsAsNumberList("recentlyVisited") ?? [];
    const myProfileList = this.getMyProfileList();
    const itemMap = new Map<number, JQuery>();
    this.peopleList.children().each((_, _item) => {
      const item = $(_item);
      const uid = Utils.getCenterUIDFromURL(item.find(".person-info > .name > a").attr("href"));
      if (uid) {
        itemMap.set(uid, item);
      }
    });
    // 自己 > 收藏 > 最近串门；`getOrderedUserList` 会剔除自身账号，这里再拼回最前面
    const userList = [
      ...new Set([
        ...myProfileList,
        ...Utils.getOrderedUserList(userFavList, recentlyVisited, myProfileList),
      ]),
    ];
    userList.reverse().forEach((uid) => {
      const item = itemMap.get(uid);
      if (item === undefined) return;
      const firstChild = this.peopleList.children().first();
      if (firstChild.get(0) !== item.get(0)) {
        item.insertBefore(firstChild);
      }
      const priority = this.getPriority(uid, myProfileList, userFavList);
      if (priority === 0) this.markAsMine(item);
      else if (priority === 1) this.markAsFav(item);
      else item.addClass("user-recent");
    });
  }

  /** 「近期过生日」卡片上的倒计时文案 → 距离生日的天数 */
  private getUpcomingCardDays(card: JQuery) {
    const text = card.find(".days").text().trim();
    if (text === "今天") return 0;
    if (text === "明天") return 1;
    const days = Number(text.replace(/\D/g, ""));
    // 文案无法识别时视为无穷远，避免把卡片插到错误的位置
    return text && Number.isInteger(days) ? days : Number.POSITIVE_INFINITY;
  }

  private getNickname(uid: number, profile: Profile) {
    return profile.nickname || profile.username || `UID:${uid}`;
  }

  /** 仿照原生结构生成一张「近期过生日」卡片 */
  private buildUpcomingCard(uid: number, profile: Profile, birthday: number, days: number) {
    const nickname = this.getNickname(uid, profile);
    const card = $(`
      <div class="up-card">
        <div class="avatar lg"><a target="_blank"></a></div>
        <div class="name"><a target="_blank"></a></div>
        <div class="date"></div>
        <div class="days"></div>
      </div>
    `);
    card.find("a").attr("href", Utils.getCenterURL(uid));
    card.find(".name a").text(nickname);
    // 没有头像时退回站点内置的 identicon，按 UID 散列，同一用户每次都拿到同一张
    card
      .find(".avatar a")
      .append(
        $("<img>").attr({ src: Utils.getThumbnailOrIdenticonURL(profile, uid), alt: nickname }),
      );
    card.find(".date").text(Utils.getFormattedChineseDate(birthday, false, true));
    card.find(".days").text(Utils.getCountdownText(days));
    return card;
  }

  /**
   * 把「自己」与被收藏的用户按日期顺序插入「近期过生日」列表。
   *
   * 先按距离生日的天数升序；同一天内自己（含切换过的其它账号）最前，其次是收藏用户，
   * 最后才是站点原生名单里的其它用户。
   */
  private async insertUserIntoUpcomingList() {
    const userFavList = this.configs.getSettingsAsNumberList("userFavList") ?? [];
    const myProfileList = this.getMyProfileList();
    const priority = (uid: number) => this.getPriority(uid, myProfileList, userFavList);
    // 需要保证出现在列表里的用户：自己 + 收藏
    const targetUids = [...new Set([...myProfileList, ...userFavList])];
    if (!targetUids.length) return;

    // 收藏功能开始记录生日之前收藏 / 切换的用户本地没有生日，这里补抓一次；
    // `null` 表示已确认用户未设置 / 未公开生日，不必再抓
    await Promise.allSettled(
      targetUids.map(async (uid) => {
        if (this.configs.getAllProfile(uid).birthday !== undefined) return;
        const birthday = await this.parent.web.fetchBirthday(uid);
        if (birthday !== undefined) {
          this.configs.setProfile("birthday", birthday, uid);
        }
      }),
    );

    // 原生列表里已有的用户：只补标记
    const shownUids = new Set<number>();
    this.upcomingList.children(".up-card").each((_, element) => {
      const card = $(element);
      const uid = Utils.getCenterUIDFromURL(card.find(".name a").attr("href"));
      if (!uid) return;
      shownUids.add(uid);
      this.decorateUpcomingCard(card, priority(uid));
    });

    // 原生列表里没有的用户：按需补一张卡片
    targetUids.forEach((uid) => {
      if (shownUids.has(uid)) return;
      const profile = this.configs.getAllProfile(uid);
      const birthday = profile.birthday;
      // `undefined` 未获取、`null` 未设置 / 未公开，两者都没有可用的日期
      if (birthday === undefined || birthday === null) return;
      const days = Utils.getDaysUntilBirthday(birthday);
      // 2026-12-15 实测真实站点最远返回 16 天后过生日的用户，超出范围的不显示
      if (days > 16) return;
      const card = this.buildUpcomingCard(uid, profile, birthday, days);
      this.decorateUpcomingCard(card, priority(uid));
      this.upcomingList.append(card);
    });

    this.orderUpcomingList(myProfileList, userFavList);
  }

  /** 给「近期过生日」卡片补标记：自己用 `user-my`，收藏沿用收藏标记 */
  private decorateUpcomingCard(card: JQuery, priority: number) {
    if (priority === 0) this.markAsMine(card);
    else if (priority === 1) this.markAsFav(card);
  }

  /**
   * 按（距离生日的天数，展示优先级）重排「近期过生日」列表。
   *
   * 站点只按日期排序，同一天内的先后没有意义；这里让同一天里自己 > 收藏 > 其它。
   * 自己之间按 `myProfiles` 顺序（当前账号最前），收藏之间按收藏顺序，其余保持站点原有顺序。
   * 顺序没有变化时不改动 DOM，避免无意义的变更。
   */
  private orderUpcomingList(myProfileList: number[], userFavList: number[]) {
    const cards = this.upcomingList.children(".up-card").get();
    const ordered = cards
      .map((element, index) => {
        const uid = Utils.getCenterUIDFromURL($(element).find(".name a").attr("href"));
        const myIndex = myProfileList.indexOf(uid);
        const favIndex = userFavList.indexOf(uid);
        const [priority, rank] =
          myIndex >= 0 ? [0, myIndex] : favIndex >= 0 ? [1, favIndex] : [2, index];
        return {
          element,
          index,
          days: this.getUpcomingCardDays($(element)),
          priority,
          rank,
        };
      })
      .sort((a, b) => {
        if (a.days !== b.days) return a.days < b.days ? -1 : 1;
        if (a.priority !== b.priority) return a.priority - b.priority;
        if (a.rank !== b.rank) return a.rank - b.rank;
        return a.index - b.index;
      })
      .map((item) => item.element);
    if (ordered.every((element, index) => element === cards[index])) return;
    ordered.forEach((element) => this.upcomingList.append(element));
  }

  private markUserOnCalendarGrid() {
    // 已经无所谓了，补收藏用户生日的活已经被 `insertUserIntoUpcomingList` 干了（
    const currentMonth = Number(
      $("#calendar-month-label").text().split("年")[1].split("月")[0].trim(),
    );
    const myProfileList = this.getMyProfileList();
    const userFavList = this.configs.getSettingsAsNumberList("userFavList") ?? [];
    const profiles = new Set([...myProfileList, ...userFavList]);
    const myProfiles = new Set(myProfileList);
    const userFavs = new Set(userFavList);
    const calendar = new Map<number, number[]>();
    profiles.forEach((uid) => {
      const birthday = this.configs.getProfile("birthday", uid);
      if (birthday === undefined || birthday === null) return;
      const date = new Date(birthday);
      if (date.getMonth() + 1 !== currentMonth) return;
      const day = date.getDate();
      if (calendar.has(day)) {
        calendar.get(day)!.push(uid);
      } else {
        calendar.set(day, [uid]);
      }
    });
    this.calGrid.find(".has-birthday").each((_, _card) => {
      const card = $(_card);
      const day = Number(card.find(".date-num").text());
      const uids = calendar.get(day) ?? [];
      const avatarContainer = card.find(".avatars");
      const avatars = avatarContainer.find(".avatar");
      const imgs = avatars.find("img");
      const list = [
        ...uids.slice(0, 3).map((uid) => {
          const profile = this.configs.getAllProfile(uid);
          const alt = this.getNickname(uid, profile);
          const avatar = profile.avatar;
          const src = Utils.getThumbnailOrIdenticonURL(avatar, uid);
          return { uid, src, alt };
        }),
        ...(imgs.toArray() as HTMLImageElement[])
          .map((avatar) => {
            const { src, alt } = avatar;
            const uid = src.includes("/identicons/")
              ? 0 // 如果没有换头像，那么是没有办法从头像 URL 直接解析用户 UID 的
              : Number(src.split("/avatar/")[1].split("/")[1]);
            return { uid, src, alt };
          })
          .filter(
            (avatar) =>
              Number.isFinite(avatar.uid) &&
              (!uids.includes(avatar.uid) || !this.configs.getProfile("birthday", avatar.uid)),
            // 保证只要原生列表中出现了被关注的用户，就一定会被标记与置顶，
            // 无论该用户的生日是否已经在本地被保存
          ),
      ];
      if (
        Utils.isEqual(
          uids,
          list.map((avatar) => avatar.uid),
        )
      )
        return;
      avatars.remove();
      list.slice(0, 3).forEach((item) => {
        const { uid, src, alt } = item;
        let alt2 = alt;
        if (userFavs.has(uid)) {
          alt2 += " (我的收藏)";
        }
        const avatar = $("<div>")
          .attr({
            class: "avatar",
            title: alt2,
          })
          .appendTo(avatarContainer);
        if (myProfiles.has(uid)) {
          this.markAsMine(avatar);
          avatar.addClass("mcmodder-favuser-avatar");
        } else if (userFavs.has(uid)) {
          this.markAsFav(avatar);
        }
        $("<img>").attr({ src, alt: alt2 }).appendTo(avatar);
      });
      avatarContainer.find(".more").insertAfter(avatarContainer.find(".avatar").last());
    });
  }

  run() {
    // 脚本可能在页面异步内容（当日寿星 / 近期名单）加载完之后才初始化，
    // 这时 observer 等不到后续变更，先按当前 DOM 补跑一次。
    // 放在注册 observer 之前，避免自己造成的变更又被 observer 捡到。
    if (this.peopleList.children(".person").length) {
      this.sortPeopleList();
    }
    if (this.upcomingList.children(".up-card").length) {
      this.insertUserIntoUpcomingList();
    }
    if (this.calGrid.children(".day").length) {
      this.markUserOnCalendarGrid();
    }

    new MutationObserver((mutations, observer) => {
      if (
        Array.from(mutations).some((mutation) =>
          [...mutation.addedNodes, ...mutation.removedNodes].every(
            (node) =>
              Utils.isHTMLElement(node) &&
              ["person", "empty-state"].some((className) => node.classList.contains(className)),
          ),
        )
      ) {
        observer.disconnect();
        this.sortPeopleList();
        observer.observe(this.peopleList.get(0), {
          childList: true,
        });
      }
    }).observe(this.peopleList.get(0), {
      childList: true,
    });
    new MutationObserver(async (mutations, observer) => {
      if (
        Array.from(mutations).some((mutation) =>
          [...mutation.addedNodes, ...mutation.removedNodes].every(
            (node) => Utils.isHTMLElement(node) && node.classList.contains("up-card"),
          ),
        )
      ) {
        observer.disconnect();
        try {
          await this.insertUserIntoUpcomingList();
        } finally {
          observer.observe(this.upcomingList.get(0), {
            childList: true,
          });
        }
      }
    }).observe(this.upcomingList.get(0), {
      childList: true,
    });
    new MutationObserver(async (mutations, observer) => {
      if (
        Array.from(mutations).some((mutation) =>
          [...mutation.addedNodes, ...mutation.removedNodes].every(
            (node) => Utils.isHTMLElement(node) && node.classList.contains("day"),
          ),
        )
      ) {
        observer.disconnect();
        this.markUserOnCalendarGrid();
        observer.observe(this.calGrid.get(0), {
          childList: true,
        });
      }
    }).observe(this.calGrid.get(0), {
      childList: true,
    });
  }
}
