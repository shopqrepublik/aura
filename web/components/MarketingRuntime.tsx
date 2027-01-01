"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { dispatchAdEvent } from "@/lib/ads";
import { trackGoogleEvent, type GoogleEventParameters } from "@/lib/analytics";
import { captureAttribution } from "@/lib/attribution";
import { onConsentChange } from "@/lib/consent";

export function localeFromPath(pathname: string) {
  const locale = pathname.split("/")[1]?.toLowerCase();
  return locale === "fr" || locale === "zh-hans" ? locale : "en";
}

/** Site-wide measurement that renders nothing: attribution, CTA clicks, ad page views. */
export default function MarketingRuntime() {
  const pathname = usePathname();
  const pageView = useRef({ path: "", id: 0 });

  useEffect(() => {
    captureAttribution();
    // `click`, not `pointerdown`: a touch that starts a scroll on the button
    // is not a visit. Keyboard activation arrives as a click too.
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-ga-begin-visit]") : null;
      if (!target) return;
      trackGoogleEvent("begin_visit", {
        locale: localeFromPath(window.location.pathname),
        source_surface: (target.dataset.gaBeginVisit || "direct") as GoogleEventParameters["source_surface"],
      });
    };
    // Capture phase: runs before the router changes the URL.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (pageView.current.path !== pathname) pageView.current = { path: pathname, id: pageView.current.id + 1 };
    const send = () => dispatchAdEvent("page_view", `${performance.timeOrigin}-${pageView.current.id}`);
    send();
    return onConsentChange((kind, choice) => { if (kind === "advertising" && choice === "granted") send(); });
  }, [pathname]);

  return null;
}
