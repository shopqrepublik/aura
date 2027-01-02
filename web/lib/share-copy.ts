import type { Locale } from "./types";

// All wording of the recap, the journey and the share cards. Nothing here may
// claim that an image was published: a browser never learns that.
interface ShareCopy {
  back: string; highlight: string; favorite: string; achievement: string; achievements: string;
  estimate: string; midpoint: string; surprise: string;
  discovered: string; worthOfArt: string; inOneVisit: string; at: (museum: string) => string;
  artworks: (n: number) => string; artists: (n: number) => string; museums: (n: number) => string;
  cities: (n: number) => string; countries: (n: number) => string; visits: (n: number) => string;
  time: string; indicative: string; disclaimer: string; disclaimerMidpoint: string;
  shareVisit: string; shareJourney: string; shareDiscovery: string; save: string; share: string; generating: string;
  card: string; formats: readonly [story: string, post: string, square: string]; saved: string; failed: string; photoBy: string;
  openJourney: string; yourMuseums: string; yourWorks: string; favorites: string; total: string; localOnly: string;
  chosenMuseum: string; chosenMuseums: string; chosenShort: string;
  noMuseum: string; emptyJourney: string; scan: string; newVisit: string; withoutMuseum: string; noRecap: string;
}

const plural = (one: string, many: string) => (n: number) => `${n} ${n === 1 ? one : many}`;

