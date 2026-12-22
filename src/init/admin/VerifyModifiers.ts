import { createApp, type App } from "vue";
import { GIFUtils } from "../../gif/GIFUtils";
import type { Mcmodder } from "../../Mcmodder";
import { Utils } from "../../Utils";
import { Values } from "../../Values";
import GIFViewer from "../../vue/components/GIFViewer.vue";
import { OredictCompareFrame } from "../../widget/compare/OredictCompareFrame";
import { PlatformCompareFrame } from "../../widget/compare/PlatformCompareFrame";
import { RelationCompareFrame } from "../../widget/compare/RelationCompareFrame";

export type IconViewerKey = "small" | "large" | "prevSmall" | "prevLarge";

export type ClassModifiers = Record<
  ValueOf<typeof Values.classEditFields>,
  (content: VerifyContent, data: McmodClassEditorInnerData) => void
>;

export type ItemModifiers = Record<
  ValueOf<typeof Values.itemEditFields> | "来自模组",
  (content: VerifyContent, data: McmodItemEditorInnerData) => void
>;

export type TabModifiers = Partial<
  Record<
    ValueOf<typeof Values.tabEditVerifyTableFields>,
    (content: VerifyContent, data: McmodTabEditorInnerData) => void
  >
>;

export interface VerifyModifierContext {
  parent: Mcmodder;
  getVerifyInfo: () => Record<string, string>;
  getVerifyClassID: () => number | undefined;
  setVerifyClassID: (id: number | undefined) => void;
  appendImgContainer: (element: Element) => void;
  iconModifier: (content: VerifyContent) => void;
  getIconViewer: (key: IconViewerKey) => App | undefined;
  setIconViewer: (key: IconViewerKey, app: App | undefined) => void;
}

function parseClassRawText(key: KeysOfExactType<Required<McmodClassEditorInnerData>, string>) {
  return (content: VerifyContent, data: McmodClassEditorInnerData) => {
    if (content.current.html() === "-") {
      return;
    }
    data[key] = content.current.text().trim();
  };
}

function parseItemRawText(key: KeysOfExactType<Required<McmodItemEditorInnerData>, string>) {
  return (content: VerifyContent, data: McmodItemEditorInnerData) => {
    if (content.current.html() === "-") {
      // 空内容的占位符
      return;
    }
    data[key] = content.current.text().trim();
  };
}

function parseClassCommaSplitedText(
  key: KeysOfExactType<Required<McmodClassEditorInnerData>, string>,
) {
  return (content: VerifyContent, data: McmodClassEditorInnerData) => {
    if (content.current.html() === "-") {
      // 空内容的占位符
      return;
    }
    const tags = content.current
      .text()
      .split("/")
      .map((tag) => tag.trim());
    data[key] = tags.join(",");
  };
}

function parseItemBooleanText(
  key: KeysOfExactType<Required<McmodItemEditorInnerData>, { 0: "1" | "0" }>,
) {
  return (content: VerifyContent, data: McmodItemEditorInnerData) => {
    if (content.current.html() === "-") {
      // 空内容的占位符
      return;
    }
    data[key] = { 0: content.current.text().trim() === "是" ? "1" : "0" };
  };
}

