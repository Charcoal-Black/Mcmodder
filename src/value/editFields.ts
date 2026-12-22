import { omitKey } from "../CollectionUtils";

export const classEditFields = {
  activity: "参与活动",
  api: "运作方式",
  author: "作者/团队",
  category: "模组元素",
  cfprojectid: "CurseForge Project ID",
  content: "模组介绍",
  "cover-data": "模组封面",
  "cover-delete": "删除封面",
  ename: "次要名称",
  intro: "简介",
  keys: "追加关键词",
  license: "开源许可",
  link: "相关链接",
  mcversion: "支持MC版本",
  "mode-1": "运行环境",
  "mode-2": "运行环境",
  modid: "MODID",
  mrprojectid: "Modrinth Project ID",
  name: "主要名称",
  platform: "支持平台",
  relation: "模组关系",
  sname: "缩写名称",
  source: "开源状态",
  status: "官方状态",
  tag: "模组标签",
} as const satisfies Record<keyof McmodClassEditorInnerData, string>;

export const classEditVerifyTableFields = {
  mode: "运行环境" as const,
  ...omitKey(classEditFields, ["mode-1", "mode-2"]),
};

export const versionEditFields = {
  content: "日志正文",
  mcversion: "MC版本",
  name: "MOD版本号",
  updatetime: "更新日期",
} as const satisfies Partial<Record<keyof McmodVersionEditorInnerData, string>>;

export const versionEditVerifyTableFields = versionEditFields;

export const itemEditFields = {
  content: "资料介绍",
  "cover-data": "资料封面",
  "cover-delete": "删除封面",
  name: "主要名称",
  ename: "次要名称",
  type: "资料分类",
  category: "资料类型",
  "icon-32x-data": "小图标",
  "icon-32x-lock": "锁定小图标",
  "icon-32x-delete": "删除小图标",
  "icon-128x-data": "大图标",
  "icon-128x-lock": "锁定大图标",
  "icon-128x-delete": "删除大图标",
  tool: "完整采集工具",
  oredict: "矿物词典",
  regname: "注册名",
  damage: "最大耐久",
  maxstack: "最大叠加",
  metadata: "元数据",
} as const satisfies Partial<Record<keyof McmodItemEditorInnerData, string>>;

export const itemEditVerifyTableFields = itemEditFields;

export const tabEditFields = {
  visualization: "合成表可视化",
  startver: "开始版本",
  endver: "结束版本",
  orderly: "摆放要求",
  others: "模组要求",
  text: "备注",
  source: "合成表源数据",
} as const;

export const tabEditVerifyTableFields = tabEditFields;

export const postEditFields = {
  copyright: "著作权",
  content: "教程正文",
  "cover-data": "教程封面",
  "cover-delete": "删除封面",
  relation: "关联分区",
  owned: "教程权限",
  name: "教程标题",
} as const satisfies Partial<Record<keyof McmodPostEditorInnerData, string>>;

export const postEditVerifyTableFields = postEditFields;

export const authorEditFields = {
  "avatar-type": "头像",
  "avatar-value": "头像",
  content: "作者介绍",
  link: "相关连接",
  member: "团队成员",
  name: "名称",
  team: "是否为团队",
} as const satisfies Partial<Record<keyof McmodAuthorEditorInnerData, string>>;

export const authorEditVerifyTableFields = {
  avatar: "头像" as const,
  ...omitKey(authorEditFields, ["avatar-type", "avatar-value"]),
};
