import { defineConfig, loadEnv, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import monkey from "vite-plugin-monkey";

// 开发期补丁：让 Firefox 的 Private Network Access 预检通过。
// 宿主页面是 https://*.mcmod.cn（公网源），dev server 在 http://127.0.0.1（本地地址空间），
// Firefox 会先发一个 OPTIONS 预检并要求响应带 `Access-Control-Allow-Private-Network: true`，
// 预检失败就表现为「已拦截跨源请求…（原因：CORS 请求未能成功）。状态码：(null)」。
// vite 自带的 cors 中间件在插件的 configureServer 钩子之前注册，并会直接结束预检请求，
// 所以 vite-plugin-monkey 里设置该响应头的中间件来不及生效（只对非预检请求有效）。
// 这里把预检响应插到 cors 中间件之前，仅在 serve 模式生效。
const devPrivateNetworkAccess: Plugin = {
  name: "dev-private-network-access",
  apply: "serve",
  configureServer(server) {
    server.middlewares.stack.unshift({
      route: "",
      handle(req, res, next) {
        if (req.method !== "OPTIONS") return next();
        res.setHeader("access-control-allow-origin", "*");
        res.setHeader("access-control-allow-methods", "GET,HEAD,OPTIONS");
        res.setHeader(
          "access-control-allow-headers",
          req.headers["access-control-request-headers"] ?? "*",
        );
        res.setHeader("access-control-max-age", "86400");
        res.setHeader("access-control-allow-private-network", "true");
        res.statusCode = 204;
        res.end();
      },
    });
  },
};

// 用户脚本元数据单独提出来：dev 期要用它算哈希给客户端模块打缓存戳（见下方说明）。
const userscriptMeta = {
  name: "Mcmodder-MC百科辅助工具",
  author: "Charcoal-Black",
  version: "2.4.5",
  description: "Mcmodder",
  license: "AGPL-3.0",
  icon: "https://www.mcmod.cn/static/public/images/favicon.ico",
  namespace: "http://www.mcmod.cn/",
  "run-at": "document-start",
  match: ["https://*.mcmod.cn/*"],
  exclude: [
    "https://i.mcmod.cn/*",
    "https://api.mcmod.cn/*",
    "https://help.mcmod.cn/*",
    "https://www.mcmod.cn/v2/*",
    "https://play.mcmod.cn/add/*",
    "https://www.mcmod.cn/tools/cbcreator/*",
    "https://www.mcmod.cn/tools/achievements/*",
    "https://www.mcmod.cn/tools/almanacs/*",
    "https://www.mcmod.cn/tools/secretcode/*",
    "https://www.mcmod.cn/tools/introuble/*",
    "https://*.mcmod.cn/ueditor/*",
    "https://www.mcmod.cn/script/*",
    "https://www.mcmod.cn/item/aspects/*",
  ],
  grant: [
    "unsafeWindow",
    "GM_cookie",
    "GM_registerMenuCommand",
    "GM_openInTab",
    "GM_setValue",
    "GM_getValue",
    "GM_deleteValue",
    "GM_addValueChangeListener",
    "GM_xmlhttpRequest",
  ],
  connect: [
    "mcmod.cn",
    "www.curseforge.com",
    "api.modrinth.com",
    "raw.githubusercontent.com",
    "hub.gitmirror.com",
    "supabase.co",
    "kjghwgrbawdtatyrrxin.supabase.co",
    "mcmodder.114514256.xyz",
    "fastly.jsdelivr.net",
    "cdn.jsdelivr.net",
    "cdn.jsdelivr.net.cn",
  ],
  require: [
    "https://registry.npmmirror.com/turndown/7.2.4/files/dist/turndown.js",
    "https://fastly.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.js",
    "https://registry.npmmirror.com/three/0.160.0/files/build/three.min.js",
    "https://registry.npmmirror.com/opentype.js/1.3.4/files/dist/opentype.min.js",
  ],
} as const;

/** 32 位 FNV-1a 哈希，用于给 dev 期模块 URL 打缓存戳 */
const hashString = (text: string) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
};

