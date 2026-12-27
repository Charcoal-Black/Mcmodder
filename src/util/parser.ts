import type { GmXmlhttpRequestOption } from "$";
import { Values } from "../Values";
import * as data from "./data";
import { appendBase64ImgPrefix } from "./data";
import * as format from "./format";
import * as image from "./image";
import * as url from "./url";

/** 从物品资料页 DOM 中解析物品信息为 `Item` */
export function parseItemDocument($doc: JQuery = $(document)) {
  const keywords = $doc.find("meta[name=keywords]").attr("content").split(",");
  const itemRow = $doc.find(".item-row").first();
  const command = itemRow.find(".item-give")?.attr("data-command")?.slice(9)?.split(" ");
  const righttable = itemRow.find(".righttable tbody > tr");
  const nav = $doc.find(".common-nav li");
  const classID = url.abstractIDFromURL(nav.eq(4).find("a").attr("href"), "class");
  const itemType = Number(
    nav.eq(6).find("a").attr("href").split(`/item/list/${classID}-`)[1].slice(0, -5),
  );
  const res: Item = {
    id: url.abstractIDFromURL(itemRow.find(".tool a").first().prop("href"), "item/edit"),
    classID: classID,
    name: keywords[0],
    englishName: keywords[1],
    itemType: itemType,
    smallIcon: "",
    largeIcon: "",
    creativeTabName: righttable.eq(3).find("a")?.text(),
    harvestTools: `[${Array.from(righttable.eq(5).find(".item-table-hover"))
      ?.map((e) => e.getAttribute("item-id"))
      .join(",")}]`,
  };
  if (command) {
    res.registerName = command[0];
    res.maxStackSize = Number(command[1]) || 1;
    if (command.length > 2) res.metadata = Number(command[2]) || 0;
  }
  data.deleteEmptyProperties(res);
  return res;
}

/**
 * 把各导出器生成的一行数据归一化为脚本内部的 `Item` 字段。
 *
 * 导出器之间的差异（详见 `docs/export-json-format.md`）：
 * - IRR、IconR 的 Forge 移植：`maxStacksSize`、`CreativeTabName`，标签以 `", "` 分隔；
 * - IconR v2（Fabric）：堆叠数与耐久是字符串，标签是数组形式的 `TagList`，
 *   且 `type` 恒为 `Item`（方块也如此，此处无法区分）；
 * - Darknight 的移植：不输出创造模式物品栏名称，`creativeTabName` 留空即可；
 * - MAEx：`<ns>_all.json` 混有实体/效果/流体记录，由 `kind` 区分。
 */
export async function normalizeExportedItem(data: UnpurifiedItem) {
  if (data.maxStacksSize !== undefined) {
    data.maxStackSize = data.maxStacksSize;
    delete data.maxStacksSize;
  }
  if (data.CreativeTabName !== undefined) {
    data.creativeTabName = data.CreativeTabName;
    delete data.CreativeTabName;
  }
  // IRR 与 MAEx 的实体导出把英文名写作 `Englishname`
  if (data.Englishname !== undefined) {
    data.englishName = data.Englishname;
    delete data.Englishname;
  }
  const toNumber = (value?: string | number) => {
    if (value === undefined || value === "") return undefined;
    const num = Number(value);
    return Number.isNaN(num) ? undefined : num;
  };
  // IconR v2 把数值序列化成字符串，解析失败或为空时删掉该字段，避免把脏数据写进资料
  const maxStackSize = toNumber(data.maxStackSize);
  if (maxStackSize === undefined) delete data.maxStackSize;
  else data.maxStackSize = maxStackSize;
  const maxDurability = toNumber(data.maxDurability);
  if (maxDurability === undefined) delete data.maxDurability;
  else data.maxDurability = maxDurability;
  const metadata = toNumber(data.metadata);
  if (metadata === undefined) delete data.metadata;
  else data.metadata = metadata;
  // IRR（及其前身 IR）沿用 1.12 的「损耗值」语义：maxDurability = getMaxDamage() + 1，
  // 不可损伤物品也会写成 1；而百科的「最大耐久」就是 getMaxDamage()。
  // 带 metadata 的行只可能来自 1.12 系导出器，据此回退一位。
  if (metadata !== undefined && maxDurability !== undefined)
    data.maxDurability = Math.max(0, maxDurability - 1);

  // IconR v2 用 `TagList` 数组代替 `OredictList` 字符串
  const tagList = data.TagList;
  if (tagList !== undefined) {
    data.OredictList = `[${(tagList instanceof Array ? tagList : url.parseOredictList(tagList))
      .map((tag) => tag.trim())
      .filter(Boolean)
      .join(",")}]`;
    delete data.TagList;
  }
  // 统一去除逗号后的空格（IRR 与 IconR 的 Forge 移植会带空格）
  if (data.OredictList !== undefined)
    data.OredictList = `[${url.parseOredictList(data.OredictList).join(",")}]`;

  // 实体（生物）图标：IRR 输出 200×200 的 `Icon`，MAEx 等还额外输出被忽略的 `IconSmall`
  const hasIconField =
    Object.prototype.hasOwnProperty.call(data, "Icon") ||
    Object.prototype.hasOwnProperty.call(data, "IconSmall");
  const icon = typeof data.Icon === "string" ? data.Icon.trim() : "";
  delete data.Icon;
  delete data.IconSmall;
  if (hasIconField || data.kind === "entity") {
    // 生物没有小图标，即使导出行里带了 IconSmall 也不保留
    data.smallIcon = "";
  }
  if (icon) {
    const dataUrl = appendBase64ImgPrefix(icon)!;
    try {
      data.largeIcon = await image.resizeImageNearestIfNeeded(dataUrl, 128);
    } catch (err) {
      console.warn("[Mcmodder] 图标缩放失败，保留原图标: ", err);
      data.largeIcon = dataUrl;
    }
  }
  return data as Item;
}

