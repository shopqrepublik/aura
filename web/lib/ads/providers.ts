"use client";

// One adapter per advertising platform. An adapter knows only how to load its
// SDK, pass on consent and translate the shared events; whether anything may
// run at all is decided in ./index.ts.
//
// Payloads are deliberately empty of visitor data: no artwork, museum,
// location, image, account or recognition detail ever reaches a platform.

export type AdEventName =
  | "page_view"
  | "begin_visit"
  | "artwork_recognized"
  | "first_artwork_recognized"
  | "comparison_set_viewed"
  | "comparison_surprise_clicked"
  | "share_card_viewed"
  | "share_completed"
  | "share_saved";

export interface AdProvider {
  name: string;
  load(): void;
  setConsent(granted: boolean): void;
  send(event: AdEventName, eventId: string): void;
}

type Queue = ((...args: unknown[]) => void) & { [key: string]: unknown };
type AdWindow = Window & { oaiq?: Queue; fbq?: Queue; _fbq?: Queue; ttq?: TikTokQueue; TiktokAnalyticsObject?: string };
type TikTokQueue = unknown[] & { [method: string]: (...args: unknown[]) => void };

const adWindow = () => window as unknown as AdWindow;

function configured(value: string | undefined, format: RegExp): string | undefined {
  const id = value?.trim();
  return id && format.test(id) ? id : undefined;
}

const OPENAI_ID = configured(process.env.NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID, /^[\w-]{6,128}$/);
const META_ID = configured(process.env.NEXT_PUBLIC_META_PIXEL_ID, /^\d{6,20}$/);
const TIKTOK_ID = configured(process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID, /^[A-Z0-9]{10,40}$/);

function insertScript(src: string) {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

// https://developers.openai.com/ads/measurement-pixel
function openai(pixelId: string): AdProvider {
  return {
    name: "openai",
    load() {
      const w = adWindow();
      if (!w.oaiq) {
        const queue = function (...args: unknown[]) { (queue.q as unknown[]).push(args); } as Queue;
        queue.q = [];
        w.oaiq = queue;
        insertScript("https://bzrcdn.openai.com/sdk/oaiq.min.js");
      }
      // load() runs only after the visitor agreed. Do not start with `false`:
      // the SDK then deletes its click-ID cookie on every page load.
      w.oaiq("consent", true);
      // No `user` object and no `debug`. Automatic matching is kept off by the
      // CSP in next.config.ts.
      w.oaiq("init", { pixelId });
    },
    setConsent(granted) { adWindow().oaiq?.("consent", granted); },
    send(event, eventId) {
      if (event === "page_view") {
        const path = window.location.pathname;
        adWindow().oaiq?.("measure", "page_viewed", { type: "contents", contents: [{ id: path, name: path, content_type: "page" }] }, { event_id: eventId });
        return;
      }
      adWindow().oaiq?.("measure", "custom", { type: "custom" }, { custom_event_name: event, event_id: eventId });
    },
  };
}

// https://developers.facebook.com/docs/meta-pixel
function meta(pixelId: string): AdProvider {
  return {
    name: "meta",
    load() {
      const w = adWindow();
      if (!w.fbq) {
        const queue = function (...args: unknown[]) {
          if (typeof queue.callMethod === "function") (queue.callMethod as (...a: unknown[]) => void).apply(queue, args);
          else (queue.queue as unknown[]).push(args);
        } as Queue;
        queue.push = queue;
        queue.loaded = true;
        queue.version = "2.0";
        queue.queue = [];
        // Page views are sent here on real route changes; the scanner also
        // pushes same-URL history entries that are not page views.
        queue.disablePushState = true;
        w.fbq = queue;
        w._fbq = w._fbq || queue;
        insertScript("https://connect.facebook.net/en_US/fbevents.js");
      }
      w.fbq("consent", "revoke");
      w.fbq("set", "autoConfig", false, pixelId); // no automatic button/form capture
      w.fbq("init", pixelId);
    },
    setConsent(granted) { adWindow().fbq?.("consent", granted ? "grant" : "revoke"); },
    send(event, eventId) {
      if (event === "page_view") adWindow().fbq?.("trackSingle", pixelId, "PageView", {}, { eventID: eventId });
      else adWindow().fbq?.("trackSingleCustom", pixelId, event, {}, { eventID: eventId });
    },
  };
}

// https://ads.tiktok.com/help/article/custom-events. TikTok's developer portal
// could not be read when this was written: confirm with TikTok Pixel Helper
// before the first activation (docs/growth/ELYIO_MARKETING_ANALYTICS.md).
function tiktok(pixelId: string): AdProvider {
  return {
    name: "tiktok",
    load() {
      const w = adWindow();
      if (!w.ttq) {
        const queue = [] as unknown as TikTokQueue;
        for (const method of ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie", "holdConsent", "revokeConsent", "grantConsent"]) {
          queue[method] = (...args: unknown[]) => { queue.push([method, ...args]); };
        }
        const registry = queue as unknown as Record<string, Record<string, unknown>>;
        registry._i = { [pixelId]: Object.assign([], { _u: "https://analytics.tiktok.com/i18n/pixel/events.js" }) };
        registry._t = { [pixelId]: Date.now() };
        registry._o = { [pixelId]: {} };
        w.TiktokAnalyticsObject = "ttq";
        w.ttq = queue;
        queue.holdConsent();
        insertScript(`https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(pixelId)}&lib=ttq`);
      }
    },
    setConsent(granted) { const q = adWindow().ttq; if (granted) q?.grantConsent(); else q?.revokeConsent(); },
    send(event, eventId) {
      if (event === "page_view") adWindow().ttq?.page();
      else adWindow().ttq?.track(event, {}, { event_id: eventId });
    },
  };
}

export const AD_PROVIDERS: AdProvider[] = [
  ...(OPENAI_ID ? [openai(OPENAI_ID)] : []),
  ...(META_ID ? [meta(META_ID)] : []),
  ...(TIKTOK_ID ? [tiktok(TIKTOK_ID)] : []),
];
