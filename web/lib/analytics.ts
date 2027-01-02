"use client";

import posthog from "posthog-js";
import { dispatchAdEvent } from "./ads";
import { BACKEND_URL } from "./api";
import { analyticsUrl, attributionProperties, captureAttribution, type Touch } from "./attribution";
import { analyticsConsent, onConsentChange } from "./consent";
import { ensureGoogleConfigured } from "./google-tag";

// PostHog (§13) -- the tool the original product spec names directly
// ("PostHog or equivalent", §13). No-ops entirely (init and every
// track/identify call become cheap no-ops) when NEXT_PUBLIC_POSTHOG_KEY
// isn't set, so local dev without a key, and any environment that hasn't
// opted in yet, never sends anything.
//
// Region: the actual PostHog project backing production is on US Cloud
// (NEXT_PUBLIC_POSTHOG_HOST in Vercel is us.i.posthog.com, confirmed live
// via network traffic) -- the code default below used to be eu.i.posthog.com
// on the assumption this would run on EU Cloud for the Paris museum pilot's
// GDPR posture, but that was never actually true in production and nobody
// caught the mismatch. Product decision (resolved, 2026-08, reviewed with
// the user): stay on US Cloud rather than migrate (PostHog can't move an
// existing project's region in place) -- but the default here now matches
// where data actually goes instead of where it was originally assumed to
// go, and HomeScreen's privacy_footer_note (lib/i18n.ts) says so too.
const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";
export type GoogleEventName =
  | "begin_visit"
  | "camera_opened"
  | "scan_started"
  | "artwork_recognized"
  | "recognition_failed"
  | "story_viewed"
  | "museum_guide_opened"
  | "second_scan_started"
  | "comparison_set_viewed"
  | "comparison_surprise_clicked"
  | "visit_completed"
  | "share_card_viewed"
  | "share_completed"
  | "share_saved"
  | "journey_viewed"
  | "pwa_install_prompt"
  | "pwa_installed";

export interface GoogleEventParameters {
  locale?: string;
  museum_slug?: string;
  museum_city?: string;
  recognition_mode?: "catalog" | "ai_fallback" | "other";
  source_surface?: "landing_hero" | "landing_header" | "landing_footer" | "museum-hero" | "museum-final" | "museum_page" | "artwork_page" | "guide" | "scanner" | "direct";
  artwork_id?: string;
  catalog_status?: "catalog" | "uncataloged" | "no_match" | "error";
  works_count?: number;
  method?: string;
}

// Same user action, same name in GA4. Only these bounded fields are copied;
// free text, AI candidates and comparison content stay out of GA4.
const GOOGLE_MIRRORED = new Set<string>([
  "second_scan_started", "comparison_set_viewed", "comparison_surprise_clicked",
  "visit_completed", "share_card_viewed", "share_completed", "share_saved",
] satisfies GoogleEventName[]);

function googleParameters(properties: Record<string, unknown> = {}): GoogleEventParameters {
  const text = (value: unknown) => (typeof value === "string" ? value : undefined);
  return {
    museum_slug: text(properties.museum_id),
    method: text(properties.method),
    ...(typeof properties.works_count === "number" ? { works_count: properties.works_count } : {}),
  };
}

// Entry events describe a state that is still true when a visitor answers the
// consent banner later (the session exists, the scanner is open). They wait in
// memory and are sent on acceptance, or forgotten on refusal or page unload.
// Everything else that happened before consent is never sent.
const pendingEntryEvents = new Map<string, () => void>();

function awaitConsent(key: string, send: () => void) {
  if (typeof window !== "undefined" && analyticsConsent() === undefined) pendingEntryEvents.set(key, send);
}

interface EventOptions {
  /** Identity of the underlying action; a repeat with the same ID is dropped. */
  eventId?: string;
  entry?: boolean;
}

// Only the event name and ID reach an advertising platform, never `parameters`.
const AD_EVENTS = {
  begin_visit: true, artwork_recognized: true,
  comparison_set_viewed: true, comparison_surprise_clicked: true,
  share_card_viewed: true, share_completed: true, share_saved: true,
} as const;
const sentGoogleEvents = new Set<string>();

