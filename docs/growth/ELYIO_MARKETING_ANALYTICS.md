# ELYIO marketing analytics and advertising readiness

Status: attribution and event semantics were released on 2027-01-02 (`83c838c`). The OpenAI pixel, the advertising choice and the Privacy disclosure were added afterwards on `feat/openai-pixel-activation`; see section 6.
Sections 2, 9 and 10 record the first release as it was prepared. Meta and TikTok stay disabled. No campaign is created by this repository.

## 1. Architecture

### Before

The browser sent events straight to GA4, PostHog, the ELYIO backend and AGENT, all behind one analytics consent. Each event read UTMs from the *current* URL, and every CTA linked to a fixed `/visit?from=organic`. AGENT requests were blocked by the CSP. There was no advertising layer.

### Now

The same destinations and identifiers are kept; no second analytics system was added.

| Destination | Purpose | Gate | Code |
|---|---|---|---|
| ELYIO backend `POST /v1/events` and the `recognition_attempts` ledger | Canonical business metrics | Analytics consent (events) | `web/lib/analytics.ts`, `backend/app/admin.py` |
| AGENT `agent.elyio.co/acquisition-api` | Campaign and publication linkage | Analytics consent | `web/lib/analytics.ts`, `backend/app/acquisition_transport.py` |
| GA4 `G-GP3VEHLNE2` | Funnel and acquisition reports | Analytics consent | `web/lib/google-tag.ts`, `web/components/GoogleAnalytics.tsx` |
| PostHog | Product analysis | Analytics consent | `web/lib/analytics.ts` |
| OpenAI, Meta, TikTok pixels | Ad measurement | **Advertising** consent + Pixel ID | `web/lib/ads/` |

Shared pieces: `web/lib/consent.ts` (two independent permissions), `web/lib/attribution.ts` (acquisition context), `web/components/MarketingRuntime.tsx` (CTA clicks, ad page views), `web/components/VisitLink.tsx` (attributed `/visit` links).

## 2. Defects found and fixed

| # | Defect | Root cause | Fix |
|---|---|---|---|
| 1 | Paid traffic became organic after "Begin your visit" | Every CTA had a fixed `/visit?from=organic` link; events read UTMs from the current URL only | Attribution captured at page load and carried into the visit |
| 2 | **No browser acquisition request ever reached AGENT** | `https://agent.elyio.co` was missing from the CSP `connect-src` (confirmed in the production header) | Origin added |
| 3 | AGENT never received `begin_visit` | The mapping listened for a name the app does not emit | Mapped from `seo_begin_visit` |
| 4 | AGENT would have received an attribution record with every event | Posted unconditionally | Once per touchpoint and acquisition session; retried until accepted |
| 5 | AI-only success was also `scan_failed: uncataloged`, and had no `scan_success` | Missing catalog record treated as failure | `scan_success` with `result_type: uncataloged`; `catalog_no_match` stays as a separate fact |
| 6 | Backend told AGENT only about catalog successes | `outcome == "success"` | Same success set as the admin metric |
| 7 | GA4 recorded one page view per page load | No tracking of client-side navigation | One `page_view` per path; scanner screens are not pages |
| 8 | Sessions marked as recorded before consent were never sent | Marker written before the consent check | Marker written only when sent; entry events are sent on later acceptance |
| 9 | Early GA events on a direct `/visit` load could be dropped | Queued before GA `config` | Every event path configures GA first |
| 10 | Reload counted a new `visit_started`; locale restore counted another `app_opened` | Effects tied to changing state | Once per visit, once per page load |
| 11 | Touching a CTA while scrolling counted as `begin_visit` | Listened to `pointerdown` | Listens to `click` |
| 12 | Artwork-page CTA was not counted; header CTA lost the museum context | Missing attribute and parameter | Both added |
| 13 | A recognized artwork could also be counted as failed if a later display step threw | Shared `catch` | Failure is not emitted after success |
| 14 | `share_card_viewed` fired on image generation, including plain saving; the download fallback counted as `share_completed` | Wrong trigger | Fires when the card opens; a download is `share_saved` |
| 15 | Admin "source" could show UI surfaces such as `visit_started` | Backend falls back to `properties.source` | Client always sends an explicit traffic source |
| 16 | PostHog started for signed-in visitors without consent; revocation left PostHog and GA partly running | Ungated `identify()`; no opt-out | Gated; both are switched off on revocation |
| 17 | An acquisition ID was created and sent with scans without consent | Ungated copy in `api.ts` | Uses the gated function |
| 18 | UTMs over 200 characters made the backend reject every event | No client limit | Trimmed to 200 |

