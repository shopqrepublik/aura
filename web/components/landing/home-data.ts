import type { ComparisonRow, DirectoryCity } from "@/components/landing/HomeIslands";
import { museumsV1 } from "@/lib/museum-content-v1";
import { resolveScaleComparisonsForAmount } from "@/lib/scaleComparison";
import { museums as legacyMuseums, type SeoLocale } from "@/lib/seo-content";
import type { Mode } from "@/lib/types";

// Names come from the production registries. Only what they do not hold is
// added here: city names, and Chinese names of the French network museums
// (worded as in their guides).
const CITY: Record<"fr" | "zh-hans", Record<string, string>> = {
  fr: { London: "Londres", Vienna: "Vienne", Copenhagen: "Copenhague", "Washington, DC": "Washington" },
  "zh-hans": { Paris: "巴黎", Versailles: "凡尔赛", London: "伦敦", "New York": "纽约", Amsterdam: "阿姆斯特丹", Vienna: "维也纳", Copenhagen: "哥本哈根", Stockholm: "斯德哥尔摩", Princeton: "普林斯顿", Cleveland: "克利夫兰", "Washington, DC": "华盛顿", "Los Angeles": "洛杉矶", Berlin: "柏林", Munich: "慕尼黑", "New Haven": "纽黑文" },
};
const ZH_NAME: Record<string, string> = {
  "musee-carnavalet": "卡纳瓦雷博物馆", "musee-de-cluny": "克吕尼博物馆", "musee-de-l-armee": "荣军院军事博物馆", "musee-du-quai-branly-jacques-chirac": "布朗利河岸博物馆", "musee-guimet": "吉美博物馆", "musee-picasso-paris": "巴黎毕加索博物馆", "musee-rodin": "罗丹博物馆", "petit-palais": "小皇宫", "chateau-de-versailles": "凡尔赛宫",
};
const FEATURED = ["musee-du-louvre", "musee-d-orsay", "musee-de-l-orangerie", "national-gallery-london"];

const v1Slugs = new Set(museumsV1.map((museum) => museum.slug));
const registry = [
  ...museumsV1.map(({ slug, city, country, status, name }) => ({ slug, city, country, status: status as string, name: name as Record<SeoLocale, string> })),
  ...legacyMuseums.filter((museum) => !v1Slugs.has(museum.slug)).map(({ slug, city, name }) => ({ slug, city, country: "France", status: "LEGACY_CURATED", name: { en: name, fr: name, "zh-hans": ZH_NAME[slug] || name } })),
];

const museumName = (name: string) => name.replace(/'/g, "’"); // the registries mix both apostrophes
const cityName = (city: string, locale: SeoLocale) => (locale === "en" ? city : CITY[locale][city] || city);

/** Counted, never typed in: published guides and where their museums are. */
export const GUIDE_COUNTS = [registry, registry.map((museum) => museum.city), registry.map((museum) => museum.country)].map((values) => new Set(values as unknown[]).size);

export function directory(locale: SeoLocale): DirectoryCity[] {
  // Versailles has its own guide but belongs next to Paris in the list.
  const cities = [...new Set(["Paris", "Versailles", ...registry.map((museum) => museum.city)])];
  return cities.map((city) => ({
    city: cityName(city, locale),
    museums: registry.filter((museum) => museum.city === city).map((museum) => ({
      href: `/${locale}/museums/${museum.slug}`,
      name: museumName(museum.name[locale]),
      search: [museumName(museum.name[locale]), museum.name[locale], museum.name.en, city, cityName(city, locale)].join(" "),
    })),
  }));
}

export function featured(locale: SeoLocale) {
  return FEATURED.map((slug) => registry.find((museum) => museum.slug === slug)!).map((museum) => ({
    slug: museum.slug, href: `/${locale}/museums/${museum.slug}`, name: museumName(museum.name[locale]), city: cityName(museum.city, locale), live: museum.status === "PRODUCTION_CATALOG",
  }));
}

/** EUR 2M-5M is a real band of the indicative engine; the product compares its midpoint. */
const EXAMPLE_MILLIONS = (2 + 5) / 2;
const SETS = 6;

/** Runs the production comparison engine at build time, so no engine code reaches the browser. */
export function comparisonSets(locale: SeoLocale, categories: Record<string, string>): ComparisonRow[][] {
  const language = locale === "zh-hans" ? "zh-Hans" : locale;
  const resolve = (mode: Mode, surpriseCounter: number, fixedIds?: string[]) =>
    resolveScaleComparisonsForAmount(EXAMPLE_MILLIONS, "EUR_MILLION", language, mode, undefined, { city: "paris", artworkId: "homepage-example", sessionId: "homepage", surpriseCounter, fixedIds })
      .filter((row) => row.monetary)
      // Engine V2.0, used where no version is configured, repeats the label in the count.
      .map((row): ComparisonRow => ({ id: row.referenceId, count: row.countLabel.replace(row.label, "").replace(/^~\s*/, "≈ ").trim(), label: row.label, category: categories[row.category] }));
  const key = (rows: ComparisonRow[]) => rows.map((row) => row.id).sort().join();
  const sets: ComparisonRow[][] = [];
  const add = (rows: ComparisonRow[]) => { if (rows.length && !sets.some((set) => key(set) === key(rows))) sets.push(rows); };
  add(resolve("normal", 0, ["ferrari_supercar", "big_mac", "paris_moulin_rouge"]));
  add(resolve("kids", 1));
  for (let counter = 1; counter <= 40 && sets.length < SETS; counter += 1) add(resolve("normal", counter));
  return sets;
}
