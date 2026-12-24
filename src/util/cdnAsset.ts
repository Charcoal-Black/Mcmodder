import { monkeyWindow, unsafeWindow } from "$";
import type { Mcmodder } from "../Mcmodder";
import { loadScript } from "./ui";

// 与字体缓存 McmodderFontDB 分库，避免改动既有字体数据；缓存键含依赖版本，升级后自动失效。
const DB_NAME = "McmodderAssetDB";
const DB_VERSION = 1;
const STORE_NAME = "assets";

function openCacheDb(): Promise<IDBDatabase> {
  const { promise, resolve, reject } = Promise.withResolvers<IDBDatabase>();
  let settled = false;
  try {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => {
      if (settled) {
        request.result.close();
        return;
      }
      settled = true;
      resolve(request.result);
    };
    request.onerror = () => {
      if (settled) return;
      settled = true;
      reject(request.error);
    };
    request.onblocked = () => {
      if (settled) return;
      settled = true;
      reject(new Error("IndexedDB 打开被阻塞"));
    };
  } catch (error) {
    settled = true;
    reject(error);
  }
  return promise;
}

export async function getCachedAsset<T>(key: string): Promise<T | null> {
  let db: IDBDatabase | undefined;
  try {
    db = await openCacheDb();
    const { promise, resolve } = Promise.withResolvers<T | null>();
    const tx = db.transaction(STORE_NAME, "readonly");
    const getReq = tx.objectStore(STORE_NAME).get(key);
    getReq.onsuccess = () => resolve((getReq.result as T | undefined) ?? null);
    getReq.onerror = () => resolve(null);
    tx.onerror = () => resolve(null);
    tx.onabort = () => resolve(null);
    return await promise;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function saveCachedAsset<T>(key: string, value: T): Promise<void> {
  let db: IDBDatabase | undefined;
  try {
    db = await openCacheDb();
    const { promise, resolve } = Promise.withResolvers<void>();
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
    await promise;
  } catch {
    /* ignore */
  } finally {
    db?.close();
  }
}

export interface CdnAssetOptions {
  key: string;
  urls: readonly string[];
  parent: Mcmodder;
  /** 防止把错误页或截断响应写入缓存 */
  validate?: (code: string) => boolean;
  timeout?: number;
  message?: string;
}

export async function loadCdnAsset({
  key,
  urls,
  parent,
  validate = (code) => code.length > 0,
  timeout = 30_000,
  message = "加载 CDN 依赖",
}: CdnAssetOptions): Promise<string> {
  const cached = await getCachedAsset<unknown>(key);
  let cachedValid = false;
  if (typeof cached === "string") {
    try {
      cachedValid = validate(cached);
    } catch {
      /* 损坏的缓存值按无效处理 */
    }
  }
  if (cachedValid) return cached as string;
  if (cached) await saveCachedAsset(key, "");

  let lastError: unknown;
  for (const url of urls) {
    const gate = Promise.withResolvers<never>();
    const timer = window.setTimeout(() => gate.reject(new Error(`加载超时：${url}`)), timeout);
    try {
      const response = await Promise.race([
        parent.web.createRequest({ url, method: "GET", timeout }, message, true),
        gate.promise,
      ]).finally(() => window.clearTimeout(timer));
      if (response.status >= 400 || !response.responseText || !validate(response.responseText)) {
        throw new Error(`响应无效：HTTP ${response.status} (${url})`);
      }
      await saveCachedAsset(key, response.responseText);
      return response.responseText;
    } catch (error) {
      lastError = error;
      console.warn(`[mcmodder] CDN 依赖加载失败：${url}`, error);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("CDN 依赖所有镜像均加载失败");
}

/** 沙箱、`monkeyWindow` 与 `unsafeWindow` 可能是不同 realm，逐个查找动态注入的页面全局。 */
export function getPageGlobal<T>(name: string): T | undefined {
  for (const scope of [globalThis, monkeyWindow, unsafeWindow]) {
    const value = (scope as Record<string, unknown> | undefined)?.[name];
    if (value !== undefined) return value as T;
  }
}

// SystemJS 的 module.import 会把 blob: URL 当 CJS 解析（报 Unexpected token 'export'），
// 故用原生动态 import；导入失败清缓存以免下次继续命中坏代码
export async function importCdnModule<T>(options: CdnAssetOptions): Promise<T> {
  const code = await loadCdnAsset(options);
  const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  try {
    const nativeImport = new Function("url", "return import(url)") as (
      url: string,
    ) => Promise<unknown>;
    return (await nativeImport(url)) as T;
  } catch (error) {
    await saveCachedAsset(options.key, "");
    throw error;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const injectedScripts = new Map<string, Promise<void>>();

export function injectCdnScript(options: CdnAssetOptions): Promise<void> {
  const existing = injectedScripts.get(options.key);
  if (existing) return existing;
  const pending = loadCdnAsset(options)
    .then((code) => loadScript({ loc: document.head ?? document.documentElement, content: code }))
    .catch((error) => {
      injectedScripts.delete(options.key);
      throw error;
    });
  injectedScripts.set(options.key, pending);
  return pending;
}
