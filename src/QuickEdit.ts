import { createApp } from "vue";
import { Utils } from "./Utils";
import ItemEditForm from "./vue/components/form/ItemEditForm.vue";
import type { ComponentExposed } from "vue-component-type-helpers";
import type { Mcmodder } from "./Mcmodder.ts";

export async function quickEdit(parent: Mcmodder, id: number, defaultClassID: number, redoID = 0) {
  const lv: number = parent.configRepository.getProfile("lv");
  const permission: Permission = parent.configRepository.getProfile("permission");
  if (!Utils.canSubmitWithoutCaptcha(lv, permission)) {
    Utils.commonMsg(
      "当前提交编辑需要验证码，暂无法使用快速编辑功能...（免验证码条件：用户主站等级≥Lv.5 或 已是任意模组编辑员或拥有更高权限）",
      false,
    );
    return;
  }
  let data: McmodItemEditorData | undefined;
  try {
    data = await parent.web.getItemEditorData(id, redoID);
    if (data === undefined) throw new Error("未获取到资料信息，请检查登录态与资料编辑权限...");
  } catch (err) {
    Utils.commonMsg(`获取资料详细信息失败... ${err}`, false);
    console.error("[Mcmodder] 获取资料详细信息失败: ", err);
  }
  if (data === undefined) return;
  if (!data["class-id"] && defaultClassID) data["class-id"] = defaultClassID.toString();
  openQuickEdit(parent, data);
}

/** 打开资料快速编辑弹窗，校验并提交编辑载荷 */
function openQuickEdit(parent: Mcmodder, data: McmodItemEditorData) {
  if (typeof $.fn.modal !== "function") {
    Utils.commonMsg("当前页面下无法打开快速编辑弹窗...", false);
    return;
  }

  const container = document.createElement("div");
  container.className = "mcmodder-quick-edit-root";
  const app = createApp(ItemEditForm, { parent, data });
  const form = app.mount(container) as ComponentExposed<typeof ItemEditForm>;
  let submitted = false;
  let pending = false;
  let unmounted = false;
  const unmountApp = () => {
    if (unmounted) return;
    unmounted = true;
    app.unmount();
  };

  const modal = $(`
    <div class="modal fade mcmodder-quick-edit-modal" tabindex="-1" role="dialog" aria-label="快速编辑资料" aria-hidden="true">
      <div class="modal-dialog mcmodder-quick-edit-dialog" role="document">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">快速编辑资料</h5>
            <button type="button" class="close mcmodder-quick-edit-close" aria-label="关闭">
              <span aria-hidden="true">&times;</span>
            </button>
          </div>
          <div class="modal-body"></div>
          <div class="modal-footer">
            <span class="text-danger">直接编辑载荷有风险，不建议不熟悉百科编辑的新手使用，提交须谨慎！</span>
            <button type="button" class="btn btn-secondary mcmodder-quick-edit-cancel">取消</button>
            <button type="button" class="btn btn-primary mcmodder-quick-edit-submit">提交编辑</button>
          </div>
        </div>
      </div>
    </div>
  `);
  modal.find(".modal-body").append(container);
  const closeButton = modal.find(".mcmodder-quick-edit-close");
  const cancelButton = modal.find(".mcmodder-quick-edit-cancel");
  const submitButton = modal.find(".mcmodder-quick-edit-submit");

  const setPending = (value: boolean) => {
    pending = value;
    closeButton.prop("disabled", value);
    cancelButton.prop("disabled", value);
    submitButton.prop("disabled", value).toggleClass("disabled", value);
  };

  closeButton.add(cancelButton).on("click", () => {
    modal.modal("hide");
  });

  modal
    .on("hide.bs.modal", (event) => {
      if (pending) event.preventDefault();
    })
    .on("shown.bs.modal", () => {
      form.refreshCodeMirror();
      form.focus();
    })
    .on("hidden.bs.modal", () => {
      unmountApp();
      modal.remove();
      if (submitted) Utils.commonMsg("资料编辑已提交~");
    });

  submitButton.on("click", async () => {
    if (pending) return;
    const payload = form.prepareSubmit();
    if (!payload) {
      form.focus();
      return;
    }

    setPending(true);
    try {
      let resp;
      try {
        resp = await parent.web.createRequest(
          Utils.createEditRequest(payload),
          `提交快速编辑 #${payload["edit-id"]}`,
        );
      } catch (err) {
        const message = `提交编辑请求失败... (${err instanceof Error ? err.message : String(err)})`;
        form.setSubmitStatus("error", message);
        console.error("[Mcmodder] 快速编辑提交失败: ", err);
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(resp.responseText);
      } catch (err) {
        const message = `编辑提交返回结果解析失败... (${err instanceof Error ? err.message : String(err)})`;
        form.setSubmitStatus("error", message);
        console.error("[Mcmodder] 编辑提交返回结果解析失败: ", err, resp);
        return;
      }

      const rawState = (parsed as { state?: unknown } | null)?.state;
      const state = Number(rawState);
      if (state === 0) {
        submitted = true;
        setPending(false);
        modal.modal("hide");
        return;
      }
      const langMessage = PublicLangData.warning?.inform?.[state];
      const message = langMessage
        ? `编辑提交失败：${langMessage}（错误码 ${state}${
            state === 117
              ? "，百科免验证码要求：用户主站等级 ≥ Lv.5 或是拥有任意模组的编辑员或更高权限，在此之前无法使用快速提交功能"
              : ""
          }）`
        : `编辑提交失败，返回码：${String(rawState)}`;
      form.setSubmitStatus("error", message);
      Utils.commonMsg(message, false);
    } finally {
      if (!submitted) setPending(false);
    }
  });

  modal.appendTo(document.body);
  modal.modal({ show: true, backdrop: "static", keyboard: false });
}
