import { GM_setValue } from "$";
import { HorizontalDraggableFrame } from "../widget/draggable/HorizontalDraggableFrame";
import { Utils } from "../Utils";
import { Values } from "../Values";
import { Init } from "./Init";
import { GeneralEditInit } from "./GeneralEditInit";
import { FieldIndex } from "../fieldindex/FieldIndex.ts";
import { TabEditRecipeDisplay } from "../widget/TabEditRecipeDisplay";
import CheckboxInput from "../vue/components/input/CheckboxInput.vue";
import { createApp } from "vue";

interface CurrentUsed {
  item: string[];
  oredict: string[];
}

export class TabEditInit extends Init {
  itemFieldIndex = new FieldIndex<Item, "registerName">("registerName");
  tagFieldIndex = new FieldIndex<Item, "OredictList">("OredictList", (list) =>
    Utils.parseOredictList(list),
  );
  guiBoundFieldIndex = new FieldIndex<RecipeJsonFrameGuiBound, "guiID">("guiID");
  private isReady = false;
  private guiFrame?: Element;
  private slotFrame?: Element;
  private modID = 1;
  // private modName = "";
  private dependences: number[] = [];
  // private expansions: number[] = [];
  private recipeTable = $();
  private frame = $();
  private recipeFrame?: JQuery;
  private onGuiOpen = async () => {};
  private oredict?: string[];
  private guiLocker = 0;
  private guiLockerToggle?: InstanceType<typeof CheckboxInput>;
  private shapeless = false;
  private mcmodShapelessToggle?: JQuery;
  private readonly isTabAdd = window.location.href.includes("/tab/add/");

  canRun() {
    return this.parent.href.includes("/item/tab/") && !this.parent.href.includes(".html");
  }

  private parseRecipeRegisterName(recipe: Recipe) {
    const work = (recipe: Recipe, idListName: keyof Recipe) => {
      const idList = recipe[idListName] as Record<string, RecipeIngredient> | undefined;
      Object.keys(idList || {}).forEach((key) => {
        const data = idList![key];
        if (data instanceof Array) {
          idList![key] = data.map((id) => {
            const res = this.itemFieldIndex.get(id);
            if (res instanceof Array) {
              return res[0].id.toString();
            }
            return id;
          });
        } else {
          const res = this.itemFieldIndex.get(data);
          if (res instanceof Array) {
            idList![key] = res[0].id.toString();
          }
        }
      });
    };
    const result = Utils.simpleDeepCopy(recipe);
    work(result, "in_id");
    work(result, "out_id");
    return result;
  }

  private splitRecipe(recipe: Recipe /* , targetOutputID: number */) {
    const result: SimpleRecipe[] = [];
    const inputKeys = Object.keys(recipe.in_id || {});
    const outputKeys = Object.keys(recipe.out_id || {});
    const keys = inputKeys.concat(outputKeys);
    const splitIndex = inputKeys.length;
    // const targetOutputStrID = targetOutputID.toString();
    const idExcludedRecipe = Utils.simpleDeepCopy(recipe);
    delete idExcludedRecipe.in_id;
    delete idExcludedRecipe.out_id;

    const work = (keyIndex: number, currentRecipe: Recipe) => {
      // 递归大手子梅开二度
      if (keyIndex >= keys.length) {
        result.push(Object.assign(currentRecipe, idExcludedRecipe) as SimpleRecipe);
        return;
      }
      const key = keys[keyIndex];
      if (keyIndex < splitIndex) {
        const data = recipe.in_id![key];
        const newRecipe = Utils.simpleDeepCopy(currentRecipe);
        if (data instanceof Array) {
          data.forEach((id) => {
            newRecipe.in_id![key] = id;
            work(keyIndex + 1, newRecipe);
          });
        } else {
          newRecipe.in_id![key] = data;
          work(keyIndex + 1, newRecipe);
        }
      } else {
        const data = recipe.out_id![keys[keyIndex]];
        const newRecipe = Utils.simpleDeepCopy(currentRecipe);
        if (data instanceof Array) {
          // if (data.includes(targetOutputStrID)) {
          //   newRecipe.out_id![key] = targetOutputStrID;
          //   work(keyIndex + 1, newRecipe);
          // }
          // else {
          data.forEach((id) => {
            newRecipe.out_id![key] = id;
            work(keyIndex + 1, newRecipe);
          });
          // }
        } else {
          newRecipe.out_id![key] = data;
          work(keyIndex + 1, newRecipe);
        }
      }
    };

    work(0, {
      gui_id: recipe.gui_id,
      in_id: {},
      out_id: {},
    });

    return result;
  }