/** 为大/小图标添加透明底与快捷放缩功能。 */
function parseItemImage(
  ctx: VerifyModifierContext,
  key: KeysOfExactType<Required<McmodItemEditorInnerData>, string>,
) {
  return (content: VerifyContent, data: McmodItemEditorInnerData) => {
    if (content.current.html() === "-") {
      // 空内容的占位符
      return;
    }
    ctx.iconModifier(content);

    const img = content.current.find("img");
    const prevImg = content.previous.find("img");
    const src = img.attr("src");
    data[key] = src;

    const viewerContainer = $("<div>").addClass("mcmodder-gifviewer-frame").insertAfter(img);
    const blob = Utils.base642Blob(src);
    GIFUtils.isGIFBlob(blob).then((isGIF) => {
      if (!isGIF) return;
      let viewer: App | undefined;
      if (key === "icon-32x-data") {
        viewer = createApp(GIFViewer, { parent: ctx.parent });
        ctx.setIconViewer("small", viewer);
      } else if (key === "icon-128x-data") {
        viewer = createApp(GIFViewer, { parent: ctx.parent });
        ctx.setIconViewer("large", viewer);
      }
      (viewer?.mount(viewerContainer.get(0)) as InstanceType<typeof GIFViewer> | undefined)?.set(
        blob,
      );
    });

    if (prevImg.length > 0) {
      const src = prevImg.attr("src");
      const blob = Utils.base642Blob(src);
      GIFUtils.isGIFBlob(blob).then((isGIF) => {
        if (!isGIF) return;
        const prevViewerContainer = $("<div>")
          .addClass("mcmodder-gifviewer-frame")
          .insertAfter(prevImg);
        let viewer: App | undefined;
        if (key === "icon-32x-data") {
          viewer = ctx.getIconViewer("prevSmall");
          if (!viewer) {
            viewer = createApp(GIFViewer, { parent: ctx.parent });
            ctx.setIconViewer("prevSmall", viewer);
          }
        } else if (key === "icon-128x-data") {
          viewer = ctx.getIconViewer("prevLarge");
          if (!viewer) {
            viewer = createApp(GIFViewer, { parent: ctx.parent });
            ctx.setIconViewer("prevLarge", viewer);
          }
        }
        (
          viewer?.mount(prevViewerContainer.get(0)) as InstanceType<typeof GIFViewer> | undefined
        )?.set(blob);
      });
    }
  };
}

