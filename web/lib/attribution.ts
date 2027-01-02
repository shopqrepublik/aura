"use client";

import { advertisingConsent, analyticsConsent, onConsentChange } from "./consent";

// Acquisition context for the whole visit. It is derived once per page load,
// lives in memory (so client-side navigation keeps it without any storage),
// travels to /visit in the link itself, and is persisted only after consent.
//
// `first` is the initial acquisition and never changes while the record lives.
// `last` is the most recent non-direct touchpoint: a new campaign replaces it,
// internal navigation and direct returns never do.

const ATTRIBUTION_KEY = "elyio-attribution";
const CLICK_ID_KEY = "elyio-ad-click";
const ATTRIBUTION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const CLICK_ID_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_LENGTH = 200; // backend limit: a longer UTM would reject the event

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
type UtmKey = (typeof UTM_KEYS)[number];

// fbclid is also added to unpaid Facebook/Instagram links, so on its own it
// identifies the platform but is not evidence of a paid click.
const CLICK_IDS = {
  oppref: { source: "chatgpt", paid: true },
  gclid: { source: "google", paid: true },
  gbraid: { source: "google", paid: true },
  wbraid: { source: "google", paid: true },
  ttclid: { source: "tiktok", paid: true },
  fbclid: { source: "facebook", paid: false },
} as const;
type ClickId = keyof typeof CLICK_IDS;
const CLICK_ID_NAMES = Object.keys(CLICK_IDS) as ClickId[];

const SOURCES: Array<[string, RegExp, RegExp]> = [
  // canonical name, utm_source values, referrer hosts
  ["chatgpt", /^(chatgpt|chatgpt\.com|chatgpt[_-]ads|openai|chat\.openai\.com)$/, /(^|\.)(chatgpt\.com|chat\.openai\.com)$/],
  ["instagram", /^(ig|instagram|instagram\.com|l\.instagram\.com)$/, /(^|\.)instagram\.com$|^com\.instagram\.android$/],
  ["facebook", /^(fb|facebook|facebook\.com|meta)$/, /(^|\.)(facebook\.com|fb\.com|fb\.me)$|^com\.facebook\.katana$/],
  ["tiktok", /^(tt|tiktok|tiktok\.com)$/, /(^|\.)tiktok\.com$|^com\.zhiliaoapp\.musically$/],
  ["google", /^(google|adwords|google[_-]ads)$/, /(^|\.)google\.[a-z.]{2,6}$|^com\.google\.android\.googlequicksearchbox$/],
  ["bing", /^bing$/, /(^|\.)bing\.com$/],
];
// Sign-in round trips and our own hosts are not acquisition sources.
const INTERNAL_HOSTS = /(^|\.)(elyio\.co|supabase\.co)$|^accounts\.google\.com$/;
const PAID_MEDIUM = /^(cpc|ppc|cpm|cpv|ads?|display)$|(^|[^a-z])paid/;

type Kind = "paid" | "organic" | "referral" | "direct";

export interface Touch extends Partial<Record<UtmKey, string>> {
  source: string;
  kind: Kind;
  channel: string;
  click_id_type?: ClickId;
  referrer_host?: string;
  landing_page: string;
  locale: string;
  museum_slug?: string;
  touched_at: number;
}

interface AttributionRecord { v: 1; first: Touch; last: Touch }

let landed: Touch | undefined;
let record: AttributionRecord | undefined;
let clickIds: Partial<Record<ClickId, string>> = {};

function clean(value: string | null): string | undefined {
  const text = value?.trim();
  // A tagged link that carries an email address must not become analytics data.
  return text && !text.includes("@") ? text.slice(0, MAX_LENGTH) : undefined;
}

function parseUrl(value: string): URL | undefined {
  try { return new URL(value); } catch { return undefined; }
}

function pageContext(params: URLSearchParams, path: string) {
  const landing = clean(params.get("landing"));
  const museum = /^\/[^/]+\/museums\/([^/]+)/.exec(path)?.[1] || (landing ? /^museum:(.+)$/.exec(landing)?.[1] : undefined);
  const pathLocale = /^\/(en|fr|zh-hans)(\/|$)/i.exec(path)?.[1].toLowerCase();
  return {
    landing_page: (path === "/visit" && landing ? landing : path).slice(0, MAX_LENGTH),
    locale: pathLocale || clean(params.get("locale"))?.toLowerCase() || "en",
    ...(museum ? { museum_slug: museum } : {}),
  };
}