  private initRecipeSelector() {
    this.recipeFrame = $(`
      <div class="recipe-frame">
        <p class="title">匹配到的配方:</p>
        <div class="tab-content">
          <div id="recipe-item" class="tab-pane active show"></div>
        </div>
      </div>`).appendTo("#item-table-item-frame");
    const recipeContainer = this.recipeFrame.find("#recipe-item");

    // 初始化 guiBoundMap
    const guiBounds: RecipeJsonFrameGuiBound[] =
      this.configs.getAll("guiBound") || Values.defaultGuiBound;
    this.guiBoundFieldIndex.add(guiBounds);

    // 尝试搜索此物品的标签，同时为 ItemDisplay 构造 itemMap 和 tagMap
    const itemFiles: JsonStorage<Item> = this.configs.getAll("mcmodderJsonStorage") ?? {};
    Object.values(itemFiles).forEach((file) => {
      this.itemFieldIndex.add(file);
      this.tagFieldIndex.add(file);
      file.forEach((item) => {
        if (item.id === Number(nItemID)) {
          this.oredict = Utils.parseOredictList(item.OredictList);
        }
      });
    });

    // 将一个复合配方拆解成若干个简单配方，并显示
    const matchedRecipes: SimpleRecipe[] = [];
    const recipeFiles: JsonStorage<Recipe> = this.configs.getAll("mcmodderRecipeJsonStorage") ?? {};
    Object.values(recipeFiles).forEach((file) => {
      file.forEach((recipe) => {
        if (!recipe.out_id) return;
        const parsedRecipe = this.parseRecipeRegisterName(recipe);
        const splitedRecipeList = this.splitRecipe(recipe);
        const splitedParsedRecipeList = this.splitRecipe(parsedRecipe /* , Number(nItemID) */);
        for (const index in splitedRecipeList) {
          const recipe = splitedRecipeList[index];
          const parsedRecipe = splitedParsedRecipeList[index];
          const outputs = Object.values(parsedRecipe.out_id!);
          for (const id of outputs) {
            if (this.isOutputMatches(id)) {
              matchedRecipes.push(recipe);
              const instance = new TabEditRecipeDisplay(this, recipe, parsedRecipe).getInstance();
              instance.addClass("item-table-hover").addClass("mcmodder-tag");
              instance.appendTo(recipeContainer);
              break;
            }
          }
        }
      });
    });
    if (!matchedRecipes.length) {
      this.recipeFrame.find(".title").text("找不到可匹配当前合成表产物的配方...");
    }
  }

  isOutputMatches(id: string) {
    return id === nItemID || this.oredict?.includes(id);
  }

  getTableInputElement(id: string | null, part?: string | number | null) {
    if (part === undefined) {
      return this.recipeTable.find(`[data-multi-id=${id}]`);
    }
    return this.recipeTable.find(`[data-multi-id=${id}][data-part=${part}]`).first();
  }

  private getGuiInputElement(id: string | null, part?: string | number | null) {
    if (part === undefined) {
      return $(`[data-multi-id=${id}]:not(.mcmodder-item-tab-edit-input)`);
    }
    return $(`[data-multi-id=${id}][data-part=${part}]:not(.mcmodder-item-tab-edit-input)`).first();
  }

  private getGui() {
    return Number($("#item-table-gui-select").val());
  }

  async setGui(id: number) {
    if (this.getGui() === id) return;
    let success = false;
    return new Promise<void>((resolve) => {
      this.onGuiOpen = async () => {
        success = true;
        resolve();
      };
      $("#item-table-gui-select").selectpicker("val", id.toString());
      setTimeout(() => {
        if (!success) {
          this.setGui(id).then(() => resolve());
        }
      }, 2e3);
    });
  }

