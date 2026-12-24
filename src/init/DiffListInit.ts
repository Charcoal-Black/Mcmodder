import { createApp, type App } from "vue";
import { Utils } from "../Utils";
import TextComparator from "../vue/components/TextComparator.vue";
import { getTextComparatorContent } from "../vue/components/textComparatorContent";
import { enhanceDiffTable } from "../widget/compare/DiffTableEnhancer";
import { Init } from "./Init";

interface DiffStep {
  newer: string;
  older: string;
  editorUid: number;
  editorName: string;
  description: string;
  time: string;
}

interface DiffBlock {
  block: JQuery;
  textA?: string;
  textB?: string;
}

export class DiffListInit extends Init {
  /** 单次最多展开的相邻改动对数，避免首尾多选时产生大量串行请求 */
  private static readonly maxCompareSteps = 50;
  private readonly comparatorApps: App[] = [];
  private comparing = false;
  private cancelRequested = false;
  private cancelCurrentRequest?: () => void;

  canRun() {
    return !!(
      this.parent.href.includes("/diff/") &&
      this.parent.href.includes("/list/") &&
      this.configs.getSettings("multiDiffCompare")
    );
  }

  run() {
    const button = $(
      '<button class="btn btn-sm btn-dark" id="diff-multicompare-btn">批量对比选中项</button>',
    );
    const frame = $('<div class="mcmodder-multicompare-frame"></div>');
    button.insertAfter(".difference-top");
    frame.insertAfter(button);
    button.on("click", () => {
      void this.compareSelected(button, frame).catch((error: unknown) => {
        console.error("批量对比失败", error);
        Utils.commonMsg("批量对比失败，详见控制台。", false);
      });
    });
  }

  private clearCompare(frame: JQuery) {
    for (const app of this.comparatorApps) app.unmount();
    this.comparatorApps.length = 0;
    frame.empty();
  }

  private async compareSelected(button: JQuery, frame: JQuery) {
    if (this.comparing) return;
    const checkboxes = $("input[name='diff-compare-box']");
    const values: string[] = [];
    const selected: { index: number }[] = [];
    checkboxes.each((index, element) => {
      const input = element as HTMLInputElement;
      values.push(input.value);
      if (input.checked) selected.push({ index });
    });
    if (selected.length < 2) {
      Utils.commonMsg(PublicLangData.difference_list.warning.empty, false);
      return;
    } else if (selected.length > 2) {
      Utils.commonMsg(PublicLangData.difference_list.warning.limit, false);
      return;
    }
    selected.sort((a, b) => a.index - b.index);
    const startIndex = selected[0].index;
    const endIndex = selected[1].index;
    const stepCount = endIndex - startIndex;
    if (stepCount < 1) return;
    if (stepCount > DiffListInit.maxCompareSteps) {
      Utils.commonMsg(
        `一次最多对比 ${DiffListInit.maxCompareSteps} 次改动，请缩小选择范围。`,
        false,
      );
      return;
    }

    const type = $("#diff-compare-btn").attr("data-type") || "class";
    const steps: DiffStep[] = [];
    for (let i = startIndex; i < endIndex; i++) {
      const cells = checkboxes.eq(i).closest("tr").children("td");
      steps.push({
        newer: values[i],
        older: values[i + 1],
        editorUid: Utils.getCenterUIDFromURL(cells.eq(1).find("a").attr("href")),
        editorName: cells.eq(1).text().trim(),
        description: cells.eq(2).text().trim(),
        time: cells.eq(3).text().trim(),
      });
    }

    this.comparing = true;
    this.cancelRequested = false;
    const buttonText = button.text();
    button.prop("disabled", true).addClass("disabled").text("正在对比...");
    let completed = 0;
    try {
      this.clearCompare(frame);
      const status = $('<div class="mcmodder-multicompare-status"></div>').appendTo(frame);
      const statusText = $("<span></span>").appendTo(status);
      const cancelButton = $(
        '<button type="button" class="btn btn-sm btn-light">取消</button>',
      ).appendTo(status);
      cancelButton.on("click", () => {
        this.cancelRequested = true;
        cancelButton.prop("disabled", true);
        statusText.text("正在取消...");
        this.cancelCurrentRequest?.();
      });
      try {
        for (let i = 0; i < steps.length; i++) {
          if (this.cancelRequested) break;
          const step = steps[i];
          statusText.text(`正在获取第 ${i + 1} / ${steps.length} 次改动...`);
          const url = `${this.parent.hostname}/${type}/diff/${step.newer}-${step.older}.html`;
          try {
            const html = await this.requestDiff(url);
            if (this.cancelRequested) break;
            const { block, textA, textB } = this.buildDiffBlock(step, url, html, i, steps.length);
            frame.append(block);
            enhanceDiffTable(block.find(".difference-table"));
            if (textA !== undefined && textB !== undefined) {
              const container = block.find(".mcmodder-multicompare-text").get(0);
              if (container) {
                const app = createApp(TextComparator, { parent: this.parent, textA, textB });
                app.mount(container);
                this.comparatorApps.push(app);
              }
            }
            completed++;
          } catch (error) {
            if (this.cancelRequested) break;
            frame.append(this.buildErrorBlock(step, url, error, i, steps.length));
          }
        }
      } finally {
        status.remove();
      }
    } finally {
      button.prop("disabled", false).removeClass("disabled").text(buttonText);
      this.comparing = false;
      this.cancelCurrentRequest = undefined;
      if (this.cancelRequested) {
        $('<div class="mcmodder-multicompare-status"></div>')
          .text(`已取消，已加载 ${completed} / ${steps.length} 次改动。`)
          .appendTo(frame);
      }
    }
  }