Unchanged by design: a scan still sends the pseudonymous `anonymous_id` and `session_id` to the ELYIO backend without analytics consent, as before. The recognition ledger uses them for idempotency and metrics. Review this with the Privacy text.

## 3. Attribution

1. At page load one *touch* is derived from UTMs, click IDs and the external referrer.
2. It lives in memory, so client-side navigation across locales, guides and artworks needs no storage.
3. `/visit` links receive the UTMs, click IDs and `from=<channel>`. Only `/visit` (noindex) is decorated: links between indexed pages are unchanged. In server HTML the only differences from `main` are a tracking attribute and a `landing` parameter on `/visit` links of guide and artwork pages.
4. After analytics consent, the record is stored in `elyio-attribution` for 90 days: `first` never changes; `last` is the latest non-direct touch. Internal navigation and direct returns never replace it.
5. Revocation deletes it.

`from=organic` on an undecorated link only marks a site CTA. The channel is the `traffic_source` property.

| Traffic | Recognized by | `traffic_source` |
|---|---|---|
| ChatGPT Ads | `oppref`, or source `chatgpt` with a paid medium | `chatgpt_paid` |
| ChatGPT organic | `utm_source=chatgpt.com` or referrer | `chatgpt_organic` |
| Instagram / Facebook paid | paid medium | `instagram_paid`, `facebook_paid` |
| Instagram / Facebook organic | tag or referrer; `fbclid` alone is **not** paid | `instagram_organic`, `facebook_organic` |
| TikTok paid / organic | `ttclid` or paid medium / tag or referrer | `tiktok_paid`, `tiktok_organic` |
| Google paid / organic | `gclid`, `gbraid`, `wbraid` or paid medium / referrer | `google_paid`, `google_organic` |
| Other site | referrer | `<host>_referral` |
| Nothing known | | `direct` |

Paid mediums: `cpc`, `ppc`, `cpm`, `cpv`, `ad(s)`, `display`, and anything with the word `paid`.

**Always tag ads.** Recommended: `utm_source=chatgpt|instagram|facebook|tiktok|google&utm_medium=paid&utm_campaign=<name>`. In-app browsers often hide the referrer, so an untagged Instagram or TikTok bio link can appear as direct. Meta ads without UTMs appear as organic.

Click-ID values go only into the `/visit` link and, with advertising consent, `elyio-ad-click` (30 days). First-party analytics, AGENT and PostHog receive at most the type (for example `gclid`).

Limit: before consent nothing is stored, so closing the tab, or reloading an untagged page reached by navigation, loses the campaign.

## 4. Canonical event dictionary

| Event | Meaning |
|---|---|
| page_view | A page was shown; scanner screens are not pages |
| begin_visit | A visitor pressed a CTA that opens the scanner |
| camera_opened | The scanner opened, once per page load |
| scan_started | A photo was submitted; a retry is a new attempt |
| artwork_recognized | A catalog **or** valid AI-only result was returned |
| recognition_failed | No match, or a technical failure (`reason` tells which) |
| story_viewed | The result card opened |
| comparison_set_viewed | Comparison content was displayed |
| comparison_surprise_clicked | "Surprise me" was pressed |
| second_scan_started | A scan after at least one recognized artwork |
| visit_completed | The visit was finished; repeats within 30 minutes are ignored |
| share_card_viewed | The share card was opened |
| share_completed | The system share sheet finished. It does **not** prove publication |
| share_saved | The card image was saved |

### Provider mapping

