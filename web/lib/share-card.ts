import { comparisonArt } from "./comparison-art";
import type { ShareableImage } from "./image-rights";
import { SHARE_COPY } from "./share-copy";
import { FIGURES_FAMILY, ITALIC_FAMILY } from "./share-fonts";
import type { Locale } from "./types";
import type { VisitComparison } from "./visit-comparison";
import { proxyImageUrl } from "./visitPalette";

// Draws the three shared cards (one artwork, a visit, the whole journey) in
// three formats. Every text comes from the caller, which takes it from the same
// summary the screen shows, so card and screen cannot disagree.
export const SHARE_FORMATS = {
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
  square: { width: 1080, height: 1080 },
} as const;
export type ShareFormat = keyof typeof SHARE_FORMATS;
export type ShareCardType = "discovery" | "recap" | "journey";

export interface ShareCardData {
  type: ShareCardType;
  locale: Locale;
  kicker?: string;
  /** Said when the visitor, not the position, named the museum. */
  source?: string;
  /** "I discovered" / "€104M–200M" / "worth of art" */
  headline: { before?: string; main: string; after?: string };
  images: ShareableImage[];
  caption?: string;
  line: string;
  note?: string;
  cells?: Array<{ value: string; label: string }>;
  museums?: string[];
  comparison?: VisitComparison;
  achievement?: { icon: string; title: string };
  hasEstimate: boolean;
}

const GROUND = "#100E0B";
const CREAM = "#F6E9D4";
const MUTED = "rgba(246,233,212,0.72)";
const GOLD = "#E3B964";
const RULE = "rgba(227,185,100,0.42)";
const CJK_SERIF = '"Songti SC","Noto Serif SC","Noto Serif CJK SC",SimSun';
const SANS = '-apple-system,BlinkMacSystemFont,"Segoe UI","Helvetica Neue","PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif';

type Ctx = CanvasRenderingContext2D;
interface Fonts { serif: string; italic: string }