/**
 * dev 期缓存击穿：vite-plugin-monkey 的 dev 客户端（`vite-plugin-monkey/dist/client`）里写死了
 * `__MONKEY_WINDOW_KEY__` —— 那是「用户脚本注释块」的哈希。Tampermonkey 沙箱与页面 realm 靠它对齐：
 * 已安装的脚本执行 `document[该 key] = 沙箱 window`，实时下发的客户端则按同一个 key 去取 GM API。
 *
 * 只要改了 userscript 元数据（@require / @match / @grant …），哈希就会变。可 Vite 的依赖预打包把
 * 该文件钉死在 `?v=<预打包 hash>` 这个 URL 上（该 hash 只由 lockfile 与部分配置决定，**不含**
 * userscript 元数据），响应头还是 `Cache-Control: max-age=31536000,immutable` —— URL 不变而内容变了，
 * 浏览器便一直沿用旧副本，于是「已安装脚本」与「实时模块」对不上号：
 * `GM_info` / `GM_getValue` 等**全部**变成 undefined（不报错、极难排查，重装脚本与重启 dev 都无效，
 * 只能硬刷新）。
 *
 * 这里把客户端里写死的 key 查找改成**运行时动态查找**（扫 document 上 `__monkeyWindow-` 前缀的属性），
 * 于是即便浏览器还在用旧副本，它也能找到当前已安装脚本挂上来的沙箱 window，问题自愈。
 *
 * 另外把插件名带上元数据哈希：Vite 计算依赖预打包 hash 时会算上插件名列表，改名即换 hash，
 * 客户端模块的 URL 随之变化，浏览器便不会继续沿用旧副本。
 */
const devMonkeyClientCacheBust: Plugin = {
  name: `dev-monkey-client-cache-bust-${hashString(JSON.stringify(userscriptMeta))}`,
  apply: "serve",
  enforce: "post",
  transform(code, id) {
    if (!id.includes("/node_modules/.vite/deps/")) return null;
    if (!code.includes("__monkeyWindow-")) return null;
    return {
      code: code.replace(
        /document\["__monkeyWindow-[^"]+"\]/,
        `(() => { const k = Object.keys(document).find((x) => x.startsWith("__monkeyWindow-")); return k ? document[k] : undefined; })()`,
      ),
      map: null,
    };
  },
};

/**
 * `vue-virtual-scroller` 的兼容补丁。
 *
 * 该库在模块顶层用一段立即执行函数探测 RTL 滚动条方向：先 `document.createElement("div")`，
 * 再 `document.body.appendChild(...)` / `removeChild(...)` 量 `scrollLeft`。本脚本以
 * `document-start` 注入，那时 `<body>` 还没被解析出来（`document.body === null`），
 * 于是模块求值当场抛 `TypeError`，而 ESM 依赖先于 `main.ts` 模块体求值 —— 整个用户脚本会直接失效。
 *
 * 这里把该模块里这两处 `document.body` 兜底成 `document.documentElement`：`document-start` 时它
 * 必然存在，且被量的是一个临时元素，挂在 `<html>` 下与挂在 `<body>` 下对 `scrollLeft` 的结论一致。
 * 该模块里其余的 `document.body` 只出现在比较表达式里（判断「滚动容器是不是 window」），不受影响。
 *
 * 只作用于 `vue-virtual-scroller` 自己的模块（含 dev 期 `node_modules/.vite/deps/` 下的预打包产物）。
 * 若将来升级后库改了这段探测的写法、补丁不再命中，需要重新确认它是否仍在模块顶层碰 `document.body`。
 */
