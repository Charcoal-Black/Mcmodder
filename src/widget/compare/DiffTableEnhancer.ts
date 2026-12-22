import { OredictCompareFrame } from "./OredictCompareFrame";
import { PlatformCompareFrame } from "./PlatformCompareFrame";
import { RelationCompareFrame } from "./RelationCompareFrame";

/** 为改动对比表格中的「模组关系 / 支持MC版本 / 矿物词典」行标记新增与删除。 */
export function enhanceDiffTable($table: JQuery) {
  $table
    .children("tbody")
    .children("tr")
    .each((_, rowElement) => {
      const row = $(rowElement);
      const rowText = row.children("td").first().text().trim();
      if (rowText !== "模组关系" && rowText !== "支持MC版本" && rowText !== "矿物词典") return;
      const prev = row.find("td:nth-child(3) span");
      const next = row.find("td:nth-child(2) span");
      try {
        if (rowText === "模组关系") {
          RelationCompareFrame.parseAndPerformCompare(prev, next);
        } else if (rowText === "支持MC版本") {
          PlatformCompareFrame.performCompare(prev, next);
        } else {
          OredictCompareFrame.parseAndPerformCompare(prev, next);
        }
      } catch (error) {
        console.warn("改动对比表格行增强失败：", rowText, error);
      }
    });
}