export async function renderShareCard(data: ShareCardData, format: ShareFormat): Promise<Blob | null> {
  const { width: W, height: H } = SHARE_FORMATS[format];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const [fonts, pictures, art] = await Promise.all([
    loadFonts(data.locale),
    Promise.all(data.images.slice(0, 2).map((image) => loadPicture(image.url, 1600))),
    data.comparison ? loadPicture(comparisonArt(data.comparison.id).url) : null,
  ]);
  const shown = pictures.filter((picture): picture is HTMLImageElement => !!picture);
  const credits = [...new Set(data.images.filter((image, index) => pictures[index] && image.credit).map((image) => image.credit!))];

  paintGround(ctx, W, H);
  ctx.textAlign = "center";
  const k = format === "story" ? 1 : format === "post" ? 0.84 : 0.74;
  const edge = format === "story" ? 128 : format === "post" ? 62 : 46;
  const copy = SHARE_COPY[data.locale];

  // Bottom-up: footer, achievement, comparison, line. The art gets the rest.
  let y = H - edge;
  const later: Array<() => void> = [];
  const draw = (paint: () => void) => later.push(paint);

  // The text is drawn after the picture, so positions are only reserved here.
  const reserveText = (size: number, text: string, font: string, color: string, gap: number) => {
    const at = y;
    const fitted = fit(ctx, text, W - 120, size, font, 17);
    draw(() => { ctx.textAlign = "center"; setFont(ctx, font, fitted); ctx.fillStyle = color; ctx.fillText(text, W / 2, at); });
    y = at - fitted - gap;
  };
  if (credits.length) reserveText(18, `${copy.photoBy} ${credits.join("; ")}`, SANS, "rgba(246,233,212,0.6)", 12 * k);
  if (data.source) reserveText(23 * Math.max(k, 0.86), data.source, SANS, "rgba(246,233,212,0.6)", 12 * k);
  if (data.hasEstimate) reserveText(27 * Math.max(k, 0.86), data.comparison ? copy.disclaimerMidpoint : copy.disclaimer, fonts.italic, MUTED, 20 * k);
  reserveText(38 * k, "elyio.co", SANS, CREAM, 34 * k);

  if (data.achievement && format !== "square") {
    const { icon, title } = data.achievement;
    const height = 92 * k;
    const top = y - height;
    draw(() => paintAchievement(ctx, fonts, W, top, height, icon, copy.achievement, title));
    y = top - 34 * k;
  }
  if (data.comparison && art) {
    const comparison = data.comparison;
    const height = (format === "square" ? 150 : 168) * (format === "story" ? 1 : 0.9);
    const top = y - height;
    const ruled = !!data.achievement && format !== "square";
    draw(() => {
      if (ruled) rule(ctx, W, top + height + 14 * k);
      paintComparison(ctx, fonts, art, comparisonArt(comparison.id).photo, comparison, W, top, height);
      rule(ctx, W, top - 14 * k);
    });
    y = top - 46 * k;
  } else if (data.achievement && format !== "square") {
    const at = y + 8 * k;
    draw(() => rule(ctx, W, at));
    y -= 34 * k;
  }
  if (data.museums?.length) y = paintMuseums(ctx, fonts, data, format, k, W, y, draw);
  if (data.note) reserveText(25 * Math.max(k, 0.86), data.note, SANS, MUTED, 14 * k);
  reserveText(46 * k, data.line, fonts.serif, CREAM, 16 * k);
  if (data.caption) reserveText(32 * Math.max(k, 0.84), data.caption, fonts.italic, MUTED, 18 * k);

  // Top-down: wordmark, museum, headline.
  let top = edge + 46 * k;
  draw(() => { ctx.textAlign = "center"; spaced(ctx, "ELYIO", W / 2, edge + 46 * k, 44 * k, fonts.serif, CREAM, 0.2); });
  if (data.kicker) {
    top += 54 * k;
    const at = top;
    draw(() => spaced(ctx, data.kicker!.toLocaleUpperCase(), W / 2, at, 25 * Math.max(k, 0.84), SANS, GOLD, 0.14, W - 140));
  }
  const italicSize = 78 * k;
  if (data.headline.before) {
    top += 96 * k;
    const at = top;
    draw(() => text(ctx, data.headline.before!, W / 2, at, italicSize, fonts.italic, CREAM, W - 120));
  }
  const number = /^[€$£]/.test(data.headline.main);
  const maxLines = number ? 1 : format === "square" ? 2 : 3;
  const block = wrapFit(ctx, data.headline.main, W - 110, (number ? 178 : 112) * k, 46 * k, fonts.serif, maxLines);
  for (const [index, line] of block.lines.entries()) {
    top += index ? block.size * 1.02 : block.size * (data.headline.before ? 0.94 : 1.15);
    const at = top;
    draw(() => text(ctx, line, W / 2, at, block.size, fonts.serif, data.type === "journey" ? CREAM : GOLD, W - 90));
  }
  if (data.headline.after) {
    top += italicSize * 1.02;
    const at = top;
    draw(() => text(ctx, data.headline.after!, W / 2, at, italicSize * (number ? 1 : 0.78), fonts.italic, CREAM, W - 120));
  }
  if (data.cells?.length) {
    top += 44 * k;
    const at = top;
    const height = 142 * k;
    draw(() => paintCells(ctx, fonts, data.cells!, W, at, height, k));
    top += height;
  }

  const gap = { top: top + 18 * k, bottom: y - 10 * k };
  if (data.type === "journey") {
    const box = { x: 62, y: gap.top + 20 * k, w: W - 124, h: gap.bottom - gap.top - 44 * k };
    if (shown.length && box.h > 120) paintCollage(ctx, shown, box);
  } else if (shown[0]) {
    // The picture runs behind the neighbouring lines and fades out there.
    paintArtwork(ctx, shown[0], W, gap.top - 74 * k, gap.bottom + 92 * k);
  } else {
    paintFrame(ctx, W, gap.top + 24 * k, gap.bottom - 24 * k);
  }
  for (const paint of later) paint();
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

/** next/font renames the family, so it is read from the page. */
async function loadFonts(locale: Locale): Promise<Fonts> {
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-editorial").trim() || "Georgia";
  const serif = `${FIGURES_FAMILY},${family},Georgia,${CJK_SERIF},serif`;
  // Chinese has no italic; slanted characters would look broken.
  const italic = locale === "zh-Hans" ? serif : `italic ${ITALIC_FAMILY},Georgia,serif`;
  await Promise.all([document.fonts?.load(`400 80px ${FIGURES_FAMILY}`), document.fonts?.load(`400 80px ${family}`), document.fonts?.load(`italic 400 80px ${ITALIC_FAMILY}`)]).catch(() => undefined);
  return { serif, italic };
}

function setFont(ctx: Ctx, font: string, size: number) {
  ctx.font = font.startsWith("italic ") ? `italic 400 ${size}px ${font.slice(7)}` : `${font === SANS ? 500 : 400} ${size}px ${font}`;
}

/** Shrinks the font until the text fits, and leaves it set. */
function fit(ctx: Ctx, value: string, maxWidth: number, size: number, font: string, minimum: number): number {
  let current = size;
  setFont(ctx, font, current);
  while (current > minimum && ctx.measureText(value).width > maxWidth) {
    current -= 1;
    setFont(ctx, font, current);
  }
  return current;
}

function text(ctx: Ctx, value: string, x: number, y: number, size: number, font: string, color: string, maxWidth: number) {
  fit(ctx, value, maxWidth, size, font, 20);
  ctx.fillStyle = color;
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 18;
  ctx.fillText(value, x, y);
  ctx.shadowBlur = 0;
}

function spaced(ctx: Ctx, value: string, x: number, y: number, size: number, font: string, color: string, spacing: number, maxWidth = 900) {
  let current = size;
  const glyphs = [...value];
  const width = () => glyphs.reduce((sum, glyph) => sum + ctx.measureText(glyph).width, 0) + (glyphs.length - 1) * current * spacing;
  setFont(ctx, font, current);
  while (current > 16 && width() > maxWidth) { current -= 1; setFont(ctx, font, current); }
  let at = x - width() / 2;
  const align = ctx.textAlign;
  ctx.textAlign = "left";
  ctx.fillStyle = color;
  for (const glyph of glyphs) { ctx.fillText(glyph, at, y); at += ctx.measureText(glyph).width + current * spacing; }
  ctx.textAlign = align;
}

/** Breaks Latin text at spaces and Chinese text between characters. */
function wrap(ctx: Ctx, value: string, maxWidth: number): string[] {
  const parts = value.match(/[\u2e80-\u9fff\uff00-\uffef]|[^\s\u2e80-\u9fff\uff00-\uffef]+\s*|\s+/g) || [value];
  const lines: string[] = [];
  let line = "";
  for (const part of parts) {
    // Closing punctuation never starts a line.
    if (line && ctx.measureText((line + part).trimEnd()).width > maxWidth && !/^[，。、！？；：）》”’,.!?;:)]/.test(part)) {
      lines.push(line.trim());
      line = part.trimStart();
    } else line += part;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

function wrapFit(ctx: Ctx, value: string, maxWidth: number, size: number, minimum: number, font: string, maxLines: number) {
  let current = size;
  let lines: string[];
  do {
    setFont(ctx, font, current);
    lines = wrap(ctx, value, maxWidth);
    if (lines.length <= maxLines && lines.every((line) => ctx.measureText(line).width <= maxWidth)) return { lines, size: current };
    current -= 2;
  } while (current > minimum);
  if (lines.length > maxLines) lines = [...lines.slice(0, maxLines - 1), `${lines[maxLines - 1].replace(/\s*\S{0,3}$/, "")}…`];
  return { lines, size: current };
}

function paintGround(ctx: Ctx, W: number, H: number) {
  ctx.fillStyle = GROUND;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, H * 0.34, 40, W / 2, H * 0.34, W * 0.9);
  glow.addColorStop(0, "rgba(120,88,48,0.20)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
}

/** The whole width, cropped moderately, with every edge fading into the card. */
function paintArtwork(ctx: Ctx, picture: HTMLImageElement, W: number, y0: number, y1: number) {
  const h = Math.round(y1 - y0);
  const layer = document.createElement("canvas");
  layer.width = W;
  layer.height = h;
  const art = layer.getContext("2d")!;
  const contain = Math.min(W / picture.width, h / picture.height);
  const scale = Math.min(Math.max(W / picture.width, h / picture.height), contain * 2.15);
  const w = picture.width * scale;
  const ph = picture.height * scale;
  // Portraits carry the face in the upper part, so less is cut from the top.
  art.drawImage(picture, (W - w) / 2, ph > h ? (h - ph) * 0.3 : (h - ph) / 2, w, ph);
  art.globalCompositeOperation = "destination-in";
  const fade = (gradient: CanvasGradient, inner: number) => {
    gradient.addColorStop(0, "rgba(0,0,0,0)");
    gradient.addColorStop(inner, "#000");
    gradient.addColorStop(1 - inner, "#000");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    art.fillStyle = gradient;
    art.fillRect(0, 0, W, h);
  };
  const visible = Math.min(h, ph);
  const offset = (h - visible) / 2;
  fade(art.createLinearGradient(0, offset, 0, offset + visible), 0.24);
  if (w < W - 2) fade(art.createLinearGradient((W - w) / 2, 0, (W + w) / 2, 0), 0.14);
  ctx.drawImage(layer, 0, y0);
}

/** No picture may be shown: an empty gold frame, never another artwork. */
function paintFrame(ctx: Ctx, W: number, y0: number, y1: number) {
  const h = y1 - y0;
  if (h < 140) return;
  const w = Math.min(W - 420, h * 0.82);
  const x = (W - w) / 2;
  const light = ctx.createRadialGradient(W / 2, y0 + h * 0.42, 10, W / 2, y0 + h * 0.5, h * 0.7);
  light.addColorStop(0, "rgba(227,185,100,0.20)");
  light.addColorStop(1, "rgba(227,185,100,0.03)");
  ctx.fillStyle = light;
  ctx.fillRect(x, y0, w, h);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y0, w, h);
  ctx.lineWidth = 1;
  ctx.strokeStyle = RULE;
  ctx.strokeRect(x + 16, y0 + 16, w - 32, h - 32);
}

function paintCollage(ctx: Ctx, pictures: HTMLImageElement[], box: { x: number; y: number; w: number; h: number }) {
  const { x, y, w, h } = box;
  const slant = pictures.length > 1 ? Math.min(90, h * 0.24) : 0;
  const middle = x + w / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 22);
  ctx.clip();
  const shapes = pictures.length > 1
    ? [[x, y, middle + slant, y, middle - slant, y + h, x, y + h], [middle + slant, y, x + w, y, x + w, y + h, middle - slant, y + h]]
    : [[x, y, x + w, y, x + w, y + h, x, y + h]];
  shapes.forEach((points, index) => {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx[i ? "lineTo" : "moveTo"](points[i], points[i + 1]);
    ctx.clip();
    const left = Math.min(points[0], points[6]);
    const right = Math.max(points[2], points[4]);
    cover(ctx, pictures[index], left, y, right - left, h);
    ctx.restore();
  });
  if (slant) {
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(middle + slant, y);
    ctx.lineTo(middle - slant, y + h);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 22);
  ctx.stroke();
}

