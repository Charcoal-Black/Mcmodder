import {
  GM_cookie,
  GM_getValue,
  GM_setValue,
  GM_xmlhttpRequest,
  type GmResponseEvent,
  type GmResponseType,
  type GmXmlhttpRequestOption,
} from "$";
import type { ConfigRepository } from "./config/ConfigRepository";
import type { Mcmodder } from "./Mcmodder";
import { Utils } from "./Utils";
import { Values } from "./Values";

/**
 * 网络访问层：承载依赖 `Mcmodder` 上下文与配置的有状态请求逻辑。
 *
 * 限速排期、请求日志、`yxd_token` 重试与跨标签页请求提示原先挂在 `Utils` 实例上，现统一收敛到
 * 这里，由组合根持有为 `Mcmodder.web`。纯静态工具函数仍在 `Utils`，持久化状态见
 * `ConfigRepository`。
 */
export class WebFetchUtils {
  /** 本会话已获取的用户档案，避免同一 UID 重复请求 */
  private readonly profileCache: Record<number, Profile> = {};
  /** 进行中的档案请求，避免并发调用重复请求 */
  private readonly profilePending = new Map<number, Promise<Profile | undefined>>();
  /** 已成功检查过社群生日的 UID（未填写生日的用户也记录，避免反复请求） */
  private readonly birthdayChecked = new Set<number>();
  /** 进行中的生日请求，避免并发调用重复请求 */
  private readonly birthdayPending = new Map<number, Promise<number | null | undefined>>();

  constructor(
    private readonly parent: Mcmodder,
    private readonly configs: ConfigRepository,
  ) {}

  /**
   * 计算并记录本次请求的调度时间戳（按 `minimumRequestInterval` 限速；队列过长时返回 null）
   *
   * @returns 排定的发包时刻；返回 null 表示队列已超出上限，本次请求**不应**被发出，
   *   调用方必须据此放弃派发（见 {@link createRequest}）。
   */
  updateRequestTime() {
    const minimumRequestInterval = Math.max(
      this.configs.getSettings("minimumRequestInterval")!,
      500,
    );
    const now = Date.now();
    let lastRequestTime = this.configs.getSettings("lastRequestTime") || now;
    // 持久化的游标可能因旧版本数据、云端同步覆盖等而异常领先当前时间；此时照着它排期会把
    // 整条发包队列堵死，故直接丢弃、以当前时间重新起算
    if (lastRequestTime > now + minimumRequestInterval * Values.REQUEST_SCHEDULE_MAX_DRIFT_FACTOR) {
      console.warn("已排定时刻异常领先当前时间，发包排期将重新起算。");
      lastRequestTime = now;
    }
    if (lastRequestTime > now + minimumRequestInterval * Values.MAX_REQUEST_COUNT) {
      console.warn("已入队的请求数量超限，新的请求被忽略。");
      return null;
    }
    if (now > lastRequestTime) lastRequestTime = now;
    this.configs.setSettings("lastRequestTime", lastRequestTime + minimumRequestInterval);
    return lastRequestTime;
  }

