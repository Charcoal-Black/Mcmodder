import * as color from "./util/color";
import * as data from "./util/data";
import * as format from "./util/format";
import * as image from "./util/image";
import * as keyboard from "./util/keyboard";
import * as runtime from "./util/runtime";
import * as url from "./util/url";
import * as cookie from "./util/cookie";
import * as parser from "./util/parser";
import * as ui from "./util/ui";

export type { UserPriorityInfo } from "./util/format";

/**
 * 全局工具类：只承载不依赖 `Mcmodder` 上下文的静态工具函数。
 *
 * 具体实现按领域拆在 `src/util/*`，这里保留 `Utils.*` 兼容入口。
 */
export class Utils {
  static isMac = runtime.isMac;
  static isMobileClient = runtime.isMobileClient;
  static clamp = runtime.clamp;
  static isClamp = runtime.isClamp;

  static rgbToHex = color.rgbToHex;
  static colorToRGB = color.colorToRGB;
  static parseRGB = color.parseRGB;
  static RGBToColor = color.RGBToColor;
  static RGBToHSL = color.RGBToHSL;
  static HSLToRGB = color.HSLToRGB;
  static colorToHSL = color.colorToHSL;
  static HSLToColor = color.HSLToColor;
  static adjustColorBrightness = color.adjustColorBrightness;
  static reverseColorBrightness = color.reverseColorBrightness;
  static setColorBrightness = color.setColorBrightness;
  static setColorAlpha = color.setColorAlpha;

  static getXplatCtrlCombinationKey = keyboard.getXplatCtrlCombinationKey;
  static keyToRawList = keyboard.keyToRawList;
  static keyToString = keyboard.keyToString;
  static keyToHTML = keyboard.keyToHTML;
  static isKeyMatch = keyboard.isKeyMatch;

  static abstractLastFromURL = url.abstractLastFromURL;
  static abstractIDFromURL = url.abstractIDFromURL;
  static getImageURLByItemID = url.getImageURLByItemID;
  static getItemURL = url.getItemURL;
  static getItemTypeURL = url.getItemTypeURL;
  static getClassURL = url.getClassURL;
  static getModpackURL = url.getModpackURL;
  static getAuthorURL = url.getAuthorURL;
  static getOredictURL = url.getOredictURL;
  static parseOredictList = url.parseOredictList;
  static getCenterURL = url.getCenterURL;
  static getBbsCenterURL = url.getBbsCenterURL;
  static getCenterUIDFromURL = url.getCenterUIDFromURL;
  static URLToAnchor = url.URLToAnchor;
  static textToAnchor = url.textToAnchor;

  static isEqual = data.isEqual;
  static isEmpty = data.isEmpty;
  static simpleDeepCopy = data.simpleDeepCopy;
  static deleteUndefinedProperties = data.deleteUndefinedProperties;
  static deleteEmptyProperties = data.deleteEmptyProperties;
  static deleteNullishProperties = data.deleteNullishProperties;
  static isKeyOfObject = data.isKeyOfObject;
  static getKeyValueOfObject = data.getKeyValueOfObject;
  static getKeys = data.getKeys;
  static getEntries = data.getEntries;
  static isHTMLElement = data.isHTMLElement;
  static isTextNode = data.isTextNode;
  static createRange = data.createRange;
  static blob2Base64 = data.blob2Base64;
  static base642Blob = data.base642Blob;
  static fixLatin1Mojibake = data.fixLatin1Mojibake;
  static appendBase64ImgPrefix = data.appendBase64ImgPrefix;
  static removeBase64ImgPrefix = data.removeBase64ImgPrefix;
  static getBase64MimeType = data.getBase64MimeType;
  static resizeImageNearest = image.resizeImageNearest;
  static resizeImageNearestIfNeeded = image.resizeImageNearestIfNeeded;
  static saveFile = data.saveFile;
  static sleep = data.sleep;
  static randStr = data.randStr;
  static escapeHTML = data.escapeHTML;
  static regulateFileName = data.regulateFileName;
  static debounce = data.debounce;
  static throttle = data.throttle;
  static animationThrottle = data.animationThrottle;

