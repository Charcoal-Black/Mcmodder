/** 提取正文对比文本：忽略站点菜单、标签占位与脚本，`-` 视为空内容。 */
export function getTextComparatorContent(node: JQuery): string {
  if (node.html() === "-") return "";
  return node
    .contents()
    .filter(
      (_, child) =>
        !/^[\s\n]*$/.test(child.textContent) &&
        child.tagName !== "SCRIPT" &&
        !(
          child instanceof Element &&
          (child.classList.contains("common-text-menu") ||
            child.classList.contains("common-tag-ban"))
        ),
    )
    .toArray()
    .map((element) => element.textContent)
    .join("\n");
}
