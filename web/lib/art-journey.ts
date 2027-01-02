import { artistIdentity, isSameWork, isUncataloged } from "./artwork-identity";
import { resolveTitle } from "./artworks";
import { shareableImage } from "./image-rights";
import type { Museum } from "./api";
import type { AppState } from "./app-state";
import { visitGame } from "./visit-game";
import { formatEstimatedValueRange, getIndicativeEligibleValue } from "./valueReveal";
import type { Artwork, Locale, LocalizedText } from "./types";

// "My Art Journey" is the sum of the visits made in this browser. ELYIO has no
// accounts, so the record lives in localStorage only: clearing site data or
// changing the phone loses it, and the screen says so.
const KEY = "elyio-journey-v1";
const MAX_CHARS = 700_000;

/** A museum matched by position or chosen by the visitor, never a default. */
export interface MuseumRecord {
  id: string;
  name: string;
  city: string | null;
  country: string | null;
  /** The visitor named it; no position confirmed it. Screens and cards say so. */
  chosen?: true;
}

export function museumRecord(museum: Museum | null | undefined, chosen = false): MuseumRecord | null {
  return museum ? { id: museum.id, name: museum.name, city: museum.city || null, country: museum.country_code || null, ...(chosen ? { chosen: true as const } : {}) } : null;
}

export interface JourneyWork {
  id: string;
  title: LocalizedText;
  artist: string | null;
  /** Millions of euros; absent when no usable estimate exists. */
  value?: [low: number, high: number];
  favorite?: true;
  /** A catalogue picture that may be shared, or a small visitor photo. */
  image?: string;
}

export interface JourneyVisit {
  id: string;
  museum: MuseumRecord | null;
  startedAt: number;
  endedAt: number;
  works: JourneyWork[];
  achievements: string[];
}

export interface JourneyMuseum extends MuseumRecord {
  visits: number;
  works: JourneyWork[];
}

export interface Journey {
  museums: JourneyMuseum[];
  museumVisits: number;
  cities: string[];
  countries: string[];
  works: JourneyWork[];
  /** Works seen only on visits without a confirmed museum. */
  unplaced: JourneyWork[];
  artists: number;
  favorites: JourneyWork[];
  achievements: string[];
  value: { low: number; high: number; text: string; works: number } | null;
}

function load(): JourneyVisit[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = JSON.parse(window.localStorage.getItem(KEY) || "null");
    return stored?.version === 1 && Array.isArray(stored.visits) ? stored.visits : [];
  } catch {
    return [];
  }
}

function save(visits: JourneyVisit[]) {
  const withoutPhotos = (visit: JourneyVisit): JourneyVisit => ({
    ...visit,
    works: visit.works.map((work) => (work.image?.startsWith("data:") ? { ...work, image: undefined } : work)),
  });
  let kept = visits;
  // Visitor photos are the only large part: drop them, oldest visit first.
  for (let dropped = 0; dropped <= visits.length; dropped += 1) {
    kept = visits.map((visit, index) => (index < dropped ? withoutPhotos(visit) : visit));
    const encoded = JSON.stringify({ version: 1, visits: kept });
    if (encoded.length > MAX_CHARS && dropped < visits.length) continue;
    try {
      window.localStorage.setItem(KEY, encoded);
      return;
    } catch { /* storage is full: retry with fewer photos */ }
  }
}

function journeyWork(artwork: Artwork, favorites: Set<string>): JourneyWork {
  const value = getIndicativeEligibleValue(artwork);
  const image = shareableImage(artwork)?.url || artwork.thumbnail;
  return {
    id: artwork.id,
    title: { en: resolveTitle(artwork, "en"), fr: resolveTitle(artwork, "fr"), "zh-Hans": resolveTitle(artwork, "zh-Hans") },
    artist: artwork.artist,
    ...(value?.currency === "EUR" ? { value: [value.low, value.high] as [number, number] } : {}),
    ...(favorites.has(artwork.id) ? { favorite: true as const } : {}),
    ...(image ? { image } : {}),
  };
}

