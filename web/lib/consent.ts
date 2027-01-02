"use client";

// Two independent permissions. The privacy panel (components/GoogleAnalytics.tsx)
// can grant or refuse both at once, or each on its own; until advertising is
// granted there is no advertising SDK and no advertising request. One permission
// must never be inferred from the other, or from an earlier choice.
export type ConsentChoice = "granted" | "denied";
export type ConsentKind = "analytics" | "advertising";

export const GA_CONSENT_KEY = "elyio-google-consent";
export const ADS_CONSENT_KEY = "elyio-advertising-consent";

const KEYS: Record<ConsentKind, string> = { analytics: GA_CONSENT_KEY, advertising: ADS_CONSENT_KEY };
// Keeps the choice effective for this page load when storage is unavailable.
const overrides: Partial<Record<ConsentKind, ConsentChoice>> = {};
type Listener = (kind: ConsentKind, choice: ConsentChoice) => void;
const listeners = new Set<Listener>();

function parse(value: string | null): ConsentChoice | undefined {
  return value === "granted" || value === "denied" ? value : undefined;
}

function read(kind: ConsentKind): ConsentChoice | undefined {
  if (typeof window === "undefined") return undefined;
  if (overrides[kind]) return overrides[kind];
  try { return parse(window.localStorage.getItem(KEYS[kind])); } catch { return undefined; }
}

function apply(kind: ConsentKind, choice: ConsentChoice) {
  overrides[kind] = choice;
  for (const listener of [...listeners]) {
    try { listener(kind, choice); } catch { /* consent handling must never interfere with the visit */ }
  }
}

function write(kind: ConsentKind, choice: ConsentChoice) {
  try { window.localStorage.setItem(KEYS[kind], choice); } catch { /* the in-memory choice still applies */ }
  apply(kind, choice);
}

export const analyticsConsent = () => read("analytics");
export const advertisingConsent = () => read("advertising");
export const setAnalyticsConsent = (choice: ConsentChoice) => write("analytics", choice);
export const setAdvertisingConsent = (choice: ConsentChoice) => write("advertising", choice);

export function onConsentChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// A choice made or withdrawn in another tab applies to this one as well.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    for (const kind of Object.keys(KEYS) as ConsentKind[]) {
      if (event.key !== KEYS[kind]) continue;
      const choice = parse(event.newValue);
      if (choice) apply(kind, choice);
    }
  });
}
