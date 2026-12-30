import { Values } from "../Values";

/** 用户与当前账号的关系，按优先级从高到低 */
type UserRelation = "my" | "fav" | "recent" | "normal";

export interface UserPriorityInfo {
  /** 规范化后的自己的账号列表：当前登录账号排在最前，其余保持 myProfiles 原始顺序 */
  myProfileList: number[];
  getRelation(uid: number): UserRelation;
  /** 在规范化 `myProfileList` 中的下标，不属于自己时为 -1 */
  getMyIndex(uid: number): number;
  /** 在 `userFavList` 中的下标，未收藏时为 -1 */
  getFavIndex(uid: number): number;
  /** 近 100 次串门中的出现次数，未串门时为 0 */
  getRecentCount(uid: number): number;
}

interface UserPriorityInput {
  currentUID: number;
  myProfiles: number[];
  userFavList: number[];
  recentlyVisited: number[];
}

/** 推荐排序统计最近串门次数的窗口（条） */
const RECENT_VISIT_WINDOW = 100;

export function getPrecisionFormatter(minDigit = 0, maxDigit = 2) {
  return Intl.NumberFormat("en-US", {
    minimumFractionDigits: minDigit,
    maximumFractionDigits: maxDigit,
  });
}

export function getFormattedTime(t: number) {
  if (t < 0) return `-`;
  if (t < 1e3) return `${t}ms`;
  if (t < 5e3) return `${Math.floor(t / 1e3)}s ${t % 1e3}ms`;
  if (t < 6e4) return `${Math.floor(t / 1e3)}s`;
  if (t < 3.6e6) return `${Math.floor(t / 6e4)}m ${Math.floor((t % 6e4) / 1e3)}s`;
  if (t < 8.64e7) return `${Math.floor(t / 3.6e6)}h ${Math.floor((t % 3.6e6) / 6e4)}m`;
  return `${Math.floor(t / 8.64e7)}d`;
}

export function getFormattedChineseTime(t: number) {
  let a;
  const b = t < 0 ? "前" : "后";
  t = t < 0 ? -t : t;
  if (t < 1e3) return `刚刚`;
  else if (t < 6e4) a = `${Math.floor(t / 1e3)}秒`;
  else if (t < 3.6e6) a = `${Math.floor(t / 6e4)}分`;
  else if (t < 8.64e7) a = `${Math.floor(t / 3.6e6)}时`;
  else if (t < 2.592e9) a = `${Math.floor(t / 8.64e7)}天`;
  else if (t < 3.1536e10) a = `${Math.floor(t / 2.592e9)}月`;
  else a = `${Math.floor(t / 3.1536e10)}年`;
  return a + b;
}

export function getFormattedNumber(n: number) {
  if (n >= 1e12) return (n / 1e12).toFixed(Number(n % 1e12 !== 0)) + "T";
  if (n >= 1e9) return (n / 1e9).toFixed(Number(n % 1e9 !== 0)) + "G";
  if (n >= 1e6) return (n / 1e6).toFixed(Number(n % 1e6 !== 0)) + "M";
  if (n >= 1e4) return (n / 1e3).toFixed(Number(n % 1e3 !== 0)) + "k";
  return n.toString();
}

export function getFormattedSize(size: number | string) {
  size = Number(size) || 0;
  const f = (e: number) => getPrecisionFormatter().format(e);
  if (size < 1024) return f(size) + " B";
  else if (size < 1048576) return f(size / 1024) + " KiB";
  else if (size < 1073741824) return f(size / 1048576) + " MiB";
  else return f(size / 1073741824) + " GiB";
}