function deriveTouch(): Touch {
  const here = new URL(window.location.href);
  const referrer = document.referrer ? parseUrl(document.referrer) : undefined;
  const sameOrigin = referrer?.origin === here.origin;
  const isTagged = (params: URLSearchParams) => [...UTM_KEYS, ...CLICK_ID_NAMES].some((key) => clean(params.get(key)));
  // A click that lands before hydration follows the plain href. The previous
  // page is then the same-origin referrer and still carries the campaign.
  const entry = !isTagged(here.searchParams) && sameOrigin && referrer && isTagged(referrer.searchParams) ? referrer : here;
  const params = entry.searchParams;
  const base = { ...pageContext(params, entry.pathname), touched_at: Date.now() };

  const utm: Partial<Record<UtmKey, string>> = {};
  for (const key of UTM_KEYS) { const value = clean(params.get(key)); if (value) utm[key] = value; }
  clickIds = {};
  for (const key of CLICK_ID_NAMES) {
    const values = params.getAll(key).filter((value) => value.trim());
    if (values.length === 1) clickIds[key] = values[0];
  }
  const clickType = CLICK_ID_NAMES.find((key) => clickIds[key]);

  const host = referrer && !sameOrigin && !INTERNAL_HOSTS.test(referrer.hostname) ? referrer.hostname.toLowerCase() : undefined;
  const hostSource = host ? SOURCES.find(([, , hosts]) => hosts.test(host))?.[0] : undefined;
  const referral = host ? { referrer_host: host } : {};

  if (Object.keys(utm).length || clickType) {
    const raw = utm.utm_source?.toLowerCase();
    const known = raw ? SOURCES.find(([, names]) => names.test(raw))?.[0] : hostSource || (clickType && CLICK_IDS[clickType].source);
    const source = known || raw || host || "unknown";
    const paid = PAID_MEDIUM.test(utm.utm_medium?.toLowerCase() || "") || CLICK_ID_NAMES.some((key) => clickIds[key] && CLICK_IDS[key].paid);
    const kind: Kind = paid ? "paid" : known ? "organic" : "referral";
    return { ...base, ...utm, ...referral, ...(clickType ? { click_id_type: clickType } : {}), source, kind, channel: `${source}_${kind}` };
  }
  // visitHref() passes an untagged referral on as from=<source>_<kind>.
  const passed = /^([a-z0-9.-]+)_(paid|organic|referral)$/.exec(params.get("from") || "");
  if (passed) return { ...base, source: passed[1], kind: passed[2] as Kind, channel: passed[0] };
  if (host) {
    const source = hostSource || host;
    const kind: Kind = hostSource ? "organic" : "referral";
    return { ...base, ...referral, source, kind, channel: `${source}_${kind}` };
  }
  return { ...base, source: "direct", kind: "direct", channel: "direct" };
}

function campaignKey(touch: Touch) {
  return [touch.channel, ...UTM_KEYS.map((key) => touch[key] || "")].join("|");
}

function readRecord(): AttributionRecord | undefined {
  if (analyticsConsent() !== "granted") return undefined;
  try {
    const stored = JSON.parse(window.localStorage.getItem(ATTRIBUTION_KEY) || "null") as AttributionRecord | null;
    if (stored?.v !== 1 || !stored.first?.channel || !stored.last?.channel) return undefined;
    return stored.last.touched_at + ATTRIBUTION_TTL_MS > Date.now() ? stored : undefined;
  } catch { return undefined; }
}

function persist() {
  try {
    if (record && analyticsConsent() === "granted") window.localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(record));
    // Click identifiers are advertising data: memory and link only, unless
    // the visitor separately accepted advertising.
    if (advertisingConsent() === "granted" && Object.keys(clickIds).length) {
      window.localStorage.setItem(CLICK_ID_KEY, JSON.stringify({ ids: clickIds, expires: Date.now() + CLICK_ID_TTL_MS }));
    }
  } catch { /* attribution must never interfere with the visit */ }
}

function current(): { landed: Touch; record: AttributionRecord } {
  if (!landed || !record) {
    landed = deriveTouch();
    const stored = readRecord();
    if (!stored) record = { v: 1, first: landed, last: landed };
    else if (landed.kind === "direct" || campaignKey(landed) === campaignKey(stored.last)) record = stored;
    else record = { v: 1, first: stored.first, last: landed };
    persist();
  }
  return { landed, record };
}

/** Call once at page load, before any client-side navigation changes the URL. */
export function captureAttribution(): AttributionRecord | undefined {
  if (typeof window === "undefined") return undefined;
  try { return current().record; } catch { return undefined; }
}

/** Adds this page load's acquisition to a /visit link; others stay unchanged. */
export function visitHref(href: string): string {
  if (typeof window === "undefined" || !href.startsWith("/visit")) return href;
  try {
    const { landed: touch } = current();
    if (touch.kind === "direct") return href;
    const [path, search = ""] = href.split("?");
    const params = new URLSearchParams(search);
    params.set("from", touch.channel);
    for (const key of UTM_KEYS) if (touch[key]) params.set(key, touch[key]);
    for (const key of CLICK_ID_NAMES) if (clickIds[key]) params.set(key, clickIds[key]);
    return `${path}?${params.toString()}`;
  } catch { return href; }
}

/** Flat, bounded properties for first-party analytics. Never a click-ID value. */
export function attributionProperties(): Record<string, string> {
  const data = captureAttribution();
  if (!data) return {};
  const { first, last } = data;
  const properties: Record<string, string | undefined> = {
    traffic_source: last.channel,
    click_id_type: last.click_id_type,
    referrer_host: last.referrer_host,
    initial_landing_page: first.landing_page,
    initial_locale: first.locale,
    initial_museum_slug: first.museum_slug,
    first_touch_channel: first.channel,
    first_touch_campaign: first.utm_campaign,
  };
  return Object.fromEntries(Object.entries(properties).filter((entry): entry is [string, string] => Boolean(entry[1])));
}

/** Current URL without credentials (hash) and without advertising click IDs. */
export function analyticsUrl(options: { keepGoogleIds?: boolean } = {}): string {
  const url = new URL(window.location.href);
  url.hash = "";
  for (const key of CLICK_ID_NAMES) {
    if (options.keepGoogleIds && CLICK_IDS[key].source === "google") continue;
    url.searchParams.delete(key);
  }
  return url.toString();
}

onConsentChange((kind, choice) => {
  if (choice === "granted") { captureAttribution(); persist(); return; }
  try { window.localStorage.removeItem(kind === "analytics" ? ATTRIBUTION_KEY : CLICK_ID_KEY); } catch { /* storage is optional */ }
});
