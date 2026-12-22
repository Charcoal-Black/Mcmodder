import type { ConfigRepository } from "../config/ConfigRepository";
import type { Mcmodder } from "../Mcmodder";
import { Utils } from "../Utils";

interface FontGlyph {
  ha: number;
  x_min: number;
  x_max: number;
  o?: string;
  _cachedOutline?: string[];
}

interface FontData {
  glyphs: Record<string, FontGlyph>;
  ascender: number;
  descender: number;
  underlineThickness: number;
  boundingBox: { xMin: number; xMax: number; yMin: number; yMax: number };
  resolution: number;
}

interface OpenTypeCommand {
  type: string;
  x?: number;
  y?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
}

interface OpenTypeGlyph {
  advanceWidth: number;
  xMin: number;
  xMax: number;
  unicodes?: number[];
  unicode: number;
  path: { commands: OpenTypeCommand[] };
}

interface OpenTypeFont {
  unitsPerEm?: number;
  encoding: { cmap: { glyphIndexMap: Record<number, number> } };
  glyphs: { glyphs: Record<number, OpenTypeGlyph> };
  ascender: number;
  descender: number;
  tables: {
    post: { underlinePosition: number; underlineThickness: number };
    head: { xMin: number; xMax: number; yMin: number; yMax: number };
    name: unknown;
  };
  getEnglishName(name: string): string;
}

interface OpenTypeModule {
  parse(buffer: ArrayBuffer): OpenTypeFont;
}

interface ShapePathLike {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
  bezierCurveTo(cpx1: number, cpy1: number, cpx2: number, cpy2: number, x: number, y: number): void;
  toShapes(): unknown[];
}

interface SplashColor {
  setHSL(h: number, s: number, l: number): SplashColor;
  copy(color: SplashColor): SplashColor;
}

interface SplashMaterial {
  color: SplashColor;
  emissive: SplashColor;
  emissiveIntensity: number;
  dispose(): void;
}

interface SplashGeometry {
  boundingBox: { min: { x: number; y: number }; max: { x: number; y: number } };
  computeBoundingBox(): void;
  center(): void;
  dispose(): void;
}

interface SplashMesh {
  geometry: SplashGeometry;
  material: SplashMaterial;
  rotation: { y: number };
  position: { y: number };
}

interface SplashLight {
  position: { set(x: number, y: number, z: number): void };
}

interface SplashScene {
  add(object: object): void;
}

interface SplashCamera {
  fov: number;
  aspect: number;
  position: { z: number; set(x: number, y: number, z: number): void };
  updateProjectionMatrix(): void;
}

interface SplashRenderer {
  init?(): Promise<void>;
  setSize(width: number, height: number, updateStyle?: boolean): void;
  setPixelRatio(value: number): void;
  setClearColor(color: number, alpha?: number): void;
  render(scene: SplashScene, camera: SplashCamera): void;
  dispose(): void;
}

interface ThreeModule {
  WebGLRenderer?: new (params: Record<string, unknown>) => SplashRenderer;
  WebGPURenderer?: new (params: Record<string, unknown>) => SplashRenderer;
  Scene: new () => SplashScene;
  PerspectiveCamera: new (fov: number, aspect: number, near: number, far: number) => SplashCamera;
  ShapePath: new () => ShapePathLike;
  ExtrudeGeometry: new (shapes: unknown[], parameters?: Record<string, unknown>) => SplashGeometry;
  MeshStandardMaterial: new (parameters: Record<string, unknown>) => SplashMaterial;
  Mesh: new (geometry: SplashGeometry, material: SplashMaterial) => SplashMesh;
  Color: new () => SplashColor;
  AmbientLight: new (color: number, intensity: number) => SplashLight;
  DirectionalLight: new (color: number, intensity: number) => SplashLight;
}

interface SplashRuntime {
  three: ThreeModule;
  renderer: SplashRenderer;
  scene: SplashScene;
  camera: SplashCamera;
  mesh: SplashMesh;
  material: SplashMaterial;
  backend: "webgpu" | "webgl";
}