const vueVirtualScrollerDocumentBodyGuard: Plugin = {
  name: "vue-virtual-scroller-document-body-guard",
  enforce: "pre",
  transform(code, id) {
    if (!id.includes("vue-virtual-scroller")) return null;
    if (
      !code.includes("document.body.appendChild(") &&
      !code.includes("document.body.removeChild(")
    ) {
      return null;
    }
    return {
      code: code.replace(
        /document\.body\.(appendChild|removeChild)\(/g,
        "(document.body ?? document.documentElement).$1(",
      ),
      map: null,
    };
  },
};

/**
 * 隧道模式：`MCMODDER_TUNNEL=1 npm run dev`（或写进 `.env.local`，该文件已被 `*.local` 忽略）。
 *
 * 用途：在手机等另一台设备上调试。宿主页是 `https://*.mcmod.cn`，而 vite-plugin-monkey 的 dev
 * 客户端是通过 `<script type="module">` 把 `entry.js` 从 dev server 的源加载进页面的，浏览器只把
 * `localhost` / `127.0.0.1` 视为可信源 —— `http://192.168.x.x:5173` 会被当成混合内容直接拦掉，
 * 所以「`vite --host` + 局域网 IP」在真实站点上跑不起来，必须让 dev server 有一个 https 源：
 *
 * ```bash
 * MCMODDER_TUNNEL=1 npm run dev                                  # 终端 1
 * npx cloudflared tunnel --url http://localhost:5173             # 终端 2，输出临时 https 域名
 * ```
 *
 * 然后在手机浏览器打开隧道域名根路径（安装页会自己带上 `?origin=<隧道源>`），点安装即可。
 * 开启后额外做三件事：
 *
 * - `allowedHosts`：vite 默认只认 localhost，Host 头是 `*.trycloudflare.com` 时否则直接 403；
 * - `strictPort`：端口被占用时不换端口，否则隧道会指向空端口；
 * - 收窄 `fs.deny`：隧道是公网可达的，而 vite 默认把项目根整个开放（`/@fs/` 可读任意文件），
 *   这里挡掉 `supabase/`、`playwright/.auth/`（登录 cookie 快照）、`.agents/` 等本地目录。
 *   默认值（`.env`、`*.crt`/`*.pem`、`.git`）必须原样带上，否则会被整体覆盖掉。
 *   注意这些 glob 是按**绝对路径**匹配的（vite 只给不含 `/` 的模式自动补前缀），所以：
 *   - 相对形式（`xxx/**`）永远不会命中；
 *   - 通配形式（任意层级的 `xxx`）会把 `src/supabase/` 这类同名源码目录一起挡掉，导致 dev 直接坏掉。
 *   因此这里用项目根的绝对路径锚定，只挡仓库根下的那几个目录（dev 从仓库根启动，`process.cwd()` 即根）。
 */
// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const root = process.cwd();
  const tunnel = Boolean(loadEnv(mode, root, "").MCMODDER_TUNNEL);
  return {
    plugins: [
      devPrivateNetworkAccess,
      devMonkeyClientCacheBust,
      vueVirtualScrollerDocumentBodyGuard,
      vue(),
      monkey({
        entry: "src/main.ts",
        userscript: userscriptMeta,
        build: {
          cssSideEffects: (css) => {
            const style = document.createElement("style");
            style.setAttribute("data-mcmodder-vue-css", "");
            style.textContent = css;
            (document.head || document.documentElement).appendChild(style);
          },
          externalGlobals: {
            turndown: "TurndownService",
            "@supabase/supabase-js": "supabase",
            three: "THREE",
            "opentype.js": "opentype",
          },
        },
      }),
    ],
    server: tunnel
      ? {
          allowedHosts: [".trycloudflare.com"],
          strictPort: true,
          fs: {
            deny: [
              ".env",
              ".env.*",
              "*.{crt,pem}",
              "**/.git/**",
              `${root}/supabase/**`,
              `${root}/playwright/**`,
              `${root}/.agents/**`,
              `${root}/smoke/**`,
              `${root}/pr-body.md`,
            ],
          },
        }
      : {},
  };
});