export function getFormattedCodeDecoratedHTML(str: string) {
  const res = $("<span>");
  if (str.indexOf("\u00a7") >= 0) {
    let i = 0,
      color = -1,
      bold = false,
      italic = false,
      obfuscated = false,
      underline = false,
      strikethrough = false;
    const length = str.length;
    while (i < length) {
      const span = $("<span>");
      while (str.charAt(i) === "\u00a7") {
        const char2 = str.charAt(i + 1);
        const char2Code = str.charCodeAt(i + 1);
        let isCodeValid = false;
        if ((char2Code >= 48 && char2Code <= 57) || (char2Code >= 97 && char2Code <= 102)) {
          color = char2Code <= 57 ? char2Code - 48 : char2Code - 87;
          bold = italic = obfuscated = underline = strikethrough = false;
          isCodeValid = true;
        } else if (char2 === "k") isCodeValid = obfuscated = true;
        else if (char2 === "l") isCodeValid = bold = true;
        else if (char2 === "m") isCodeValid = strikethrough = true;
        else if (char2 === "n") isCodeValid = underline = true;
        else if (char2 === "o") isCodeValid = italic = true;
        else if (char2 === "r") {
          isCodeValid = true;
          color = -1;
          bold = italic = obfuscated = underline = strikethrough = false;
        }

        span.removeAttr("class");
        if (color >= 0)
          span.addClass(`mcmodder-format-color`).addClass(`mcmodder-format-color-${color}`);
        if (obfuscated) span.addClass(`mcmodder-format-obfuscated`);
        if (bold) span.addClass(`mcmodder-format-bold`);
        if (strikethrough) span.addClass(`mcmodder-format-strikethrough`);
        if (underline) span.addClass(`mcmodder-format-underline`);
        if (italic) span.addClass(`mcmodder-format-italic`);

        if (isCodeValid) {
          $(`<span>`)
            .attr("class", span.attr("class"))
            .addClass("mcmodder-format-formatter")
            .text(str.slice(i, i + 2))
            .appendTo(res);
          i += 2;
        } else {
          break;
        }
      }

      let substr = "";
      do {
        substr += str.charAt(i++);
      } while (str.charAt(i) != "\u00a7" && i < length);
      span.text(substr).appendTo(res);
    }
  } else $("<span>").text(str).appendTo(res);

  res.find("span").each((_, c) => {
    const content = c.innerHTML;
    const matched = content.match(/%\d*\.{0,1}\d*s/g);
    let result = content;
    if (matched) {
      matched.forEach((e) => (result = result.replaceAll(e, `<code>${e}</code>`)));
      c.innerHTML = result;
    }
  });

  return res.prop("outerHTML");
}

export function getStartTime(d: number | Date, num = 1) {
  const time = typeof d === "number" ? d : d.getTime();
  // UTC-8 为固定偏移（无夏令时），先将时间平移到 UTC-8 的本地坐标再按整天取整
  const offset = 8 * 60 * 60 * 1000;
  const day = 24 * 60 * 60 * 1000;
  return Math.floor((time + offset) / day) * day - offset + day * num;
}

export function getFormattedDate(date: Date | number = new Date(), showYear = true) {
  if (typeof date === "number") date = new Date(date);
  const yearPrefix = showYear ? `${date.getFullYear()}-` : "";
  return `${yearPrefix}${(date.getMonth() + 1).toString().padStart(2, "0")}-${date.getDate().toString().padStart(2, "0")}`;
}

export function getFormattedChineseDate(
  date: Date | number = new Date(),
  showYear = true,
  spacing = false,
) {
  if (typeof date === "number") date = new Date(date);
  const list: (string | number)[] = [
    ...(showYear ? [date.getFullYear(), "年"] : []),
    ...[date.getMonth() + 1, "月", date.getDate(), "日"],
  ];
  return list.join(spacing ? " " : "");
}

export function getFormatted24hTime(date: Date | number = new Date()) {
  if (typeof date === "number") date = new Date(date);
  return `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}:${date.getSeconds().toString().padStart(2, "0")}`;
}

export function getFormattedDateTime(date: Date | number = new Date()) {
  if (typeof date === "number") date = new Date(date);
  return `${getFormattedDate(date)} ${getFormatted24hTime(date)}`;
}

export function parseUTC8Time(text: string | null) {
  const match = text?.matchAll(/\d+/g);
  if (!match) return Date.parse(text ?? "");
  const [year, month, day, hour = 0, minute = 0, second = 0] = match;
  return Date.UTC(+year, +month - 1, +day, +hour, +minute, +second) - 8 * 60 * 60 * 1000;
}

