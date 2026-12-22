import { ensureArray } from "../CollectionUtils";
import { Values } from "../Values";

export function abstractLastFromURL(url: string, typeList: Arrayable<string>) {
  typeList = ensureArray(typeList);
  let res;
  for (const type of typeList) {
    if (url.includes(type)) {
      res = url.split(`/${type}/`)?.[1]?.split(".html")?.[0]?.split("/")?.[0];
      break;
    }
  }
  return res ?? "";
}

export function abstractIDFromURL(url: string, typeList: Arrayable<string>) {
  return Number(abstractLastFromURL(url, typeList));
}

export function getImageURLByItemID(id: number, width = 32, ver = 0) {
  const validSize = [32, 36, 128, 144];
  if (!validSize.includes(width)) {
    console.error(`Image size parameter must be within: [${validSize.join(", ")}]`);
    return "";
  }
  if (!id) return `https://i.mcmod.cn/item/icon/${width}x${width}/0.png?v=${ver}`;
  return `https://i.mcmod.cn/item/icon/${width}x${width}/${Math.floor(id / 1e4)}/${id}.png?v=${ver}`;
}

export function getItemURL(id: number) {
  return `${Values.hostname}/item/${id}.html`;
}

export function getItemTypeURL(classID: number, typeID: number) {
  return `${Values.hostname}/item/list/${classID}-${typeID}.html`;
}

export function getClassURL(id: number) {
  return `${Values.hostname}/class/${id}.html`;
}

export function getModpackURL(id: number) {
  return `${Values.hostname}/modpack/${id}.html`;
}

export function getAuthorURL(id: number) {
  return `${Values.hostname}/author/${id}.html`;
}

export function getOredictURL(oredict: string) {
  return `${Values.hostname}/oredict/${oredict}-1.html`;
}

export function parseOredictList(serialized?: string) {
  if (!serialized) return [];
  const inner =
    serialized.startsWith("[") && serialized.endsWith("]") ? serialized.slice(1, -1) : serialized;
  return inner
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export function getCenterURL(id: number) {
  return `https://center.mcmod.cn/${id}/`;
}

export function getBbsCenterURL(id: number) {
  return `https://bbs.mcmod.cn/center/${id}/`;
}

export function getCenterUIDFromURL(url: string | undefined) {
  const uid = Number(url?.split("//center.mcmod.cn/")[1]?.split("/")[0]);
  return Number.isInteger(uid) && uid > 0 ? uid : 0;
}

export function URLToAnchor(url: string, text?: string) {
  return $("<a>")
    .attr({
      target: "_blank",
      href: url,
    })
    .text(text ?? url);
}

export function textToAnchor(text: Text, data?: string) {
  const link = data ?? text.data;
  try {
    new URL(link);
  } catch {
    return;
  }
  const anchor = document.createElement("a");
  anchor.target = "_blank";
  anchor.href = link;
  anchor.innerText = link;
  text.replaceWith(anchor);
  return anchor;
}
