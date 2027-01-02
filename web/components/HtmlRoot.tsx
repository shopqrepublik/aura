"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The one <html> element. `usePathname` also has a value while pages are
 * prerendered, so the right language is in the static HTML, and it follows
 * client-side navigation without splitting the app into several root layouts
 * (that would reload the page between the site and the scanner and drop
 * analytics events that wait in memory for consent).
 * The 404 page is prerendered once for every address, hence the suppression.
 */
export default function HtmlRoot({ className, children }: { className: string; children: ReactNode }) {
  const locale = usePathname()?.split("/")[1]?.toLowerCase();
  const lang = locale === "fr" ? "fr" : locale === "zh-hans" ? "zh-Hans" : "en";
  return <html lang={lang} translate="no" className={className} suppressHydrationWarning>{children}</html>;
}
