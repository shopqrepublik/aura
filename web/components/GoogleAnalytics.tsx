"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { localeFromPath } from "@/components/MarketingRuntime";
import { ADS_ENABLED } from "@/lib/ads";
import { trackGoogleEvent } from "@/lib/analytics";
import { advertisingConsent, analyticsConsent, onConsentChange, setAdvertisingConsent, setAnalyticsConsent, type ConsentChoice } from "@/lib/consent";
import { applyGoogleConsent, GA_ENABLED, sendGooglePageView } from "@/lib/google-tag";

export default function GoogleAnalytics() {
  const enabled = GA_ENABLED;
  const pathname = usePathname();
  const viewedPath = useRef("");
  const [choice, setChoice] = useState<ConsentChoice | null | undefined>(undefined);
  // Separate from `choice`, which also drives the re-opened settings banner.
  const [granted, setGranted] = useState(false);
  const [ads, setAds] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const stored = analyticsConsent() ?? null;
    if (stored) applyGoogleConsent(stored);
    queueMicrotask(() => { setChoice(stored); setAds(advertisingConsent() === "granted"); setGranted(stored === "granted"); });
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
  if (choice !== null) {
    const settingsLabel = localeFromPath(pathname) === "fr" ? "Paramètres de confidentialité" : localeFromPath(pathname) === "zh-hans" ? "隐私与分析设置" : "Privacy / Analytics settings";
    return <button type="button" className="fixed bottom-3 right-3 z-50 rounded-full bg-black/70 px-3 py-2 text-xs text-white shadow" onClick={() => { setAds(advertisingConsent() === "granted"); setChoice(null); }}>{settingsLabel}</button>;
  }
  const locale = localeFromPath(pathname);
  const copy = locale === "fr"
    ? { title: "Votre choix de confidentialité", body: "ELYIO souhaite mesurer les parcours de visite avec Google Analytics, PostHog et ses propres outils. Les images de la caméra et vos coordonnées n’en font pas partie.", ads: "Autoriser aussi la mesure publicitaire avec OpenAI (facultatif) : pages vues et actions dans ELYIO, pour évaluer nos annonces dans ChatGPT.", more: "Confidentialité", reject: "Refuser", accept: "Accepter" }
    : locale === "zh-hans"
      ? { title: "您的隐私选择", body: "ELYIO 希望使用 Google Analytics、PostHog 和自有工具了解参观流程。其中不包含相机图像或联系方式。", ads: "同时允许通过 OpenAI 衡量广告效果（可选）：页面浏览和在 ELYIO 中的操作，用于评估我们在 ChatGPT 中的广告。", more: "隐私说明", reject: "拒绝", accept: "接受" }
      : { title: "Your privacy choice", body: "ELYIO would like to measure visit journeys with Google Analytics, PostHog and its own tools. Camera images and contact details are not included.", ads: "Also allow ad measurement with OpenAI (optional): page views and actions in ELYIO, to see how our ads in ChatGPT perform.", more: "Privacy", reject: "Decline", accept: "Accept" };

  // Declining refuses both. Accepting covers advertising only when its own box
  // is ticked; unticking it later withdraws advertising alone.
  const choose = (next: ConsentChoice) => {
    if (ADS_ENABLED) setAdvertisingConsent(next === "granted" && ads ? "granted" : "denied");
    setAnalyticsConsent(next);
  };

  return (
    <aside className="ga-consent" aria-label={copy.title}>
      <div>
        <strong>{copy.title}</strong>
        <p>{copy.body} <Link href={`/${locale}/privacy`}>{copy.more}</Link></p>
        {ADS_ENABLED && <label className="ga-consent-ads"><input type="checkbox" checked={ads} onChange={(event) => setAds(event.target.checked)} /><span>{copy.ads}</span></label>}
      </div>
      <div className="ga-consent-actions">
        <button type="button" onClick={() => choose("denied")}>{copy.reject}</button>
        <button type="button" className="ga-consent-accept" onClick={() => choose("granted")}>{copy.accept}</button>
      </div>
    </aside>
  );
}