export function trackGoogleEvent(event: GoogleEventName, parameters: GoogleEventParameters = {}, options: EventOptions = {}) {
  if (typeof window === "undefined") return;
  // Advertising has its own permission, checked inside the dispatcher.
  if (event in AD_EVENTS) dispatchAdEvent(event as keyof typeof AD_EVENTS, options.eventId || uuid());
  if (analyticsConsent() !== "granted") {
    if (options.entry) awaitConsent(`google:${event}`, () => trackGoogleEvent(event, parameters, options));
    return;
  }
  if (options.eventId) {
    const key = `${event}:${options.eventId}`;
    if (sentGoogleEvents.has(key)) return;
    sentGoogleEvents.add(key);
  }
  const args: [string, GoogleEventName, GoogleEventParameters] = ["event", event, parameters];
  try {
    ensureGoogleConfigured();
    if (typeof window.gtag === "function") {
      window.gtag(...args);
      return;
    }
    window.dataLayer = window.dataLayer || [];
    const queueGtagCommand: NonNullable<Window["gtag"]> = function queueGtagCommand() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    };
    queueGtagCommand(...args);
  } catch {
    /* Google analytics must never interfere with the visit */
  }
}

let initialized = false;

function ensureInit() {
  if (initialized || !KEY || typeof window === "undefined") return;
  posthog.init(KEY, {
    api_host: HOST,
    // Only the explicit, named events below are ever sent -- no autocapture
    // of clicks/inputs, no session replay, no page-leave heuristics. This is
    // what makes the "anonymized visit analytics" framing in HomeScreen's
    // footer copy (i18n key: privacy_footer_note) actually true.
    //
    // autocapture only covers DOM click/change capture -- heatmaps, dead-click
    // detection and Web Vitals are separate opt-in channels that otherwise
    // fall back to the PostHog project's own remote dashboard toggles (caught
    // live: production was fetching web-vitals.js and dead-clicks-autocapture.js
    // with autocapture already off). All three are disabled explicitly here so
    // this doesn't depend on the project's dashboard settings staying a
    // particular way.
    autocapture: false,
    capture_pageview: false,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    capture_performance: false,
    disable_session_recording: true,
    // A distinct_id exists (auto-generated, anonymous) from first load for
    // pre-auth events like language_selected, but no Person profile is
    // created for it -- profiles (and their cost/exposure) only start once
    // identify() below runs, i.e. once someone actually has a real user_id.
    // PostHog's default behavior on identify() merges that anonymous id's
    // prior events into the resulting Person automatically.
    person_profiles: "identified_only",
    // posthog-js records the page URL by itself, and click IDs in it are
    // advertising data.
    mask_personal_data_properties: true,
    custom_personal_data_properties: ["oppref", "ttclid", "fbclid", "gclid", "gbraid", "wbraid"],
  });
  initialized = true;
}

// Canonical public schema-v2 allowlist. Keep synchronized with
// backend/app/admin.py:PUBLIC_EVENT_ALLOWLIST; unused speculative events are
// deliberately not accepted.
export type EventName =
  | "app_opened"
  | "seo_begin_visit"
  | "session_started"
  | "onboarding_completed"
  | "language_selected"
  | "museum_selected"
  | "visit_started"
  | "recognition_started"
  | "recognition_completed"
  | "recognition_failed"
  | "catalog_match"
  | "catalog_no_match"
  | "scan_attempt"
  | "scan_opened"
  | "image_captured"
  | "scan_success"
  | "scan_failed"
  | "candidate_confirmed"
  | "result_viewed"
  | "artwork_viewed"
  | "artwork_card_opened"
  | "artwork_card_read_time"
  | "audio_started"
  | "audio_completed"
  | "artwork_added"
  | "artwork_favorited"
  | "favorite_added"
  | "mission_completed"
  | "achievement_unlocked"
  | "progress_viewed"
  | "finish_visit_clicked"
  | "visit_completed"
  | "recap_viewed"
  | "recap_generated"
  | "second_scan_started"
  | "share_card_viewed"
  | "share_clicked"
  | "share_saved"
  | "share_started"
  | "share_completed"
  | "pwa_install_cta_shown"
  | "pwa_install_cta_clicked"
  | "pwa_install_prompt_shown"
  | "pwa_install_started"
  | "pwa_install_prompt_accepted"
  | "pwa_install_prompt_dismissed"
  | "pwa_installed"
  | "pwa_standalone_open"
  | "pwa_ios_instructions_shown"
  | "comparison_set_viewed"
  | "comparison_surprise_clicked";