export function createClassModifiers(ctx: VerifyModifierContext): ClassModifiers {
  return {
    主要名称: parseClassRawText("name"),
    次要名称: parseClassRawText("ename"),
    缩写名称: parseClassRawText("sname"),
    简介: parseClassRawText("intro"),

    /**
     * 为相关链接提供快速跳转链接。
     *
     * 原始 HTML 范例：
     * ```html
     * <p>[curseforge] {{ link }} ({{ desc }})</p>
     * ```
     */
    相关链接: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      const addLink = (node: JQuery) => {
        node.find("p").each((index, p) => {
          const text = p.textContent;
          const split = text.indexOf("]");
          const bracket = text.lastIndexOf(" (");
          const name = text.slice(1, split);
          const link =
            bracket === -1 ? text.slice(split + 1).trim() : text.slice(split + 1, bracket).trim();
          const desc = bracket === -1 ? "" : ` (${text.slice(bracket + 2, -1)})`;
          p.innerHTML = `[${name}] <a target="_blank" href="${link}">${link}</a>${desc}`;

          data.link ??= {};
          const isCustom = !Utils.isKeyOfObject(Values.siteMap, name);
          data.link![index] = {
            title: isCustom ? "other" : name,
            custom: isCustom ? name : "",
            text: desc,
            href: link,
          };
        });
      };
      addLink(content.previous);
      addLink(content.current);
    },

    模组元素: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      data.category = {};
      content.current
        .text()
        .split("/")
        .forEach((raw) => {
          const name = raw.trim();
          const category = Utils.getKeyValueOfObject(Values.classCategoryNameMap, name);
          if (category !== undefined) {
            const { index, value } = category;
            data.category![index] = value;
          } else {
            console.warn("未知的模组元素: " + name);
          }
        });
    },

    模组标签: parseClassCommaSplitedText("tag"),

    /**
     * 为支持 MC 版本提供编辑版本对比功能，并把「哪些加载器填了版本」解析出来。
     *
     * 审核页的这一行只列出**填了版本**的加载器，因此 `mcversion` 只需要记录出现的加载器；
     * `ClassEditRules.checkPlatform` 正是据此判断「运作方式里勾了、但没有对应版本」。
     * 之前这里只做对比、不写 `data.mcversion`，导致该规则在审核页永远拿不到数据。
     */
    支持MC版本: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      const { current } = PlatformCompareFrame.performCompare(content.previous, content.current);
      // 站点类型把 `mcversion` 声明成「每个加载器都有键」的完整映射，而审核页只列出填了版本的
      // 加载器，所以这里先按普通记录收集，赋值时再收窄。
      const mcversion: Record<string, Record<number, keyof typeof Values.mcVersionMap>> = {};
      Object.entries(current).forEach(([loaderName, versions]) => {
        const loader = Utils.getKeyValueOfObject(Values.loaderID, loaderName);
        if (loader === undefined) {
          return;
        }
        const record: Record<number, keyof typeof Values.mcVersionMap> = {};
        [...versions].forEach((version, index) => {
          record[index] = (Utils.getKeyValueOfObject(Values.reversedMcVersionMap, version) ??
            version) as keyof typeof Values.mcVersionMap;
        });
        mcversion[loader] = record;
      });
      data.mcversion = mcversion;
    },

    /** 为模组封面的外层添加一个容器框，保证表格过窄时内容不会溢出。 */
    模组封面: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      const img = content.row.find("img");
      data["cover-data"] = img.prop("src");
      img.each((_, e) => ctx.appendImgContainer(e));
    },

    删除封面: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      data["cover-delete"] = { 0: content.current.text() === "是" ? "1" : "0" };
    },

    支持平台: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      // 不是非常确定多平台具体是如何展示的，因此我们直接 indexOf
      const text = content.current.text();
      const platform = {} as Required<McmodClassEditorInnerData>["platform"];
      if (text.indexOf("JAVA") >= 0) {
        platform[0] = "1";
      }
      if (text.indexOf("基岩") >= 0) {
        platform[1] = "2";
      }
      data.platform = platform;
    },

    运作方式: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      content.current
        .text()
        .split("/")
        .forEach((raw) => {
          const loader = raw.trim();
          const id = Utils.getKeyValueOfObject(Values.loaderID, loader);
          if (id !== undefined) {
            data.api ??= {};
            data.api![id] = id;
          } else {
            console.warn("未知的运作方式：" + loader);
          }
        });
    },

    /**
     * 为模组关系提供编辑版本对比功能。
     *
     * 原始 HTML 范例：
     * ```html
     * <p><b class="text-primary">通用</b></p>
     * <p>[前置] ID:2021 机械动力 (Create)</p>
     * ```
     */
    模组关系: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      data.relation = RelationCompareFrame.parseAndPerformCompare(
        content.previousText,
        content.currentText,
      );
    },

    MODID: parseClassRawText("modid"),

    /**
     * 原始 HTML 范例：
     * ```html
     * <p>客户端: 需装</p>
     * <p>服务端: 需装</p>
     * ```
     */
    运行环境: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      content.current.children().each((_, e) => {
        const [env, rawOption] = e.textContent.split("：");
        if (rawOption === undefined) {
          return;
        }
        const option = Utils.getKeyValueOfObject(Values.reversedModEnvironmentModeMap, rawOption);
        if (option === undefined) {
          return;
        }
        if (env === "客户端") {
          data["mode-1"] = { [Number(option)]: option };
        } else if (env === "服务端") {
          data["mode-2"] = { [Number(option)]: option };
        }
      });
    },

    追加关键词: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      const keys = content.current
        .text()
        .split("/")
        .map((key) => key.trim());
      data.keys = keys.join(",");
    },

    官方状态: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      const text = content.current.text().trim();
      const status = Utils.getKeyValueOfObject(Values.reversedModStatusMap, text);
      if (status !== undefined) {
        data.status = { 0: status };
      } else {
        console.warn("未知的官方状态: " + text);
      }
    },

    开源状态: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      const text = content.current.text().trim();
      const source = Utils.getKeyValueOfObject(Values.reversedModSourceMap, text);
      if (source !== undefined) {
        data.source = { 0: source };
      } else {
        console.warn("未知的开源状态: " + text);
      }
    },

    /**
     * 解析开源许可信息，并为开源许可中出现的链接文本添加快速跳转。
     *
     * 原始 HTML 范例，注意&lt;b&gt;标签与方括号之间的一个空格，以及方括号与备注括号之间的一个空格，
     * 且类型、链接与备注都是可选字段，为空串时不会显示（连带外周的括号与空格）：
     *
     * ```html
     * <p><b class="text-primary">通用</b></p>
     * <p><b>源码 / 资产 / 构件</b> 声明许可协议为: <b>MIT License</b> 【{{ link }}】 (这里是备注)</p>
     * ```
     */
    开源许可: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      data.license = {};
      let title = "";
      let listIndex = 0;
      let index = 0;
      let currentList: ValueOf<Required<typeof data>["license"]>;
      type License = ValueOf<(typeof currentList)["list"]>;
      content.row.find("p").each((_, p) => {
        const isCurrent = $(p).parents("td").first().get(0) === content.currentCell.get(0);
        const contents = $(p).contents();
        let types: License["type"] = [];
        let isCustomType = false;
        let name: License["name"] = "other";
        let link: License["link"] = "";
        let extras: License["text"] = "";
        if (contents.length === 1 && contents.attr("class") === "text-primary") {
          if (!isCurrent) return;
          title = p.textContent;
          currentList = { title, list: {} };
          data.license![listIndex++] = currentList;
          index = 0;
          return;
        } else {
          contents.each((childIndex, element) => {
            if (
              childIndex === 0 &&
              element.nodeType === Node.ELEMENT_NODE &&
              element.tagName === "B"
            ) {
              if (!isCurrent) return;
              element.textContent
                .split("/")
                .map((type) => type.trim())
                .forEach((rawType) => {
                  const type = Utils.getKeyValueOfObject(Values.reversedLicenseTypeMap, rawType);
                  if (type === undefined) {
                    isCustomType = true;
                  } else {
                    (types as Exclude<typeof types, string>).push(type);
                  }
                });
              if (isCustomType) {
                types = element.textContent;
              }
            } else {
              const prev = element.previousSibling;
              if (
                isCurrent &&
                prev !== null &&
                Utils.isTextNode(prev) &&
                prev.data.endsWith("声明许可协议为: ")
              ) {
                const rawName = element.textContent;
                const mappedName = Utils.getKeyValueOfObject(Values.reversedLicenseMap, rawName);
                if (mappedName === undefined) {
                  console.warn("未知的许可协议: " + rawName);
                } else {
                  name = mappedName;
                }
              }
            }
            if (element.nodeType === Node.TEXT_NODE) {
              const text = element as unknown as Text;
              const linkStartPos = text.data.indexOf(" 【");
              const linkEndPos = text.data.indexOf("】");
              if (linkStartPos >= 0 && linkEndPos > linkStartPos) {
                link = text.data.slice(linkStartPos + 2, linkEndPos);
                const mid = text.splitText(2);
                mid.splitText(link.length);
                Utils.textToAnchor(mid);
              }
              if (isCurrent) {
                const lastText = text.data.slice(linkEndPos + 1);
                if (lastText.startsWith(" (") && lastText.endsWith(")")) {
                  extras = lastText.slice(2, -1);
                }
              }
            }
          });
          if (isCurrent)
            currentList.list[index++] = {
              type: types,
              name,
              link,
              text: extras,
            };
        }
      });
    },

    /**
     * 原始 HTML 范例：
     * ```html
     * <!-- 百科内已收录的作者，注意多个作者间用 <br> 标签分隔 -->
     * <a href="//www.mcmod.cn/author/24402.html" target="_blank" class="text-dark">
     *   <b>重生是希望</b> - <i class="text-muted">RebirthIsHope / Ahrwing</i>
     * </a> (吉祥物)<br>
     * <!-- 新增但尚未被收录的作者（编辑成功后会被自动收录），尚未被收录的作者无法被设置次要名称 -->
     * 花海 (所有者/程序)
     * ```
     */
    "作者/团队": (content: VerifyContent, data: McmodClassEditorInnerData) => {
      data.author = { add: {}, link: {} };
      let index = 0;
      content.current.get(0).childNodes.forEach((node) => {
        if (Utils.isTextNode(node)) {
          let isAdd;
          let name;
          let isCustom;
          const positions: (keyof typeof Values.authorPositionMap)[] = [];
          const text = node.data;
          const bracketL = text.lastIndexOf("(");
          const bracketR = text.lastIndexOf(")");
          if (bracketL < 0 || bracketR < 0) {
            console.warn("作者职位定位失败: " + text);
            return;
          }
          const prev = node.previousSibling;
          if (prev instanceof HTMLAnchorElement) {
            isAdd = false;
            name = Utils.abstractIDFromURL(prev.href, "author").toString();
          } else {
            isAdd = true;
            name = text.slice(0, bracketL).trim();
          }
          const rawPositions = text.slice(bracketL + 1, bracketR);
          rawPositions.split("/").forEach((position) => {
            const id = Utils.getKeyValueOfObject(Values.reversedAuthorPositionMap, position);
            if (id === undefined) {
              // 出现了无法被解析的百科原生职位名称，此时认为该职位为自定义
              isCustom = true;
            } else {
              positions.push(id);
            }
          });
          const extras = {
            ...(isCustom || positions.length === 0 ? undefined : { select: positions }),
            ...(isCustom ? { custom: rawPositions } : undefined),
          };
          if (isAdd) {
            data.author!.add![index++] = {
              name,
              ...extras,
            };
          } else {
            data.author!.link![index++] = {
              id: name,
              ...extras,
            };
          }
        }
      });
    },

    /** 现有编辑检查规则尚无涉及参与活动的条目，故暂时跳过解析。 */
    参与活动: (_content: VerifyContent, data: McmodClassEditorInnerData) => {
      data.activity = { 0: "" };
    },

    模组介绍: (content: VerifyContent, data: McmodClassEditorInnerData) => {
      // 空内容的占位符同样是 `-`，与其它文本字段一致：漏掉这一步会把占位符当成正文，
      // 于是「正文为空」永远不会触发，反而会多出标点与中文检查的提示。
      if (content.current.html() === "-") {
        return;
      }
      data.content = content.current.html();
    },

    "CurseForge Project ID": parseClassCommaSplitedText("cfprojectid"),

    "Modrinth Project ID": parseClassCommaSplitedText("mrprojectid"),
  };
}

