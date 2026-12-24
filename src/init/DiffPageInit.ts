import { createApp } from "vue";
import TextComparator from "../vue/components/TextComparator.vue";
import { enhanceDiffTable } from "../widget/compare/DiffTableEnhancer";
import { Init } from "./Init";

export class DiffPageInit extends Init {
  canRun() {
    return this.parent.href.includes("/diff/") && !this.parent.href.includes("/list/");
  }
  run() {
    const textA = $(".difference-content-right");
    const textB = $(".difference-content-left");
    const comparatorFrame = $("<div>").insertBefore($(".difference-info").first());
    createApp(TextComparator, { parent: this.parent, textA, textB }).mount(comparatorFrame.get(0));

    $(".difference-table").each((_, table) => enhanceDiffTable($(table)));
  }
}