const ANON_KEY = "elyio-anonymous-id";
const SESSION_KEY = "elyio-session-id";
const SESSION_STARTED_KEY = "elyio-session-started";
const ACQUISITION_KEY = "elyio-acquisition-session";
const ACQUISITION_SENT_KEY = "elyio-acquisition-attributed";
const ACQUISITION_URL = process.env.NEXT_PUBLIC_ACQUISITION_URL || "https://agent.elyio.co/acquisition-api";
const QA_TOKEN_KEY = "elyio-trusted-qa-token";
let analyticsAuthToken: string | undefined;

function uuid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16);
    return (char === "x" ? value : (value & 0x3) | 0x8).toString(16);
  });
}

function getOrCreateStoredId(storage: Storage, key: string) {
  let value = storage.getItem(key);
  if (!value) {
    value = uuid();
    storage.setItem(key, value);
  }
  return value;
}

export function getAnonymousId() {
  try {
    return getOrCreateStoredId(window.localStorage, ANON_KEY);
  } catch {
    return undefined;
  }
}

export function getSessionId() {
  try {
    return getOrCreateStoredId(window.sessionStorage, SESSION_KEY);
  } catch {
    return undefined;
  }
}

export function acquisitionSessionId() {
  if (analyticsConsent() !== "granted") return undefined;
  try {
    const now = Date.now();
    const stored = window.localStorage.getItem(ACQUISITION_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as { id?: string; expires?: number };
      if (parsed.id && typeof parsed.expires === "number" && parsed.expires > now) return parsed.id;
    }
    const id = uuid();
    window.localStorage.setItem(ACQUISITION_KEY, JSON.stringify({ id, expires: now + 7 * 24 * 60 * 60 * 1000 }));
    return id;
  } catch { return undefined; }
}

// Field set of AGENT's existing contract -- do not add keys here.
function acquisitionTouch(touch: Touch) {
  return {
    source: touch.source,
    platform: acquisitionPlatform(touch),
    referrer: touch.referrer_host,
    landing_url: analyticsUrl(),
    utm_source: touch.utm_source,
    utm_medium: touch.utm_medium,
    utm_campaign: touch.utm_campaign,
    utm_content: touch.utm_content,
    utm_term: touch.utm_term,
    attribution_token: touch.utm_content?.startsWith("pub_") ? touch.utm_content : undefined,
  };
}

function acquisitionPlatform(touch: Touch) {
  return ["instagram", "facebook", "tiktok"].includes(touch.source) ? touch.source : undefined;
}

// First-party name -> AGENT name.
const ACQUISITION_EVENTS: Partial<Record<EventName, string>> = {
  session_started: "session_started",
  seo_begin_visit: "begin_visit",
  visit_started: "visit_started",
  scan_opened: "scan_opened",
  scan_success: "scan_success",
};