function cover(ctx: Ctx, picture: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / picture.width, h / picture.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(picture, (picture.width - sw) / 2, (picture.height - sh) * 0.3, sw, sh, x, y, w, h);
}

function rule(ctx: Ctx, W: number, y: number) {
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, y);
  ctx.lineTo(W - 72, y);
  ctx.stroke();
}

function paintComparison(ctx: Ctx, fonts: Fonts, art: HTMLImageElement, photo: boolean, comparison: VisitComparison, W: number, y: number, h: number) {
  const boxW = photo ? 430 : h * 0.78;
  const scale = Math.min(boxW / art.width, (photo ? h : h * 0.78) / art.height);
  const w = art.width * scale;
  const ph = art.height * scale;
  const split = 538;
  ctx.drawImage(art, 72 + (430 - w) / 2, y + (h - ph) / 2, w, ph);
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(split, y + 10);
  ctx.lineTo(split, y + h - 10);
  ctx.stroke();
  ctx.textAlign = "left";
  const room = W - 72 - split - 44;
  const size = fit(ctx, comparison.count, room, h * 0.48, fonts.serif, 30);
  const label = wrapFit(ctx, comparison.label.toLocaleUpperCase(), room, Math.min(h * 0.18, size * 0.5), 18, SANS, 2);
  const baseline = y + h * (label.lines.length > 1 ? 0.43 : 0.54);
  ctx.fillStyle = CREAM;
  setFont(ctx, fonts.serif, size);
  ctx.fillText(comparison.count, split + 44, baseline);
  setFont(ctx, SANS, label.size);
  label.lines.forEach((line, index) => ctx.fillText(line, split + 46, baseline + label.size * (1.5 + index * 1.24)));
  ctx.textAlign = "center";
}