/**
 * 从物品资料页中解析正文 HTML。
 *
 * 引用资料时站点会在正文前插入 `legend`，其中最后一个链接是编辑入口；
 * 预览里不需要它，故在克隆节点上移除后返回。
 */
export function parseItemContent($doc: JQuery = $(document)) {
  const $content = $doc.find(".item-content.common-text.font14").first();
  if (!$content.length) return "";
  const $clone = $content.clone();
  $clone.find(".quote_text legend a").last().remove();
  return $clone.html() ?? "";
}

/**
 * 从物品资料页右侧信息表中解析出结构化行。
 *
 * 图标行与「查看合成/用途」行都是 `colspan=2`，分别跳过、单独取链接；
 * 其余两列行按「字段名 / 字段值」解析，值里的图片用 `alt` 兜底。
 */
export function parseItemInfoTable($doc: JQuery = $(document)) {
  const $table = $doc.find(".item-data .item-info-table .righttable").first();
  const infoRows: LinkPreviewInfoRow[] = [];
  let tabUrl: string | undefined;
  if (!$table.length) return { infoRows, tabUrl };

  const absoluteURL = (url: string | undefined) => {
    if (!url) return undefined;
    try {
      return new URL(url, Values.hostname).href;
    } catch {
      return undefined;
    }
  };

  $table.find("tr").each((_, tr) => {
    const $tr = $(tr);
    const $tabLink = $tr.find('a[href*="/item/tab/"]').first();
    if ($tabLink.length) tabUrl = absoluteURL($tabLink.attr("href"));

    const $cells = $tr.children("td");
    if ($cells.length < 2) return;

    const label = $cells
      .eq(0)
      .text()
      .trim()
      .replace(/[：:]$/, "");
    if (!label) return;

    const $valueCell = $cells.eq(1);
    const value =
      $valueCell.text().trim() ||
      $valueCell
        .find("img[alt]")
        .map((_, img) => $(img).attr("alt")?.trim() ?? "")
        .get()
        .filter(Boolean)
        .join("、");
    if (!value) return;

    infoRows.push({
      label,
      value,
      href: absoluteURL($valueCell.find("a[href]").first().attr("href")),
    });
  });

  return { infoRows, tabUrl };
}

/** 从物品资料页中解析预览所需的完整结构化数据 */
export function parseItemPreview($doc: JQuery = $(document)): ItemPreview {
  const { infoRows, tabUrl } = parseItemInfoTable($doc);
  return {
    ...parseItemDocument($doc),
    content: parseItemContent($doc),
    infoRows,
    tabUrl,
  };
}

/** 从模组页 DOM 中解析模组信息，返回节点与 `classData` */
export function parseClassDocument($doc: JQuery = $(document)) {
  const name = $doc.find(".class-title h3");
  const ename = $doc.find(".class-title h4");
  const abbr = $doc.find(".class-title .short-name");
  return {
    nameNode: name,
    enameNode: ename,
    abbrNode: abbr,
    classData: {
      name: name.text(),
      englishName: ename.text(),
      abbr: abbr.text().slice(1, -1),
      cover: $doc.find(".class-cover-image img").attr("src"),
    } as Class,
  };
}