interface WindowWithGlobals extends Window {
  THREE?: ThreeModule;
  opentype?: OpenTypeModule;
}

type GlobalScope = WindowWithGlobals & { unsafeWindow?: WindowWithGlobals };

const THREE_WEBGPU_URL = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.webgpu.min.js";
const DEFAULT_FONT_URL =
  "https://fastly.jsdelivr.net/npm/@electron-fonts/noto-sans-sc/fonts/NotoSansSC-Regular.ttf";
const FALLBACK_FONT_URLS = [
  DEFAULT_FONT_URL,
  "https://cdn.jsdelivr.net/npm/@electron-fonts/noto-sans-sc/fonts/NotoSansSC-Regular.ttf",
  "https://fastly.jsdelivr.net/gh/google/fonts@main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf",
];
const FONT_DB_NAME = "McmodderFontDB";
const FONT_STORE_NAME = "fonts";

let webgpuThreePromise: Promise<ThreeModule> | null = null;

function getFontFromIndexedDB(url: string): Promise<ArrayBuffer | null> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(FONT_DB_NAME, 1);
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(FONT_STORE_NAME)) {
          db.createObjectStore(FONT_STORE_NAME);
        }
      };
      request.onsuccess = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        const tx = db.transaction(FONT_STORE_NAME, "readonly");
        const getReq = tx.objectStore(FONT_STORE_NAME).get(url);
        getReq.onsuccess = () => resolve((getReq.result as ArrayBuffer | undefined) ?? null);
        getReq.onerror = () => resolve(null);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function saveFontToIndexedDB(url: string, buffer: ArrayBuffer): Promise<void> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(FONT_DB_NAME, 1);
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(FONT_STORE_NAME)) {
          db.createObjectStore(FONT_STORE_NAME);
        }
      };
      request.onsuccess = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        const tx = db.transaction(FONT_STORE_NAME, "readwrite");
        tx.objectStore(FONT_STORE_NAME).put(buffer, url);
        tx.oncomplete = () => resolve();
      };
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function createPaths(
  three: ThreeModule,
  text: string,
  size: number,
  data: FontData,
): ShapePathLike[] {
  const chars = Array.from(text);
  const scale = size / data.resolution;
  const lineHeight =
    (data.boundingBox.yMax - data.boundingBox.yMin + data.underlineThickness) * scale;
  const paths: ShapePathLike[] = [];
  let offsetX = 0;
  let offsetY = 0;

  for (const char of chars) {
    if (char === "\n") {
      offsetX = 0;
      offsetY -= lineHeight;
      continue;
    }
    const ret = createPath(three, char, scale, offsetX, offsetY, data);
    if (ret) {
      offsetX += ret.offsetX;
      paths.push(ret.path);
    }
  }
  return paths;
}

function createPath(
  three: ThreeModule,
  char: string,
  scale: number,
  offsetX: number,
  offsetY: number,
  data: FontData,
): { offsetX: number; path: ShapePathLike } | null {
  const glyph = data.glyphs[char] || data.glyphs["?"];
  if (!glyph) {
    console.error("THREE.Font: character " + char + " does not exist.");
    return null;
  }

  const path = new three.ShapePath();
  let x: number;
  let y: number;
  let cpx: number;
  let cpy: number;
  let cpx1: number;
  let cpy1: number;
  let cpx2: number;
  let cpy2: number;

  if (glyph.o) {
    const outline = glyph._cachedOutline || (glyph._cachedOutline = glyph.o.split(" "));
    for (let i = 0, l = outline.length; i < l;) {
      const action = outline[i++];
      switch (action) {
        case "m":
          x = Number(outline[i++]) * scale + offsetX;
          y = Number(outline[i++]) * scale + offsetY;
          path.moveTo(x, y);
          break;
        case "l":
          x = Number(outline[i++]) * scale + offsetX;
          y = Number(outline[i++]) * scale + offsetY;
          path.lineTo(x, y);
          break;
        case "q":
          cpx = Number(outline[i++]) * scale + offsetX;
          cpy = Number(outline[i++]) * scale + offsetY;
          cpx1 = Number(outline[i++]) * scale + offsetX;
          cpy1 = Number(outline[i++]) * scale + offsetY;
          path.quadraticCurveTo(cpx1, cpy1, cpx, cpy);
          break;
        case "b":
          cpx = Number(outline[i++]) * scale + offsetX;
          cpy = Number(outline[i++]) * scale + offsetY;
          cpx1 = Number(outline[i++]) * scale + offsetX;
          cpy1 = Number(outline[i++]) * scale + offsetY;
          cpx2 = Number(outline[i++]) * scale + offsetX;
          cpy2 = Number(outline[i++]) * scale + offsetY;
          path.bezierCurveTo(cpx1, cpy1, cpx2, cpy2, cpx, cpy);
          break;
      }
    }
  }
  return { offsetX: glyph.ha * scale, path };
}