function paintAchievement(ctx: Ctx, fonts: Fonts, W: number, y: number, h: number, icon: string, label: string, title: string) {
  const r = h / 2;
  const size = fit(ctx, title, W - 380, h * 0.56, fonts.serif, 24);
  const textWidth = Math.max(ctx.measureText(title).width, 190);
  const x = (W - (h + 34 + textWidth)) / 2;
  const disc = ctx.createLinearGradient(x, y, x + h, y + h);
  disc.addColorStop(0, "#F0CF86");
  disc.addColorStop(1, "#CF9F4B");
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = GROUND;
  ctx.textBaseline = "middle";
  setFont(ctx, SANS, h * 0.42);
  ctx.fillText(icon, x + r, y + r + 2);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD;
  setFont(ctx, SANS, Math.max(20, h * 0.24));
  ctx.fillText(label.toLocaleUpperCase(), x + h + 34, y + h * 0.3);
  ctx.fillStyle = CREAM;
  setFont(ctx, fonts.serif, size);
  ctx.fillText(title, x + h + 32, y + h * 0.86);
  ctx.textAlign = "center";
}

function paintCells(ctx: Ctx, fonts: Fonts, cells: NonNullable<ShareCardData["cells"]>, W: number, y: number, h: number, k: number) {
  ctx.fillStyle = "rgba(246,233,212,0.05)";
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(62, y, W - 124, h, 22);
  ctx.fill();
  ctx.stroke();
  const width = (W - 124) / cells.length;
  cells.forEach((cell, index) => {
    const x = 62 + width * (index + 0.5);
    ctx.textAlign = "center";
    text(ctx, cell.value, x, y + h * 0.56, 70 * k, fonts.serif, CREAM, width - 24);
    text(ctx, cell.label.toLocaleUpperCase(), x, y + h * 0.83, 23 * Math.max(k, 0.84), SANS, MUTED, width - 20);
    if (!index) return;
    ctx.strokeStyle = RULE;
    ctx.beginPath();
    ctx.moveTo(62 + width * index, y + h * 0.2);
    ctx.lineTo(62 + width * index, y + h * 0.8);
    ctx.stroke();
  });
}