  private readonly slotObserver = new MutationObserver((mutationList) => {
    if (!this.guiFrame || !this.slotFrame) return;
    for (const mutation of mutationList) {
      if (mutation.type === "attributes") {
        const target = mutation.target as HTMLInputElement;
        if (target.className === "value") {
          // this.guiObserver.disconnect();
          this.slotObserver.disconnect();

          this.getTableInputElement(
            target.getAttribute("data-multi-id"),
            target.getAttribute("data-part"),
          )
            .val((mutation.target as HTMLInputElement).value)
            .change();

          this.slotObserver.observe($(".gui")[0], {
            attributes: true,
            childList: true,
            subtree: true,
          });
        }
      }
    }
  });

  private updateCookieByCurrentUsedList() {
    const data: CurrentUsed = {
      item: [],
      oredict: [],
    };
    const itemUsedList = $("#item-used-item"),
      oredictUsedList = $("#item-used-oredict, #item-used-itemtags");
    itemUsedList.find(".item-table-hover").each((_, c) => {
      data.item.push(c.getAttribute("item-id") || "-1");
    });
    oredictUsedList.find(".oredict-table-hover").each((_, c) => {
      data.oredict.push(c.getAttribute("data-oredict-name") || "<Empty>");
    });
    $.cookie("itemTableUsedList", JSON.stringify(data), {
      path: "/",
      expires: 365,
    });
  }

  private setSelectorInfo(containerSelector: string) {
    let pt = 0;
    $(containerSelector).each((_, item) => {
      const target = $(item);
      if (target.hasClass("mcmodder-tag")) return;
      target.addClass("mcmodder-tag");

      if ((item as HTMLElement).style.backgroundColor)
        item.parentNode?.insertBefore(item, item.parentNode.childNodes[pt++]);

      // 显示详细信息
      const img = target.find("img").get(0) as HTMLImageElement;
      const zh = img.alt.split(" (")[0];
      const en = img.alt.replace(zh + " (", "");
      $(`<div>
          <span class="mcmodder-slim-dark zh-name">${target.attr("item-id")}</span>
          <span class="zh-name">${zh}</span>
          <span class="en-name">${en.slice(0, en.length - 1)} [${
            target.attr("data-original-title").split("<b>")[1].split("</b>")[0]
          }]</span>
        </div>
        <a class="delete"><i class="fa fa-trash" /></a>
      `).appendTo(target);
      target.find(".delete").click((e) => {
        const c = parseInt($("#item-used-item-btn").text().split("(")[1].split(")")[0]);
        $("#item-used-item-btn").text(`资料 (${c - 1})`);
        $(".tooltip").remove();
        (e.currentTarget.parentNode as HTMLElement)?.remove();
        this.updateCookieByCurrentUsedList();
      });
      if (target.parent().attr("id") === "item-search-item") target.find(".delete").remove();
    });
  }

  private setAllSelectorInfo() {
    this.setSelectorInfo("#item-search-item > .item-table-hover");
    this.setSelectorInfo("#item-used-item > .item-table-hover");
  }