function parseFontData(
  opentypeLib: OpenTypeModule,
  arraybuffer: ArrayBuffer,
  displayText: string,
): FontData {
  const font = opentypeLib.parse(arraybuffer);
  const round = Math.round;
  const glyphs: Record<string, FontGlyph> = {};
  const scale = 100000 / ((font.unitsPerEm || 2048) * 72);
  const glyphIndexMap = font.encoding.cmap.glyphIndexMap;

  const uniqueChars = Array.from(new Set(displayText + " ?"));
  for (const char of uniqueChars) {
    const codePoint = char.codePointAt(0);
    if (codePoint === undefined) continue;
    const glyphIndex = glyphIndexMap[codePoint];
    if (glyphIndex === undefined) continue;
    const glyph = font.glyphs.glyphs[glyphIndex];
    if (!glyph) continue;

    const token: FontGlyph = {
      ha: round(glyph.advanceWidth * scale),
      x_min: round(glyph.xMin * scale),
      x_max: round(glyph.xMax * scale),
      o: "",
    };
    glyph.path.commands.forEach((command) => {
      if (command.type.toLowerCase() === "c") command.type = "b";
      token.o += command.type.toLowerCase() + " ";
      if (command.x !== undefined && command.y !== undefined) {
        token.o += round(command.x * scale) + " " + round(command.y * scale) + " ";
      }
      if (command.x1 !== undefined && command.y1 !== undefined) {
        token.o += round(command.x1 * scale) + " " + round(command.y1 * scale) + " ";
      }
      if (command.x2 !== undefined && command.y2 !== undefined) {
        token.o += round(command.x2 * scale) + " " + round(command.y2 * scale) + " ";
      }
    });
    if (Array.isArray(glyph.unicodes) && glyph.unicodes.length > 0) {
      glyph.unicodes.forEach((unicode) => {
        glyphs[String.fromCodePoint(unicode)] = token;
      });
    } else {
      glyphs[String.fromCodePoint(glyph.unicode)] = token;
    }
  }

  return {
    glyphs,
    ascender: round(font.ascender * scale),
    descender: round(font.descender * scale),
    underlineThickness: font.tables.post.underlineThickness,
    boundingBox: {
      xMin: font.tables.head.xMin,
      xMax: font.tables.head.xMax,
      yMin: font.tables.head.yMin,
      yMax: font.tables.head.yMax,
    },
    resolution: 1000,
  };
}

async function loadFontBuffer(cacheKey: string, fontUrl: string): Promise<ArrayBuffer> {
  const cached = await getFontFromIndexedDB(cacheKey);
  if (cached) return cached;

  const candidates = Array.from(new Set([fontUrl, ...FALLBACK_FONT_URLS].filter(Boolean)));
  let lastError: unknown;
  for (const url of candidates) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength === 0) throw new Error("Empty font response");
      try {
        await saveFontToIndexedDB(cacheKey, buffer);
      } catch {
        // 缓存失败不影响本次渲染
      }
      return buffer;
    } catch (error) {
      lastError = error;
      console.warn(`字体加载失败 (${url})，尝试下一个来源`, error);
    }
  }

  Utils.commonMsg(`无法从设置的链接 (${fontUrl}) 获取字体数据...`, false);
  throw lastError instanceof Error ? lastError : new Error("Failed to fetch font");
}