  static getPrecisionFormatter = format.getPrecisionFormatter;
  static getFormattedTime = format.getFormattedTime;
  static getFormattedChineseTime = format.getFormattedChineseTime;
  static getFormattedNumber = format.getFormattedNumber;
  static getFormattedSize = format.getFormattedSize;
  static getFormattedCodeDecoratedHTML = format.getFormattedCodeDecoratedHTML;
  static getStartTime = format.getStartTime;
  static getFormattedDate = format.getFormattedDate;
  static getFormattedChineseDate = format.getFormattedChineseDate;
  static getFormatted24hTime = format.getFormatted24hTime;
  static getFormattedDateTime = format.getFormattedDateTime;
  static parseUTC8Time = format.parseUTC8Time;
  static isUsableBirthday = format.isUsableBirthday;
  static getDaysUntilBirthday = format.getDaysUntilBirthday;
  static getCountdownText = format.getCountdownText;
  static clearContextFormatter = format.clearContextFormatter;
  static getContextLength = format.getContextLength;
  static versionCompare = format.versionCompare;
  static validateVersionForLoaderID = format.validateVersionForLoaderID;
  static validateVersionForLoaderName = format.validateVersionForLoaderName;
  static getClassFullName = format.getClassFullName;
  static parseClassFullName = format.parseClassFullName;
  static getItemFullName = format.getItemFullName;
  static parseItemFullName = format.parseItemFullName;
  static getProfileAbstract = format.getProfileAbstract;
  static getUserDisplayName = format.getUserDisplayName;
  static getUserRelationClass = format.getUserRelationClass;
  static getUserPriority = format.getUserPriority;
  static sortUserListByPriority = format.sortUserListByPriority;
  static getFavUserAvatarIcon = format.getFavUserAvatarIcon;
  static getFavUserAvatarClasses = format.getFavUserAvatarClasses;
  static getIdenticonURL = format.getIdenticonURL;
  static getThumbnailOrIdenticonURL = format.getThumbnailOrIdenticonURL;
  static versionArrayToString = format.versionArrayToString;
  static toQzoneLogin = ui.toQzoneLogin;

  static commonMsg = ui.commonMsg;

  static createModal = ui.createModal;

  static getUuidCookie = cookie.getUuidCookie;

  static setUuidCookie = cookie.setUuidCookie;

  static deleteUuidCookie = cookie.deleteUuidCookie;

  static showTaskTip = ui.showTaskTip;

  static hasAdminAccess = ui.hasAdminAccess;

  static canSubmitWithoutCaptcha = ui.canSubmitWithoutCaptcha;

  static hasVerifyOperateAccess = ui.hasVerifyOperateAccess;

  static hasVerifyAccess = ui.hasVerifyAccess;

  static highlight = ui.highlight;

  static getAbsolutePos = ui.getAbsolutePos;

  static addStyle = ui.addStyle;

  static addScript = ui.addScript;

  static loadScript = ui.loadScript;

  static loadScripts = ui.loadScripts;

  static isNodeHidden = ui.isNodeHidden;

  static setButtonLoadingState = ui.setButtonLoadingState;

  static cancelButtonLoadingState = ui.cancelButtonLoadingState;

  static addClickCopyEvent = ui.addClickCopyEvent;

  static updateAllTooltip = ui.updateAllTooltip;

  static parseItemDocument = parser.parseItemDocument;

  static normalizeExportedItem = parser.normalizeExportedItem;

  static parseItemContent = parser.parseItemContent;

  static parseItemInfoTable = parser.parseItemInfoTable;

  static parseItemPreview = parser.parseItemPreview;

  static parseClassDocument = parser.parseClassDocument;

  static parseClassContent = parser.parseClassContent;

  static parseClassTag = parser.parseClassTag;

  static parseClassPreview = parser.parseClassPreview;

  static parseCenterProfileDocument = parser.parseCenterProfileDocument;

  static parseBbsProfileDocument = parser.parseBbsProfileDocument;

  static itemToEditorData = parser.itemToEditorData;

  static parseItemEditorDocument = parser.parseItemEditorDocument;

  static parseEditorDataFromItemEditorDocument = parser.parseEditorDataFromItemEditorDocument;

  static parsePayload = parser.parsePayload;

  static createEditRequest = parser.createEditRequest;
}