  private requestDiff(url: string): Promise<string> {
    const { promise, resolve, reject } = Promise.withResolvers<string>();
    let settled = false;
    let timer = 0;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      this.cancelCurrentRequest = undefined;
      callback();
    };
    this.cancelCurrentRequest = () => finish(() => reject(new Error("已取消")));
    timer = window.setTimeout(() => finish(() => reject(new Error("请求超时"))), 30000);
    this.parent.web
      .createRequest(
        {
          url,
          method: "GET",
          timeout: 30000,
          onerror: () => finish(() => reject(new Error("网络请求失败"))),
          ontimeout: () => finish(() => reject(new Error("网络请求超时"))),
        },
        "批量对比改动",
        true,
      )
      .then((resp) => {
        finish(() => {
          if (resp.status >= 400) {
            reject(new Error(`HTTP ${resp.status}`));
          } else if (!resp.responseText) {
            reject(new Error("响应内容为空"));
          } else {
            resolve(resp.responseText);
          }
        });
      })
      .catch((error: unknown) => {
        finish(() => reject(error instanceof Error ? error : new Error(String(error))));
      });
    return promise;
  }

  private buildHeader(step: DiffStep, url: string, index: number, total: number) {
    const header = $('<div class="mcmodder-multicompare-header"></div>');
    $('<span class="mcmodder-multicompare-index"></span>')
      .text(`${(index + 1).toLocaleString()} / ${total.toLocaleString()}`)
      .appendTo(header);
    const title = $('<div class="mcmodder-multicompare-title"></div>').appendTo(header);
    if (step.editorUid && step.editorName) {
      $(document.createTextNode("由")).appendTo(title);
      const span = $('<span class="mcmodder-multicompare-editor"></span>').appendTo(title);
      $("<a>")
        .attr({
          target: "_blank",
          href: Utils.getCenterURL(step.editorUid),
        })
        .text(step.editorName)
        .appendTo(span);
    }
    if (step.time) {
      $(document.createTextNode("编辑于")).appendTo(title);
      $('<span class="mcmodder-multicompare-time"></span>').text(step.time).appendTo(title);
    }
    $(document.createTextNode("。")).appendTo(title);
    $('<a class="mcmodder-multicompare-link" target="_blank" rel="noopener"></a>')
      .attr("href", url)
      .text("查看原对比页")
      .appendTo(header);
    return header;
  }

  private buildDiffBlock(
    step: DiffStep,
    url: string,
    html: string,
    index: number,
    total: number,
  ): DiffBlock {
    const $doc = $(new DOMParser().parseFromString(html, "text/html"));
    const $frame = $doc.find(".difference-frame").first();
    if (!$frame.length) throw new Error("返回页面中没有改动内容");

    const block = $('<section class="mcmodder-multicompare-item"></section>');
    block.append(this.buildHeader(step, url, index, total));
    if (step.description) {
      $('<p class="mcmodder-multicompare-desc text-info"></p>')
        .text(`改动说明：${step.description}`)
        .appendTo(block);
    }

    const table = $frame.find(".difference-table").first();
    if (table.length) {
      const wrap = $('<div class="difference-info mcmodder-multicompare-table-wrap"></div>');
      wrap.append(table.clone()).appendTo(block);
    }

    const oldContent = $frame.find(".difference-content-right").first();
    const newContent = $frame.find(".difference-content-left").first();
    if (oldContent.length && newContent.length) {
      const textA = getTextComparatorContent(oldContent);
      const textB = getTextComparatorContent(newContent);
      if (textA || textB) {
        $('<div class="mcmodder-multicompare-text"></div>').appendTo(block);
        return { block, textA, textB };
      }
    }
    if (!table.length) {
      $('<div class="mcmodder-multicompare-empty">此改动没有可显示的差异内容。</div>').appendTo(
        block,
      );
    }
    return { block };
  }

  private buildErrorBlock(
    step: DiffStep,
    url: string,
    error: unknown,
    index: number,
    total: number,
  ) {
    const block = $(
      '<section class="mcmodder-multicompare-item mcmodder-multicompare-error-item"></section>',
    );
    block.append(this.buildHeader(step, url, index, total));
    const message = error instanceof Error ? error.message : String(error);
    $('<div class="mcmodder-multicompare-error"></div>')
      .text(`获取失败：${message}`)
      .appendTo(block);
    return block;
  }
}
