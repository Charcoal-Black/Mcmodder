/**
 * 从事件目标/元素反查其所属行的行索引：优先取元素自身 `data-index`，
 * 否则向上查找最近的 `[data-index]` 祖先。右键菜单与行操作据此定位目标行。
 */
export function getElementIndex(target?: EventTarget | Element | JQuery | null) {
  if (!target) return -1;
  const $target = $(target);
  if ($target.data("index") !== undefined) return Number($target.data("index"));
  return Number($target.parents("[data-index]").data("index"));
}