function postAcquisition(path: string, payload: unknown) {
  return fetch(`${ACQUISITION_URL}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), keepalive: true });
}

let attributionInFlight = false;

function sendAcquisition(event: EventName, eventId: string, attemptId?: string) {
  const acquisition_session_id = acquisitionSessionId();
  const touch = captureAttribution()?.last;
  if (!acquisition_session_id || !touch) return;
  const base = { brand: "elyio", acquisition_session_id, anonymous_visitor_id: getAnonymousId() };

  // One attribution record per touchpoint and acquisition session. It is
  // marked as sent only once AGENT accepted it, so a failure is retried.
  const marker = `${acquisition_session_id}:${touch.touched_at}`;
  let delivered = false;
  try { delivered = window.localStorage.getItem(ACQUISITION_SENT_KEY) === marker; } catch { /* storage is optional */ }
  if (!delivered && !attributionInFlight) {
    attributionInFlight = true;
    void postAcquisition("/v1/attribution", { ...base, touch: acquisitionTouch(touch) })
      .then((response) => { if (response.ok) window.localStorage.setItem(ACQUISITION_SENT_KEY, marker); })
      .catch(() => undefined)
      .finally(() => { attributionInFlight = false; });
  }

  const event_name = ACQUISITION_EVENTS[event];
  if (!event_name) return;
  // The backend reports the same successful scan under this ID, so AGENT can
  // recognize the two deliveries as one event.
  const event_id = event === "scan_success" && attemptId ? `elyio-scan-${attemptId}` : eventId;
  void postAcquisition("/v1/events", { ...base, event_id, event_name, occurred_at: new Date().toISOString(), source: "BROWSER", authority: "CLIENT", platform: acquisitionPlatform(touch) }).catch(() => undefined);
}

function trustedQaToken() {
  try {
    return window.sessionStorage.getItem(QA_TOKEN_KEY) || undefined;
  } catch {
    return undefined;
  }
}

export function setAnalyticsAuthToken(token?: string) {
  analyticsAuthToken = token;
}

function deviceType() {
  const ua = navigator.userAgent;
  if (/ipad|tablet/i.test(ua)) return "tablet";
  if (/mobile|iphone|android/i.test(ua)) return "mobile";
  return "desktop";
}

function osName() {
  const ua = navigator.userAgent;
  if (/iphone|ipad|ios/i.test(ua)) return "iOS";
  if (/android/i.test(ua)) return "Android";
  if (/windows/i.test(ua)) return "Windows";
  if (/mac os|macintosh/i.test(ua)) return "macOS";
  return "other";
}

function browserName() {
  const ua = navigator.userAgent;
  if (/edg/i.test(ua)) return "Edge";
  if (/crios|chrome/i.test(ua)) return "Chrome";
  if (/firefox|fxios/i.test(ua)) return "Firefox";
  if (/safari/i.test(ua)) return "Safari";
  return "other";
}

function sendFirstPartyEvent(event: EventName, event_id: string, properties: Record<string, unknown>) {
  const touch = captureAttribution()?.last;
  const payload = {
    schema_version: 2,
    event_id,
    event_name: event,
    client_occurred_at: new Date().toISOString(),
    anonymous_id: getAnonymousId(),
    session_id: getSessionId(),
    museum_id: typeof properties?.museum_id === "string" ? properties.museum_id : undefined,
    artwork_id: typeof properties?.artwork_id === "string" ? properties.artwork_id : undefined,
    recognition_attempt_id: typeof properties?.recognition_attempt_id === "string" ? properties.recognition_attempt_id : undefined,
    properties,
    // Always explicit: without it the backend falls back to
    // properties.source, which names a UI surface, not a traffic source.
    source: touch?.source.slice(0, 120),
    referrer: document.referrer.split(/[?#]/)[0] || undefined,
    utm_source: touch?.utm_source,
    utm_medium: touch?.utm_medium,
    utm_campaign: touch?.utm_campaign,
    utm_content: touch?.utm_content,
    language: navigator.language,
    device_type: deviceType(),
    os: osName(),
    browser: browserName(),
    path: analyticsUrl().slice(window.location.origin.length, window.location.origin.length + 2048),
  };
  const body = JSON.stringify(payload);
  const qaToken = trustedQaToken();
  try {
    if (navigator.sendBeacon && !analyticsAuthToken && !qaToken) {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(`${BACKEND_URL}/v1/events`, blob)) return;
    }
  } catch { /* event transport must never interfere with the visit */ }
  void fetch(`${BACKEND_URL}/v1/events`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(analyticsAuthToken ? { Authorization: `Bearer ${analyticsAuthToken}` } : {}),
      ...(qaToken ? { "X-ELYIO-QA-Token": qaToken } : {}),
    },
    body,
    keepalive: true,
  }).catch(() => undefined);
}

export function trackSessionStartedOnce(properties?: Record<string, unknown>) {
  trackOncePerSession("session_started", SESSION_STARTED_KEY, properties);
}

/** The marker is written only when the event is really sent, never before consent. */
export function trackOncePerSession(event: EventName, key: string, properties?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  if (analyticsConsent() !== "granted") {
    awaitConsent(key, () => trackOncePerSession(event, key, properties));
    return;
  }
  try {
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
  } catch {
    // If sessionStorage is unavailable, emit the event rather than losing
    // session-start visibility entirely.
  }
  track(event, properties);
}

// React may run a state updater or an effect more than once for one action.
const REPEAT_WINDOW_MS = 500;
const recentEvents = new Map<string, number>();
const sentAttemptEvents = new Set<string>();

function isRepeat(event: EventName, properties?: Record<string, unknown>) {
  const attempt = properties?.recognition_attempt_id;
  if (typeof attempt === "string") {
    const key = `${event}:${attempt}`;
    if (sentAttemptEvents.has(key)) return true;
    sentAttemptEvents.add(key);
    return false;
  }
  const now = Date.now();
  for (const [key, at] of recentEvents) if (now - at >= REPEAT_WINDOW_MS) recentEvents.delete(key);
  const key = `${event}:${JSON.stringify(properties || {})}`;
  if (recentEvents.has(key)) return true;
  recentEvents.set(key, now);
  return false;
}

export function track(event: EventName, properties?: Record<string, unknown>, options: Pick<EventOptions, "entry"> = {}) {
  if (typeof window === "undefined") return;
  if (analyticsConsent() !== "granted") {
    if (options.entry) awaitConsent(event, () => track(event, properties, options));
    return;
  }
  try {
    if (isRepeat(event, properties)) return;
    const eventId = uuid();
    const attemptId = typeof properties?.recognition_attempt_id === "string" ? properties.recognition_attempt_id : undefined;
    const enriched = { ...attributionProperties(), ...properties };
    sendFirstPartyEvent(event, eventId, enriched);
    sendAcquisition(event, eventId, attemptId);
    if (GOOGLE_MIRRORED.has(event)) trackGoogleEvent(event as GoogleEventName, googleParameters(properties));
    ensureInit();
    if (KEY) posthog.capture(event, enriched);
  } catch { /* analytics must never interfere with the visit */ }
}

onConsentChange((kind, choice) => {
  if (kind !== "analytics") return;
  const pending = [...pendingEntryEvents.values()];
  pendingEntryEvents.clear();
  if (choice === "granted") {
    if (initialized) posthog.opt_in_capturing({ captureEventName: false });
    if (pendingUserId) identify(pendingUserId);
    pending.forEach((send) => send());
    return;
  }
  if (initialized) posthog.opt_out_capturing();
  try {
    window.localStorage.removeItem(ACQUISITION_KEY);
    window.localStorage.removeItem(ACQUISITION_SENT_KEY);
  } catch { /* storage is optional */ }
});

/**
 * Opening My Art Journey. Our own event API accepts a fixed list of names that
 * does not include this one yet, so it goes to GA4 and PostHog only.
 */
export function trackJourneyViewed(properties: { works_count: number; museums_count: number; visits_count: number }) {
  trackGoogleEvent("journey_viewed", { works_count: properties.works_count });
  if (typeof window === "undefined" || analyticsConsent() !== "granted") return;
  try {
    ensureInit();
    if (KEY) posthog.capture("journey_viewed", { ...attributionProperties(), ...properties });
  } catch { /* analytics must never interfere with the visit */ }
}

let pendingUserId: string | undefined;

// Called once a Supabase session resolves to a real user. Only the id is
// sent as the distinct_id -- deliberately no email/name/PII as person
// properties, so a PostHog person profile identifies *which* anonymized user
// did something, not who they are by name/email.
export function identify(userId: string) {
  if (!KEY || typeof window === "undefined") return;
  pendingUserId = userId;
  if (analyticsConsent() !== "granted") return;
  ensureInit();
  posthog.identify(userId);
}