  private updateTabFrame() {
    this.recipeTable.remove();

    if (!this.guiFrame || !this.slotFrame) return;

    const guiID = this.getGuiID();
    $(".mcmodder-gui-id-display").text(guiID);

    this.frame.find("hr").remove();
    if ($("#mcmodder-tabedit-tip").length) return;
    $(`<span id="mcmodder-tabedit-tip" class="mcmodder-slim-dark">
      提示：巧妙运用
        <strong>Tab</strong> /
        <strong>Enter</strong> /
        <strong>上下方向</strong>
      键能够帮助您更快地填充下列数据~
    </span>`).appendTo(this.guiFrame);

    const input = new Array(Values.MAX_RECIPE_LENGTH).fill(null).map(() => ({
      valid: false,
      id: "",
      number: "",
      numberEditable: false,
      chance: "",
      chanceEditable: false,
      unit: "",
    }));
    const output = new Array(Values.MAX_RECIPE_LENGTH).fill(null).map(() => ({
      valid: false,
      id: "",
      number: "",
      numberEditable: false,
      chance: "",
      chanceEditable: false,
      unit: "",
    }));
    const fuel = new Array(Values.MAX_RECIPE_LENGTH).fill(null).map(() => ({
      valid: false,
      number: "",
      unit: "",
    }));
    const extra = new Array(Values.MAX_RECIPE_LENGTH).fill(null).map(() => ({
      valid: false,
      id: "",
      number: "",
      unit: "",
    }));

    const slotlist = $(".gui").find("input.value");
    const tablist = this.frame.find("> .tab-li");
    slotlist.each((_, _slot) => {
      const slot = $(_slot);
      const value = slot.val().trim();
      const multiName = slot.attr("data-multi-id");
      const dataId = Number(slot.attr("data-part"));
      switch (multiName) {
        case "slot-in-item": {
          input[dataId].id = value;
          input[dataId].valid = true;
          break;
        }
        case "slot-out-item": {
          output[dataId].id = value;
          output[dataId].valid = true;
        }
      }
    });
    tablist.each((_, _tab) => {
      const tab = $(_tab);
      const data = tab.find("input");
      const value = data.val().trim();
      const unit = tab.find("span.text-danger").text() || "";
      const multiName = data.attr("data-multi-id");
      const dataId = Number(data.attr("data-part"));
      switch (multiName) {
        case "slot-in-number": {
          input[dataId].number = value;
          input[dataId].numberEditable = true;
          input[dataId].unit = unit;
          break;
        }
        case "slot-in-chance": {
          input[dataId].chance = value;
          input[dataId].chanceEditable = true;
          break;
        }
        case "slot-out-number": {
          output[dataId].number = value;
          output[dataId].numberEditable = true;
          output[dataId].unit = unit;
          break;
        }
        case "slot-out-chance": {
          output[dataId].chance = value;
          output[dataId].chanceEditable = true;
          break;
        }
        case "slot-fuel-number": {
          fuel[dataId].valid = true;
          fuel[dataId].number = value;
          fuel[dataId].unit = unit;
          break;
        }
        case "slot-power-number": {
          extra[dataId].id = tab.find("p.title").html().split("<span")[0];
          extra[dataId].number = value;
          extra[dataId].valid = true;
          extra[dataId].unit = unit;
        }
      }
    });

    $(".item-table-gui-slot").each((_, e) => {
      const dataType = e.getAttribute("data-type");
      const dataId = e.getAttribute("data-id");
      $(e).append(`<span class="mcmodder-gui-${dataType}">${dataId}</span>`);
    });

    this.recipeTable = $(`<table id="mcmodder-item-tab-edit">`).appendTo(this.guiFrame);
    const recipeTbody = $("<tbody>").appendTo(this.recipeTable);
    $("<tr><td /></tr>").appendTo(recipeTbody);

    $(`<td><strong>物品 ID / 矿物词典 / 物品标签</strong></td>
      <td><strong>数量</strong></td>
      <td><strong>概率 (%)</strong></td>`).appendTo(recipeTbody.children().first());

    let recipeTr, recipeTd, recipeInput;
    for (const i in input) {
      if (!input[i].valid) continue;
      recipeTr = $("<tr>").appendTo(recipeTbody);
      $(`<td class="input-head" data-toggle="tooltip" title="${i} 号材料">
        <strong>
          <i class="fa fa-sign-in" />
          ${i} ${input[i].unit}
        </strong>
      </td>`)
        .appendTo(recipeTr)
        .css("align", "right");

      recipeTd = $("<td>").appendTo(recipeTr);
      $("<input>")
        .appendTo(recipeTd)
        .attr({
          "data-part": i,
          "data-id": i,
          "data-type": "in",
          "data-multi-id": "slot-in-item",
          "data-multi-name": "item-table-data",
          "data-multi-enable": true,
          class: "form-control slot-text slot-text" + i,
        })
        .val(input[i].id);

      recipeTd = $("<td>").appendTo(recipeTr);
      recipeInput = $("<input>")
        .appendTo(recipeTd)
        .attr({
          "data-part": i,
          "data-id": i,
          "data-type": "in",
          "data-multi-id": "slot-in-number",
          "data-multi-name": "item-table-data",
          "data-multi-enable": true,
          class: "form-control slot-text slot-text" + i,
          placeholder: "1",
        })
        .val(input[i].number);
      if (!input[i].numberEditable)
        recipeInput
          .attr({
            title: "此材料不可设置消耗数量。",
            disabled: "disabled",
          })
          .css("cursor", "no-drop");

      recipeTd = $("<td>").appendTo(recipeTr);
      recipeInput = $("<input>")
        .appendTo(recipeTd)
        .attr({
          "data-part": i,
          "data-id": i,
          "data-type": "in",
          "data-multi-id": "slot-in-chance",
          "data-multi-name": "item-table-data",
          "data-multi-enable": true,
          class: "form-control slot-text slot-text" + i,
          placeholder: "100",
        })
        .val(input[i].chance);
      if (!input[i].chanceEditable)
        recipeInput
          .attr({
            title: "此材料不可设置消耗概率。",
            disabled: "disabled",
          })
          .css("cursor", "no-drop");
    }

    $("#item-table-gui-frame > .tab-li").hide();
    $(".tips").remove();

    for (const i in output) {
      if (!output[i].valid) continue;
      recipeTr = $("<tr>").appendTo(recipeTbody);
      $(`<td class="output-head" data-toggle="tooltip" title="${i} 号成品">
        <strong>
          <i class="fa fa-sign-out" />
          ${i} ${output[i].unit}
        </strong>
      </td>`)
        .appendTo(recipeTr)
        .css("align", "right");

      recipeTd = $("<td>").appendTo(recipeTr);
      $("<input>")
        .appendTo(recipeTd)
        .attr({
          "data-part": i,
          "data-id": i,
          "data-type": "out",
          "data-multi-id": "slot-out-item",
          "data-multi-name": "item-table-data",
          "data-multi-enable": true,
          class: "form-control slot-text slot-text" + i,
        })
        .val(output[i].id);

      recipeTd = $("<td>").appendTo(recipeTr);
      recipeInput = $("<input>")
        .appendTo(recipeTd)
        .attr({
          "data-part": i,
          "data-id": i,
          "data-type": "out",
          "data-multi-id": "slot-out-number",
          "data-multi-name": "item-table-data",
          "data-multi-enable": true,
          class: "form-control slot-text slot-text" + i,
          placeholder: "1",
        })
        .val(output[i].number);
      if (!output[i].numberEditable)
        recipeInput
          .attr({
            title: "此材料不可设置产出数量。",
            disabled: "disabled",
          })
          .css("cursor", "no-drop");

      recipeTd = $("<td>").appendTo(recipeTr);
      recipeInput = $("<input>")
        .appendTo(recipeTd)
        .attr({
          "data-part": i,
          "data-id": i,
          "data-type": "out",
          "data-multi-id": "slot-out-chance",
          "data-multi-name": "item-table-data",
          "data-multi-enable": true,
          class: "form-control slot-text slot-text" + i,
          placeholder: "100",
        })
        .val(output[i].chance);
      if (!output[i].chanceEditable)
        recipeInput
          .attr({
            title: "此材料不可设置产出概率。",
            disabled: "disabled",
          })
          .css("cursor", "no-drop");
    }

    for (const i in fuel) {
      if (!fuel[i].valid) continue;
      recipeTr = $("<tr>").appendTo(recipeTbody);
      $(`<td class="fuel-head" data-toggle="tooltip" title="燃料">
        <strong>
          <i class="fa fa-fire" />
          ${i} ${fuel[i].unit}
        </strong>
      </td>`)
        .appendTo(recipeTr)
        .css("align", "right");

      $("<td>").appendTo(recipeTr);

      recipeTd = $("<td>").appendTo(recipeTr);
      $("<input>")
        .appendTo(recipeTd)
        .attr({
          "data-part": 1,
          "data-id": 1,
          "data-type": "fuel",
          "data-multi-id": "slot-fuel-number",
          "data-multi-name": "item-table-data",
          "data-multi-enable": true,
          class: "form-control slot-text slot-text1",
          placeholder: "1",
        })
        .val(fuel[i].number);
    }

    for (const i in extra) {
      if (!extra[i].valid) continue;
      recipeTr = $("<tr>").appendTo(recipeTbody);

      $("<td>")
        .appendTo(recipeTr)
        .attr("align", "right")
        .html(`<strong>${extra[i].id}: ${extra[i].unit}</strong>`);

      $("<td>").appendTo(recipeTr);

      recipeTd = $("<td>").appendTo(recipeTr);
      $("<input>")
        .appendTo(recipeTd)
        .attr({
          "data-part": i,
          "data-multi-id": "slot-power-number",
          "data-multi-name": "item-table-data",
          "data-multi-enable": true,
          class: "form-control slot-text slot-text" + i,
        })
        .val(extra[i].number);
    }

    this.recipeTable.find("input").addClass("mcmodder-item-tab-edit-input");

    const guiNote = $("b")
      .filter((_, c) => $(c).text() === "使用此GUI时注意事项:")
      .parent()
      .addClass("mcmodder-gui-alert");
    let guiNoteHTMLContent = "";
    guiNote.contents().each((i, c) => {
      if (i < 2) return;
      if (c.nodeType == Node.TEXT_NODE) guiNoteHTMLContent += $(c).text();
      else guiNoteHTMLContent += c.outerHTML;
    });
    guiNote.html("<strong>[注意事项]</strong>").attr({
      "data-toggle": "tooltip",
      "data-html": true,
      "data-original-title": guiNoteHTMLContent,
    });
    Utils.updateAllTooltip();

    recipeTbody
      // .on("mouseenter", "input", e => this.onInputMouseenter(e))
      // .on("mouseleave", "input", e => this.onInputMouseleave(e))
      .on("change", "input", (e) => this.onInputChange(e))
      .on("keydown", "input", (e) => this.onInputKeydown(e));
    this.parent.page.updateItemTooltip();
    this.slotObserver.disconnect();
    this.slotObserver.observe($(".gui")[0], {
      attributes: true,
      childList: true,
      subtree: true,
    });
    this.guiLockerToggle?.setCurrentValue(guiID === this.guiLocker);
    if (this.shapeless && this.isTabAdd) {
      this.mcmodShapelessToggle?.click();
    }
    this.onGuiOpen();
  }