  /**
   * 发送限速请求的全局入口：
   * 按 `updateRequestTime` 排定延迟后发出，记录日志；遇到 `yxd_token` 校验响应时写入 cookie 并自动重发。
   *
   * 允许同时传入一个附加信息。若启用网络请求监控，则会在所有可见的标签页上提示本次发包的同时显示此信息。
   * 原则上所有网络请求都应当有附加信息，便于在监控中理解请求目的。
   *
   * @warning 队列超出 {@link Values.MAX_REQUEST_COUNT} 上限时，本请求直接以失败告终、**不会发包**
   *   （此前是把旧的队满哨兵值 `-1` 交给 `setTimeout`，负延迟被当作 0 处理，反而使限速彻底失效）。
   *   对本就无法降级重试的调用方而言失败与「不关心结果」无异；但计划任务与队列必须让失败
   *   可见地冒泡，否则会留下一条已排期、实则永远不会落地的待办。
   *
   * @param config 请求配置
   * @param message 本次请求附带的提示消息
   * @param silent 为 true 时不在请求监控中弹出提示（仍进入限速队列），用于脚本内部的批量查找
   * @param log 为 false 时不写请求日志；含认证 key 等敏感数据的内部请求应关闭
   */
  createRequest<R extends GmResponseType = "text">(
    config: GmXmlhttpRequestOption<R, unknown>,
    message?: string,
    silent = false,
    log = true,
  ): Promise<GmResponseEvent<R, unknown>> {
    const lastRequestTime = this.updateRequestTime(),
      now = Date.now();
    if (lastRequestTime === null) {
      const errorMsg = "排队的请求已超出上限，本次请求被丢弃。";
      Utils.commonMsg(errorMsg + "（详见控制台）", false);
      return Promise.reject(new Error(errorMsg));
    }
    return new Promise((resolve) => {
      setTimeout(() => {
        config.onload = (resp) => {
          // 二进制响应（`responseType: "arraybuffer"` 等）下 responseText 未必是字符串，不能直接 trim
          const str = typeof resp.responseText === "string" ? resp.responseText.trim() : "";
          if (str.startsWith("<script>") && str.endsWith("</script>")) {
            const yxdTokenList = str.match(/'yxd_token=[0-9a-f]+'/);
            if (yxdTokenList) {
              const url = new URL(resp.finalUrl);
              const hostname = url.hostname;
              const pathname = url.pathname;
              const index = pathname.lastIndexOf("/");
              const path = "/" + pathname.slice(1, index);
              const yxdToken = yxdTokenList[0].slice(11, -1);
              GM_cookie.set(
                {
                  name: "yxd_token",
                  value: yxdToken,
                  domain: hostname,
                  path: path,
                },
                (err) => {
                  if (err) {
                    console.warn("Failed to set `yxd_token!`");
                  } else {
                    this.createRequest(config, message, silent, log).then((resp) => resolve(resp));
                  }
                },
              );
            }
          } else {
            resolve(resp);
          }
        };
        if (log) {
          const logs = GM_getValue("mcmodderLogger")?.split(";") || [];
          if (logs.length >= Values.MAX_REQUEST_COUNT / 10) logs.shift();
          let content = `A${lastRequestTime}:${config.url}`;
          if (config.data) content += `(${config.data})`;
          logs.push(content);
          GM_setValue("mcmodderLogger", logs.join(";"));
        }
        // 调试与监控：在所有可见的标签页上提示本次发包（须置于限速等待之后，否则排队中的请求会提前亮起）
        if (!silent) this.parent.requestToastBroadcaster.send(config.method, config.url, message);
        // console.debug("Send Async request: ", config);
        GM_xmlhttpRequest(config);
      }, lastRequestTime - now);
    });
  }

  /** 按 ID 抓取物品资料页并解析为 `Item`，失败返回 undefined */
  async getItemByID(id: string | number): Promise<Item | undefined>;
  /** `withContent` 为 true 时额外解析正文与右侧信息表，供资料预览使用 */
  async getItemByID(id: string | number, withContent: true): Promise<ItemPreview | undefined>;
  async getItemByID(id: string | number, withContent = false) {
    id = Number(id);
    const resp = await this.createRequest(
      {
        url: Utils.getItemURL(id),
        method: "GET",
        // 预览需要跟随合并资料的跳转；基础信息请求仍保留手动重定向以便识别失效资料
        redirect: withContent ? "follow" : "manual",
        anonymous: true,
      },
      "获取物品基础信息",
    );
    if (resp.status > 300 || !resp.responseXML) {
      return;
    }
    const doc = $(resp.responseXML);
    if (!withContent) return Utils.parseItemDocument(doc);

    const preview = Utils.parseItemPreview(doc);
    if (!preview.id) preview.id = id;
    return preview;
  }

  /** 按 ID 抓取模组页并解析为 `Class`，失败返回 undefined */
  async getClassByID(id: string | number): Promise<Class | undefined>;
  /** `withContent` 为 true 时额外解析正文与状态标签，供资料预览使用 */
  async getClassByID(id: string | number, withContent: true): Promise<ClassPreview | undefined>;
  async getClassByID(id: string | number, withContent = false) {
    id = Number(id);
    const resp = await this.createRequest(
      {
        url: Utils.getClassURL(id),
        method: "GET",
        // 预览需要跟随合并模组的跳转；基础信息请求仍保留手动重定向以便识别失效资料
        redirect: withContent ? "follow" : "manual",
        anonymous: true,
      },
      "获取模组基础信息",
    );
    if (resp.status > 300 || !resp.responseXML) {
      return;
    }
    const doc = $(resp.responseXML);
    if (!withContent) {
      const { classData } = Utils.parseClassDocument(doc);
      classData.id = id;
      return classData;
    }

    const preview = Utils.parseClassPreview(doc);
    preview.id = id;
    return preview;
  }

