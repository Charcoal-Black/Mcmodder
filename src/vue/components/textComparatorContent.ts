/**
 * 提取正文对比文本：忽略站点菜单、标签占位、脚本以及脚本注入的标注元素，`-` 视为空内容。
 *
 * 标注元素（链接检查标记、图片本地化提示等）可能由 `MainText` 在对比库异步加载期间插入，
 * 若不排除会混入正文对比结果。
 */
export function getTextComparatorContent(node: JQuery): string {
  if (node.html() === "-") return "";
  const content = node.clone();
  content
    .find(
      "script, .common-text-menu, .common-tag-ban, .mcmodder-link-check, .mcmodder-localize-check",
    )
    .remove();
  return content
    .contents()
    .filter((_, child) => !/^[\s\n]*$/.test(child.textContent))
    .toArray()
    .map((element) => element.textContent)
    .join("\n");
}