export function isUsableBirthday(birthday: number | null | undefined): birthday is number {
  return birthday !== undefined && birthday !== null;
}

export function getDaysUntilBirthday(birthday: number, now = Date.now()) {
  const utc8Offset = 8 * 60 * 60 * 1000;
  const todayDate = new Date(now + utc8Offset);
  const year = todayDate.getUTCFullYear();
  const today = Date.UTC(year, todayDate.getUTCMonth(), todayDate.getUTCDate());
  const birthdayDate = new Date(birthday + utc8Offset);
  const month = birthdayDate.getUTCMonth();
  const day = birthdayDate.getUTCDate();
  // 今年的生日已过则取明年
  let next = Date.UTC(year, month, day);
  if (next < today) next = Date.UTC(year + 1, month, day);
  return Math.round((next - today) / (24 * 60 * 60 * 1000));
}

export function getCountdownText(days: number) {
  if (days <= 0) return "今天";
  if (days === 1) return "明天";
  return `${days.toLocaleString()} 天后`;
}

export function clearContextFormatter(e: string) {
  e = " " + e;
  const r = Values.ignoredContextFormatters;
  let m = true;
  while (m) {
    m = false;
    r.forEach(function (i) {
      const p = e.indexOf("[" + i);
      if (p > -1) {
        if (e.slice(p).indexOf("]") < 0) return;
        m = true;
        const s = e
          .slice(p)
          .split("]")[0]
          .replace("[" + i, "");
        if (i.indexOf("=") > -1) e = e.replace(e.slice(p).split("]")[0] + "]", s);
        else e = e.replace(e.slice(p).split("]")[0] + "]", "");
      }
    });
  }
  return e.replace(" ", "");
}

export function getContextLength(e: string) {
  const encoder = new TextEncoder();
  const r = clearContextFormatter(e);
  return encoder.encode(r).length;
}

export function versionCompare(v1: string, v2: string) {
  const p1 = v1.split(".").map(Number);
  const p2 = v2.split(".").map(Number);
  for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
    const n1 = p1[i] || 0;
    const n2 = p2[i] || 0;
    if (n1 > n2) return 1;
    if (n1 < n2) return -1;
  }
  return 0;
}

export function validateVersionForLoaderID(version: string, loaderID: string) {
  const list = Values.loaderSupportVersions[
    loaderID as keyof typeof Values.loaderSupportVersions
  ] as Readonly<string[]> | undefined;
  return (
    !list ||
    list.includes(version) ||
    (list[0].includes(">=") && versionCompare(version, list[0].split(">=")[1]) > -1)
  );
}

export function validateVersionForLoaderName(version: string, loaderName: string) {
  return validateVersionForLoaderID(
    version,
    Values.loaderID[loaderName as keyof typeof Values.loaderID],
  );
}

export function getClassFullName(name: string, ename: string, abbr: string): string;
export function getClassFullName(data: Class): string | undefined;
export function getClassFullName(
  data: McmodClassEditorInnerData,
  isClassAdd: boolean,
): string | undefined;
export function getClassFullName(
  ...args:
    | [name: string, ename: string, abbr: string]
    | [data: Class]
    | [data: McmodClassEditorInnerData, isClassAdd: boolean]
) {
  const { name, ename, abbr } = (() => {
    if (args.length === 3)
      return {
        name: args[0],
        ename: args[1],
        abbr: args[2],
      };
    const data = args[0];
    if ("englishName" in data)
      return {
        name: data.name,
        ename: data.englishName,
        abbr: data.abbr,
      };
    const isClassAdd = args[1];
    // 用户可能只勾了杂项元素（甚至一个都没勾）；这时没有核心分类可选，
    // 列表仍要能显示名称，不能因为分类缺失就抛错
    const categories = Object.values(data.category ?? {})
      .map((value) => Values.classCategoryValueMap[value])
      .filter((category) => category?.type === 0);
    return {
      name: data.name,
      ename: data.ename,
      abbr: isClassAdd ? (categories[0]?.name ?? "") : "",
    };
  })();
  if (!name) return undefined;
  let res = "";
  if (abbr) res += `[${abbr}] `;
  res += name;
  if (ename) res += ` (${ename})`;
  return res;
}