  /**
   * 按 ID 抓取物品编辑页，未登录或失败返回 undefined。
   *
   * 百科会在访问 `/item/edit/{id}/` 时自动跳转到当前待审项 `/item/edit/{id}-{redoId}/`，
   * 而访问已失效的 `redoId`（已通过、被他人撤回或不存在）又会跳回 `/item/edit/{id}/`。
   * 因此这里跟随重定向，并从最终 URL 中解析实际生效的 `redoID`（没有则为 0）。
   *
   * @param id 要抓取物品的百科内 ID
   * @param redoID 指定尝试抓取的待审项 ID；无效时会随站点重定向回基础编辑页
   * @returns 最终文档及其实际对应的待审项 ID（`redoID` 为 0 表示基础资料本身）
   */
  async fetchItemEditorDocument(id: string | number, redoID = 0) {
    if (!this.parent.currentUID) return;
    id = Number(id);
    const redoSuffix = redoID ? `-${redoID}` : "";
    const resp = await this.createRequest(
      {
        url: `${this.parent.hostname}/item/edit/${id}${redoSuffix}/`,
        method: "GET",
        redirect: "follow",
      },
      "获取物品详细信息",
    );
    if (resp.status > 300 || !resp.responseXML) {
      return;
    }
    let match: RegExpMatchArray | null;
    try {
      match = new URL(resp.finalUrl).pathname.match(/\/item\/edit\/\d+(?:-(\d*))?\/?$/);
    } catch {
      return;
    }
    // 跳转到错误页 / 登录页等非编辑页时视为失败
    if (!match) return;
    return { doc: $(resp.responseXML), redoID: Number(match[1]) || 0 };
  }

  /**
   * 按 ID 抓取物品编辑页并解析为 `Item`，未登录或失败返回 undefined。
   */
  async getDetailedItemByID(
    id: string | number,
    options: {
      /** 要抓取物品的百科内 ID */
      redoID?: number;
      /** 是否需要保存正文内容 */
      withContent?: boolean;
    } = {},
  ) {
    const { redoID, withContent } = options;
    const result = await this.fetchItemEditorDocument(id, redoID);
    if (result === undefined) return undefined;
    return Utils.parseItemEditorDocument(result.doc, withContent);
  }

  /**
   * 按 ID 抓取物品编辑页并解析为快速编辑所需的 `McmodItemEditorData`。
   *
   * 并不完全等同于 `Utils.itemToEditorData(this.getDetailedItemByID())`，
   * 而是另外可接受一个要修改的编辑（可能待审核、已退回或已撤回）的 ID。
   * 如果在本无意抓取待审项时跳转到了一个待审核的编辑，也会将最终生效的编辑 ID 记录到
   * `McmodItemEditorData["redo-id"]`；若指定的编辑已失效而被重定向回基础编辑页，则记为 `"0"`，
   * 便于通过快速编辑功能修改正确的编辑或资料。
   *
   * 注意：通过此方式获取的编辑信息总是携带正文（`withContent = true`）。
   */
  async getItemEditorData(id: string | number, redoID = 0) {
    const result = await this.fetchItemEditorDocument(id, redoID);
    if (result === undefined) return undefined;
    return Utils.parseEditorDataFromItemEditorDocument(result.doc, {
      redoId: result.redoID,
      withContent: true,
    });
  }

  /**
   * 获取用户档案：优先复用当前页面文档与会话缓存，仅在必要时发请求。
   *
   * - 当前页面是该用户的个人主页时，直接解析当前文档，跳过个人主页请求；
   * - 当前页面是该用户的社群个人中心时，直接解析当前文档的生日，跳过社群请求；
   * - 结果按 UID 缓存在当前会话内，并发调用共享同一次请求。
   *
   * @param uid 用户 UID。
   * @param withBirthday 是否需要生日，默认不获取；缺失时会补一次社群请求。
   */
  async getProfile(uid: number, withBirthday = false): Promise<Profile | undefined> {
    uid = Number(uid);
    if (!Number.isInteger(uid) || uid <= 0) return;

    // 生日与档案并发获取，避免在档案请求返回后再等一轮
    const birthday = withBirthday ? this.resolveBirthday(uid) : undefined;
    const [profile, birthdayValue] = await Promise.all([this.loadProfile(uid), birthday]);
    if (!profile) return;

    // `null` 表示查询成功但用户未设置 / 未公开生日，同样要写进档案
    if (birthdayValue !== undefined) profile.birthday = birthdayValue;
    return profile;
  }

