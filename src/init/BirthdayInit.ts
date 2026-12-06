import { Utils } from "../Utils";
import { Init } from "./Init";

export class BirthdayInit extends Init {
  private readonly peopleList = $("#people-list");

  canRun() {
    return this.parent.href.includes("/tools/birthday");
  }
  private sortPeopleList() {
    const userFavList = this.configs.getSettingsAsNumberList("userFavList") ?? [];
    const recentlyVisited = this.configs.getSettingsAsNumberList("recentlyVisited") ?? [];
    const itemMap = new Map<number, JQuery>();
    this.peopleList.children().each((_, _item) => {
      const item = $(_item);
      const uid = Number(
        item
          .find(".person-info > .name > a")
          .attr("href")
          .split("//center.mcmod.cn/")[1]
          .split("/")[0],
      );
      if (Number.isInteger(uid) && uid > 0) {
        itemMap.set(uid, item);
      }
    });
    const myProfileList = this.configs.getSettingsAsNumberList("myProfiles") ?? [];
    const userList = Utils.getOrderedUserList(userFavList, recentlyVisited, myProfileList);
    userList.reverse().forEach((uid) => {
      const item = itemMap.get(uid);
      if (item !== undefined) {
        const firstChild = this.peopleList.children().first();
        if (firstChild.get(0) !== item.get(0)) {
          item.insertBefore(firstChild);
        }
        if (userFavList.includes(uid)) {
          item
            .addClass("user-fav")
            .find(".avatar")
            .addClass("mcmodder-favuser-avatar")
            .addClass(
              Utils.getFavUserAvatarIcon(this.configs.getSettings("favUserDisplayStyle") ?? 0),
            );
        } else {
          item.addClass("user-recent");
        }
      }
    });
  }
  run() {
    new MutationObserver((mutations, observer) => {
      if (
        Array.from(mutations).some((mutation) =>
          [...mutation.addedNodes, ...mutation.removedNodes].every(
            (node) => Utils.isHTMLElement(node) && node.classList.contains("person"),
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
  }
}