| Canonical event | First-party / PostHog | AGENT | GA4 | OpenAI | Meta | TikTok |
|---|---|---|---|---|---|---|
| page_view | – | – | `page_view` | `page_viewed` | `PageView` | `page` |
| begin_visit | `seo_begin_visit` (on arrival) | `begin_visit` | `begin_visit` (on click) | custom `begin_visit` | custom `begin_visit` | `begin_visit` |
| camera_opened | `scan_opened` | `scan_opened` | `camera_opened` | – | – | – |
| scan_started | `scan_attempt` | – | `scan_started` | – | – | – |
| artwork_recognized | `scan_success` (`result_type`) | `scan_success` | `artwork_recognized` | custom `artwork_recognized` | custom `artwork_recognized` | `artwork_recognized` |
| first recognition in a browser | derived, section 5 | – | derived | custom `first_artwork_recognized` | custom `first_artwork_recognized` | `first_artwork_recognized` |
| recognition_failed | `recognition_failed`, `scan_failed` | – | `recognition_failed` | – | – | – |
| story_viewed | `artwork_card_opened` | – | `story_viewed` | – | – | – |
| comparison_set_viewed, comparison_surprise_clicked, share_card_viewed, share_completed, share_saved | same name | – | same name | custom, same name | custom, same name | same name |
| second_scan_started, visit_completed | same name | – | same name | – | – | – |

AGENT also receives `session_started` and `visit_started`. Ad-platform columns apply only after activation (sections 6 and 7).

Notes:

- `recognition_failed` and `scan_failed` describe the same failure; never add them together.
- Each recognition event is emitted at most once per `recognition_attempt_id`. Identical events within 500 ms count once.
- The browser and backend report a successful scan to AGENT under the same ID, `elyio-scan-<attempt>`. **Confirm that AGENT deduplicates by `event_id` and keeps the signed backend record as authoritative.** Its code was not inspected.

- A stored visit counts as the same visit for 30 minutes after the last activity; later, `visit_started` is sent again.

**Reporting break on deployment day.** Failures fall and successes rise (5), page views rise (7), visit starts fall (10) and acquisition sources change (1, 15). Do not compare periods across that date.

## 5. Business metrics

| Metric | Definition |
|---|---|
| Visitors | Distinct `anonymous_id` with trusted events |
| **Activated visitors (primary)** | Visitors with at least one attempt ending `success`, `uncataloged_result` or `ai_result` |
| Recognition attempts | Rows in `recognition_attempts` with a visitor outcome |
| Successful recognitions | Those with a successful outcome |
| Recognition success rate | Successful / all visitor attempts |
| Recognitions per activated visitor | Successful recognitions / activated visitors |
| Repeat scans | `second_scan_started` |
| Comparison engagement | Visitors with `comparison_surprise_clicked` / with `comparison_set_viewed` |
| Share actions | `share_completed`, reported apart from `share_saved` |
| Returning visitors | Active on more than one UTC day (`docs/analytics/METRIC_DEFINITIONS.md`) |
| **Cost per activated visitor (ad KPI)** | Platform spend / activated visitors from that campaign |

Ten recognitions by one person are ten recognitions and **one** activated visitor. Visitors who decline analytics cannot be attributed, so the measured cost is an upper bound.

Read-only query by first campaign in the period (logic checked on the real schema in SQLite):

```sql
WITH visitors AS (
  SELECT anonymous_id,
         COALESCE(utm_source, source, 'direct') AS source,
         COALESCE(utm_medium, '') AS medium,
         COALESCE(utm_campaign, '') AS campaign,
         ROW_NUMBER() OVER (PARTITION BY anonymous_id ORDER BY occurred_at) AS n
  FROM product_events
  WHERE schema_version = 2 AND business_eligible AND NOT internal_test
    AND anonymous_id IS NOT NULL
    AND occurred_at >= :start AND occurred_at < :end
), attempts AS (
  SELECT anonymous_id,
         COUNT(*) AS attempts,
         SUM(CASE WHEN terminal_outcome IN ('success','uncataloged_result','ai_result') THEN 1 ELSE 0 END) AS recognitions
  FROM recognition_attempts
  WHERE NOT internal_test AND anonymous_id IS NOT NULL
    AND terminal_outcome IN ('success','uncataloged_result','ai_result','no_match','invalid_image','timeout','failed')
    AND completed_at >= :start AND completed_at < :end
  GROUP BY anonymous_id
)
SELECT v.source, v.medium, v.campaign,
       COUNT(*) AS visitors,
       SUM(CASE WHEN a.recognitions > 0 THEN 1 ELSE 0 END) AS activated_visitors,
       SUM(COALESCE(a.attempts, 0)) AS attempts,
       SUM(COALESCE(a.recognitions, 0)) AS recognitions
FROM visitors v LEFT JOIN attempts a ON a.anonymous_id = v.anonymous_id
WHERE v.n = 1
GROUP BY v.source, v.medium, v.campaign
ORDER BY activated_visitors DESC;
```

