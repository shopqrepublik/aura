import type { Artwork } from "./types";

// One artwork must count, and be valued, once per visit and once per journey,
// even when it is scanned again. Catalogue works have a stable ID. A work that
// only AI recognized gets a new ID on every scan, so it is compared by artist
// and title. Two catalogue records are never merged: "Self-portrait" by the
// same painter can be two paintings.
export interface IdentifiedWork {
  id: string;
  artist: string | null;
  titles: string[];
}

const UNKNOWN = /^(unknown( artist)?|artiste inconnu|anonymous|anonyme|未知艺术家|佚名|untitled|sans titre|recognized artwork)?$/i;

function words(value: string): string[] {
  return value
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Family name, so that "van Gogh" and "Vincent van Gogh" are one artist. */
export function artistIdentity(artist: string | null | undefined): string | null {
  if (!artist || UNKNOWN.test(artist.trim())) return null;
  const parts = words(artist.replace(/\b(the elder|l['’]ancien|attributed to|attribué à)/gi, " "));
  return parts.at(-1) || null;
}

function titleIdentity(title: string): string | null {
  if (UNKNOWN.test(title.trim())) return null;
  const parts = words(title).filter((word) => !/^(the|a|an|la|le|les|l|un|une|of|de|du|des|d)$/.test(word));
  return parts.join(" ") || null;
}

export const isUncataloged = (id: string) => id.startsWith("uncataloged:");

export function identify(artwork: Artwork): IdentifiedWork {
  return { id: artwork.id, artist: artwork.artist, titles: [...new Set(Object.values(artwork.title).filter(Boolean))] };
}

export function isSameWork(a: IdentifiedWork, b: IdentifiedWork): boolean {
  if (a.id === b.id) return true;
  if (!isUncataloged(a.id) && !isUncataloged(b.id)) return false;
  if (artistIdentity(a.artist) !== artistIdentity(b.artist)) return false;
  const titles = a.titles.map(titleIdentity).filter(Boolean);
  const others = b.titles.map(titleIdentity).filter(Boolean);
  // Without a title nothing proves that these are two works, so the artist's
  // value is not added twice. Without an artist either, they stay separate.
  if (!titles.length && !others.length) return artistIdentity(a.artist) !== null;
  return titles.some((title) => others.includes(title));
}
