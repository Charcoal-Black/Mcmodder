import { arrayToMap } from "../CollectionUtils";

export const itemDefaultTypeList = [
  // 默认资料类型
  { classID: 0, typeID: 1, text: "物品/方块", icon: "\ue604", color: "#1b9100" },
  { classID: 0, typeID: 2, text: "群系/群落", icon: "\ue61e", color: "#e69a37" },
  { classID: 0, typeID: 3, text: "世界/维度", icon: "\ue62c", color: "#975a0a" },
  { classID: 0, typeID: 4, text: "生物/实体", icon: "\ue643", color: "#0c55b9" },
  { classID: 0, typeID: 5, text: "附魔/魔咒", icon: "\ue6b2", color: "#a239e4" },
  { classID: 0, typeID: 6, text: "BUFF/DEBUFF", icon: "\ue608", color: "#e4393f" },
  { classID: 0, typeID: 7, text: "多方块结构", icon: "\ue662", color: "#810914" },
  { classID: 0, typeID: 8, text: "自然生成", icon: "\ue627", color: "#d91baf" },
  { classID: 0, typeID: 9, text: "绑定热键", icon: "\ue600", color: "#3a6299" },
  { classID: 0, typeID: 10, text: "游戏设定", icon: "\ue628", color: "#4382d8" },
] as const satisfies ItemCustomTypeList;

export const itemTypeIDMap = arrayToMap(itemDefaultTypeList, "typeID");

export const itemCustomTypeList: ItemCustomTypeList = [
  { classID: 683, typeID: 103, text: "工具属性", icon: "fa-shapes", color: "#c300ff" },
  { classID: 3725, typeID: 205, text: "工具属性", icon: "fa-shapes", color: "#c300ff" },
  { classID: 10374, typeID: 230, text: "工具属性", icon: "fa-shapes", color: "#c300ff" },
  { classID: 1111, typeID: 165, text: "元素/要素", icon: "fa-mortar-pestle", color: "#90f" },
  { classID: 1111, typeID: 159, text: "新版已移除", icon: "fa-clock-o", color: "#b56f34" },
  { classID: 1111, typeID: 301, text: "交易", icon: "fa-shopping-cart", color: "#ffd700" },
  { classID: 1111, typeID: 163, text: "技能", icon: "fa-star-of-david", color: "#6cf" },
  { classID: 4869, typeID: 240, text: "版本更新移除", icon: "fa-clock-o", color: "#490404" },
  { classID: 1269, typeID: 277, text: "技能/能力", icon: "fa-magic", color: "#32d4a9" },
  { classID: 513, typeID: 131, text: "工具能力", icon: "fa-tools", color: "#f4d329" },
  { classID: 513, typeID: 190, text: "成就", icon: "fa-star", color: "#00e5f0" },
  { classID: 4869, typeID: 283, text: "成就/进度", icon: "fa-star", color: "#e5ff04" },
  { classID: 10145, typeID: 310, text: "成就/进度", icon: "fa-star", color: "#f60" },
  { classID: 2021, typeID: 191, text: "编辑规范", icon: "fa-book", color: "#000" },
  { classID: 12850, typeID: 246, text: "材料类型", icon: "fa-sitemap", color: "#0a9" },
  { classID: 23974, typeID: 319, text: "材料类型", icon: "fa-sitemap", color: "#0a9" },
];
