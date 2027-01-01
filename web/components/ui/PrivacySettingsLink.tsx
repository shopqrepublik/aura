"use client";

import { GA_MEASUREMENT_ID, OPEN_PRIVACY_SETTINGS_EVENT } from "@/lib/analytics";
import type { Locale } from "@/lib/types";

// Inside the app the consent settings live in the page flow. The floating
// button used on the website covered the artwork text while scrolling.
export default function PrivacySettingsLink({ locale, className = "text-[#8B867E]" }: { locale: Locale; className?: string }) {
  if (process.env.NODE_ENV !== "production" || !GA_MEASUREMENT_ID) return null;
  const label = locale === "fr" ? "Paramètres de confidentialité" : locale === "zh-Hans" ? "隐私与分析设置" : "Privacy / Analytics settings";
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_PRIVACY_SETTINGS_EVENT))}
      className={`w-full text-center text-[12px] py-2 ${className}`}
    >
      {label}
    </button>
  );
}