function paintMuseums(ctx: Ctx, fonts: Fonts, data: ShareCardData, format: ShareFormat, k: number, W: number, y: number, draw: (paint: () => void) => void): number {
  const names = data.museums!;
  const listed = names.slice(0, format === "story" ? 4 : format === "post" ? 2 : 1);
  const more = names.length - listed.length;
  const row = 66 * k;
  const first = y - row * (listed.length - 1);
  draw(() => {
    ctx.textAlign = "center";
    listed.forEach((name, index) => {
      const last = index === listed.length - 1 && more > 0 ? ` +${more}` : "";
      text(ctx, `${name}${last}`, W / 2, first + index * row, 42 * k, fonts.serif, CREAM, W - 160);
    });
    spaced(ctx, SHARE_COPY[data.locale].yourMuseums.toLocaleUpperCase(), W / 2, first - 56 * k, 24 * Math.max(k, 0.84), SANS, GOLD, 0.12);
  });
  return first - 56 * k - 62 * k;
}

async function loadPicture(url: string, width?: number): Promise<HTMLImageElement | null> {
  if (!/^https?:\/\/(upload|commons)\.wikimedia\.org\//i.test(url)) return loadImage(url);
  const proxied = proxyImageUrl(url, width);
  // The API shares images only with elyio.co. Elsewhere (a preview, a cached
  // answer without the permission) the same file comes through our own domain.
  return (await loadImage(proxied)) || loadImage(`/_next/image?url=${encodeURIComponent(proxied)}&w=1920&q=75`);
}

function loadImage(source: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 9000);
    const done = (result: HTMLImageElement | null) => { clearTimeout(timer); resolve(result); };
    image.onload = () => done(image.width ? image : null);
    image.onerror = () => done(null);
    image.src = source;
  });
}
