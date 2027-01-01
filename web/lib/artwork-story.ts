import * as api from "./api";
import type { GeneratedEnrichment, GeneratedModeContent, StoryInput } from "./generated-enrichment";
import type { Locale, Mode } from "./types";

// The story of an AI-recognized work is written by the backend for that exact
// work. There is deliberately no template fallback: a sentence that fits any
// artwork is worse than an honest "could not load" with a retry.

export type ArtworkStory = Record<Mode, GeneratedModeContent>;

const CACHE_PREFIX = "elyio.artworkStory.v1:";
const inFlight = new Map<string, Promise<ArtworkStory>>();

// Visits saved by older releases have no storyInput.
function storyInput(enrichment: GeneratedEnrichment): StoryInput {
  return enrichment.storyInput || {
    artist: enrichment.displayArtist,
    title: enrichment.displayTitle,
    date: enrichment.displayDate,
    objectType: enrichment.objectType,
    subject: null,
    observations: [],
  };
}

function cacheKey(enrichment: GeneratedEnrichment, locale: Locale): string {
  const { artist, title, date, objectType, subject, observations } = storyInput(enrichment);
  const identity = artist ? [artist, title] : [title, date, objectType, subject, ...observations];
  return CACHE_PREFIX + [locale, ...identity].map((part) => (part || "").trim().toLowerCase()).join("|");
}

export function loadArtworkStory(enrichment: GeneratedEnrichment, locale: Locale, imageUrl?: string | null): Promise<ArtworkStory> {
  const key = cacheKey(enrichment, locale);
  const cached = readCache(key);
  if (cached) return Promise.resolve(cached);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const request = api.getArtworkStory(storyInput(enrichment), locale, photoBase64(imageUrl))
    .then((raw) => {
      const story: ArtworkStory = { normal: toContent(raw.normal), simple: toContent(raw.simple), kids: toContent(raw.kids) };
      writeCache(key, story);
      return story;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

function photoBase64(imageUrl: string | null | undefined): string | null {
  return /^data:image\/[a-z]+;base64,(.+)$/i.exec(imageUrl || "")?.[1] || null;
}

function toContent(raw: api.ArtworkStoryModeResponse): GeneratedModeContent {
  return {
    hook: raw.hook,
    whyItMatters: raw.why_it_matters,
    lookCloser: raw.look_closer,
    deeperContext: raw.deeper_context,
    ...(raw.try_this ? { funFactOrMission: raw.try_this } : {}),
  };
}

function readCache(key: string): ArtworkStory | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) as ArtworkStory : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, story: ArtworkStory): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(story));
  } catch {
    // Local cache is a speed optimization only.
  }
}
