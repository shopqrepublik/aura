import { BACKEND_URL } from "./api";

// Self-contained SVG fractal-noise grain, inlined as a data URI -- no
// external asset, matches the doc's "лёгкое grain" over the palette
// background. Used at low opacity with mix-blend-mode: overlay on-screen.
const GRAIN_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'>" +
  "<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/>" +
  "<feColorMatrix type='matrix' values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.35 0'/></filter>" +
  "<rect width='100%' height='100%' filter='url(%23n)'/></svg>";

export const GRAIN_BACKGROUND_IMAGE = `url("data:image/svg+xml,${GRAIN_SVG}")`;

/** Routes a Wikimedia image URL through our own backend's /v1/image-proxy
 * (server-side fetch + resize + on-disk cache, see backend/app/main.py)
 * instead of loading it directly -- canvas.drawImage() refuses cross-origin
 * Wikimedia images outright even with img.crossOrigin set (confirmed live:
 * fetch(url, {mode:"cors"}) against the actual commons.wikimedia.org redirect
 * chain throws), because Wikimedia's CDN doesn't send a CORS header. Our own
 * backend re-serves the same bytes from an origin that does. Exported: also
 * used by HomeScreen.tsx for the hero image, which doesn't need CORS itself
 * (plain <img>, no canvas) but reuses this endpoint's cache/resize rather
 * than hotlinking Wikimedia directly on every Home-screen visit.
 *
 * `width` is omitted by default (backend defaults to its existing 512px),
 * so every pre-existing caller is unaffected -- pass it explicitly for a
 * larger render (e.g. the desktop atmospheric backdrop, which needs up to
 * 1200px; the backend clamps to [64, 2048], see image_proxy()'s own doc
 * comment for why). */
export function proxyImageUrl(url: string, width?: number): string {
  const base = `${BACKEND_URL}/v1/image-proxy?url=${encodeURIComponent(url)}`;
  return width ? `${base}&width=${width}` : base;
}
