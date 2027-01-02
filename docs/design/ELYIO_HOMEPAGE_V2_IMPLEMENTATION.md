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

Recognition, thresholds, catalog matching, AI fallback, museum detection, comparison engine and its data, backend, Android/TWA, service worker, museum and artwork pages, sitemap, robots, analytics transports, consent, pixels. `GENERIC_VISUAL_RETRIEVAL_ENABLED` stays `false`.

## Value section

EUR 2M-5M is an illustrative range equal to an existing value band. The engine runs at build time on its midpoint, EUR 3.5M, and the page receives plain rows. Every comparison reference of V2.2 has a freshness date of 2027-03-03; they need a refresh before then.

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

Local builds of both versions, Chromium, no third parties, median of 5. Mobile: 1.6 Mbit/s, 150 ms, 4x CPU slowdown. These are not field data.

| | LCP before | LCP after | CLS after |
| --- | --- | --- | --- |
| Mobile EN | 2.65 s | 1.94 s | 0 |
| Mobile FR | 2.66 s | 1.85 s | 0 |
| Mobile ZH | 3.22 s | 2.68 s | 0 |
| Desktop EN | 0.41 s | 0.32 s | 0 |

Full page after scrolling: mobile EN 881 KB before and after; desktop EN 1011 KB before, 738 KB after. Interactions of the demo took at most 88 ms on the slowed phone profile.

## Rollback

Revert the merge commit; no data or configuration changes are involved.