## 6. Advertising platforms

An SDK loads only if **all** hold: production build, valid Pixel ID, explicit advertising consent, not an admin/preview page, no QA token, no sign-in token in the URL. Analytics consent never counts as advertising consent. CSP hosts are added only to builds that have the matching ID.

| Variable | Where | Status | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Vercel | existing, `G-GP3VEHLNE2` | GA4 |
| `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` | Vercel | existing | PostHog |
| `NEXT_PUBLIC_BACKEND_URL` | Vercel | existing | ELYIO backend |
| `NEXT_PUBLIC_ACQUISITION_URL` | Vercel | optional; default `https://agent.elyio.co/acquisition-api` | AGENT; also sets the CSP origin |
| `ACQUISITION_S2S_SECRET` | Fly | existing (name confirmed) | Signs backend → AGENT |
| `NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID` | Vercel, Production only | `CTZy4cUydwLK6aJeWLwDK9` (`ELYIO Web`) | OpenAI pixel |
| `NEXT_PUBLIC_META_PIXEL_ID` | Vercel | **leave empty** | Meta pixel |
| `NEXT_PUBLIC_TIKTOK_PIXEL_ID` | Vercel | **leave empty** | TikTok pixel |

`NEXT_PUBLIC_*` are build-time values: changing one requires a new Vercel build. Pixel IDs are public; API keys and secrets must never use this prefix.

Platforms receive the event name, an event ID and the page path. Artwork, museum, location, images, account data and recognition details are never passed. The SDKs themselves add ordinary browser data (page address, click ID, their own cookies, browser details).

### Consent and data-safety rules

- Advertising consent is a separate, explicit, withdrawable choice. Undecided means no SDK and no request.
- Never send to a platform: camera images or visitor photos, GPS coordinates, prompts or AI responses, tokens, emails, phone numbers, or raw recognition data.
- Keep automatic advanced matching off on every platform. The code passes no customer data and disables Meta's automatic capture.
- Withdrawal stops every loaded SDK, also when made in another tab.
- The privacy panel offers "Accept all" and "Reject all" with the same look, and "Customize preferences" with independent, unticked analytics and advertising options. The settings button reopens it with the current choices. An earlier analytics-only choice is never extended to advertising.
- In the scanner the panel sits above the shutter, so scanning works before any choice.
- The wording names OpenAI only. Extend it and the Privacy page before adding another platform: an existing permission does not cover a new recipient.

### OpenAI (ChatGPT Ads)