async function loadFontData(fontUrl: string, displayText: string): Promise<FontData> {
  const buffer = await loadFontBuffer(fontUrl, fontUrl);

  const globalScope = globalThis as unknown as GlobalScope;
  const opentypeLib =
    (window as WindowWithGlobals).opentype ??
    globalScope.opentype ??
    globalScope.unsafeWindow?.opentype;
  if (!opentypeLib) throw new Error("opentype is not defined");
  return parseFontData(opentypeLib, buffer, displayText);
}

function getGlobalThree(): ThreeModule | undefined {
  const globalScope = globalThis as unknown as GlobalScope;
  return (
    (window as WindowWithGlobals).THREE ?? globalScope.THREE ?? globalScope.unsafeWindow?.THREE
  );
}

async function loadWebGPUThree(parent: Mcmodder): Promise<ThreeModule> {
  if (!webgpuThreePromise) {
    webgpuThreePromise = (async () => {
      const timeout = Promise.withResolvers<never>();
      const timer = window.setTimeout(
        () => timeout.reject(new Error("WebGPU Three.js 加载超时")),
        30000,
      );
      const response = await Promise.race([
        parent.web.createRequest(
          { url: THREE_WEBGPU_URL, method: "GET" },
          "加载 WebGPU Three.js",
          true,
        ),
        timeout.promise,
      ]).finally(() => window.clearTimeout(timer));
      if (response.status >= 400 || !response.responseText) {
        throw new Error(`WebGPU Three.js 加载失败：HTTP ${response.status}`);
      }
      const blob = new Blob([response.responseText], { type: "text/javascript" });
      const blobUrl = URL.createObjectURL(blob);
      try {
        // 静态 import 无法加载运行时从 CDN 取得的模块，这里只能对 blob URL 动态导入
        return (await import(/* @vite-ignore */ blobUrl)) as ThreeModule;
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    })().catch((error) => {
      webgpuThreePromise = null;
      throw error;
    });
  }
  return webgpuThreePromise;
}

function buildSplashScene(three: ThreeModule, displayText: string, fontData: FontData) {
  const scene = new three.Scene();
  const camera = new three.PerspectiveCamera(45, 1, 0.1, 1000);
  camera.position.set(0, 0, 5);

  const ambientLight = new three.AmbientLight(0xffffff, 0.2);
  scene.add(ambientLight);

  const dirLightLeft = new three.DirectionalLight(0xff0040, 2.0);
  dirLightLeft.position.set(-10, 0, 0);
  scene.add(dirLightLeft);

  const dirLightRight = new three.DirectionalLight(0x0080ff, 2.0);
  dirLightRight.position.set(10, 0, 0);
  scene.add(dirLightRight);

  const dirLightBottom = new three.DirectionalLight(0x80ff80, 2.0);
  dirLightBottom.position.set(0, -10, 0);
  scene.add(dirLightBottom);

  const dirLightTop = new three.DirectionalLight(0xffff00, 2.0);
  dirLightTop.position.set(0, 10, 0);
  scene.add(dirLightTop);

  const shapes = createPaths(three, displayText, 1.6, fontData).flatMap((path) => path.toShapes());
  const geometry = new three.ExtrudeGeometry(shapes, {
    size: 1.6,
    depth: 0.4,
    curveSegments: 6,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.04,
    bevelOffset: 0,
    bevelSegments: 3,
  });
  geometry.computeBoundingBox();
  geometry.center();

  const material = new three.MeshStandardMaterial({
    color: new three.Color().setHSL(0, 1.0, 0.5),
    emissive: new three.Color().setHSL(0, 1.0, 0.5),
    emissiveIntensity: 1.0,
    roughness: 0.2,
    metalness: 0.8,
  });
  const mesh = new three.Mesh(geometry, material);
  scene.add(mesh);

  return { scene, camera, mesh, material };
}

export class Splash3D {
  private readonly parent: Mcmodder;
  private readonly configs: ConfigRepository;
  private container: HTMLDivElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private runtime: SplashRuntime | null = null;
  private animationFrameId: number | null = null;
  private text = "";

  constructor(parent: Mcmodder) {
    this.parent = parent;
    this.configs = parent.configRepository;
  }

  public init() {
    let targetElement: JQuery;
    let isV4 = false;

    if (this.parent.href === `${this.parent.hostname}/`) {
      targetElement = $(".ooops").first();
    } else if (this.parent.href === `${this.parent.hostname}/v4/`) {
      targetElement = $(".splash").first();
      isV4 = true;
    } else {
      return;
    }

    if (!targetElement.length) return;
    const textElement = isV4
      ? targetElement.find("span").first()
      : targetElement.find(".text").first();
    if (!textElement.length) return;

    this.text = textElement.text().trim();
    if (!this.text) return;
    this.text = this.text.replace(this.parent.currentUsername || "百科酱", "%s");
    const displayFormattedText = this.text.replace("%s", this.parent.currentUsername || "百科酱");

    this.container = document.createElement("div");
    this.container.style.position = "absolute";
    this.container.style.width = "1000px";
    this.container.style.height = "200px";
    this.container.style.left = "50%";
    this.container.style.top = "50%";
    this.container.style.transform = "translate(-50%, -50%)";
    this.container.style.pointerEvents = "none";
    this.container.style.display = "flex";
    this.container.style.justifyContent = "center";
    this.container.style.alignItems = "center";
    this.container.style.opacity = "0";
    this.container.style.transition = "opacity 1s ease-in-out";

    if (targetElement.css("position") === "static") {
      targetElement.css("position", "relative");
    }
    targetElement.css("overflow", "visible");
    targetElement.append(this.container);

    this.canvas = document.createElement("canvas");
    this.canvas.style.width = "100%";
    this.canvas.style.height = "100%";
    this.container.appendChild(this.canvas);
    this.updateContainerWidth(targetElement);

    void this.setupScene(displayFormattedText, targetElement, isV4);
  }

  private updateContainerWidth(targetElement: JQuery) {
    if (!this.container) return;
    const rect = targetElement[0]?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const centerX = rect.left + rect.width / 2;
    const available = Math.min(
      1000,
      Math.max(240, 2 * Math.min(centerX, window.innerWidth - centerX) - 40),
    );
    this.container.style.width = `${Math.round(available)}px`;
  }

  private async setupScene(displayText: string, targetElement: JQuery, isV4: boolean) {
    if (!this.canvas || !this.container) return;

    const fontUrl = this.configs.getSettings("splashFontUrl") || DEFAULT_FONT_URL;

    let fontData: FontData;
    try {
      fontData = await loadFontData(fontUrl, displayText);
    } catch (error) {
      console.error("Failed to load TTF font:", error);
      return;
    }

    this.updateContainerWidth(targetElement);

    try {
      this.runtime = await this.createRuntime(displayText, fontData);
    } catch (error) {
      console.error("Failed to create splash renderer:", error);
      return;
    }

    this.canvas.dataset.renderer = this.runtime.backend;
    this.updateCameraZ();

    if (isV4) {
      targetElement.find("span").first().css({ opacity: 0, pointerEvents: "none" });
    } else {
      targetElement.find(".text, .shadow").css({ opacity: 0, pointerEvents: "none" });
    }

    this.container.style.opacity = "1";
    this.animate(Date.now());
    window.addEventListener("resize", this.onResize);
  }

  private async createRuntime(displayText: string, fontData: FontData): Promise<SplashRuntime> {
    if (!this.canvas) throw new Error("canvas is not ready");
    const width = this.container?.clientWidth || 300;
    const height = this.container?.clientHeight || 80;

    if ("gpu" in navigator && navigator.gpu) {
      try {
        const three = await loadWebGPUThree(this.parent);
        if (three.WebGPURenderer) {
          const renderer = new three.WebGPURenderer({
            canvas: this.canvas,
            antialias: true,
            alpha: true,
          });
          await renderer.init?.();
          return this.initializeRuntime(
            three,
            renderer,
            displayText,
            fontData,
            width,
            height,
            "webgpu",
          );
        }
      } catch (error) {
        console.warn("WebGPU 渲染不可用，回退 WebGL：", error);
      }
    }

    const three = getGlobalThree();
    if (!three) throw new Error("THREE is not defined");
    if (!three.WebGLRenderer) throw new Error("WebGLRenderer is not defined");
    const renderer = new three.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
    });
    return this.initializeRuntime(three, renderer, displayText, fontData, width, height, "webgl");
  }

  private initializeRuntime(
    three: ThreeModule,
    renderer: SplashRenderer,
    displayText: string,
    fontData: FontData,
    width: number,
    height: number,
    backend: "webgpu" | "webgl",
  ): SplashRuntime {
    const { scene, camera, mesh, material } = buildSplashScene(three, displayText, fontData);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    return { three, renderer, scene, camera, mesh, material, backend };
  }

  private animate = (startTime: number) => {
    this.animationFrameId = requestAnimationFrame(() => this.animate(startTime));

    const runtime = this.runtime;
    if (!runtime) return;
    const elapsedTime = (Date.now() - startTime) / 1000;

    runtime.mesh.rotation.y = Math.sin(elapsedTime);
    runtime.mesh.position.y = Math.sin(elapsedTime * 1.5) * 0.25;

    const hue = (elapsedTime * 0.15) % 1.0;
    const color = new runtime.three.Color().setHSL(hue, 1.0, 0.5);
    runtime.material.color.copy(color);
    runtime.material.emissive.copy(color);
    runtime.material.emissiveIntensity = 1.0 + Math.sin(elapsedTime * 2.0) * 0.2;

    if (this.container) {
      const hueDeg = Math.round(hue * 360);
      const shadowRadius = 15 + Math.sin(elapsedTime * 2.0) * 5;
      this.container.style.filter = `drop-shadow(0 0 ${shadowRadius}px hsl(${hueDeg}, 100%, 50%))`;
    }

    runtime.renderer.render(runtime.scene, runtime.camera);
  };

  private updateCameraZ() {
    const runtime = this.runtime;
    if (!runtime || !this.container) return;
    const geometry = runtime.mesh.geometry;
    geometry.computeBoundingBox();
    const boundingBox = geometry.boundingBox;
    const textWidth = boundingBox.max.x - boundingBox.min.x;
    const textHeight = boundingBox.max.y - boundingBox.min.y;

    const width = this.container.clientWidth || 300;
    const height = this.container.clientHeight || 80;
    const fovRad = (runtime.camera.fov * Math.PI) / 180;
    const aspect = width / height;
    const zHeight = textHeight / (2 * Math.tan(fovRad / 2));
    const zWidth = textWidth / (2 * aspect * Math.tan(fovRad / 2));

    runtime.camera.position.z = Math.max(zHeight, zWidth) * 2.0;
  }

  private onResize = () => {
    const runtime = this.runtime;
    if (!this.container || !runtime) return;

    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    runtime.camera.aspect = width / height;
    runtime.camera.updateProjectionMatrix();
    runtime.renderer.setSize(width, height, false);
    this.updateCameraZ();
  };

  public destroy() {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    window.removeEventListener("resize", this.onResize);

    if (this.container?.parentElement) {
      this.container.parentElement.removeChild(this.container);
    }
    if (this.runtime) {
      this.runtime.mesh.geometry.dispose();
      this.runtime.material.dispose();
      void this.runtime.renderer.dispose();
      this.runtime = null;
    }
  }
}