export const SHARE_COPY: Record<Locale, ShareCopy> = {
  en: {
    back: "Back", highlight: "Highlight", favorite: "Your favorite", achievement: "Achievement", achievements: "Achievements",
    estimate: "Indicative total estimate", midpoint: "Based on the range midpoint", surprise: "Surprise me",
    discovered: "I discovered", worthOfArt: "worth of art", inOneVisit: "in one visit", at: (museum) => (/^(tate|moma|versailles)\b/i.test(museum) ? `at ${museum}` : `at the ${museum.replace(/^the /i, "")}`),
    artworks: plural("artwork", "artworks"), artists: plural("artist", "artists"), museums: plural("museum", "museums"),
    cities: plural("city", "cities"), countries: plural("country", "countries"), visits: plural("visit", "visits"),
    time: "Exploring", indicative: "indicative estimate", disclaimer: "Illustrative estimate, not an appraisal.", disclaimerMidpoint: "Illustrative estimate, not an appraisal. Comparison: range midpoint.",
    shareVisit: "Share your visit", shareJourney: "Share your journey", shareDiscovery: "Share this discovery", save: "Save image", share: "Share", generating: "Creating image…",
    card: "Share card", formats: ["Story", "Post", "Square"], saved: "The image was passed to your browser’s downloads.", failed: "The image could not be created. Please try again.", photoBy: "Photo:",
    openJourney: "My Art Journey", yourMuseums: "Your museums", yourWorks: "Your discoveries", favorites: "Favorites", total: "Indicative value of your discoveries",
    localOnly: "Your journey is stored only in this browser. Clearing site data or changing your phone erases it.",
    chosenMuseum: "Museum selected by the visitor.", chosenMuseums: "Includes museums selected by the visitor.", chosenShort: "selected by you",
    noMuseum: "No museum confirmed yet. Choose your museum in the scanner to add it here.", emptyJourney: "Your first scan starts your art journey.", scan: "Scan an artwork", newVisit: "Start new visit", withoutMuseum: "Museum not recorded", noRecap: "Scan an artwork and your recap will appear here.",
  },
  fr: {
    back: "Retour", highlight: "Temps fort", favorite: "Votre favori", achievement: "Trophée", achievements: "Trophées",
    estimate: "Estimation indicative totale", midpoint: "Calculé sur le milieu de la fourchette", surprise: "Surprenez-moi",
    discovered: "J’ai découvert", worthOfArt: "d’œuvres d’art", inOneVisit: "en une visite", at: (museum) => (/^(louvre|mus[ée]|ch[âa]teau|petit palais|rijksmuseum)/i.test(museum) ? `au ${museum}` : museum),
    artworks: plural("œuvre", "œuvres"), artists: plural("artiste", "artistes"), museums: plural("musée", "musées"),
    cities: plural("ville", "villes"), countries: plural("pays", "pays"), visits: plural("visite", "visites"),
    time: "Exploration", indicative: "estimation indicative", disclaimer: "Estimation illustrative, pas une expertise.", disclaimerMidpoint: "Estimation illustrative, pas une expertise. Comparaison : milieu de la fourchette.",
    shareVisit: "Partager ma visite", shareJourney: "Partager mon parcours", shareDiscovery: "Partager cette découverte", save: "Enregistrer l’image", share: "Partager", generating: "Création de l’image…",
    card: "Carte à partager", formats: ["Story", "Post", "Carré"], saved: "L’image a été transmise aux téléchargements du navigateur.", failed: "L’image n’a pas pu être créée. Réessayez.", photoBy: "Photo :",
    openJourney: "Mon parcours artistique", yourMuseums: "Vos musées", yourWorks: "Vos découvertes", favorites: "Favoris", total: "Valeur indicative de vos découvertes",
    localOnly: "Votre parcours est enregistré uniquement dans ce navigateur. Effacer les données du site ou changer de téléphone le supprime.",
    chosenMuseum: "Musée indiqué par le visiteur.", chosenMuseums: "Comprend des musées indiqués par le visiteur.", chosenShort: "indiqué par vous",
    noMuseum: "Aucun musée confirmé. Choisissez votre musée dans le scanner pour l’ajouter ici.", emptyJourney: "Votre premier scan commence votre parcours.", scan: "Scanner une œuvre", newVisit: "Nouvelle visite", withoutMuseum: "Musée non enregistré", noRecap: "Scannez une œuvre pour voir votre récapitulatif ici.",
  },
  "zh-Hans": {
    back: "返回", highlight: "亮点", favorite: "你的最爱", achievement: "成就", achievements: "成就",
    estimate: "参考估值总计", midpoint: "按估值区间中点计算", surprise: "换一个",
    discovered: "我邂逅了价值", worthOfArt: "的艺术品", inOneVisit: "一次参观", at: (museum) => `在${museum}`,
    artworks: (n) => `${n} 件作品`, artists: (n) => `${n} 位艺术家`, museums: (n) => `${n} 家博物馆`,
    cities: (n) => `${n} 座城市`, countries: (n) => `${n} 个国家`, visits: (n) => `参观 ${n} 次`,
    time: "探索时间", indicative: "参考估值", disclaimer: "示意性估值，并非专业鉴定。", disclaimerMidpoint: "示意性估值，并非专业鉴定。对比按区间中点计算。",
    shareVisit: "分享这次参观", shareJourney: "分享艺术之旅", shareDiscovery: "分享这个发现", save: "保存图片", share: "分享", generating: "正在生成图片…",
    card: "分享卡片", formats: ["快拍", "帖子", "方形"], saved: "图片已交给浏览器下载。", failed: "图片生成失败，请重试。", photoBy: "图片：",
    openJourney: "我的艺术之旅", yourMuseums: "你的博物馆", yourWorks: "你的发现", favorites: "收藏", total: "已发现作品的参考估值",
    localOnly: "艺术之旅仅保存在此浏览器中。清除网站数据或更换手机后会丢失。",
    chosenMuseum: "博物馆由参观者自行选择。", chosenMuseums: "包含参观者自行选择的博物馆。", chosenShort: "由你选择",
    noMuseum: "尚未确认博物馆。请在扫描页面选择博物馆，它会显示在这里。", emptyJourney: "第一次扫描将开启你的艺术之旅。", scan: "扫描作品", newVisit: "开始新的参观", withoutMuseum: "未记录博物馆", noRecap: "扫描一件作品后，这里会显示你的参观回顾。",
  },
};
