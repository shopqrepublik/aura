# ELYIO Homepage V2

Production implementation of the approved concept (`ELYIO-Homepage-Concept.html`) for `/en`, `/fr` and `/zh-hans`.
Screenshots: [`homepage-v2/`](homepage-v2/).

## Baseline

- Base commit: `0b03d59` (main). Route: `web/app/[locale]/page.tsx`.
- Sitemap: 435 URLs. Museum guides: 26 (17 in `museum-content-v1`, 9 French network museums in `seo-content`).
- Defects of the old page: a Delacroix caption over another picture; canonical of `/en` pointed at `/`, which redirects back to `/en`; hreflang URLs had trailing slashes.

## What changed

| File | Role |
| --- | --- |
| `web/components/landing/HomePage.tsx` | The page, a server component |
| `web/components/landing/HomeIslands.tsx` | Client code: menu, mode tabs, Surprise me, discovery example, museum filter |
| `web/components/landing/home-copy.ts` | All EN, FR and ZH text |
| `web/components/landing/home-data.ts` | Museum list and comparisons taken from the production registries and engine |
| `web/components/landing/home-qr.ts` | QR codes for `https://www.elyio.co/visit?locale=…` |
| `web/components/landing/home.css` | Styles, imported by the homepage only |
| `web/app/[locale]/page.tsx` | Metadata, canonical, hreflang, social image, JSON-LD, zoomable viewport |
| `web/scripts/homepage-regression.mjs` | `npm run test:homepage` |

The old `LandingPage.tsx`, `landing.css` and their two visitor pictures were removed. The global layout no longer loads landing styles.

## Protected and unchanged

Recognition, thresholds, catalog matching, AI fallback, museum detection, comparison engine and its data, backend, Android/TWA, service worker, museum and artwork detail pages, sitemap, robots, analytics transports, consent rules, pixels. `GENERIC_VISUAL_RETRIEVAL_ENABLED` stays `false`.

## Value section

EUR 2M-5M is an illustrative range equal to an existing value band. The engine runs at build time on its midpoint, EUR 3.5M, and the page receives plain rows. Every comparison reference of V2.2 expires on 2027-03-03; see `docs/operations/COMPARISON_PRICE_REFRESH.md`.

## Analytics

Scanner links use the existing `begin_visit` with the existing surfaces (`landing_header`, `landing_hero`, `landing_footer`; `direct` for the phone demo and the FAQ). Demonstrations send nothing. No event name was added.

## Deviations from the concept

1. **Visitor countries, cities and museums (17/14/8)** are not shown: the figures match the old museum registry, not visitor records. The strip shows published guides instead: 26 museums, 15 cities, 8 countries.
2. **"0.8 seconds"** is not shown: production recordings have medians of 7 to 10 seconds on a small sample.
3. **"We do not sell your data"** is not shown: the privacy policy does not say it.
4. The phone demo uses the sections that exist in the product (Why it matters, Look closer), not Story / Details / Value tabs.
5. The discovery card shows The Arnolfini Portrait instead of repeating The Cheat.
6. On phones the sticky scanner button lives in the sticky header, away from the consent panel and the privacy button.
7. Small text is at least 13px (the concept had 10 to 12px).

## Acceptance criteria

`npm run test:homepage` covers, for the three languages: metadata, canonical, hreflang, headings, FAQ markup equal to the visible text, 26 unique museum links that answer 200, other internal links, layout at 320, 360, 390, 430, 820, 1280 and 1440px, demonstrations without conversions, campaign parameters on scanner links, and the phone menu with the consent panel. Existing suites must still pass.

## Lab performance

Local builds, Chromium, no third parties, median of 5. Mobile: 1.6 Mbit/s, 150 ms, 4x CPU slowdown. "Before" is the old homepage measured with the same script on 2027-01-02. These are not field data.

| | LCP before | LCP after | CLS | Longest demo interaction | Page weight before | Page weight after |
| --- | --- | --- | --- | --- | --- | --- |
| Mobile EN | 2.65 s | 1.64 s | 0 | 48 ms | 881 KB | 881 KB |
| Mobile FR | 2.66 s | 1.60 s | 0 | 48 ms | 906 KB | 882 KB |
| Mobile ZH | 3.22 s | 1.65 s | 0 | 56 ms | 916 KB | 839 KB |
| Desktop EN | 0.41 s | 0.36 s | 0 | 24 ms | 1011 KB | 738 KB |
| Desktop FR | 0.38 s | 0.39 s | 0 | 24 ms | 1046 KB | 741 KB |
| Desktop ZH | 0.50 s | 0.55 s | 0 | 24 ms | 1060 KB | 697 KB |

What made the difference: sections far below the first screen are laid out when they come near (`content-visibility`), Inter is no longer preloaded, and the Chinese page uses system fonts for body text.

## Production readiness changes

- **`<html lang>`** is now correct in the server HTML of every `/en`, `/fr` and `/zh-hans` page (`web/components/HtmlRoot.tsx`), without the inline script. `/visit` stays `en` in the HTML: its language is chosen in the browser, and it is not indexed.
- **Museum Atlas page** says 26 guides and two continents instead of 17 and three.
- **Consent panel** keeps French or Chinese after moving from the site to the scanner.
- **Comparison engine** in previews: see `docs/operations/COMPARISON_PRICE_REFRESH.md`, which also covers the price expiry on 2027-03-03.
- **`test:pwa`** crashed on correct behaviour. Offline and without a service worker Chrome shows its own error page, where `navigator.serviceWorker` does not exist. The old test read a property of it. This happened on the live site too.
- **`test:marketing`** looked for the click ID value `T1` and found it in timestamps such as `T11:05`, so it failed between 10:00 and 20:00 UTC. It now also covers the comparison events.

## Rollback

Revert the merge commit; no data or configuration changes are involved.