/** 从模组页中解析正文 HTML */
export function parseClassContent($doc: JQuery = $(document)) {
  return $doc.find(".class-menu-main .text-area.common-text.font14").first().html() ?? "";
}

/** 从模组页中解析状态 / 开源标签（含站点配色编号与悬浮说明） */
export function parseClassTag(
  $doc: JQuery,
  type: "status" | "source",
): ClassPreviewTag | undefined {
  const $tag = $doc.find(`.class-title .class-${type}`).first();
  if (!$tag.length) return;
  const text = $tag.text().trim();
  if (!text) return;
  const level = ($tag.attr("class") ?? "").match(new RegExp(`${type}-(\\d+)`))?.[1];
  return {
    text,
    level: level === undefined ? undefined : Number(level),
    description: $tag.attr("data-original-title") ?? $tag.attr("title") ?? undefined,
  };
}

/** 从模组页中解析预览所需的完整结构化数据 */
export function parseClassPreview($doc: JQuery = $(document)): ClassPreview {
  const { classData } = parseClassDocument($doc);
  return {
    ...classData,
    id: 0,
    content: parseClassContent($doc),
    status: parseClassTag($doc, "status"),
    source: parseClassTag($doc, "source"),
  };
}

/**
 * 从个人中心主页中解析用户档案。
 *
 * 个人中心是 SPA：昵称 / 注册名 / 头像 / 等级位于页面框架
 * （`meta[name=keywords]` 与 `.center-header`），统计数据与模组区域则位于
 * `frame/CenterHome/` 返回的主页片段。二者在同一文档中时（个人中心页本身）
 * 只需传入 `$pageDoc`；从片段抓取时把页面框架文档作为 `$pageDoc`、片段作为 `$frameDoc`。
 *
 * @param $pageDoc 页面框架文档，提供 meta 与头部信息。
 * @param $frameDoc 主页片段文档，提供统计数据与模组区域，省略时与 `$pageDoc` 相同。
 * @param uid 档案所属用户的 UID，用于判定站点管理员权限。
 */
export function parseCenterProfileDocument(
  $pageDoc: JQuery = $(document),
  $frameDoc: JQuery = $pageDoc,
  uid = 0,
) {
  const keywordText = $pageDoc.find("meta[name=keywords]").attr("content");
  const metadata = keywordText?.replace(",我的世界,minecraft,我的世界mod", "").split(",") ?? [];
  const $centerTotal = $frameDoc.filter(".center-total").add($frameDoc.find(".center-total"));
  const stats = $centerTotal.find("ul").contents();
  const profile: Profile = {
    avatar: $pageDoc.find(".user-icon-img img").attr("src") ?? "",
    nickname: metadata[0] ?? "",
    username: metadata[1] ?? "",
    regTime: format.parseUTC8Time(stats.eq(6).children().eq(1).text()),
    lv: Number($pageDoc.find(".user-name .user-lv").text().slice(3)),
    userGroup: stats.eq(0).children().eq(1).text(),
    editByte: Number(
      stats.eq(2).addClass("edit-byte").children().eq(1).text().slice(0, -3).replaceAll(",", ""),
    ),
    editNum: Number(
      stats.eq(1).addClass("edit-num").children().eq(1).text().slice(0, -2).replaceAll(",", ""),
    ),
    editAvg: Number(
      $(stats.get(3)?.textContent ?? "")
        .children()
        .eq(1)
        .text()
        .slice(0, -2)
        .replaceAll(",", ""),
    ),
    permission: "none",
  };

  // 记录模组区域
  $frameDoc
    .filter(".admin-list")
    .add($frameDoc.find(".admin-list"))
    .each((_, _c) => {
      const c = $(_c);
      const s: { id: number; grantedAt: number }[] = [];
      let l: "editors" | "managers" | "developers";
      const t = c.find(".title").text();
      if (t.startsWith("编辑员")) l = "editors";
      else if (t.startsWith("管理员")) l = "managers";
      else if (t.startsWith("开发者")) l = "developers";
      else throw new Error("未能匹配模组区域标题...");
      c.find("li a").each((_, d) => {
        const a = $(d);
        s.push({
          id: Number(a.attr("href").split("/class/")[1].split(".html")[0]),
          grantedAt: format.parseUTC8Time(a.next().attr("title")),
        });
      });
      profile[l] = s;
    });

  // 计算权限等级
  let permission: Permission;
  if (Values.adminIDList.includes(uid)) permission = "admin";
  else if (profile.managers?.length) permission = "manager";
  else if (profile.developers?.length) permission = "developer";
  else if (profile.editors?.length) permission = "editor";
  else if (["禁止发言", "禁止编辑", "禁止访问"].includes(profile.userGroup)) permission = "banned";
  else permission = "none";
  profile.permission = permission;

  return profile;
}

