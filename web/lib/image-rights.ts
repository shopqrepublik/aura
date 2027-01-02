import rights from "./data/image-rights.json";
import type { Artwork } from "./types";

// A shared card is a publication. A catalogue picture may appear on it only if
// its licence allows that (scripts/build-image-rights.mjs). Otherwise the card
// shows the visitor's own photo, or no picture, never another artwork.
const ALLOWED = rights.images as Record<string, 1 | string>;

export interface ShareableImage { url: string; credit: string | null }

function rightsFor(url: string): 1 | string | undefined {
  if (!/^https?:\/\/(upload|commons)\.wikimedia\.org\//i.test(url)) return undefined;
  try {
    const parts = url.split("?")[0].split("/");
    return ALLOWED[decodeURIComponent((url.includes("/thumb/") ? parts.at(-2) : parts.at(-1)) || "").replace(/_/g, " ")];
  } catch {
    return undefined;
  }
}

/** The catalogue picture, when it may be shared. */
export function shareableUrl(url: string | undefined): ShareableImage | null {
  const right = url ? rightsFor(url) : undefined;
  return right ? { url: url!, credit: right === 1 ? null : right } : null;
}

export function shareableImage(artwork: Artwork): ShareableImage | null {
  return shareableUrl(artwork.imageUrl);
}

// The full-size photo of a scan stays in memory only: it is never stored or
// sent, and a reloaded page falls back to the small stored one.
const photos = new Map<string, string>();

export function rememberPhoto(artworkId: string, dataUrl: string | null | undefined) {
  if (!dataUrl) return;
  photos.delete(artworkId);
  photos.set(artworkId, dataUrl);
  if (photos.size > 20) photos.delete(photos.keys().next().value!);
}

/** The sharp photo while it is in memory. */
export const rememberedPhoto = (artworkId: string) => photos.get(artworkId);

export function cardImage(artwork: Artwork): ShareableImage | null {
  const catalogue = shareableImage(artwork);
  if (catalogue) return catalogue;
  const photo = photos.get(artwork.id) || (artwork.imageSourceType === "VISITOR_CAPTURE" ? artwork.imageUrl : "");
  return photo ? { url: photo, credit: null } : null;
}