  /** 读取档案：会话缓存 → 当前页面文档 → 网络请求 */
  private loadProfile(uid: number): Promise<Profile | undefined> {
    const cached = this.profileCache[uid];
    if (cached) return Promise.resolve(cached);
    const pending = this.profilePending.get(uid);
    if (pending) return pending;

    const request = this.readProfile(uid)
      .then((profile) => {
        // 失败不缓存，下次调用时还能重试
        if (profile) this.profileCache[uid] = profile;
        return profile;
      })
      .finally(() => this.profilePending.delete(uid));
    this.profilePending.set(uid, request);
    return request;
  }

  /** 当前页面已是该用户的个人主页时直接解析，否则发请求获取 */
  private async readProfile(uid: number) {
    // `.center-total` 未渲染时文档信息不全，视为不可用
    if (this.isOnUserPage(Utils.getCenterURL(uid)) && $(".center-total").length > 0) {
      const profile = Utils.parseCenterProfileDocument($(document), $(document), uid);
      if (profile.nickname) return profile;
    }
    return this.fetchProfile(uid);
  }

  /**
   * 解析生日：已知结果直接返回，否则从当前社群页读取或发一次社群请求。
   *
   * 未填写 / 未公开生日的用户返回 `null`（并与「请求失败」的 `undefined` 区分），
   * 同时记为已检查，避免反复请求；并发调用共享同一次请求。
   */
  private resolveBirthday(uid: number): Promise<number | null | undefined> {
    const known = this.profileCache[uid]?.birthday;
    if (known !== undefined) return Promise.resolve(known);
    if (this.birthdayChecked.has(uid)) return Promise.resolve(null);
    const pending = this.birthdayPending.get(uid);
    if (pending) return pending;

    const request = this.readBirthday(uid).finally(() => this.birthdayPending.delete(uid));
    this.birthdayPending.set(uid, request);
    return request;
  }

  /** 当前页面已是该用户的社群个人中心时直接解析，否则发请求获取 */
  private async readBirthday(uid: number): Promise<number | null | undefined> {
    // `.pf_l` 未渲染时文档信息不全，视为不可用
    if (this.isOnUserPage(Utils.getBbsCenterURL(uid)) && $(".pf_l").length > 0) {
      this.birthdayChecked.add(uid);
      return Utils.parseBbsProfileDocument($(document));
    }
    return this.fetchBirthday(uid);
  }

  /** 当前页面是否是 `url` 对应的用户页（忽略末尾斜杠） */
  private isOnUserPage(url: string) {
    const current = new URL(this.parent.href);
    const target = new URL(url);
    return (
      current.hostname === target.hostname &&
      current.pathname.replace(/\/+$/, "") === target.pathname.replace(/\/+$/, "")
    );
  }

