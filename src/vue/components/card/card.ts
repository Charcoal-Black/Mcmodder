import { computed } from "vue";
import { Utils } from "../../../Utils.ts";
import type { ColumnOptions, TableAcceptable } from "../../../types/table";

/** 具体卡片主体组件的公共 props：卡片壳（GenericCard）把生效数据与列配置传给主体 */
export interface CardProps<T extends TableAcceptable> {
  /** 原始行数据 */
  content: T;
  /** 未保存的单元格编辑 */
  edited?: Partial<T>;
  /** 归一化后的展示列配置 */
  columnOptions: ColumnOptions<T>;
  /** 数据版本：内容或未保存编辑变化时递增，驱动派生展示重新计算 */
  revision: number;
}

/** 卡片主体共用的生效数据计算：原始 content + 未保存 edited 覆盖 */
export function useCardState<T extends TableAcceptable>(props: CardProps<T>) {
  const state = computed(() => {
    void props.revision;
    const edited = props.edited as Record<string, unknown> | undefined;
    const data = (edited ? { ...props.content, ...edited } : props.content) as Record<
      string,
      unknown
    >;
    return { data, edited };
  });
  return { state };
}

export function toText(value: unknown) {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : String(value);
}

export function toIconSrc(value: unknown) {
  if (typeof value !== "string" || !value) return "";
  return Utils.appendBase64ImgPrefix(value) ?? "";
}

/** 按展示列渲染字段值：与表格单元格的 displayRule 语义保持一致 */
export function renderCardField<T extends TableAcceptable>(
  data: Record<string, unknown>,
  key: string,
  columnOptions: ColumnOptions<T>,
) {
  const raw = data[key];
  const displayRule = columnOptions[key]?.displayRule;
  if ((!displayRule || displayRule.length < 2) && (raw === undefined || raw === null)) {
    return '<span class="text-muted">∅</span>';
  }
  const content = displayRule?.(raw, data as Partial<T>) ?? raw;
  if (content === undefined || content === null) {
    return '<span class="text-muted">∅</span>';
  }
  if (typeof content === "string") return content;
  if (typeof content === "number") return String(content);
  if (typeof content === "object") {
    const node = (content as JQuery)[0];
    return node?.outerHTML ?? "";
  }
  return String(content);
}

/** 隐藏原始 JSON 中的图标 Base64，仅保留长度提示 */
function hideRawIcon(key: string, value: unknown) {
  if ((key === "smallIcon" || key === "largeIcon") && typeof value === "string" && value) {
    const base64 = Utils.removeBase64ImgPrefix(value) ?? value;
    return `<base64 ${base64.length} chars>`;
  }
  return value;
}

/** 生成卡片底部「原始 JSON」的文本（图标 Base64 用占位符替代） */
export function getCardRawJson<T extends TableAcceptable>(content: T, edited?: Partial<T>) {
  const data = edited ? { ...content, ...edited } : content;
  try {
    return JSON.stringify(data, hideRawIcon, 2) ?? "{}";
  } catch {
    return String(data);
  }
}
