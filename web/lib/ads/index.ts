"use client";

import { advertisingConsent, onConsentChange } from "../consent";
import { AD_PROVIDERS, type AdEventName, type AdProvider } from "./providers";

const ACTIVATED_KEY = "elyio-ad-activated";
const EXCLUDED_PATHS = /^\/(admin|design|louvre-golden20-preview)(\/|$)/;
const loaded = new Set<AdProvider>();
const sent = new Set<string>();

function isolated(run: () => void) {
  try { run(); } catch { /* advertising must never interfere with the visit */ }
}

function allowed() {
  if (!AD_PROVIDERS.length || typeof window === "undefined" || process.env.NODE_ENV !== "production") return false;
  if (advertisingConsent() !== "granted" || EXCLUDED_PATHS.test(window.location.pathname)) return false;
  // The SDKs read the page URL themselves: never run beside a sign-in token.
  if (window.location.hash.includes("access_token")) return false;
  try { if (window.sessionStorage.getItem("elyio-trusted-qa-token")) return false; } catch { /* storage is optional */ }
  return true;
}

/** Sends one shared event to every configured platform, at most once per ID. */
export function dispatchAdEvent(event: AdEventName, eventId: string) {
  if (!allowed()) return;
  const key = `${event}:${eventId}`;
  if (sent.has(key)) return;
  sent.add(key);
  for (const provider of AD_PROVIDERS) {
    isolated(() => {
      if (!loaded.has(provider)) {
        loaded.add(provider);
        provider.load();
        provider.setConsent(true);
      }
      provider.send(event, eventId);
    });
  }
  if (event === "artwork_recognized") dispatchFirstRecognition(eventId);
}

// Activation is counted once per browser, unlike artwork_recognized.
function dispatchFirstRecognition(eventId: string) {
  try {
    if (window.localStorage.getItem(ACTIVATED_KEY)) return;
    window.localStorage.setItem(ACTIVATED_KEY, "1");
  } catch { return; /* uniqueness cannot be guaranteed without storage */ }
  dispatchAdEvent("first_artwork_recognized", `first-${eventId}`);
}

onConsentChange((kind, choice) => {
  if (kind !== "advertising") return;
  for (const provider of loaded) isolated(() => provider.setConsent(choice === "granted"));
  if (choice === "denied") isolated(() => window.localStorage.removeItem(ACTIVATED_KEY));
});
