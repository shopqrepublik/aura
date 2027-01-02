"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { localeFromPath } from "@/components/MarketingRuntime";
import { ADS_ENABLED } from "@/lib/ads";
import { trackGoogleEvent } from "@/lib/analytics";
import { advertisingConsent, analyticsConsent, onConsentChange, setAdvertisingConsent, setAnalyticsConsent, type ConsentChoice } from "@/lib/consent";
import { applyGoogleConsent, GA_ENABLED, sendGooglePageView } from "@/lib/google-tag";

const COPY = {
  en: {
    settings: "Privacy / Analytics settings",
    title: "Your privacy choice",
    body: "With your permission, ELYIO uses analytics and, for our ads in ChatGPT, OpenAI ad measurement. Camera images and contact details are not included.",
    more: "Privacy",
    accept: "Accept all",
    reject: "Reject all",
    customize: "Customize preferences",
    analytics: "Analytics: how visits go, with Google Analytics, PostHog and ELYIO’s own tools.",
    ads: "Advertising: page views and actions in ELYIO, shared with OpenAI to measure our ads in ChatGPT.",
    save: "Save preferences",
  },
  fr: {
    settings: "Paramètres de confidentialité",
    title: "Votre choix de confidentialité",
    body: "Avec votre accord, ELYIO utilise des outils d’analyse et, pour nos annonces dans ChatGPT, la mesure publicitaire d’OpenAI. Les images de la caméra et vos coordonnées n’en font pas partie.",
    more: "Confidentialité",
    accept: "Tout accepter",
    reject: "Tout refuser",
    customize: "Personnaliser mes choix",
    analytics: "Analyses : déroulement des visites, avec Google Analytics, PostHog et les outils d’ELYIO.",
    ads: "Publicité : pages vues et actions dans ELYIO, transmises à OpenAI pour mesurer nos annonces dans ChatGPT.",
    save: "Enregistrer mes choix",
  },
  "zh-hans": {
    settings: "隐私与分析设置",
    title: "您的隐私选择",
    body: "经您许可，ELYIO 会使用分析工具，并通过 OpenAI 衡量我们在 ChatGPT 中的广告效果。其中不包含相机图像或联系方式。",
    more: "隐私说明",
    accept: "全部接受",
    reject: "全部拒绝",
    customize: "自定义偏好",
    analytics: "分析：通过 Google Analytics、PostHog 和 ELYIO 自有工具了解参观流程。",
    ads: "广告：将页面浏览和在 ELYIO 中的操作发送给 OpenAI，用于衡量我们在 ChatGPT 中的广告。",
    save: "保存偏好",
  },
} as const;

// The scanner has no locale in its path; its link carries it as a parameter.
function panelLocale(pathname: string) {
  return pathname === "/visit" ? localeFromPath(`/${new URLSearchParams(window.location.search).get("locale") || ""}`) : localeFromPath(pathname);
}

export default function GoogleAnalytics() {
  const enabled = GA_ENABLED;
  const pathname = usePathname();
  const viewedPath = useRef("");
  const [choice, setChoice] = useState<ConsentChoice | null | undefined>(undefined);
  // Separate from `choice`, which also drives the re-opened settings banner.
  const [granted, setGranted] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [preferences, setPreferences] = useState({ analytics: false, ads: false });
  // On a client-side move to the scanner this renders before the address bar
  // has the new `?locale=`, so the panel would fall back to English.
  const [locale, setLocale] = useState<ReturnType<typeof panelLocale>>("en");
  useEffect(() => queueMicrotask(() => setLocale(panelLocale(pathname))), [pathname]);

  useEffect(() => {
    if (!enabled) return;
    const stored = analyticsConsent() ?? null;
    if (stored) applyGoogleConsent(stored);
    queueMicrotask(() => { setChoice(stored); setGranted(stored === "granted"); });
    return onConsentChange((kind, next) => {
      if (kind !== "analytics") return;
      applyGoogleConsent(next);
      setChoice(next);
      setGranted(next === "granted");
    });
  }, [enabled]);

  // One page view per page. The scanner pushes same-path history entries for
  // its internal screens; those are not pages. GA4's own "history events"
  // option must stay off for this property, otherwise views double.
  useEffect(() => {
    if (!enabled || !granted || viewedPath.current === pathname) return;
    const timer = window.setTimeout(() => { // lets Next.js commit the new document title
      viewedPath.current = pathname;
      sendGooglePageView();
      const guide = pathname.match(/^\/(en|fr|zh-hans)\/museums\/([^/]+)\/?$/i);
      if (guide) trackGoogleEvent("museum_guide_opened", { locale: guide[1].toLowerCase(), museum_slug: guide[2], source_surface: "direct" });
    }, 50);
    return () => window.clearTimeout(timer);
  }, [enabled, granted, pathname]);

  if (!enabled) return null;
  // `choice` is only set after mount, so the server and the first client
  // render agree on rendering nothing.
  if (choice === undefined) return null;
  const copy = COPY[locale];
  if (choice !== null) {
    const reopen = () => {
      setPreferences({ analytics: analyticsConsent() === "granted", ads: advertisingConsent() === "granted" });
      setCustomizing(true); // shows what is currently allowed
      setChoice(null);
    };
    return <button type="button" className="fixed bottom-3 right-3 z-50 rounded-full bg-black/70 px-3 py-2 text-xs text-white shadow" onClick={reopen}>{copy.settings}</button>;
  }

  // An earlier analytics-only choice is never extended to advertising: only a
  // press on one of these buttons changes a permission.
  const save = (analytics: boolean, ads: boolean) => {
    if (ADS_ENABLED) setAdvertisingConsent(ads ? "granted" : "denied");
    setAnalyticsConsent(analytics ? "granted" : "denied");
    setCustomizing(false);
  };
  const option = (key: keyof typeof preferences) => (
    <label className="ga-consent-option">
      <input type="checkbox" name={key} checked={preferences[key]} onChange={(event) => setPreferences({ ...preferences, [key]: event.target.checked })} />
      <span>{copy[key]}</span>
    </label>
  );

  return (
    <aside className={`ga-consent${pathname === "/visit" ? " ga-consent-scanner" : ""}`} aria-label={copy.title}>
      <div>
        <strong>{copy.title}</strong>
        <p>{copy.body} <Link href={`/${locale}/privacy`}>{copy.more}</Link></p>
        {customizing && (
          <div id="ga-consent-preferences" className="ga-consent-preferences">
            {option("analytics")}
            {ADS_ENABLED && option("ads")}
            <button type="button" className="ga-consent-save" onClick={() => save(preferences.analytics, preferences.ads)}>{copy.save}</button>
          </div>
        )}
      </div>
      <div className="ga-consent-actions">
        <button type="button" className="ga-consent-main ga-consent-accept" onClick={() => save(true, true)}>{copy.accept}</button>
        <button type="button" className="ga-consent-main ga-consent-reject" onClick={() => save(false, false)}>{copy.reject}</button>
        <button type="button" className="ga-consent-customize" aria-expanded={customizing} aria-controls="ga-consent-preferences" onClick={() => setCustomizing(!customizing)}>{copy.customize}</button>
      </div>
    </aside>
  );
}
