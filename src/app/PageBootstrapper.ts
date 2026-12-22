import type { Mcmodder } from "../Mcmodder";

export class PageBootstrapper {
  static run(parent: Mcmodder) {
    const page = parent.page;
    const appearance = parent.appearance;

    page.redirectToV4();
    page.migrateLegacySettings();
    appearance.watchCustomFont();

    page.removeAds();
    page.loadItemTypes();
    parent.splash.init();

    page.setupFreezeAdvancements();
    page.setupAprilFools();

    if (parent.configRepository.getSettings("tableFix")) {
      appearance.tableFix();
    }

    page.setupTableLeftAlign();
    page.setupContentBlocks();

    parent.header.setupPersonalMenu();

    const textArea = page.setupTextArea();
    appearance.collectTextColors(textArea);
    appearance.initAdaptableNightMode();
    appearance.updateNightMode();
    appearance.updatePageWidth();
    appearance.updateAttitudeFont();

    parent.header.setupNightSwitch();
    parent.header.setupProfileSwitch();
    parent.header.setupPageWidthSwitch();
    parent.messageBell.initHeaderBell();

    parent.editor.start();

    parent.header.setupHeaderScroll();
    page.setupCustomAdvancements();
    parent.messageBell.startRealtimeNotify();

    void parent.profile.recordCurrentProfile();

    parent.initList.filter((init) => init.canRun()).forEach((init) => init.run());

    page.setupColumnHeight();
    page.setupLive2D();
    page.setupPageChrome();
    page.setupScreenAttachedScroll();

    page.updateItemTooltip();
    page.setupTooltipCleanup();

    appearance.watchSettings();
    parent.header.copyright();
    parent.messageBell.updateTitleNode();
  }
}