  // private onInputMouseenter(e: JQueryMouseEventObject) {

  // }

  // private onInputMouseleave(e: JQueryMouseEventObject) {

  // }

  private onInputChange(e: JQueryKeyEventObject) {
    const c = $(e.currentTarget);
    const v = c.val().trim();
    const valueInput = this.getGuiInputElement(c.attr("data-multi-id"), c.attr("data-part"));
    valueInput.val(v);
    if (c.attr("data-multi-id").indexOf("-item") > -1) {
      if (!isNaN(Number(v))) {
        valueInput.parent().children().eq(1).css("background-image", Utils.getImageURLByItemID(v));
      }
    }

    if (c.attr("data-multi-id") === "slot-out-item") {
      let flag = false;
      const submitButton = $("#edit-submit-button");
      this.getGuiInputElement("slot-out-item").each((_, i) => {
        if (flag) return;
        const e = (i as HTMLInputElement).value;
        if (e) {
          if (e != nItemID && !isNaN(Number(e))) {
            nItemID = e;
            submitButton.attr("edit-id", e);
            Utils.commonMsg(`当前页面已自动换绑至物品 ID:${e} ~`);
          }
          flag = true;
        }
      });
    }
  }

  private onInputKeydown(e: JQueryKeyEventObject) {
    const target = e.currentTarget as HTMLInputElement;
    if (e.keyCode === 13) {
      let col = 0;
      for (const i in target.parentNode?.parentNode?.childNodes)
        if (target.parentNode.parentNode?.childNodes[Number(i)]?.childNodes[0] === target) {
          col = Number(i);
          break;
        }
      for (const i in target.parentNode?.parentNode?.parentNode?.childNodes)
        if (
          target.parentNode.parentNode.parentNode?.childNodes[Number(i)]?.childNodes[col]
            ?.childNodes[0] === target
        ) {
          (
            target.parentNode.parentNode.parentNode?.childNodes[parseInt(i) + (e.shiftKey ? -1 : 1)]
              ?.childNodes[col]?.childNodes[0] as HTMLInputElement
          )?.focus();
          return;
        }
    } else if (e.keyCode === 38 || e.keyCode === 40) {
      let num;
      if (target.value.trim() != "") num = Number(target.value.trim());
      else num = Number(target.getAttribute("placeholder"));
      if (!isNaN(num)) {
        e.preventDefault();
        if (e.shiftKey)
          num = Math.floor(num * Math.pow(2, 39 - e.keyCode)); // *2, /2
        else num += 39 - e.keyCode; // +1, -1
        $(target).val(num).change();
      }
    }
  }