Implements the documented [Measurement Pixel](https://developers.openai.com/ads/measurement-pixel): `page_viewed`, and custom events `begin_visit`, `artwork_recognized`, `first_artwork_recognized`, and the comparison and sharing events. Custom format: `oaiq("measure", "custom", { type: "custom" }, { custom_event_name, event_id })`.

- Checked against the real SDK 0.1.106 with its network mocked: payloads were accepted, and `__oppref` / `__obref` appeared only after the grant.
- That SDK sent a diagnostic request **even with consent set to `false`**. Setting consent to false is therefore not enough; the SDK must not load at all before permission, which is how ELYIO works.
- Consent is passed as `true` before `init`. Starting with `false` made the SDK delete `__oppref` on every page load, so later recognitions lost the ad click.
- **Automatic advanced matching** is enabled for this pixel at OpenAI, and [Ads Manager offers a switch only to accounts in Japan](https://help.openai.com/en/articles/20001409-measuring-conversions-for-chatgpt-ads). With it, the real SDK sent the hash of an email typed into a form. ELYIO blocks the configuration request by leaving `bzrcdn.openai.com` out of `connect-src`; the SDK then keeps matching off and still delivers events. The blocked request in the browser console is expected. Re-check with `MARKETING_OPENAI_SDK` (see `test:marketing`) when OpenAI changes its SDK.
- `first_artwork_recognized` is sent once per browser, for catalog and AI-only results, and not again after permission is withdrawn and renewed. It is the first recognition *with permission*: earlier ones are not reported.
- Testing: Ads Manager → Conversions → Data sources → Test. A trusted QA token in the browser switches the pixel off. Test events still count in OpenAI's totals.
- [Custom events cannot be optimization goals](https://developers.openai.com/ads/conversion-optimized-campaigns). Start with a **clicks** campaign and report `first_artwork_recognized` as the conversion. Do not relabel recognitions as leads or registrations to unlock conversion bidding.

### Meta

Custom events through `trackSingleCustom`; automatic event capture (`autoConfig`) and automatic history page views are off. Not checked end to end: Meta's SDK needs a live pixel configuration.

### TikTok

`page` and `track` with consent held until granted. TikTok's developer portal could not be read, so the consent calls follow third-party documentation and the browser `event_id` is unconfirmed. Check with TikTok Pixel Helper before spending.

### Google Ads (future)

No tag added. GA4 receives `gclid`. Later: link Google Ads to GA4, import `artwork_recognized`, and grant `ad_storage` / `ad_user_data` from advertising consent in `google-tag.ts`.

## 7. Advertising activation blockers

For OpenAI: separate consent, Privacy disclosure, Pixel ID and GA4 user-provided data collection (off) are resolved. Meta and TikTok each still need a Pixel ID, an updated consent text and Privacy disclosure, and a delivery check.

### Pixel activation procedure

For a further platform, after its consent text and disclosure are live:

1. Create the pixel.
   - **OpenAI:** Ads Manager, account `QRepublic, INC`, conversions tab: new **web** Pixel ID `ELYIO Web`. Automatic advanced matching is blocked in code. Create custom conversion events spelled exactly `first_artwork_recognized`, `artwork_recognized` and `begin_visit`.
   - **Meta:** Events Manager: a separate web pixel for ELYIO, automatic advanced matching off. Create custom conversions from the same event names.
   - **TikTok:** Events Manager: a separate web pixel for ELYIO, automatic advanced matching off.
2. Set the ID in Vercel for **Preview** only and build a preview.
3. Accept advertising there and check each event once: OpenAI Ads Manager → Conversions → Data Source → Test; Meta Pixel Helper and Test Events; TikTok Pixel Helper.
4. Check that refusing and withdrawing advertising stop all requests to the platform.
5. Set the ID for Production, redeploy, and repeat step 3 before approving any spend.
6. To switch a platform off: clear its variable and redeploy. This also removes it from the CSP.

## 8. GA4 reporting configuration

Owner actions in GA4 Admin; nothing here is changed by code.

1. Data streams → Enhanced measurement: keep "Page changes based on browser history events" **off**; ELYIO sends `page_view` itself.
2. Turn automatic user-provided data collection off (blocker 4).
3. Key events: mark `artwork_recognized`. Use the **users** who triggered it as activated visitors; the event count is total recognitions.
4. Event-scoped custom dimensions: `locale`, `museum_slug`, `museum_city`, `recognition_mode`, `catalog_status`, `source_surface`, `method`. Custom metric: `works_count`.
5. Funnel exploration: `page_view` → `begin_visit` → `camera_opened` → `scan_started` → `artwork_recognized` → `second_scan_started`, broken down by session source / medium and campaign.
6. Annotate the deployment date (section 4, reporting break).

GA4 counts only visitors who accepted analytics. The ELYIO backend remains canonical for business metrics.

## 9. Testing evidence

Run on 2027-01-02 against local production builds. External DNS was disabled, so no test could reach a real service.

| Level | What | Result |
|---|---|---|
| **Automated, mocked transports** | `test:marketing` without Pixel IDs | 703 checks passed |
| | `test:marketing` with test Pixel IDs (stubbed ad SDKs) | 726 checks passed |
| | Backend `pytest` | 93 passed |
| | `test:analytics`, `landing-cta`, `direct-scanner`, `recognition-recovery`, `value`, `result`, `scale`, `comparison-variety`, `comparison-v22`, `visit`, `museum-context`, `ai-result`, `pwa` (local URL) | passed |
| | TypeScript, ESLint, `next build` | passed; 2 lint warnings already present on `main` |
| | 451 prerendered files compared with `main` | same text, titles, metadata, structured data, sitemaps and robots; differences listed in section 3 |
| **Real SDK, mocked network** | `posthog-js`: events, channel, masked click IDs | passed (part of `test:marketing`) |
| | Google `gtag.js`: page views, guide, CTA and scanner requests | produced as expected (manual run) |
| | OpenAI SDK 0.1.106 | events accepted by the SDK (manual run, 2027-01-01) |
| | Meta SDK | **inconclusive**: needs a live pixel configuration |
| | TikTok SDK | **not run** |
| **Production delivery** | GA4, PostHog, ELYIO backend, AGENT, OpenAI, Meta, TikTok | **not verified** |

`test:marketing` covers 14 traffic sources with consent before and after the click; EN, FR and zh-Hans on mobile and desktop; landing, guide and artwork entry; catalog, AI-only, no-match and technical-error results; repeat scans, reload, a return on another day, recap and sharing; denied, delayed and withdrawn consent; blocked analytics; and CSP violations. Build variables are listed at the top of the script.

`test:analytics` was already failing on `main` because its museum step was outdated. That step was repaired. Assertions in `test:analytics` and `test:direct-scanner` that required tagged traffic to become `organic` were corrected.

Known issue, not changed: the "Museum not detected" pill overlaps the Back button of the result card.

## 10. Deployment order and rollback

### Backend change

One condition in `finish()` inside `recognize()`, `backend/app/main.py`:

```diff
-        if outcome == "success":
+        if outcome in {"success", "uncataloged_result", "ai_result"}:
```

It decides only whether the signed `scan_success` message goes to AGENT. It runs after the result has been decided and saved, delivery happens in a background thread, and errors are swallowed. Prompts, models, thresholds, ranking and the response are untouched; tests confirm that the response is the same when delivery fails and that a no-match sends nothing. No migration, no new secret.

### Before merging

- Confirm with the AGENT owner that `event_id` is deduplicated and that the signed backend record wins. **The frontend alone** makes browser `scan_success` events reach AGENT for the first time, alongside the existing backend ones.
- Confirm that the three Pixel variables are empty in Vercel.

### Order

The two parts are independent and either order is safe for visitors. Merging to `main` deploys Vercel at once, so:

1. Record the current releases (below) again.
2. Merge the PR. **Vercel deploys the frontend automatically.**
3. Smoke test in production: open `/en?utm_source=chatgpt&utm_medium=paid&utm_campaign=elyio_qa_readonly`, accept analytics, begin a visit, scan one artwork. Expect the UTMs in the `/visit` URL, no CSP error, 2xx from `agent.elyio.co` and `api.elyio.co/v1/events`, and the events in GA4 Realtime and PostHog. This writes real rows under that campaign name; exclude them from reports.
4. Deploy the backend to Fly from the merge commit as in `docs/operations/DEPLOYMENT_RUNBOOK.md`. `https://api.elyio.co/health` must report the new SHA.
5. Scan an artwork outside the catalog and confirm a single `scan_success` in AGENT.

### Rollback

| Part | Release on 2027-01-02 | Action |
|---|---|---|
| Vercel (frontend) | `dpl_9us3LiE3N9qQFC3tRbUcdDijjSDS` (`elyio-nngw22kyi-shopqrepublikeu-6943s-projects.vercel.app`), source `f836a42` | Promote that deployment (Dashboard → Deployments → Promote, or `vercel rollback <deployment>`) |
| Fly `elyio-api` (backend) | v95, source `c9b5621`, image `registry.fly.io/elyio-api:deployment-01MB1CKPJP57Y7PENF6J1B8M5G` | `fly deploy -a elyio-api --image <image>`, then check `/health` |

Each part can be rolled back alone. There is no schema to revert, and the extra browser-storage keys are harmless to the old version. Afterwards revert the merge commit on `main`, otherwise the next merge deploys the change again. Installed PWAs may keep old files until reopened.

## 11. Remaining owner actions

1. Ask OpenAI support (ads-support@openai.com) to disable automatic advanced matching for `ELYIO Web`, so that the code block is not the only protection.
2. Later: create the Meta and TikTok pixels and approve their disclosures.
3. Start with a clicks campaign and attach `First Artwork Recognized` as the reported conversion.
4. Use UTM tags in every ad and in the Instagram and TikTok bio links.
