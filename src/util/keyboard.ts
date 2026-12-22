import { isMac } from "./runtime";

export function getXplatCtrlCombinationKey(keyCode: number | string | Key): Key {
  if (typeof keyCode === "string") {
    keyCode = keyCode.toUpperCase().charCodeAt(0);
  }
  if (typeof keyCode === "number") {
    keyCode = { keyCode };
  }
  if (isMac()) {
    keyCode.metaKey = true;
  } else {
    keyCode.ctrlKey = true;
  }
  return keyCode;
}

export function keyToRawList(e: Key) {
  // if (!(e instanceof Object)) e = JSON.parse(e);
  if (!e.key && !e.keyCode) return [];
  const k = [];
  let c;
  if (e.ctrlKey) k.push(isMac() ? "Control" : "Ctrl");
  if (e.shiftKey) k.push("Shift");
  if (e.altKey) k.push(isMac() ? "Option" : "Alt");
  if (e.metaKey) k.push(isMac() ? "Command" : "Meta");
  if (!e.key || !["Control", "Shift", "Alt", "Meta"].includes(e.key)) {
    if (e.keyCode) {
      if ((e.keyCode >= 65 && e.keyCode <= 90) || (e.keyCode >= 98 && e.keyCode <= 123))
        c = String.fromCharCode(e.keyCode).toUpperCase();
      else if (e.keyCode >= 48 && e.keyCode <= 57) c = String.fromCharCode(e.keyCode);
      else c = e.key;
    } else c = e.key;
    k.push(c);
  }
  return k;
}

export function keyToString(e: Key) {
  const list = keyToRawList(e);
  if (!list.length) return "未指定";
  return list.join(" + ");
}

export function keyToHTML(e: Key) {
  const list = keyToRawList(e);
  const mac = isMac();
  const HTMLList = list.map((data) => {
    if (mac) {
      switch (data) {
        case "Ctrl":
        case "Control":
          data = "⌃‌";
          break;
        case "Shift":
          data = "⇧";
          break;
        case "Alt":
        case "Option":
          data = "⌥";
          break;
        case "Meta":
        case "Command":
          data = "⌘";
      }
    }
    return `<kbd>${data}</kbd>`;
  });
  return HTMLList.join("");
}

export function isKeyMatch(a: Key, b: Key) {
  // b需要匹配a
  if (!Object.keys(a).length) return false;
  if (a.ctrlKey && !b.ctrlKey) return false;
  if (a.shiftKey && !b.shiftKey) return false;
  if (a.altKey && !b.altKey) return false;
  if (a.metaKey && !b.metaKey) return false;
  if (a.keyCode && b.keyCode) {
    let keyCodeA = a.keyCode;
    let keyCodeB = b.keyCode;
    if (keyCodeA >= 98 && keyCodeA <= 123) keyCodeA -= 32;
    if (keyCodeB >= 98 && keyCodeB <= 123) keyCodeB -= 32;
    if (keyCodeA !== keyCodeB) return false;
  }
  return true;
}
