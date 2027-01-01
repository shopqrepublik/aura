"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { localeFromPath } from "@/components/MarketingRuntime";
import { trackGoogleEvent } from "@/lib/analytics";
import { analyticsConsent, onConsentChange, setAnalyticsConsent, type ConsentChoice } from "@/lib/consent";
import { applyGoogleConsent, GA_ENABLED, sendGooglePageView } from "@/lib/google-tag";

export default function GoogleAnalytics() {
  const enabled = GA_ENABLED;
  const pathname = usePathname();
  const viewedPath = useRef("");
  const [choice, setChoice] = useState<ConsentChoice | null | undefined>(undefined);
  // Separate from `choice`, which also drives the re-opened settings banner.
  const [granted, setGranted] = useState(false);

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
  if (choice !== null) {
    const settingsLabel = localeFromPath(pathname) === "fr" ? "Paramètres de confidentialité" : localeFromPath(pathname) === "zh-hans" ? "隐私与分析设置" : "Privacy / Analytics settings";
    return <button type="button" className="fixed bottom-3 right-3 z-50 rounded-full bg-black/70 px-3 py-2 text-xs text-white shadow" onClick={() => setChoice(null)}>{settingsLabel}</button>;
  }
  const locale = localeFromPath(pathname);
  const copy = locale === "fr"
    ? { title: "Votre choix de confidentialité", body: "ELYIO souhaite utiliser Google Analytics pour comprendre les parcours de visite. Aucun contenu de caméra ni donnée personnelle n’est envoyé.", reject: "Refuser", accept: "Accepter" }
    : locale === "zh-hans"
      ? { title: "您的隐私选择", body: "ELYIO 希望使用 Google Analytics 了解参观流程。不会发送相机内容或个人信息。", reject: "拒绝", accept: "接受" }
      : { title: "Your privacy choice", body: "ELYIO would like to use Google Analytics to understand visit journeys. Camera content and personal information are never sent.", reject: "Decline", accept: "Accept" };

  const choose = (next: ConsentChoice) => setAnalyticsConsent(next);

  return (
    <aside className="ga-consent" aria-label={copy.title}>
      <div><strong>{copy.title}</strong><p>{copy.body}</p></div>
      <div className="ga-consent-actions">
        <button type="button" onClick={() => choose("denied")}>{copy.reject}</button>
        <button type="button" className="ga-consent-accept" onClick={() => choose("granted")}>{copy.accept}</button>
      </div>
    </aside>
  );
}