/**
 * 从社群个人中心页（`bbs.mcmod.cn/center/<uid>/`）中解析用户档案。
 *
 * 目前仅解析 `.pf_l` 列表中的「生日」一栏：页面已正常解析但找不到该栏（未设置 / 未公开）
 * 时返回 `null`，与「请求失败，未能获取」区分开，后者由调用方返回 `undefined`。
 *
 * @returns 生日当日零点的时间戳（毫秒，固定按 UTC+8 解析），未设置时为 `null`。
 */
export function parseBbsProfileDocument($doc: JQuery = $(document)): number | null {
  const birthdayText = $doc
    .find(".pf_l li")
    .filter((_, li) => $(li).find("em").first().text().trim() === "生日")
    .first()
    .text()
    .replace("生日", "")
    .trim();
  const match = birthdayText.match(/^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日$/);
  if (!match) return null;
  const birthday = format.parseUTC8Time(birthdayText);
  return Number.isNaN(birthday) ? null : birthday;
}

/** 将 `Item` 转换为物品编辑页提交所需的数据结构 */
export function itemToEditorData(
  item: Item,
  defaultClassID: number | null = null,
  redoID: number | null = null,
) {
  const res = { "item-data": {} } as DeepPartial<McmodItemEditorData>;
  const data = res["item-data"]! as Partial<McmodItemEditorInnerData>;
  if (item.id) {
    res["action"] = "item_edit";
    res["edit-id"] = item.id.toString();
  } else {
    res["action"] = "item_add";
    res["edit-id"] = "0";
  }
  res["class-id"] = (item.classID || defaultClassID)?.toString() ?? "";
  res["redo-id"] = redoID?.toString() ?? "0";

  data["content"] = item.content || "";
  data["name"] = item.name;
  if (item.englishName) data["ename"] = item.englishName;
  let regname = item.registerName ?? "";
  if (item.type === "Entity") {
    regname = regname.replace(":entities/", ":");
  }
  data["regname"] = regname;
  if (item.metadata) data["metadata"] = item.metadata.toString();
  data["category"] = { 0: (item.itemType ?? 1).toString() };
  data["type"] = item.creativeTabName;
  if (item.smallIcon) data["icon-32x-data"] = item.smallIcon;
  if (item.largeIcon) data["icon-128x-data"] = item.largeIcon;
  data["is-general-node"] = item.generalTo ? "1" : "0";
  data["is-general-parents"] = item.generalParent ? "1" : "0";
  if (item.OredictList && item.OredictList !== "[]")
    data["oredict"] = url.parseOredictList(item.OredictList).join(",");
  if (item.maxStackSize) data["maxstack"] = item.maxStackSize.toString();
  if (item.maxDurability) data["damage"] = item.maxDurability.toString();
  // if (item.tools) data["tools"] = item.tools;

  return res as McmodItemEditorData;
}

/**
 * 从物品编辑页 DOM 中解析完整物品信息为 `Item`。
 *
 * @param withContent 是否需要保存正文内容
 */