/** The current visit as a journey entry; null while nothing was discovered. */
export function visitRecord(state: AppState, artworks: Artwork[]): JourneyVisit | null {
  if (!state.startTime || !artworks.length) return null;
  return {
    id: String(state.startTime),
    museum: state.museumRecord,
    startedAt: state.startTime,
    endedAt: state.completedAt || state.lastActivityAt || state.startTime,
    works: artworks.map((artwork) => journeyWork(artwork, state.favorites)),
    achievements: visitGame(state, artworks).unlockedAchievementIds,
  };
}

/** Saving the same visit again replaces it. */
export function archiveVisit(state: AppState, artworks: Artwork[]) {
  const record = visitRecord(state, artworks);
  if (record) save([...load().filter((visit) => visit.id !== record.id), record]);
}

export function loadJourney(state: AppState, artworks: Artwork[]): Journey {
  const current = visitRecord(state, artworks);
  return buildJourney([...load().filter((visit) => visit.id !== current?.id), ...(current ? [current] : [])]);
}

const identity = (work: JourneyWork) => ({ id: work.id, artist: work.artist, titles: Object.values(work.title) });

function uniqueWorks(works: JourneyWork[]): JourneyWork[] {
  const unique: JourneyWork[] = [];
  for (const work of works) {
    const index = unique.findIndex((known) => isSameWork(identity(known), identity(work)));
    if (index < 0) { unique.push(work); continue; }
    const known = unique[index];
    const better = isUncataloged(work.id) && !isUncataloged(known.id) ? known : work;
    unique[index] = { ...better, value: work.value || known.value, image: work.image || known.image, favorite: work.favorite || known.favorite };
  }
  return unique;
}

export function buildJourney(visits: JourneyVisit[]): Journey {
  const ordered = [...visits].sort((a, b) => a.startedAt - b.startedAt);
  const museums = new Map<string, JourneyMuseum & { days: Set<string> }>();
  for (const { museum, startedAt, works } of ordered) {
    if (!museum) continue;
    const entry = museums.get(museum.id) || { ...museum, visits: 0, works: [], days: new Set<string>() };
    // Finishing and starting again on one day is still one visit to the museum.
    entry.days.add(new Date(startedAt).toDateString());
    // One visit matched by position is enough to confirm the museum.
    const chosen = entry.chosen && museum.chosen;
    museums.set(museum.id, { ...entry, chosen, visits: entry.days.size, works: uniqueWorks([...entry.works, ...works]) });
  }
  const list = [...museums.values()].reverse();
  const works = uniqueWorks(ordered.flatMap((visit) => visit.works));
  const valued = works.filter((work) => work.value);
  const low = valued.reduce((sum, work) => sum + work.value![0], 0);
  const high = valued.reduce((sum, work) => sum + work.value![1], 0);
  return {
    museums: list,
    museumVisits: list.reduce((sum, museum) => sum + museum.visits, 0),
    cities: [...new Set(list.filter((m) => m.city).map((m) => `${m.city}|${m.country || ""}`))].map((key) => key.split("|")[0]),
    countries: [...new Set(list.map((m) => m.country).filter((c): c is string => !!c))],
    works,
    unplaced: works.filter((work) => !list.some((museum) => museum.works.some((known) => isSameWork(identity(known), identity(work))))),
    artists: new Set(works.map((work) => artistIdentity(work.artist)).filter(Boolean)).size,
    favorites: works.filter((work) => work.favorite).reverse(),
    achievements: [...new Set(ordered.flatMap((visit) => visit.achievements))],
    value: valued.length ? { low, high, text: formatEstimatedValueRange({ low, high, currency: "EUR" }), works: valued.length } : null,
  };
}

export const workTitle = (work: JourneyWork, locale: Locale) => work.title[locale] || work.title.en;
