import { artworkArtistDisplayName } from "./artist-display";
import { artistIdentity } from "./artwork-identity";
import type { Journey, JourneyWork } from "./art-journey";
import { resolveTitle } from "./artworks";
import { cardImage, rememberedPhoto, shareableUrl, type ShareableImage } from "./image-rights";
import type { ShareCardData } from "./share-card";
import { SHARE_COPY } from "./share-copy";
import type { Artwork, Locale } from "./types";
import { formatEstimatedValueRange, getIndicativeEligibleValue } from "./valueReveal";
import type { VisitComparison } from "./visit-comparison";
import { valueCoverage, type VisitAchievement, type VisitGameSummary } from "./visit-game";
import { journeyTitle, museumName } from "./visit-names";

interface NamedMuseum { id: string; name: string; chosen?: true }

/** "Title, Artist"; an unknown artist is left out. */
const credit = (title: string, artist: string | null, locale: Locale) =>
  artistIdentity(artist) ? `${title}${locale === "zh-Hans" ? "，" : ", "}${artist}` : title;

/** The artwork to show: the highlight, or another work of the visit that has a usable picture. */
export function featuredArtwork(game: VisitGameSummary, seen: Artwork[]): Artwork | null {
  const { heroArtwork, favoriteArtwork } = game.recap;
  if (!heroArtwork || favoriteArtwork || cardImage(heroArtwork)) return heroArtwork;
  return seen.find((artwork) => !artwork.kidsModeExcluded && cardImage(artwork)) || heroArtwork;
}

export function recapCard(game: VisitGameSummary, featured: Artwork | null, museum: NamedMuseum | null, comparison: VisitComparison | undefined, locale: Locale): ShareCardData {
  const copy = SHARE_COPY[locale];
  const { valueMoment, topAchievement } = game.recap;
  const { artworksCount, artistsCount } = game.metrics;
  const total = valueMoment.range ? valueMoment.valueText : null;
  const image = featured && cardImage(featured);
  const counts = [copy.artworks(artworksCount), ...(artistsCount ? [copy.artists(artistsCount)] : [])];
  return {
    type: "recap",
    locale,
    kicker: museum ? museumName(museum, locale) : undefined,
    source: museum?.chosen ? copy.chosenMuseum : undefined,
    headline: total
      ? { before: copy.discovered, main: total, after: copy.worthOfArt }
      : { before: locale === "zh-Hans" ? "我发现了" : copy.discovered, main: copy.artworks(artworksCount), after: museum ? copy.at(museumName(museum, locale)) : copy.inOneVisit },
    images: image ? [image] : [],
    caption: featured ? credit(resolveTitle(featured, locale), featured.artist, locale) : undefined,
    line: counts.join("  ·  "),
    note: valueMoment.coverage,
    comparison: total ? comparison : undefined,
    achievement: topAchievement ? { icon: topAchievement.icon, title: topAchievement.title } : undefined,
    hasEstimate: !!total,
  };
}

export function discoveryCard(artwork: Artwork, museum: NamedMuseum | null, comparison: VisitComparison | undefined, locale: Locale): ShareCardData {
  const copy = SHARE_COPY[locale];
  const value = getIndicativeEligibleValue(artwork);
  const image = cardImage(artwork);
  return {
    type: "discovery",
    locale,
    kicker: museum ? museumName(museum, locale) : undefined,
    source: museum?.chosen ? copy.chosenMuseum : undefined,
    headline: {
      before: locale === "zh-Hans" ? "我发现了" : copy.discovered,
      main: resolveTitle(artwork, locale),
      after: artistIdentity(artwork.artist) ? artworkArtistDisplayName(artwork, locale) : undefined,
    },
    images: image ? [image] : [],
    line: value ? `${formatEstimatedValueRange(value)}  ·  ${copy.indicative}` : artwork.year || "ELYIO",
    comparison: value ? comparison : undefined,
    hasEstimate: !!value,
  };
}

/** Pictures for the journey: the visitor's favorites and latest works first. */
export function journeyImages(journey: Journey): ShareableImage[] {
  const withImage = (works: JourneyWork[]) => works.filter((work) => work.image);
  const perMuseum = journey.museums.flatMap((museum) => withImage(museum.works).slice(-1));
  const works = [...new Set([...withImage(journey.favorites), ...perMuseum, ...withImage(journey.works).reverse()])];
  return works.slice(0, 2).map((work) => shareableUrl(work.image) || { url: rememberedPhoto(work.id) || work.image!, credit: null });
}

export function journeyCard(journey: Journey, achievement: VisitAchievement | null, locale: Locale): ShareCardData {
  const copy = SHARE_COPY[locale];
  return {
    type: "journey",
    locale,
    headline: { main: journeyTitle(locale) },
    images: journeyImages(journey),
    cells: journeyCells(journey, locale),
    museums: journey.museums.map((museum) => museumName(museum, locale)),
    source: journey.museums.some((museum) => museum.chosen) ? copy.chosenMuseums : undefined,
    line: journey.value ? `${journey.value.text}  ·  ${copy.indicative}` : [copy.artworks(journey.works.length), ...(journey.artists ? [copy.artists(journey.artists)] : [])].join("  ·  "),
    note: journey.value ? valueCoverage(journey.value.works, journey.works.length, locale) : undefined,
    achievement: achievement ? { icon: achievement.icon, title: achievement.title } : undefined,
    hasEstimate: !!journey.value,
  };
}

/** "2 家博物馆" → 2 and 博物馆: a Chinese measure word only follows a number. */
export function countCell(phrase: string): { value: string; label: string } {
  const [, value, label] = /^(\d+)\s*(.*)$/.exec(phrase)!;
  return { value, label: label.replace(/^[件位家座个]/, "") };
}

/** Places are listed only once a museum is confirmed: zeros would mislead. */
export function journeyCells(journey: Journey, locale: Locale): Array<{ value: string; label: string }> {
  const copy = SHARE_COPY[locale];
  const cell = (phrase: (n: number) => string, n: number) => countCell(phrase(n));
  return [
    ...(journey.museums.length ? [cell(copy.museums, journey.museums.length)] : []),
    cell(copy.artworks, journey.works.length),
    ...(journey.cities.length ? [cell(copy.cities, journey.cities.length)] : journey.artists ? [cell(copy.artists, journey.artists)] : []),
    ...(journey.countries.length ? [cell(copy.countries, journey.countries.length)] : []),
  ];
}