export function createItemModifiers(ctx: VerifyModifierContext): ItemModifiers {
  return {
    主要名称: parseItemRawText("name"),
    次要名称: parseItemRawText("ename"),
    资料分类: parseItemRawText("type"),
    注册名: parseItemRawText("regname"),
    最大耐久: parseItemRawText("damage"),
    最大叠加: parseItemRawText("maxstack"),
    元数据: parseItemRawText("metadata"),
    小图标: parseItemImage(ctx, "icon-32x-data"),
    大图标: parseItemImage(ctx, "icon-128x-data"),
    删除封面: parseItemBooleanText("cover-delete"),
    锁定小图标: parseItemBooleanText("icon-32x-lock"),
    锁定大图标: parseItemBooleanText("icon-128x-lock"),
    删除小图标: parseItemBooleanText("icon-32x-delete"),
    删除大图标: parseItemBooleanText("icon-128x-delete"),

    /** 为模组添加快速跳转链接。 */
    来自模组: (content: VerifyContent) => {
      if (ctx.getVerifyInfo()["操作类型"] !== "资料添加") {
        return;
      }
      const modLink = content.currentCell.children("a").attr("href");
      ctx.setVerifyClassID(Utils.abstractIDFromURL(modLink, "class"));
    },

    完整采集工具: (content: VerifyContent, data: McmodItemEditorInnerData) => {
      const links = content.current.find("a");
      if (links.length === 0) {
        return;
      }
      data.tool = {};
      let index = 0;
      links.each((_, link) => {
        const id = Utils.abstractIDFromURL((link as HTMLAnchorElement).href, "item");
        if (Number.isFinite(id)) {
          data.tool![index++] = { id: id.toString() };
        }
      });
    },

    /** 为资料封面的外层添加一个容器框，保证表格过窄时内容不会溢出。 */
    资料封面: (content: VerifyContent, data: McmodItemEditorInnerData) => {
      const img = content.row.find("img");
      data["cover-data"] = img.prop("src");
      img.each((_, e) => ctx.appendImgContainer(e));
    },

    /**
     * 为资料类型添加快速跳转链接。
     * 若属于模组分区自定义资料类型，则只有在本地记录了该模组分区的自定义资料类型的情况下，
     * 链接才会被正确添加，否则会直接跳过。
     */
    资料类型: (content: VerifyContent, data: McmodItemEditorInnerData) => {
      const verifyClassID = ctx.getVerifyClassID();
      content.row.children().each((i, e) => {
        if (i === 0) return;
        const text = e.textContent;
        const type = ctx.parent.configRepository.getItemTypeData(verifyClassID, text);
        if (type === undefined) {
          data.category = { 0: "-1" };
          return;
        }
        if (verifyClassID) {
          e.innerHTML = `<a target="_blank" href="${Utils.getItemTypeURL(
            verifyClassID,
            type.typeID,
          )}">${text}</a>`;
          data.category = { 0: type.typeID.toString() };
        }
      });
    },

    /** 为矿物词典中的各个矿词/标签添加快速跳转与编辑版本对比。 */
    矿物词典: (content: VerifyContent, data: McmodItemEditorInnerData) => {
      data["oredict"] = OredictCompareFrame.parseAndPerformCompare(
        content.previous,
        content.current,
      );
    },

    资料介绍: (content: VerifyContent, data: McmodItemEditorInnerData) => {
      // 与模组介绍同理：`-` 是空内容的占位符
      if (content.current.html() === "-") {
        return;
      }
      data.content = content.current.html();
    },
  };
}

