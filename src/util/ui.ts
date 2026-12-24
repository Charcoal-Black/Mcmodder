import { Values } from "../Values";

/** 打开 QQ 互联的 OAuth 登录窗口 */
export function toQzoneLogin() {
  window.open(
    `${Values.hostname}/plugs/loginConnect/qqConnect/oauth/index.php`,
    "TencentLogin",
    "width=755,height=515,menubar=0,scrollbars=0,resizable=0,status=1,titlebar=0,toolbar=0,location=1",
  );
}

/** 弹出统一样式的消息提示（优先使用百科的 `common_msg`，否则回退到 `swal`） */
export function commonMsg(message: string, isok: boolean = true, title: string = "") {
  const defaultTitle = isok ? "提示" : "错误";
  if (typeof common_msg === "function") {
    common_msg(title || defaultTitle, message, isok ? "ok" : "err");
  } else if (typeof swal === "function") {
    // 使用了 v3 的特殊 swal
    // eslint-disable-next-line
    (swal as any)({
      type: isok ? "success" : "error",
      title: defaultTitle,
      text: message,
      button: false,
      timer: 3e3,
    });
  }
}

/**
 * 基于 SweetAlert2 创建模态框，并支持事件拦截：
 * 当捕获阶段的事件发生在模态框内部时，阻止其继续向外冒泡并交由对应的回调处理。
 */
export function createModal(
  option: SweetAlertOption,
  interceptEvents: Record<string, (ev: Event) => unknown> = {},
) {
  const resp = swal.fire(option).then((value) => {
    Object.entries(events).forEach(([eventName, callback]) => {
      window.removeEventListener(eventName, callback);
    });
    return value;
  });
  const modal = $(".swal2-modal").get(0);
  const events: Record<string, (this: Window, ev: Event) => unknown> = {};
  Object.entries(interceptEvents).forEach(([eventName, callback]) => {
    events[eventName] = (ev: Event) => {
      const target = ev.target;
      if (target instanceof Node && !(target instanceof Document) && modal.contains(target)) {
        ev.stopImmediatePropagation();
        callback(ev);
      }
    };
  });
  Object.entries(events).forEach(([eventName, callback]) => {
    window.addEventListener(eventName, callback, true);
  });
  return resp;
}

/** 转发到百科原生的 `showTaskTip`，弹出任务/成就提示 */
export function showTaskTip(
  imageUrl: string,
  title: string,
  text: string,
  achieveTime: string,
  progress: number,
  rewardExp: number | string,
) {
  showTaskTip(imageUrl, title, text, achieveTime, progress, rewardExp);
}

/** 当前用户组是否可以进入通用后台 */
export function hasAdminAccess(permission: Permission) {
  return permission === "editor" || permission === "manager" || permission === "admin";
}

/** 当前用户是否满足百科免验证码提交编辑的条件：主站等级 ≥ Lv.5 或是任意模组编辑员或更高权限 */
export function canSubmitWithoutCaptcha(lv: number, permission: Permission) {
  return lv >= 5 || hasAdminAccess(permission);
}

/** 当前用户组是否可以进入模组区审核，且可以通过/退回编辑（即并非只是审核助理） */
export function hasVerifyOperateAccess(permission: Permission) {
  return permission === "manager" || permission === "admin";
}

/** 当前用户组是否可以进入模组区审核（包括审核助理） */
export function hasVerifyAccess(permission: Permission) {
  return hasAdminAccess(permission);
}

/**
 * 高亮指定 jQuery 节点：添加 `mcmodder-mark-<color>` 类，可滚动到视口并在超时后移除高亮。
 *
 * @param jQueryNode 要高亮的目标节点。
 * @param color 高亮颜色，限 `gold`/`pink`/`aqua`/`greenyellow` 之一。
 * @param timeout 高亮持续毫秒数；`0`（默认）表示不自动移除。
 * @param scrollIntoView 是否先将节点平滑滚动到视口中央。
 */
export function highlight(jQueryNode: JQuery, color = "gold", timeout = 0, scrollIntoView = false) {
  const validColor = ["gold", "pink", "aqua", "greenyellow"];
  if (!validColor.includes(color)) {
    console.error(`Highlight color parameter must be within: [${validColor.join(", ")}]`);
    return;
  }
  const className = `mcmodder-mark-${color}`;
  jQueryNode.addClass(className);
  if (scrollIntoView)
    jQueryNode.get(0).scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  if (timeout > 0) setTimeout(() => jQueryNode.removeClass(className), timeout);
}

/** 获取元素（或给定的矩形）相对文档的绝对坐标（含滚动偏移） */
export function getAbsolutePos(node: Element | DOMRect) {
  const rect = "toJSON" in node ? node : node.getBoundingClientRect();
  return {
    x: window.scrollX + rect.left,
    y: window.scrollY + rect.top,
  };
}

/**
 * 向指定文档的 head 注入 `<style>`，可用 `id` 去重。
 *
 * 可直接传入 CSS 文本，或传对象形式。
 */
export function addStyle(value: string): void;

export function addStyle(options: {
  /** 要注入的 CSS 文本。 */
  value: string;
  /** 样式标签的 id；若该 id 已存在则跳过注入。 */
  id?: string;
  /** 目标文档（默认当前 document，如编辑器 iframe 可传其 `document`）。 */
  doc?: Document;
}): void;

