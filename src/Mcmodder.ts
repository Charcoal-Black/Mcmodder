import { AdvancementUtils } from "./advancement/AdvancementUtils";
import { AppearanceController } from "./app/AppearanceController";
import { EditorController } from "./app/EditorController";
import { HeaderSetup } from "./app/HeaderSetup";
import { MessageBell } from "./app/MessageBell";
import { PageBootstrapper } from "./app/PageBootstrapper";
import { PageSetup } from "./app/PageSetup";
import { ProfileController } from "./app/ProfileController";
import { SplashController } from "./app/SplashController";
import { AttitudeSystem } from "./attitude/AttitudeSystem";
import { BackgroundPool } from "./background/BackgroundPool";
import { ConfigRepository } from "./config/ConfigRepository.ts";
import { ConfigUtils } from "./config/ConfigUtils";
import { EchartsUtils } from "./echarts/EChartsUtils";
import type { Init } from "./init/Init";
import { AdvancementLoader } from "./loader/AdvancementLoader";
import { InitLoader } from "./loader/InitLoader";
import { MemuCommandLoader } from "./loader/MenuCommandLoader";
import { ScheduleRequestLoader } from "./loader/ScheduleRequestLoader";
import { StorageBufferLoader } from "./loader/StorageBufferLoader";
import { StyleLoader } from "./loader/StyleLoader";
import { ModalBroadcaster } from "./modal/ModalBroadcaster";
import { ScheduleRequestUtils } from "./schedulerequest/ScheduleRequestUtils";
import { StorageBuffer } from "./StorageBuffer";
import { SupabaseUtils } from "./supabase/SupabaseUtils";
import type { UEditor } from "./ueditor/UEditor";
import { Utils } from "./Utils";
import { Values } from "./Values";
import { WebFetchUtils } from "./WebFetchUtils.ts";
import { RequestToastBroadcaster } from "./widget/toast/RequestToastBroadcaster";

interface McmodderWindow extends Window {
  __mcmodder_username__?: string;
}

const globalWithUnsafeWindow = globalThis as typeof globalThis & {
  unsafeWindow?: McmodderWindow;
};

export class Mcmodder {
  web: WebFetchUtils;
  configRepository: ConfigRepository;
  currentUID: number;
  currentUsername: string;
  advutils: AdvancementUtils;
  scheduleRequestUtils: ScheduleRequestUtils;
  storageBuffer: StorageBuffer;
  modalBroadcaster: ModalBroadcaster;
  requestToastBroadcaster: RequestToastBroadcaster;
  initList: Init[] = [];
  readonly isV4: boolean;
  readonly isMac: boolean;
  readonly isMobileClient: boolean;
  href: string;
  ueditorFrame: UEditor[];
  cfgutils: ConfigUtils;
  supabaseUtils: SupabaseUtils;
  /** 自定义表态系统（全站单例：短评页与消息中心共用同一份计数缓存与未读统计） */
  attitudeSystem: AttitudeSystem;
  echartsUtils: EchartsUtils;
  isNightMode = false;
  title = "";
  css = "";
  itemTypeList?: ItemCustomTypeList;
  readonly hostname: string;
  appearance: AppearanceController;
  profile: ProfileController;
  splash: SplashController;
  editor: EditorController;
  messageBell: MessageBell;
  page: PageSetup;
  header: HeaderSetup;
  private readonly titleNode = $("title");

  constructor() {
    this.isV4 = typeof fuc_topmenu_v4 === "function";
    this.isMac = Utils.isMac();
    this.isMobileClient = Utils.isMobileClient();
    const headerUserName = $(".header-user-name a, .name.top-username a, .profilebox").first();
    this.currentUsername = headerUserName.text() || "";
    const win = (globalWithUnsafeWindow.unsafeWindow ?? window) as McmodderWindow;
    win.__mcmodder_username__ = this.currentUsername;
    this.currentUID =
      Number(headerUserName.attr("href")?.split("//center.mcmod.cn/")[1]?.split("/")[0]) || 0;
    this.ueditorFrame = [];
    this.href = window.location.href;
    MemuCommandLoader.run();
    this.title = this.titleNode.html().replace(" - MC百科|最大的Minecraft中文MOD百科", "");
    this.hostname = Values.hostname;

    this.storageBuffer = new StorageBuffer(this);
    StorageBufferLoader.run(this.storageBuffer);

    this.modalBroadcaster = new ModalBroadcaster(this);
    this.requestToastBroadcaster = new RequestToastBroadcaster(this);

    this.configRepository = new ConfigRepository(this);
    this.web = new WebFetchUtils(this, this.configRepository);

    // 图池要在 StyleLoader 生成背景 CSS 之前读进内存（那里是同步流程）
    BackgroundPool.init(this.configRepository);

    this.echartsUtils = new EchartsUtils(this);
    this.cfgutils = new ConfigUtils(this);
    this.advutils = new AdvancementUtils(this);
    AdvancementLoader.run(this.advutils);
    this.scheduleRequestUtils = new ScheduleRequestUtils(this);
    ScheduleRequestLoader.run(this.scheduleRequestUtils);
    this.supabaseUtils = new SupabaseUtils(this);
    this.attitudeSystem = AttitudeSystem.for(this);

    this.appearance = new AppearanceController(this);
    this.profile = new ProfileController(this);
    this.splash = new SplashController(this);
    this.editor = new EditorController(this);
    this.messageBell = new MessageBell(this);
    this.page = new PageSetup(this);
    this.header = new HeaderSetup(this);

    InitLoader.run(this, this.initList);
    StyleLoader.run(this);
    PageBootstrapper.run(this);
  }
}
