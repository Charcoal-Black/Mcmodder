/**
 * `turndown-plugin-gfm` 没有随包发布类型声明，官方也没有 `@types` 包。
 * 运行时由 `src/util/cdnAsset.ts` 从 CDN 注入 UMD 全局 `turndownPluginGfm`。
 * 这里只声明实际用到的插件函数，签名与 `@types/turndown` 的 `TurndownService.Plugin` 对齐。
 * 该包只保留类型声明；运行时从 CDN 加载，dev 与 build 行为一致。
 */
declare module "turndown-plugin-gfm" {
  import type TurndownService from "turndown";

  export function gfm(turndownService: TurndownService): void;
  export function tables(turndownService: TurndownService): void;
  export function strikethrough(turndownService: TurndownService): void;
  export function taskListItems(turndownService: TurndownService): void;
}
