# Troubleshooting

## Incident first response

Record time/UTC, deployment IDs, affected route/museum/artwork, response status and whether traffic is QA. Do not collect raw visitor images or secrets in tickets.

## Frontend unavailable or stale

Check Vercel deployment/aliases, canonical host, build logs and CSP. For stale PWA, inspect active/waiting worker and cache version; do not force users to clear all data unless local visit loss is acceptable.

## API unhealthy

Check Fly release/image/machine states and `/health`. Auto-stopped machines can add cold start. Verify `DATABASE_URL`/OpenAI variable presence by configuration status only. Roll back image if code regression; DB migration/data needs separate recovery.

## Admin login fails

Unauthenticated `/me` should be 401. A 503 login means schema missing. A 429 means the email/IP failure window is saturated. Verify production overrides for admin email/hash/pepper without printing them. Confirm cookie is Secure/HttpOnly and CORS origin is `www.elyio.co`.

## Dashboard shows zero/unexpected values

Check `product_events` table and tracking availability date. Verify event identity exists and internal flag. Zero before 2026-08-20 is not evidence of no users. Check documented double-count/split-identity defects before interpreting recognition/Total Users.

## Recognition fails

Differentiate validation, DB catalog unavailable, OpenAI key/provider error, no-match, asset fetch rejection and frontend network error. Inspect admin failure rows/logs without raw images. Verify selected museum, active membership/version, candidate count, readiness/rights, and model/threshold. Reproduce only with approved benchmark fixtures.

### Database outage

`/health` does not touch the database, so it stays green while Postgres is down. Check `GET /v1/museums`: `503 DATABASE_UNAVAILABLE` (a bare `500` on releases before this handling existed) means the database is unreachable. If `<project-ref>.supabase.co` does not resolve in DNS, open the Supabase dashboard first: the project may be paused, and the restore window is limited.

During an outage `/v1/recognize` keeps working in a degraded mode: Orsay and Orangerie use the reviewed records bundled with the app, every other museum gets an AI result with `catalog_match_status=not_attempted`, and attempts are not recorded. Look for `recognition.database_unavailable` in the logs.

### OpenAI models

Recognition and visual verification use `gpt-6.2-sol` with reasoning effort `low` (it rejects `none`). It replaced `gpt-4o`, which OpenAI shuts down on 2027-01-14. Benchmark on 2026-12-29, reference images distorted to imitate visitor photos, one run each:

| Model / effort | Open identification | Catalog matches | Wrong catalog matches | False accepts, same artist | Median open / catalog |
|---|---|---|---|---|---|
| gpt-4o | 45/63 | 26/40 | 0 | 0/31 | 2.5 / 4.5 s |
| gpt-6-luna / low | 39/63 | 21/40 | 0 | 1/31 | 4.0 / 5.7 s |
| gpt-6.1-terra / low | 48/63 | 25/40 | 0 | 0/31 | 5.7 / 7.6 s |
| gpt-6.2-sol / low | 50/63 | 26/40 | 0 | 0/31 | 5.2 / 6.6 s |

To go back before the shutdown date, set `OPENAI_RECOGNITION_MODEL` and `OPENAI_VISUAL_VERIFY_MODEL` to `gpt-4o`.

The value estimate (`OPENAI_INDICATIVE_VALUE_MODEL`) uses `gpt-6.1-terra`. With the original prompt every newer model answered mostly `LOW`, which caps the band and leaves the work out of the visit total (the artwork card still shows it). The prompt now defines each confidence level. On 29 works, two runs each, the band was within one step of `gpt-4o` for 21, on average 0.2 steps higher, and artists with market context stayed `HIGH` or `MEDIUM`.

## Wrong artwork

Immediately verify museum isolation and source identity. Disable membership if user harm is material. Compare top candidates, Stage 1 observations and Stage 2 decision; do not “fix” by lowering thresholds globally or inserting title aliases without benchmark regression.

## Events missing

Check browser storage availability, beacon/fetch network/CSP/CORS and `/v1/events`. PostHog and first-party delivery are independent. Server events are identityless and cannot prove client delivery. Never resend every historical event without idempotent original IDs.

## Catalog/image issue

Distinguish presentation, recognition and source-reference roles. For Louvre, do not fetch metadata-only image references or enable quarantined RecognitionAssets. Use membership deactivation as immediate rollback.