export function createTabModifiers(ctx: VerifyModifierContext): TabModifiers {
  return {
    /** 为合成表 GUI 的外层添加一个容器框，保证表格过窄时内容不会溢出。 */
    合成表可视化: (content: VerifyContent) => {
      content.row.find(".TableContainer").each((_, e) => ctx.appendImgContainer(e));
    },

    合成表源数据: (content: VerifyContent, data: McmodTabEditorInnerData) => {
      // 必须指定为代码块，否则会被末尾附加的
      // `<script type="text/javascript">setItemTableVlaue();</script>` 干扰
      // （另：`setItemTableVlaue()` 在百科原生中用于美化该 JSON 的展示）
      const raw = content.current.find("pre").text();
      let recipe;
      try {
        recipe = JSON.parse(raw) as {
          in_iid?: Record<number, string>;
          in_num?: Record<number, string>;
          in_chance?: Record<number, string>;
          out_iid?: Record<number, string>;
          out_num?: Record<number, string>;
          out_chance?: Record<number, string>;
          fuel_num?: Record<number, string>;
          gui?: string; // (ID:<guiID>) <name> - 来自 (ID:<classID>) <className>
        };
      } catch (e) {
        console.warn("合成表解析失败: ", e);
        return;
      }
      data["slot-in-item"] = recipe.in_iid;
      data["slot-in-number"] = recipe.in_num;
      data["slot-in-chance"] = recipe.in_chance;
      data["slot-out-item"] = recipe.out_iid;
      data["slot-out-number"] = recipe.out_num;
      data["slot-out-chance"] = recipe.out_chance;
      data["slot-fuel-number"] = recipe.fuel_num;
    },

    摆放要求: (content: VerifyContent, data: McmodTabEditorInnerData) => {
      const text = content.current.text().trim();
      if (text === "有序合成") {
        data.orderly = { 0: "0" };
      } else if (text === "无序合成") {
        data.orderly = { 1: "1" };
      } else {
        console.warn("未知的摆放要求: " + text);
      }
    },
  };
}
