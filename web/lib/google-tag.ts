"use client";

import { analyticsUrl } from "./attribution";
import { analyticsConsent, type ConsentChoice } from "./consent";

export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
export const GA_ENABLED = process.env.NODE_ENV === "production" && Boolean(GA_MEASUREMENT_ID);

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

// The banner asks only for analytics permission, so the advertising signals
// are denied in every state.
const ADS_DENIED = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" } as const;

let consentDefaultsInitialized = false;
let configured = false;
let currentLocation = "";

// gtag keeps the last value, so an event sent right after a client-side
// navigation would otherwise be reported on the previous page.
function syncLocation() {
  const page_location = analyticsUrl({ keepGoogleIds: true });
  if (page_location !== currentLocation) window.gtag?.("set", { page_location });
  currentLocation = page_location;
  return page_location;
}

export function ensureConsentDefaults() {
  window.dataLayer = window.dataLayer || [];
  // Google documents the gtag shim with the Arguments object; keep this shape so gtag.js drains the queue correctly.
  // eslint-disable-next-line prefer-rest-params
  window.gtag = window.gtag || function gtag() { window.dataLayer?.push(arguments); };
  if (consentDefaultsInitialized) return;
  consentDefaultsInitialized = true;
  window.gtag("consent", "default", { analytics_storage: "denied", ...ADS_DENIED, wait_for_update: 500 });
}

/**
 * Loads and configures GA once. Every event path calls this first: an event
 * queued ahead of `config` has no destination and GA silently drops it.
 */
export function ensureGoogleConfigured() {
  if (!GA_ENABLED || !GA_MEASUREMENT_ID || analyticsConsent() !== "granted") return;
  if (configured) { syncLocation(); return; }
  configured = true;
  ensureConsentDefaults();
  if (!document.getElementById("elyio-ga4")) {
    const script = document.createElement("script");
    script.id = "elyio-ga4";
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
    document.head.appendChild(script);
  }
  window.gtag?.("js", new Date());
  window.gtag?.("consent", "update", { analytics_storage: "granted", ...ADS_DENIED });
  syncLocation();
  window.gtag?.("config", GA_MEASUREMENT_ID, { send_page_view: false });
}

export function applyGoogleConsent(choice: ConsentChoice) {
  if (!GA_ENABLED) return;
  // Google's documented opt-out switch: without it an already loaded tag keeps
  // sending cookieless pings (scroll, outbound click) after revocation.
  (window as unknown as Record<string, unknown>)[`ga-disable-${GA_MEASUREMENT_ID}`] = choice === "denied";
  ensureConsentDefaults();
  if (choice === "granted") ensureGoogleConfigured();
  window.gtag?.("consent", "update", { analytics_storage: choice, ...ADS_DENIED });
}

export function sendGooglePageView() {
  if (!GA_ENABLED || analyticsConsent() !== "granted") return;
  try {
    ensureGoogleConfigured();
    window.gtag?.("event", "page_view", { page_location: syncLocation(), page_title: document.title });
  } catch { /* Google analytics must never interfere with the visit */ }
}