  run() {
    this.frame = $("#item-table-gui-frame");
    const gui = this.frame.find(".gui");
    if (gui.length) {
      this.work();
    }
    new MutationObserver((mutationList) => {
      mutationList.forEach((mutation) => {
        mutation.addedNodes?.forEach((node) => {
          if (
            node.nodeType === Node.ELEMENT_NODE &&
            (node as HTMLElement).classList.contains("gui")
          ) {
            if (!this.isReady) this.work();
            this.updateTabFrame();
          }
        });
      });
    }).observe(this.frame.get(0), {
      childList: true,
      subtree: true,
    });

    this.initRecipeSelector();
  }

  work() {
    this.isReady = true;
    new GeneralEditInit(this.parent).run();
    this.guiFrame = this.frame.get(0);
    this.slotFrame = this.frame.find(".gui").get(0);
    $("#edit-page-2").attr("class", "tab-pane active");
    $(".swiper-container").remove();
    if (!this.guiFrame) return;
    // this.guiObserver.observe(this.guiFrame, { childList: true, subtree: true });

    const ingredientSelectFrame = $("<div>");
    const ingredientSelectWindow = $('<div class="mcmodder-horizontal-window">').appendTo(
      ingredientSelectFrame,
    );
    const tabEditHorizontalDivider = new HorizontalDraggableFrame(
      "tabEditHorizontalDivider",
      this.configs,
      {},
      $(".common-menu-area").get(0) as HTMLElement,
      {
        initPos: 0.5,
        leftCollapseThreshold: 0,
        rightCollapseThreshold: 0.7,
        leftDraggableLimit: 0.3,
      },
    );
    tabEditHorizontalDivider.bindLeft($(".common-menu-area > .tab-content"));
    tabEditHorizontalDivider.bindRight(ingredientSelectFrame);
    const ingredientSelector = $("#edit-page-1 > .tab-ul > .tab-li").first().children();
    ingredientSelector.appendTo(ingredientSelectWindow);
    this.parent.page.updateScreenAttachedFrame(ingredientSelectWindow.get(0) as HTMLElement);
    setTimeout(() => {
      this.parent.page.updateScreenAttachedFrame(ingredientSelectWindow.get(0) as HTMLElement);
    }, 1e3);

    this.modID = Number(
      $(".common-nav li:not(.line):nth-child(5) a")
        .first()
        .prop("href")
        .split("/class/")[1]
        .split(".html")[0],
    );
    // this.modName = $(".common-nav li:not(.line):nth-child(5) a").text();

    // v1.6 更新后，前置/拓展模组信息仅记录模组 ID，旧信息全部删除
    GM_setValue("modDependences", "");
    GM_setValue("modExpansions", "");

    this.dependences =
      this.configs.getAsNumberList("modDependences_v2", this.modID.toString()) ?? [];
    // this.expansions = this.configs.getAsNumberList(this.modID, "modExpansions_v2");
    if (this.configs.getSettings("tabSelectorInfo")) {
      const mutationCallback: MutationCallback = (_mutationList, itemSearchObserver) => {
        itemUsedObserver.disconnect();
        itemSearchObserver.disconnect();
        this.setAllSelectorInfo();
        itemSearchObserver.observe($(".item-search").get(0), {
          childList: true,
          subtree: true,
        });
        if ($("#item-used-item").length)
          itemUsedObserver.observe($(".item-used-list").get(0), {
            childList: true,
            subtree: true,
          });

        // 可拖动
        $("#item-used-item")
          .sortable({
            distance: 30,
            containerSelector: "#item-used-item",
            itemPath: "> .item-table-hover",
            itemSelector: "div",
            opacity: 0.5,
            revert: true,
            stop: () => this.updateCookieByCurrentUsedList(),
          })
          .disableSelection();
      };
      const itemSearchObserver = new MutationObserver(mutationCallback);
      const itemUsedObserver = new MutationObserver(mutationCallback);
      this.setAllSelectorInfo();
      itemSearchObserver.observe($(".item-search").get(0), {
        childList: true,
        subtree: true,
      });
      if ($("#item-used-item").length)
        itemUsedObserver.observe($(".item-used-list").get(0), {
          childList: true,
          subtree: true,
        });
    }

    // 隐藏自定义矿词/标签功能
    $(".title")
      .filter((_, c) => c.textContent === PublicLangData.item_tab.custom.title + ":")
      .hide()
      .next()
      .hide();
    $("hr").hide();

    // 显示当前合成表 ID
    const guiIdDisplay = $(`
      <div class="badge badge-sm">
        当前合成表 ID = 
        <span class="mcmodder-gui-id-display">?</span>
      </div>
    `);
    guiIdDisplay.appendTo($("#item-table-gui-select").parent());
    Utils.addClickCopyEvent(guiIdDisplay, "当前合成表 ID ", () => guiIdDisplay.children().text());

    // 快速设置GUI
    const guiLockerContainer = $("<div>").appendTo($("#item-table-gui-select").parent());
    this.guiLocker = Number(this.configs.getSettings("guiLocker"));
    this.guiLockerToggle = createApp(CheckboxInput, {
      title: "锁定当前 GUI",
      value: false,
      onSuccessfulChange: (info: InputValidInfo<boolean>) => {
        const guiID = this.getGuiID();
        const newLockerID = info.final ? guiID : 0;
        this.configs.setSettings("guiLocker", newLockerID);
        this.guiLocker = newLockerID;
      },
      id: "mcmodder-gui-lock",
      withLabel: true,
      withTooltip:
        "开始添加合成表时，自动将 GUI 设置为当前所使用的 GUI。修改现有的合成表不会触发此特性。",
    }).mount(guiLockerContainer.get(0)) as InstanceType<typeof CheckboxInput>;
    if (this.guiLocker > 0) {
      setTimeout(() => this.setGui(this.guiLocker), 1e3);
    }

    // 应用无序
    const shapelessContainer = $("<div>").appendTo($("#edit-page-2 .tab-li").first());
    this.shapeless = this.configs.getSettings("shapelessLocker") ?? false;
    this.mcmodShapelessToggle = $("#item-table-data-orderly-1");
    createApp(CheckboxInput, {
      title: "锁定无序",
      value: this.shapeless,
      onSuccessfulChangeCallback: (info: InputValidInfo<boolean>) => {
        const l = info.final ?? false;
        this.shapeless = l;
        this.configs.setSettings("shapelessLocker", l);
        if (l && !this.mcmodShapelessToggle!.attr("checked")) {
          this.mcmodShapelessToggle!.click();
        }
      },
      id: "mcmodder-shapeless-lock",
      withLabel: true,
      withTooltip:
        "开始添加合成表时，自动将摆放要求设置为无序合成。修改现有的合成表不会触发此特性。",
    }).mount(shapelessContainer.get(0));

    // 编辑记忆列表
    /*$(".item-used-frame .item-table-hover").on("contextmenu", function (e) {
      e.preventDefault();
      let l = JSON.parse($.cookie("itemTableUsedList")).item.filter(item => parseInt(item) != parseInt($(this).attr("item-id")));
      $.cookie("itemTableUsedList", JSON.stringify(l), {expires: 365, path: "/"});
      getItemTableUsed();
    });*/

    // GTCEu 编辑提示
    if (this.modID === 5343) {
      const gtceuAlert = $(".tab-ul > p.text-danger");
      gtceuAlert.html(
        gtceuAlert.html().replace(
          "使用 GTCEu 中对应的材料",
          `<a data-toggle="tooltip" data-original-title="轻触插入备注" style="font-size: unset; text-decoration: underline;">
        使用 GTCEu 中对应的材料
      </a>`,
        ),
      );
      $(".tab-ul p.text-danger a").click(() => {
        const s = "使用 GTCEu 中对应的材料。";
        const note = $("textarea[placeholder='备注..']");
        note.val(note.val().replace(s, ""));
        note.val(`${s}\n${note.val()}`);
        Utils.commonMsg("成功将此提示插入备注中~");
      });
      this.dependences.concat([2524, 1171, 327]); // GCYL, GTCE, GT5
    }
  }

  private getGuiID() {
    return Number($("#item-table-gui-select").val());
  }
}