export function parseItemEditorDocument($doc: JQuery = $(document), withContent?: boolean) {
  const headScript = $doc.find("head > script").last().html().split(";var ");
  const bodyScript = $doc.find("body > script").last().html();
  const inputs = $doc.find(".input-group");
  const nav = $doc.find(".common-nav .item");
  const generalToHref = $doc.find(".isgeneral a").attr("href");
  const generalTo = generalToHref && url.abstractIDFromURL(generalToHref, "item");
  const res: Item = {
    id: url.abstractIDFromURL(nav.eq(3).attr("href"), "item"),
    classID: Number(headScript[2].slice(12, -1)), // nClassID = '1'
    itemType: Number(
      bodyScript
        .split("a[data-multi-name='item-data'][data-multi-id='category'][data-multi-value='")[1]
        ?.split("'")[0] ?? 1,
    ),
    creativeTabName: headScript[3].slice(19, -1), // strItemTypeName = 'foo'
    smallIcon: headScript[4]?.slice(19, -1), // strItemIcon_32x = 'data:...
    largeIcon: headScript[5]?.slice(20, -1), // // strItemIcon_128x = 'data:...
    name: inputs.find("[data-multi-id=name]").val(),
    englishName: inputs.find("[data-multi-id=ename]").val(),
    harvestTools: `[${bodyScript.split(");addItemTools(").slice(1).map(parseInt).join(",")}]`,
    OredictList: `[${inputs.find("[data-multi-id=oredict]").val()}]`,
    maxDurability: Number(inputs.find("[data-multi-id=damage]").val()),
    maxStackSize: Number(inputs.find("[data-multi-id=maxstack]").val()),
    registerName: inputs.find("[data-multi-id=regname]").val(),
    metadata: inputs.find("[data-multi-id=metadata]").val(),
    generalParent: $doc.find("#item-is-general-parents").val() === "1" ? true : false,
    ...(generalTo && Number.isInteger(generalTo) ? { generalTo } : undefined),
    ...(withContent ? { content: $doc.find("#editor-ueeditor").text() } : undefined),
  };
  data.deleteEmptyProperties(res);
  const generalAlert = $(".edit-user-alert.isgeneral");
  if (generalAlert.length)
    res.generalTo = url.abstractIDFromURL(generalAlert.find("a").attr("href"), "item");
  return res;
}

/**
 * 并不完全等同于 `Utils.itemToEditorData(Utils.parseItemEditorDocument())`，
 * 此函数会保留待审项的 `redoID` 信息（如果有），而上述方式会丢失，不适用于搭配
 * 快速编辑功能去直接修改待审项信息。
 *
 * `redoId` 优先采用调用方传入的值（如从最终重定向 URL 解析出的实际生效值）；
 * 未传入时回退到编辑页提交按钮上的 `redo-id` 属性。
 */
export function parseEditorDataFromItemEditorDocument(
  $doc: JQuery = $(document),
  options: {
    redoId?: number;
    withContent?: boolean;
  } = {},
) {
  const { redoId, withContent } = options;
  const item = parseItemEditorDocument($doc, withContent);
  let resolvedRedoID = redoId;
  if (resolvedRedoID === undefined) {
    const parsedRedoID = Number($doc.find("#edit-submit-button").first().attr("redo-id"));
    resolvedRedoID = Number.isInteger(parsedRedoID) && parsedRedoID > 0 ? parsedRedoID : 0;
  }
  return itemToEditorData(item, null, resolvedRedoID);
}

export function parsePayload(text: string, type?: "3"): McmodItemEditorData;

export function parsePayload(
  text: string,
  type: keyof typeof Values.editTypes = "3",
): McmodItemEditorData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error(`JSON 解析失败：${err instanceof Error ? err.message : String(err)}`, {
      cause: err,
    });
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("载荷必须是一个 JSON 对象。");
  }
  const payload = parsed as Record<string, unknown>;
  const action = payload["action"];
  const innerKey =
    type === "1"
      ? "class-data"
      : type === "2"
        ? "version-data"
        : type === "3"
          ? "item-data"
          : type === "4"
            ? "item-tab-data"
            : type === "5"
              ? "post-data"
              : "author-data";
  const inner = payload[innerKey];
  if (typeof inner !== "object" || inner === null || Array.isArray(inner)) {
    throw new Error(`载荷缺少有效的“${innerKey}”字段。`);
  }
  const actions = Values.editActionTypes
    .filter((actionType) => actionType.type === type)
    .map((actionType) => actionType.id) as string[];
  if (typeof action !== "string" || !actions.includes(action)) {
    throw new Error(
      `“action”字段无效，须是下列值之一：${actions.map((action) => `"${action}"`).join(", ")}。`,
    );
  }

  return parsed as McmodItemEditorData;
}

export function createEditRequest(data: McmodItemEditorData) {
  return {
    url: "https://event.mcmod.cn/action/edit/doEdit/",
    data: $.param({ data: JSON.stringify(data) }),
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      Origin: "https://www.mcmod.cn",
      Referer: "https://www.mcmod.cn/",
      Priority: "u=0",
      "Sec-Fetch-Dest": "empty",
      "Sec-Fetch-Mode": "cors",
      "Sec-Fetch-Site": "same-site",
    },
  } as GmXmlhttpRequestOption<"text", unknown>;
}