export function parseClassFullName(fullName: string): ClassName {
  let abbr = "",
    name = "",
    ename = "",
    indexOf: number;
  if (fullName) {
    fullName = fullName.trim();
    if (fullName.charAt(0) === "[") {
      indexOf = fullName.indexOf("]");
      abbr = fullName.slice(1, indexOf);
      fullName = fullName.slice(indexOf + 1).trim();
    } else {
      abbr = "";
    }
    indexOf = fullName.lastIndexOf(" (");
    if (indexOf >= 0) {
      name = fullName.slice(0, indexOf);
      ename = fullName.slice(indexOf + 2, -1);
    } else {
      name = fullName;
      ename = "";
    }
  }
  return {
    className: name.trim(),
    classEname: ename.trim(),
    classAbbr: abbr.trim(),
  };
}

export function getItemFullName(name: string, ename?: string): string;
export function getItemFullName(data: Item): string | undefined;
export function getItemFullName(data: McmodItemEditorInnerData): string | undefined;
export function getItemFullName(
  ...args: [name: string, ename?: string | null] | [data: Item] | [data: McmodItemEditorInnerData]
) {
  const { name, ename } = (() => {
    if (typeof args[0] === "string")
      return {
        name: args[0],
        ename: args[1],
      };
    const name = args[0].name ?? "";
    if ("ename" in args[0])
      return {
        name,
        ename: args[0].ename,
      };
    if ("englishName" in args[0])
      return {
        name,
        ename: args[0].englishName,
      };
    return { name };
  })();
  let res = name.trim();
  const trimedEname = ename?.trim();
  if (trimedEname) res += ` (${trimedEname})`;
  return res;
}

export function parseItemFullName(fullName: string) {
  const pos = fullName.lastIndexOf(" (");
  const name = pos >= 0 ? fullName.slice(0, pos) : fullName;
  const englishName = pos >= 0 ? fullName.slice(pos + 2, -1) : "";
  return { name, englishName };
}

export function getProfileAbstract(
  profile: Profile,
  options: {
    showLv?: boolean;
    plainText?: boolean;
    showBirthdayCountdown?: number;
  },
) {
  const { showLv, plainText, showBirthdayCountdown } = options;
  if (!Object.keys(profile).length) {
    const text = "用户信息获取失败...";
    return plainText ? text : `<span class="text-danger">${text}</span>`;
  }
  const content = [profile.userGroup];
  if (showLv) content.push(`Lv.${profile.lv}`);
  if (profile.editNum) content.push(`${profile.editNum.toLocaleString()} 次编辑`);
  if (profile.editByte) content.push(`${profile.editByte.toLocaleString()} 字节`);
  if (profile.expirationDate && !plainText) {
    // 逻辑与 `src/vue/components/ProfileAbstract.vue` 一致，记得同时改
    if (profile.expirationDate < 0)
      content.push(`<span class="text-warning">登录信息过期时间未知</span>`);
    else if (profile.expirationDate > Date.now())
      content.push(`登录信息 <span class="mcmodder-timer-pre" /> 后过期`);
    else content.push(`<span class="text-danger">登录信息已过期（须重新登录以刷新状态）</span>`);
  }
  if (profile.birthday && showBirthdayCountdown) {
    const days = getDaysUntilBirthday(profile.birthday);
    const text = getFormattedDate(profile.birthday, false);
    if (days <= showBirthdayCountdown) {
      if (days === 0) {
        content.push(`今天 (${text}) 生日！`);
      } else {
        content.push(`${getCountdownText(days)} (${text}) 生日`);
      }
    }
  }
  return content.join(" · ");
}

export function getUserDisplayName(uid: number, profile: Profile) {
  return profile.nickname || profile.username || `UID:${uid}`;
}

