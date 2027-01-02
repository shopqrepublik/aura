# Art Journey & Social Sharing V2

## Where things are

| What | File |
| --- | --- |
| Same artwork or not; who counts as an artist | `web/lib/artwork-identity.ts` |
| Active time, when a new visit begins | `web/lib/visit-time.ts` |
| Numbers, value, achievements of a visit | `web/lib/visit-game.ts` (`visitGame` is the only source for all screens and cards) |
| Journey: storage and sums | `web/lib/art-journey.ts` |
| One comparison at a time, from the existing engine | `web/lib/visit-comparison.ts` |
| What a card says / how it is drawn | `web/lib/share-data.ts`, `web/lib/share-card.ts` |
| Which catalogue pictures may be published | `web/lib/image-rights.ts`, `web/scripts/build-image-rights.mjs` |
| Screens | `RecapScreen`, `JourneyScreen`, `ui/ShareSheet`, `ui/ShareDiscoveryButton` |

## Rules

- A museum is named or counted only if the position was inside its geofence or
  the visitor chose it (`museumRecord`). The default museum of the home screen
  and opened museum guides never count. A museum the visitor chose is marked as
  such on the recap, in the journey and on the cards until a position confirms it.
- One artwork counts once, in a visit and in the journey. Two catalogue records
  are never merged; AI results are merged when artist and title match.
- Time is the time between actions; a pause over 20 minutes is not counted.
  After 12 hours without activity the next opening is a new visit.
- Totals contain euro estimates only. If some works have none, screen and card
  say "Estimates available for x of y works".
- Comparisons use the middle of the range and come from the engine unchanged.
- Cards show a catalogue picture only if it is public domain, CC0 or CC BY (with
  the credit printed); otherwise the visitor's own photo, otherwise an empty frame.
- The app never says that an image was published: a browser cannot know.
- The journey is in `localStorage` (`elyio-journey-v1`) only, and says so.

## Analytics

Existing events are reused: `visit_completed`, `recap_viewed`, `recap_generated`,
`comparison_set_viewed` and `comparison_surprise_clicked` (`surface: recap`),
`share_card_viewed` (once per opened card), `share_clicked`, `share_started`,
`share_completed` (the system menu accepted the image, not proof of a post),
`share_saved`. Cards add `card_type` and `format`.
New: `journey_viewed`, sent to GA4 and PostHog only. Our own API accepts a fixed
list of names (`PUBLIC_EVENT_ALLOWLIST` in `backend/app/admin.py`) and the
backend was out of scope.

## Checks

`npm run test:art-journey` (needs a build with
`NEXT_PUBLIC_COMPARISON_ENGINE_VERSION=2.2` on port 3100; `JOURNEY_SHOTS=<dir>`
saves screenshots and cards), `npm run test:visit`. The homepage examples are
made by `node scripts/build-share-examples.mjs <dir>` and exported to
`web/public/landing/share-*.webp`; update them when a shown value changes.