export function addStyle(options: string | { value: string; id?: string; doc?: Document }) {
  const value = typeof options === "string" ? options : options.value;
  const id = typeof options === "string" ? "" : (options.id ?? "");
  const doc = typeof options === "string" ? document : (options.doc ?? document);
  if (id && doc.getElementById(id)) return;
  const style = $('<style type="text/css">').appendTo($("head", doc)).html(value);
  if (id) style.attr("id", id);
}

/** 向指定位置注入 `<script>`（内联 `content` 或外部 `src`），不等待加载结果。 */
export function addScript(options: {
  /** 挂载 `<script>` 的宿主元素。 */
  loc: HTMLElement;
  /** 内联脚本内容（与 `src` 二选一）。 */
  content?: string | null;
  /** 外部脚本地址（与 `content` 二选一，以 async 方式加载）。 */
  src?: string;
  /** 脚本类型（默认 `"text/JavaScript"`）。 */
  type?: string;
}) {
  const { loc, content, src, type } = options;
  const script = document.createElement("script");
  script.type = type ? type : "text/JavaScript";
  if (content) script.innerHTML = content;
  else if (src) {
    script.src = src;
    script.async = true;
  }
  loc.appendChild(script);
}

/** 按 `src` 或内联 `content` 加载脚本，返回加载完成/失败的 Promise，可用 `id` 去重。 */
export function loadScript(options: {
  /** 挂载 `<script>` 的宿主元素。 */
  loc: HTMLElement;
  /** 内联脚本内容（与 `src` 二选一）。 */
  content?: string | null;
  /** 外部脚本地址（与 `content` 二选一）。 */
  src?: string | null;
  /** 脚本类型（默认 `"text/JavaScript"`）。 */
  type?: string | null;
  /** 标签 id；若目标文档中已存在该 id 则直接 resolve。 */
  id?: string;
  /** 超时毫秒数；默认不限制，失败或超时会移除脚本标签。 */
  timeout?: number;
}) {
  const { loc, content, src, type, id, timeout = 0 } = options;
  if (id && loc.ownerDocument.getElementById(id)) {
    return new Promise<void>((resolve) => {
      resolve();
    });
  }
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.type = type ? type : "text/JavaScript";
    if (id) script.id = id;
    const inline = content !== undefined && content !== null;
    if (inline) script.textContent = content;
    else if (src) {
      script.src = src;
      script.async = true;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (error?: Error) => {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      if (error) {
        script.remove();
        reject(error);
      } else {
        resolve();
      }
    };
    script.onload = () => finish();
    script.onerror = () => finish(new Error(`脚本加载失败：${src ?? id ?? "内联脚本"}`));
    if (timeout > 0) {
      timer = setTimeout(() => finish(new Error(`脚本加载超时：${src}`)), timeout);
    }
    loc.appendChild(script);
    // 内联脚本在 appendChild 时同步执行，浏览器不会为它触发 load 事件（模块脚本同理），
    // 因此直接视为加载完成；否则等待内联脚本的调用方会永久挂起。
    if (inline) finish();
  });
}

/** 并行加载多个外部脚本，全部完成后 resolve。 */
export function loadScripts(options: {
  /** 挂载 `<script>` 的宿主元素。 */
  loc: HTMLElement;
  /** 待加载的外部脚本地址列表。 */
  srcs: string[];
  /** 脚本类型（默认 `"text/JavaScript"`）。 */
  type?: string | null;
  /** 标签 id（多个脚本共享同一 id，先到先得）。 */
  id?: string;
}) {
  const { loc, srcs: srcList, type, id } = options;
  return Promise.all(srcList.map((src) => loadScript({ loc, src, type, id })));
}

/** 判断元素是否通过 `display: none` 隐藏 */
export function isNodeHidden(node: Element | JQuery) {
  if ($(node).css("display") === "none") return true;
  return false;
}

/** 将按钮置为加载中状态（禁用并追加 spinner 图标） */
export function setButtonLoadingState(node: Element | JQuery) {
  $(node)
    .addClass("disabled")
    .attr("disabled", "true")
    .append(`<i class="fa fa-pulse fa-spinner">`);
}

/** 取消按钮的加载中状态（恢复可用并移除 spinner 图标） */
export function cancelButtonLoadingState(node: Element | JQuery) {
  $(node).removeClass("disabled").removeAttr("disabled").find("i:last-child").remove();
}

/**
 * 为节点绑定点击复制到剪贴板的事件，复制成功后弹出提示。
 *
 * @param node 要绑定复制事件的节点（同时会加上 `mcmodder-copyable` 类）。
 * @param typeName 被复制内容的类型名，用于提示文案（如「物品名称」）。
 * @param copyData 要复制的内容；若不传则复制节点的 `textContent`。可传函数以在点击时惰性取值。
 */
export function addClickCopyEvent(
  node: JQuery,
  typeName: string,
  copyData?: string | number | (() => string | number),
) {
  node.addClass("mcmodder-copyable").click((e) => {
    const text =
      typeof copyData === "function" ? copyData() : copyData || e.currentTarget.textContent;
    navigator.clipboard.writeText(text.toString());
    commonMsg(`${typeName}已成功复制到剪贴板~ (${text})`);
  });
}

/** 刷新页面上所有 `data-toggle="tooltip"` 元素的 tooltip */
export function updateAllTooltip() {
  return $().tooltip
    ? $('[data-toggle="tooltip"]').tooltip({
        // animation: false,
        // delay: { show: 200 }
      })
    : null;
}