export function getUserRelationClass(relation: UserRelation) {
  return relation === "normal" ? "" : `user-${relation}`;
}

export function getUserPriority(input: UserPriorityInput): UserPriorityInfo {
  const myProfileList = [
    ...new Set([
      ...(input.currentUID ? [input.currentUID] : []),
      ...input.myProfiles.filter(Boolean),
    ]),
  ];
  const myIndex = new Map(myProfileList.map((uid, index) => [uid, index]));

  const favIndex = new Map<number, number>();
  input.userFavList.filter(Boolean).forEach((uid, index) => {
    if (!favIndex.has(uid)) favIndex.set(uid, index);
  });

  const recentCounts = new Map<number, number>();
  input.recentlyVisited
    .filter(Boolean)
    .slice(-RECENT_VISIT_WINDOW)
    .forEach((uid) => {
      recentCounts.set(uid, (recentCounts.get(uid) ?? 0) + 1);
    });

  return {
    myProfileList,
    getRelation(uid: number): UserRelation {
      if (myIndex.has(uid)) return "my";
      if (favIndex.has(uid)) return "fav";
      if (recentCounts.get(uid)) return "recent";
      return "normal";
    },
    getMyIndex: (uid) => myIndex.get(uid) ?? -1,
    getFavIndex: (uid) => favIndex.get(uid) ?? -1,
    getRecentCount: (uid) => recentCounts.get(uid) ?? 0,
  };
}

export function sortUserListByPriority(
  userList: number[],
  priority: UserPriorityInfo,
  birthdayDays?: ReadonlyMap<number, number>,
) {
  const rawIndex = new Map<number, number>();
  userList.forEach((uid, index) => {
    if (!rawIndex.has(uid)) rawIndex.set(uid, index);
  });
  const getSortKey = (uid: number): [number, number, number] => {
    const relation = priority.getRelation(uid);
    if (relation === "my") return [0, priority.getMyIndex(uid), rawIndex.get(uid) ?? 0];
    if (relation === "fav") {
      const days = birthdayDays?.get(uid);
      if (days !== undefined) return [1, days, rawIndex.get(uid) ?? 0];
      return [2, rawIndex.get(uid) ?? 0, 0];
    }
    if (relation === "recent") {
      return [3, -priority.getRecentCount(uid), rawIndex.get(uid) ?? 0];
    }
    return [4, rawIndex.get(uid) ?? 0, 0];
  };
  return [...userList].sort((a, b) => {
    const ka = getSortKey(a);
    const kb = getSortKey(b);
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] !== kb[i]) return ka[i] - kb[i];
    }
    return 0;
  });
}

export function getFavUserAvatarIcon(style: number) {
  return ["star", "pin", "heart"][style] ?? "star";
}

export function getFavUserAvatarClasses(style: number) {
  return ["mcmodder-favuser-avatar", getFavUserAvatarIcon(style)];
}

export function getIdenticonURL(seed: string | number) {
  const dict = "abcdefghijklmnopqrstuvwxyz0123456789";
  let hash = 2166136261;
  for (const char of String(seed)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 2246822507);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 3266489909);
  hash ^= hash >>> 16;
  const index = hash >>> 0;
  const id = [index % dict.length, Math.floor(index / dict.length) % dict.length]
    .map((digit) => dict.charAt(digit))
    .join("");
  return `https://www.mcmod.cn/static/public/images/identicons/${id}.jpg`;
}

export function getThumbnailOrIdenticonURL(avatar: Profile | string, uid: number, size = 60) {
  const url = typeof avatar === "string" ? avatar : avatar.avatar;
  if (!url) return getIdenticonURL(uid);
  const ori = url.replace(/@\s+x\s+.jpg$/g, "");
  if (ori.includes("/identicons/")) return ori;
  return `${ori}@${size}x${size}.jpg`;
}

export function versionArrayToString(arr: number[]) {
  if (arr[0] === 1 && arr[1] === 1) return "远古版本"; // 远古版本统一视为 1.1.0
  if (!arr[2]) arr = arr.slice(0, 2);
  return arr.join(".");
}
