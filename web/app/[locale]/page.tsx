import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import HomePage from "@/components/landing/HomePage";
import { HOME_COPY } from "@/components/landing/home-copy";
import { LOCALES, SITE_URL, alternatesFor, type SeoLocale } from "@/lib/seo-content";

// The site-wide viewport locks zoom for the scanner; a reading page must not.
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 5, userScalable: true };

const OG_LOCALE = { en: "en_US", fr: "fr_FR", "zh-hans": "zh_CN" } as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!LOCALES.includes(locale as SeoLocale)) return {};
  const selected = locale as SeoLocale;
  const { meta, hero } = HOME_COPY[selected];
  // "/" permanently redirects to /en, so the canonical must name /en itself.
  const path = `/${selected}`;
  const image = { url: "/landing/home-social.jpg", width: 1200, height: 630, alt: hero.alt };
  return {
    title: meta.title, description: meta.description, manifest: `/manifest/${selected}`, alternates: alternatesFor(path),
    openGraph: { title: meta.title, description: meta.description, url: `${SITE_URL}${path}`, siteName: "ELYIO", type: "website", locale: OG_LOCALE[selected], alternateLocale: LOCALES.filter((l) => l !== selected).map((l) => OG_LOCALE[l]), images: [image] },
    twitter: { card: "summary_large_image", title: meta.title, description: meta.description, images: [image] },
  };
}

export default async function LocaleHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!LOCALES.includes(locale as SeoLocale)) notFound();
  const selectedLocale = locale as SeoLocale;
  const copy = HOME_COPY[selectedLocale];
  const inLanguage = selectedLocale === "zh-hans" ? "zh-Hans" : selectedLocale;
  const url = `${SITE_URL}/${selectedLocale}`;
  const organization = { "@id": `${SITE_URL}/#organization` };
  const jsonLd = { "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", ...organization, name: "ELYIO", url: SITE_URL, logo: `${SITE_URL}/icons/icon-512.png`, sameAs: ["https://www.instagram.com/elyo_museum/"] },
    { "@type": "WebApplication", name: "ELYIO", url, applicationCategory: "TravelApplication", operatingSystem: "Web", description: copy.meta.description, inLanguage, publisher: organization },
    { "@type": "FAQPage", "@id": `${url}#faq`, inLanguage, mainEntity: copy.faq.items.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ] };
  return <><HomePage locale={selectedLocale} /><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} /></>;
}