  /**
   * 按 UID 抓取个人主页并解析为 `Profile`，失败或资料不存在返回 undefined。
   *
   * 个人中心是 SPA：`frame/CenterHome/` 片段只含统计数据与模组区域，
   * 昵称 / 注册名 / 头像 / 等级来自 `center.mcmod.cn/<uid>/` 页面框架的 meta 与头部，
   * 因此需要依次请求页面框架与 `CenterHome` 片段；任一请求失败即提前返回，
   * 避免为不存在的用户继续发送无效请求。`withBirthday` 为 true 时最后再请求社群主页获取生日。
   *
   * 这是纯请求入口，不读写会话缓存；需要缓存与「优先复用当前页面」时用 `getProfile`。
   *
   * @param uid 用户 UID。
   * @param withBirthday 是否额外从社群个人中心页获取生日，默认不获取。
   */
  async fetchProfile(uid: number, withBirthday = false): Promise<Profile | undefined> {
    uid = Number(uid);
    const url = Utils.getCenterURL(uid);
    const pageResp = await this.createRequest(
      {
        url,
        method: "GET",
        // 失效 / 不存在的用户会重定向到错误页，手动重定向以便识别
        redirect: "manual",
        anonymous: true,
      },
      "从个人主页获取用户资料摘要",
    );
    if (pageResp.status > 300 || !pageResp.responseXML) return;

    const frameResp = await this.createRequest(
      {
        method: "POST",
        url: "https://center.mcmod.cn/frame/CenterHome/",
        data: $.param({ uid }),
        headers: {
          // 站点要求表单编码的 uid，且 Referer 必须来自 center.mcmod.cn（缺失时返回空响应）
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Referer: url,
        },
      },
      "从个人主页获取用户资料详情",
    );
    if (frameResp.status > 300) return;

    let frame: { state?: number; html?: string } | undefined;
    try {
      frame = JSON.parse(frameResp.responseText);
    } catch {
      return;
    }
    if (frame?.state !== 0 || !frame.html) return;

    const profile = Utils.parseCenterProfileDocument($(pageResp.responseXML), $(frame.html), uid);
    // 失效用户的框架页会重定向到错误页，此时 meta 中取不到昵称
    if (!profile.nickname) return;

    // 生日可能为 `null`（查询成功但未设置），同样写进档案
    if (withBirthday) {
      const birthday = await this.fetchBirthday(uid);
      if (birthday !== undefined) profile.birthday = birthday;
    }
    return profile;
  }

  /**
   * 获取用户档案并写入本地持久化存储。
   *
   * 传入 `profile` 时直接写入（当前页面已解析出该用户的档案）；否则通过 {@link fetchProfile} 获取。
   * `withBirthday` 为 true 时同时获取并记录生日，仅收藏用户需要。
   *
   * @param uid 用户 UID。
   * @param options.profile 已知的用户档案；缺省时调用 {@link fetchProfile}。
   * @param options.withBirthday 是否一并获取并记录生日。
   * @returns 写入的用户档案；获取失败时不写入并返回 `undefined`。
   */
  async recordProfile(uid: number, options: { profile?: Profile; withBirthday?: boolean } = {}) {
    const { profile: knownProfile, withBirthday = false } = options;
    if (knownProfile) {
      this.configs.setAllProfile(knownProfile, uid);
      // 当前页解析出的档案不含生日，异步补抓；失败不影响档案写入本身
      if (withBirthday) void this.recordProfileBirthday(uid);
      return knownProfile;
    }
    const profile = await this.fetchProfile(uid, withBirthday);
    if (!profile) return;
    this.configs.setAllProfile(profile, uid);
    return profile;
  }

  /** 为已写入档案的用户补记生日（未设置 / 未公开时记 `null`，避免反复抓取） */
  private async recordProfileBirthday(uid: number) {
    try {
      // 当前页面正是对方主页时档案直接取自文档，只会多出一次社群页请求
      const profile = await this.getProfile(uid, true);
      // `undefined` 表示这次没取到（请求失败），保持原状下次再试
      if (profile?.birthday === undefined) return;
      // 请求期间用户可能已被移出收藏并删除了资料记录，此时不再重建
      if (!this.configs.doesProfileDataExist(uid)) return;
      this.configs.setProfile("birthday", profile.birthday, uid);
    } catch (error) {
      console.error("记录用户生日失败...", error);
    }
  }

  /**
   * 按 UID 抓取社群个人主页并解析生日。
   *
   * 返回 `null` 表示请求成功但用户未设置 / 未公开生日（结果可以持久化，后续不必再抓），
   * `undefined` 表示请求失败（不可持久化，下次调用仍会重试）。
   *
   * 请求成功时会记录该 UID 已检查过生日，避免本会话内反复请求。
   */
  async fetchBirthday(uid: number): Promise<number | null | undefined> {
    uid = Number(uid);
    const resp = await this.createRequest(
      {
        url: Utils.getBbsCenterURL(uid),
        method: "GET",
        // 不存在的用户同样会重定向到错误页
        redirect: "manual",
        anonymous: true,
      },
      "从社群个人主页获取用户生日",
    );
    if (resp.status > 300 || !resp.responseXML) return;
    this.birthdayChecked.add(uid);
    return Utils.parseBbsProfileDocument($(resp.responseXML));
  }
}
