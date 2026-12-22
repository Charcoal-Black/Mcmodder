export interface RGB {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface HSL {
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

export interface RGBA extends RGB {
  readonly a: number;
}

export interface HSLA extends HSL {
  readonly a: number;
}

/**
 * 调色盘：一组「颜色名 → 颜色值」的映射。
 * 颜色名是最终 CSS 变量的组成部分（如 `background` ⇒ `--mcmodder-color-background`），
 * 颜色值一般为 `#rrggbb` 等字符串，由 `StyleLoader.applyPaletteModifier` 负责展开。
 */
export type Palette = Record<string, string>;

/** 颜色转换器：接收当前颜色与（可选）档号，返回处理后的新颜色。档号供多档修饰区分不同层级（如 `dark1~dark4`） */
export type PaletteConverter = (color: string, tier?: number) => string;

/** 一种修饰：`converter` 为颜色转换函数；`maxTier` 表示要展开几档（设了才传入档号 `tier`） */
export interface PaletteModifier {
  maxTier?: number;
  converter: PaletteConverter;
}

/** 一个修饰步骤：修饰名 → 修饰定义。修饰名会作为前缀追加进变量名（如 `dark`/`transparent`） */
export type PaletteModifierStep = Record<string, PaletteModifier>;

/** 修饰表：按序排列的修饰步骤数组，驱动 `applyPaletteModifier` 的递归展开 */
export type PaletteModifierSchedule = PaletteModifierStep[];
