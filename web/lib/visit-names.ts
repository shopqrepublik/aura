import type { Locale } from "./types";

// Chinese names as used in ELYIO's own museum guides, by museum ID.
const ZH: Record<string, string> = {
  louvre: "卢浮宫", orsay: "奥赛博物馆", orangerie: "橘园美术馆", versailles: "凡尔赛宫",
  museofile_m1104: "卡纳瓦雷博物馆", museofile_m5003: "克吕尼博物馆", museofile_m5025: "荣军院军事博物馆",
  museofile_m5055: "布朗利河岸博物馆", museofile_m5005: "吉美博物馆", museofile_m5043: "巴黎毕加索博物馆",
  museofile_m5044: "罗丹博物馆", museofile_m1111: "小皇宫",
};

interface NamedMuseum { id: string; name: string }

export function museumName(museum: NamedMuseum, locale: Locale): string {
  if (locale === "zh-Hans" && ZH[museum.id]) return ZH[museum.id];
  return museum.id === "louvre" ? "Louvre" : museum.name;
}

/** "MY DAY AT THE LOUVRE", or a title without any place when none is confirmed. */
export function visitHeadline(museum: NamedMuseum | null, locale: Locale): string {
  if (!museum) return journeyTitle(locale);
  const name = museumName(museum, locale);
  if (locale === "zh-Hans") return `我的${name}之旅`;
  if (locale === "fr") {
    const masculine = /^(louvre|mus[ée]|ch[âa]teau|petit palais|grand palais|palais|centre|rijksmuseum|mucem)/i.test(name);
    return `${masculine ? "Ma journée au" : "Ma journée :"} ${name.replace(/^Le /, "")}`.toLocaleUpperCase("fr");
  }
  const article = /^(tate|moma|versailles)\b/i.test(name) ? "" : "the ";
  return `My day at ${article}${name.replace(/^the /i, "")}`.toUpperCase();
}

export const journeyTitle = (locale: Locale) =>
  locale === "fr" ? "MON PARCOURS ARTISTIQUE" : locale === "zh-Hans" ? "我的艺术之旅" : "MY ART JOURNEY";
