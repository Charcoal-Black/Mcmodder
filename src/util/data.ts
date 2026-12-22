import { AnimationFrameScheduler } from "../AnimationFrameScheduler";

/** Windows-1252 在 0x80~0x9F 区间与 Unicode 字符的对应关系，用于还原乱码文本的原始字节 */
const CP1252_CHAR_TO_BYTE: Record<string, number> = {
  "€": 0x80,
  "‚": 0x82,
  ƒ: 0x83,
  "„": 0x84,
  "…": 0x85,
  "†": 0x86,
  "‡": 0x87,
  ˆ: 0x88,
  "‰": 0x89,
  Š: 0x8a,
  "‹": 0x8b,
  Œ: 0x8c,
  Ž: 0x8e,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
  "˜": 0x98,
  "™": 0x99,
  š: 0x9a,
  "›": 0x9b,
  œ: 0x9c,
  ž: 0x9e,
  Ÿ: 0x9f,
};

export function isEqual(a: unknown, b: unknown, vis = new WeakSet<WeakKey>()) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;

  const keysA = Reflect.ownKeys(a);
  const keysB = Reflect.ownKeys(b);
  if (keysA.length !== keysB.length) return false;
  if (vis.has(a) || vis.has(b)) return false;
  vis.add(a);
  vis.add(b);

  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (
      !isEqual(
        (a as Record<PropertyKey, unknown>)[key],
        (b as Record<PropertyKey, unknown>)[key],
        vis,
      )
    )
      return false;
  }
  return true;
}

export function isEmpty(obj: unknown, vis = new WeakSet<WeakKey>()) {
  if (obj === undefined || obj === null || obj === "") return true;

  if (Array.isArray(obj) && obj.some((el) => !isEmpty(el, vis))) return false;

  if (typeof obj !== "object") return false;

  const keys = Reflect.ownKeys(obj);
  if (vis.has(obj)) return true;
  vis.add(obj);
  if (keys.some((key) => !isEmpty((obj as Record<PropertyKey, unknown>)[key], vis))) return false;
  return true;
}

export function simpleDeepCopy<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export function deleteUndefinedProperties(obj: object) {
  getKeys(obj).forEach((key) => {
    if (obj[key] === undefined) delete obj[key];
  });
}

export function deleteEmptyProperties(obj: object) {
  let val;
  getKeys(obj).forEach((key) => {
    val = obj[key];
    if (val === undefined || val === null || (typeof val === "number" && isNaN(val)))
      delete obj[key];
  });
}

export function deleteNullishProperties(obj: object) {
  let val;
  getKeys(obj).forEach((key) => {
    val = obj[key];
    if (!val) delete obj[key];
  });
}

export function isKeyOfObject<T extends object>(obj: T, key: PropertyKey): key is keyof T {
  return Object.hasOwn(obj, key);
}

export function getKeyValueOfObject<
  T extends Readonly<Record<PropertyKey, unknown>>,
  K extends PropertyKey,
>(obj: T, key: K) {
  return obj[key] as ValueOf<T> | undefined;
}

export function getKeys<T extends object>(obj: T) {
  return Object.keys(obj) as (keyof T)[];
}

export function getEntries<T extends object>(obj: T) {
  return Object.entries(obj) as [keyof T, ValueOf<T>][];
}

export function isHTMLElement(node: Node): node is HTMLElement {
  return node.nodeType === Node.ELEMENT_NODE;
}

export function isTextNode(node: Node): node is Text {
  return node.nodeType === Node.TEXT_NODE;
}

export function createRange(l: number, r: number, step = 1) {
  if (!Number.isInteger(l) || !Number.isInteger(r)) {
    throw new Error("端点必须是整数。");
  }
  if (l > r) {
    throw new Error("左端点必须不大于右端点。");
  }
  if (!Number.isInteger(step) || step < 1) {
    throw new Error("步长必须是正整数。");
  }
  return Array.from({ length: (r - l) / step }, (_, i) => i * step + l);
}

export async function blob2Base64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result === "string") resolve(result);
      else resolve("");
    };
    reader.onerror = () => reject;
    reader.readAsDataURL(blob);
  });
}

export function base642Blob(base64: string, defaultMimeType = "application/octet-stream") {
  const mimeType = getBase64MimeType(base64) ?? defaultMimeType;
  const base64Data = removeBase64ImgPrefix(base64)!;
  const binaryString = atob(base64Data);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function fixLatin1Mojibake(text: string) {
  let result = text;
  for (let round = 0; round < 3; round++) {
    const bytes = new Uint8Array(result.length);
    for (let i = 0; i < result.length; i++) {
      const code = result.charCodeAt(i);
      const byte = code <= 0xff ? code : CP1252_CHAR_TO_BYTE[result[i]];
      if (byte === undefined) return result;
      bytes[i] = byte;
    }
    let decoded: string;
    try {
      decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return result;
    }
    if (decoded === result) return result;
    result = decoded;
  }
  return result;
}

export function appendBase64ImgPrefix(v?: string, defaultMimeType?: string) {
  const mimeType = defaultMimeType ?? "image/png";
  if (v && v.slice(0, 11) !== "data:image/") return `data:${mimeType};base64,${v}`;
  return v;
}

export function removeBase64ImgPrefix(v?: string) {
  if (v && v.slice(0, 11) === "data:image/") return v.split(";base64,")[1];
  return v;
}

export function getBase64MimeType(v?: string) {
  if (v === undefined) return undefined;
  if (!v.startsWith("data:")) return undefined;
  const pos = v?.indexOf(";base64,");
  if (pos < 0) return undefined;
  return v.slice(5, pos);
}

export function saveFile(fileName: string, content: string | Blob) {
  const blob = content instanceof Blob ? content : new Blob([content]);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  // 立刻 revoke 会让部分浏览器拿不到内容，等一拍再释放
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

export function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(() => resolve(), ms));
}

export function randStr(length = 32) {
  const dict = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_";
  return Array.from({ length }, () => dict.charAt(Math.floor(Math.random() * dict.length))).join(
    "",
  );
}

const escapeHTMLMap = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#039;",
};

export function escapeHTML(str: string | number) {
  return str
    .toString()
    .replace(/[&<>"']/g, (char) => escapeHTMLMap[char as keyof typeof escapeHTMLMap]);
}

export function regulateFileName(name: string) {
  return name
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/ /g, "_")
    .substring(0, 255);
}

export function debounce<T extends (...args: never[]) => void>(func: T, wait: number) {
  let timeout: ReturnType<typeof setTimeout>;
  return function (this: ThisParameterType<T>, ...args: Parameters<T>) {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      func.apply(this, args);
    }, wait);
  };
}

export function throttle<T extends (...args: never[]) => void>(func: T, wait: number) {
  let lastTime = 0;
  return function (this: ThisParameterType<T>, ...args: Parameters<T>) {
    const now = Date.now();
    if (now - lastTime >= wait) {
      func.apply(this, args);
      lastTime = now;
    }
  };
}

export function animationThrottle<T extends (...args: never[]) => void>(func: T, priority = 0) {
  let isTicking = false;
  return function (this: ThisParameterType<T>, ...args: Parameters<T>) {
    if (!isTicking) {
      AnimationFrameScheduler.add(() => {
        func.apply(this, args);
        isTicking = false;
      }, priority);
      isTicking = true;
    }
  };
}
