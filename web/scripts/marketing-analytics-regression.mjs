// Attribution, event semantics, consent and advertising-pixel regression.
//
// Needs a production build on :3100 (MARKETING_TEST_URL to override), built with
//   NEXT_PUBLIC_GA_MEASUREMENT_ID=G-GP3VEHLNE2
//   NEXT_PUBLIC_ACQUISITION_URL=https://acquisition.test
//   NEXT_PUBLIC_POSTHOG_KEY=phc_test
//   NEXT_PUBLIC_BACKEND_URL=https://api.elyio.co   (mocked; the CSP allows no other)
// Run it once without Pixel IDs, and once with MARKETING_TEST_PIXELS=1 against a
// build that also has the three TEST_PIXELS values below. All transports are
// mocked and outside DNS is disabled: nothing can reach a real platform.
// MARKETING_OPENAI_SDK=<path to a downloaded oaiq.min.js> additionally runs the
// real OpenAI SDK against a mocked endpoint and checks what it would send.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { chromium } from "playwright";

const baseUrl = process.env.MARKETING_TEST_URL || "http://localhost:3100";
const withPixels = process.env.MARKETING_TEST_PIXELS === "1";
const TEST_PIXELS = { openai: "test-openai-pixel", meta: "123456789012345", tiktok: "TESTTIKTOKPIXEL" };
const realSdk = withPixels && process.env.MARKETING_OPENAI_SDK ? readFileSync(process.env.MARKETING_OPENAI_SDK, "utf8") : undefined;
const AD_HOSTS = /openai\.com|facebook\.(com|net)|tiktok\.com/;
const museum = { id: "louvre", name: "Musée du Louvre", city: "Paris", lat: null, lng: null, geofence_radius_m: 500, experience_level: "CURATED" };
const catalogDetail = { id: "cl010062370", museum_id: "louvre", artist: "Leonardo da Vinci", title: "Mona Lisa", year: "c. 1503", hall: null, inventory_number: "X", image_url: null, priority: "golden20", estimate_low: null, estimate_high: null, value_reveal: null, needs_editorial_review: false, metadata_status: "reviewed", localizations: [{ locale: "en", mode: "normal", title: "Mona Lisa", why_it_matters: "Why.", where_to_look: "Look.", rarity_note: "Context." }] };
const CATALOG = { status: "matched", artwork_id: "cl010062370", confidence: 0.99, alternatives: [], recognition_mode: "catalog" };
const AI_ONLY = { status: "no_match", artwork_id: null, confidence: 0.88, alternatives: [], recognition_mode: "VISION_READY", vision: { recognized: true }, recognized_but_not_cataloged: { artist: "Test Artist", title: "Test Uncataloged", date: "1900", object_type: "painting", confidence: 0.88 } };
const NO_MATCH = { status: "no_match", artwork_id: null, confidence: 0.1, alternatives: [], recognition_mode: "VISION_READY", recognized_but_not_cataloged: null };

const browser = await chromium.launch({ headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] });
let checks = 0;
const check = (fn) => (...args) => { checks += 1; fn(...args); };
const equal = check(assert.equal);
const deepEqual = check(assert.deepEqual);
const ok = check(assert.ok);

async function open({ consent, ads, mobile = true, referer, acquisitionStatus = 200, blockAnalytics = false } = {}) {
  const context = await browser.newContext({ userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36", viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 } });
  await context.addInitScript(({ consent: analytics, ads: advertising }) => {
    navigator.sendBeacon = () => false; // fetch bodies can be inspected
    Object.defineProperty(navigator, "webdriver", { get: () => false }); // PostHog drops bot traffic
    Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (event) => window.__csp.push(`${event.violatedDirective} ${event.blockedURI}`));
    if (!sessionStorage.getItem("test-seeded")) {
      sessionStorage.setItem("test-seeded", "1");
      if (analytics) localStorage.setItem("elyio-google-consent", analytics);
      if (advertising) localStorage.setItem("elyio-advertising-consent", advertising);
    }
    Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { get: () => 512 });
    Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", { get: () => 384 });
    if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: {}, configurable: true });
    navigator.mediaDevices.getUserMedia = async () => new MediaStream();
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      const ctx = original.apply(this, args);
      if (ctx) ctx.drawImage = () => undefined;
      return ctx;
    };
    HTMLCanvasElement.prototype.toDataURL = () => "data:image/jpeg;base64,ZmFrZQ==";
  }, { consent, ads });
  const page = await context.newPage();
  const log = { events: [], attribution: [], acquisition: [], ads: [], recognize: [], errors: [], google: 0, posthog: [], posthogRequests: 0 };
  page.on("pageerror", (error) => log.errors.push(error.message));
  page.on("request", (request) => {
    if (AD_HOSTS.test(new URL(request.url()).hostname)) log.ads.push(request.url());
    if (/posthog/.test(new URL(request.url()).hostname)) {
      log.posthogRequests += 1;
      const raw = request.postDataBuffer();
      if (raw) {
        const text = (raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw).toString("utf8");
        try { const data = JSON.parse(text); log.posthog.push(...[data.batch || data].flat()); } catch { /* not an event request */ }
      }
    }
    if (/google/.test(new URL(request.url()).hostname)) log.google += 1;
  });
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  const json = (body, status = 200) => ({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
  const record = (route, target, reply) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    target.push(route.request().postDataJSON());
    return route.fulfill(reply);
  };
  let recognition = CATALOG;
  await context.route((url) => url.hostname !== "localhost", (route) => route.fulfill({ status: 200, contentType: "application/javascript", body: "" }));
  await context.route("**/v1/museums**", (route) => route.fulfill(json([museum])));
  await context.route("**/v1/visits**", (route) => route.fulfill(json({ id: "visit", museum_id: "louvre" })));
  await context.route("**/v1/indicative-value", (route) => route.fulfill(json({ eligible: false, estimate: null })));
  await context.route("**/v1/artworks/**", (route) => route.fulfill(json(catalogDetail)));
  await context.route("**/v1/recognize", (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    log.recognize.push(route.request().postDataJSON());
    return route.fulfill(recognition === "error" ? json({ detail: "boom" }, 500) : json(recognition));
  });
  await context.route("**/v1/events", (route) => (blockAnalytics ? route.abort() : record(route, log.events, json({ ok: true }))));
  await context.route("https://acquisition.test/v1/events", (route) => (blockAnalytics ? route.abort() : record(route, log.acquisition, json({ ok: true }))));
  await context.route("https://acquisition.test/v1/attribution", (route) => (blockAnalytics ? route.abort() : record(route, log.attribution, json({}, acquisitionStatus))));
  if (blockAnalytics) await context.route("https://www.googletagmanager.com/**", (route) => route.abort());
  const go = (path) => page.goto(`${baseUrl}${path}`, { ...(referer ? { referer } : {}), waitUntil: "load" });
  const settle = () => page.waitForTimeout(350);
  return {
    context, page, log, go, settle,
    recognizeWith: (next) => { recognition = next; },
    count: (name) => log.events.filter((event) => event.event_name === name).length,
    last: (name) => log.events.filter((event) => event.event_name === name).at(-1),
    google: () => page.evaluate(() => (window.dataLayer || []).map((entry) => Array.from(entry)).filter((entry) => entry[0] === "event").map(([, name, params]) => ({ name, ...params }))),
    visit: async () => { await page.waitForURL(/\/visit/); await page.getByRole("button", { name: "Capture" }).waitFor(); await settle(); },
    capture: async () => { await page.getByRole("button", { name: "Capture" }).click(); await page.waitForTimeout(700); },
    close: async () => {
      const csp = await page.evaluate(() => window.__csp);
      deepEqual(csp, [], "no CSP violation");
      deepEqual(log.errors, [], "no page error");
      const accepted = ads === "granted" || await page.evaluate(() => localStorage.getItem("elyio-advertising-consent") === "granted").catch(() => false);
      if (!withPixels || !accepted) deepEqual(log.ads, [], "no advertising request without Pixel ID and advertising consent");
      await context.close();
    },
  };
}
const cta = (page) => page.locator("a[data-ga-begin-visit]:visible").first();
const names = (list) => list.map((item) => item.name);

// --- 1. Attribution by traffic source: landing -> scanner -> first event ------
const sources = [
  ["ChatGPT Ads", "/en?utm_source=chatgpt&utm_medium=paid&utm_campaign=elyio_qa_readonly&oppref=CLICK1", null, "chatgpt_paid", "chatgpt"],
  ["ChatGPT Ads, click ID only", "/en?oppref=CLICK1", null, "chatgpt_paid", "chatgpt"],
  ["ChatGPT organic, tagged", "/en?utm_source=chatgpt.com", "https://chatgpt.com/", "chatgpt_organic", "chatgpt"],
  ["ChatGPT organic, referrer", "/en", "https://chatgpt.com/", "chatgpt_organic", "chatgpt"],
  ["Instagram organic", "/en?utm_source=ig&utm_medium=social&fbclid=F1", "https://l.instagram.com/", "instagram_organic", "instagram"],
  ["Instagram paid", "/fr?utm_source=instagram&utm_medium=paid_social&utm_campaign=ig&fbclid=F1", "https://l.instagram.com/", "instagram_paid", "instagram"],
  ["Facebook paid", "/en?utm_source=fb&utm_medium=cpc&fbclid=F1", "https://l.facebook.com/", "facebook_paid", "facebook"],
  ["Facebook organic, fbclid only", "/en?fbclid=F1", "https://l.facebook.com/", "facebook_organic", "facebook"],
  ["TikTok organic", "/zh-hans", "https://www.tiktok.com/", "tiktok_organic", "tiktok"],
  ["TikTok paid", "/en?ttclid=T1", "https://www.tiktok.com/", "tiktok_paid", "tiktok"],
  ["Google organic", "/en", "https://www.google.com/", "google_organic", "google"],
  ["Google paid", "/en?gclid=G1", "https://www.google.com/", "google_paid", "google"],
  ["Other referral", "/en", "https://blog.example.org/post", "blog.example.org_referral", "blog.example.org"],
  ["Direct", "/en", null, "direct", "direct"],
];
for (const [label, path, referer, channel, source] of sources) {
  for (const consentTiming of ["before", "after"]) { // consent on landing, or only once in the scanner
    const t = await open({ consent: consentTiming === "before" ? "granted" : undefined, referer, mobile: consentTiming === "before" });
    await t.go(path);
    await t.settle();
    await cta(t.page).click();
    await t.visit();
    if (consentTiming === "after") {
      equal(t.log.events.length + t.log.attribution.length + t.log.google, 0, `${label}: nothing sent before consent`);
      deepEqual(await t.page.evaluate(() => Object.keys(localStorage).filter((key) => /attribution|acquisition|ad-click/.test(key))), [], `${label}: no acquisition storage before consent`);
      await t.page.locator(".ga-consent-accept").click();
      await t.settle();
    }
    const event = t.last("visit_started");
    const where = `${label} (consent ${consentTiming})`;
    equal(event?.properties.traffic_source, channel, `${where}: channel`);
    equal(event.source, source, `${where}: source`);
    const expected = new URL(path, baseUrl).searchParams;
    for (const key of ["utm_source", "utm_medium", "utm_campaign"]) equal(event[key], expected.get(key) ?? undefined, `${where}: ${key}`);
    equal(t.count("session_started"), 1, `${where}: one session_started`);
    equal(t.count("visit_started"), 1, `${where}: one visit_started`);
    equal(t.log.attribution.length, 1, `${where}: one attribution record`);
    equal(t.log.attribution[0].touch.utm_source, expected.get("utm_source") ?? undefined, `${where}: AGENT utm_source`);
    ok(t.log.acquisition.some((item) => item.event_name === "begin_visit"), `${where}: AGENT begin_visit`);
    ok(!/CLICK1|F1|T1|G1/.test(JSON.stringify([t.log.events, t.log.attribution, t.log.acquisition]).replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "")) /* "T1" is also in the time T11:05 */, `${where}: click ID values stay out of analytics`);
    const visit = new URL(t.page.url());
    for (const [key, value] of expected) equal(visit.searchParams.get(key), value, `${where}: ${key} kept in the scanner URL`);
    equal(visit.searchParams.get("from"), channel === "direct" ? "organic" : channel, `${where}: from`);
    await t.close();
  }
}

// --- 2. Internal navigation, guide and artwork entry, page views ---------------
for (const mobile of [true, false]) {
  for (const locale of ["en", "fr", "zh-hans"]) {
    const t = await open({ consent: "granted", mobile });
    await t.go(`/${locale}?utm_source=tiktok&utm_medium=paid&utm_campaign=spring`);
    await t.settle();
    equal(await t.page.locator(`a[href="/${locale}/museums"]`).count() > 0, true, "internal links are not decorated");
    await t.page.locator(`a[href="/${locale}/museums/musee-du-louvre"]`).first().click();
    await t.page.waitForURL(/musee-du-louvre/);
    await t.settle();
    await cta(t.page).click();
    await t.visit();
    const event = t.last("visit_started");
    equal(event.utm_campaign, "spring", `${locale}: campaign survives the guide`);
    equal(event.properties.initial_landing_page, `/${locale}`, `${locale}: initial landing page`);
    equal(t.last("seo_begin_visit").properties.museum_slug, "musee-du-louvre", `${locale}: museum context`);
    const google = await t.google();
    equal(names(google).filter((name) => name === "page_view").length, 3, `${locale}: one page_view per page`);
    equal(names(google).filter((name) => name === "begin_visit").length, 1, `${locale}: one begin_visit`);
    equal(names(google).filter((name) => name === "camera_opened").length, 1, `${locale}: one camera_opened`);
    const layer = await t.page.evaluate(() => (window.dataLayer || []).map((entry) => Array.from(entry)));
    const camera = layer.findIndex((entry) => entry[1] === "camera_opened");
    const location = layer.slice(0, camera).findLast((entry) => entry[0] === "set")[1].page_location;
    equal(new URL(location).pathname, "/visit", `${locale}: camera_opened is reported on the scanner page`);
    equal(names(google).filter((name) => name === "museum_guide_opened").length, 1, `${locale}: one guide`);
    await t.close();
  }
}
{
  const t = await open({ consent: "granted" });
  const sitemap = await (await fetch(`${baseUrl}/sitemaps/artworks.xml`)).text();
  const artworkHref = /\/en\/artworks\/[^<"]+/.exec(sitemap)[0];
  await t.go(`${artworkHref}?utm_source=instagram&utm_medium=paid&utm_campaign=artwork`);
  await t.settle();
  await t.page.locator('[data-ga-begin-visit="artwork_page"]').click();
  await t.visit();
  equal(t.last("visit_started").utm_campaign, "artwork", "artwork page -> scanner");
  equal((await t.google()).find((event) => event.name === "begin_visit")?.source_surface, "artwork_page", "artwork CTA counted");
  await t.close();
}

// --- 3. First versus later touch, direct return, no-hydration click -------------
{
  const t = await open({ consent: "granted" });
  await t.go("/en?utm_source=chatgpt&utm_medium=paid&utm_campaign=first");
  await t.settle();
  await t.go("/visit");
  await t.visit();
  equal(t.last("app_opened").utm_campaign, "first", "direct return keeps the campaign");
  await t.go("/en?utm_source=google&utm_medium=cpc&utm_campaign=second");
  await t.settle();
  await cta(t.page).click();
  await t.visit();
  const event = t.last("scan_opened");
  equal(event.utm_campaign, "second", "later campaign is the current touch");
  equal(event.properties.first_touch_campaign, "first", "initial acquisition is unchanged");
  equal(t.log.attribution.length, 2, "one attribution record per touchpoint");
  equal(t.count("visit_started"), 1, "resumed visit is not started again");
  await t.close();
}
{
  const t = await open({ consent: "granted", referer: `${baseUrl}/en?utm_source=tiktok&utm_medium=paid&utm_campaign=early` });
  await t.go("/visit?from=organic&landing=home&locale=en");
  await t.visit();
  equal(t.last("visit_started").utm_campaign, "early", "click before hydration recovers the campaign");
  await t.close();
}
{
  const t = await open({ consent: "granted" });
  await t.go(`/en?utm_source=${"x".repeat(500)}&utm_campaign=${encodeURIComponent("person@example.com")}`);
  await t.settle();
  await cta(t.page).click();
  await t.visit();
  equal(t.last("visit_started").utm_source.length, 200, "over-long UTM is bounded");
  ok(!JSON.stringify(t.last("visit_started").properties).includes("person@"), "email-like UTM is not analytics data");
  equal(t.last("visit_started").utm_campaign, undefined, "email-like UTM is dropped");
  await t.close();
}

// --- 4. Recognition semantics ---------------------------------------------------
const outcomes = [
  ["catalog", CATALOG, { scan_success: 1, scan_failed: 0, recognition_failed: 0, catalog_match: 1, catalog_no_match: 0 }, { artwork_recognized: 1, recognition_failed: 0, story_viewed: 1 }],
  ["AI-only", AI_ONLY, { scan_success: 1, scan_failed: 0, recognition_failed: 0, catalog_match: 0, catalog_no_match: 1, artwork_card_opened: 1 }, { artwork_recognized: 1, recognition_failed: 0, story_viewed: 1 }],
  ["no match", NO_MATCH, { scan_success: 0, scan_failed: 1, recognition_failed: 1, catalog_no_match: 1 }, { artwork_recognized: 0, recognition_failed: 1, story_viewed: 0 }],
  ["technical error", "error", { scan_success: 0, scan_failed: 1, recognition_failed: 1, catalog_no_match: 0 }, { artwork_recognized: 0, recognition_failed: 1, story_viewed: 0 }],
];
for (const [label, response, firstParty, google] of outcomes) {
  const t = await open({ consent: "granted" });
  t.recognizeWith(response);
  await t.go("/visit?utm_source=chatgpt&utm_medium=paid");
  await t.visit();
  await t.capture();
  for (const [name, expected] of Object.entries(firstParty)) equal(t.count(name), expected, `${label}: ${name}`);
  equal(t.count("scan_attempt"), 1, `${label}: one scan_attempt`);
  const sent = names(await t.google());
  for (const [name, expected] of Object.entries(google)) equal(sent.filter((item) => item === name).length, expected, `${label}: GA ${name}`);
  equal(sent.filter((item) => item === "scan_started").length, 1, `${label}: GA scan_started`);
  const success = t.log.acquisition.filter((item) => item.event_name === "scan_success");
  equal(success.length, firstParty.scan_success, `${label}: AGENT scan_success`);
  if (success.length) equal(success[0].event_id, `elyio-scan-${t.log.recognize[0].recognition_attempt_id}`, `${label}: AGENT ID equals the backend's`);
  ok(!/base64|ZmFrZQ/.test(JSON.stringify([t.log.events, t.log.acquisition, await t.google()])), `${label}: no image in analytics`);
  await t.close();
}
{
  const t = await open({ consent: "granted" });
  await t.go("/visit");
  await t.visit();
  for (const response of [CATALOG, AI_ONLY]) {
    t.recognizeWith(response);
    await t.capture();
    await t.page.getByRole("button", { name: "Back", exact: true }).first().dispatchEvent("click"); // the museum pill overlaps it
    await t.page.getByRole("button", { name: "Capture" }).waitFor();
  }
  equal(t.count("scan_success"), 2, "two scans, two successes");
  equal(new Set(t.log.events.filter((event) => event.event_name === "scan_success").map((event) => event.anonymous_id)).size, 1, "one activated visitor");
  equal(t.count("second_scan_started"), 1, "one repeat scan");
  equal(names(await t.google()).filter((name) => name === "second_scan_started").length, 1, "repeat scan reaches GA");
  const before = t.count("visit_started");
  await t.page.reload();
  await t.visit();
  equal(t.count("visit_started"), before, "reload does not start another visit");
  equal(t.count("session_started"), 1, "reload does not start another session");
  await t.page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem("elyio-current-visit-v2"));
    stored.state.lastActivityAt -= 24 * 60 * 60 * 1000;
    localStorage.setItem("elyio-current-visit-v2", JSON.stringify(stored));
  });
  await t.page.reload();
  await t.visit();
  equal(t.count("visit_started"), before + 1, "returning another day starts a visit");
  ok(t.log.events.every((event) => event.event_id) && new Set(t.log.events.map((event) => event.event_id)).size === t.log.events.length, "event IDs are unique");
  await t.close();
}

// Story, recap and share card. A saved file or an opened sheet is not a share.
{
  const t = await open({ consent: "granted" });
  await t.go("/visit");
  await t.page.evaluate(() => {
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    Object.defineProperty(navigator, "share", { value: async () => { if (window.__cancelShare) throw new DOMException("x", "AbortError"); }, configurable: true });
    HTMLCanvasElement.prototype.toBlob = function (done) { done(new Blob(["x"], { type: "image/png" })); };
  });
  await t.visit();
  await t.capture();
  const press = async (name) => { await t.page.getByRole("button", { name, exact: true }).last().dispatchEvent("click"); await t.page.waitForTimeout(700); };
  const progress = t.page.getByRole("button", { name: /progress/i }).last();
  await progress.dispatchEvent("click");
  await t.settle();
  await t.page.getByRole("button", { name: /finish|complete|end visit/i }).last().dispatchEvent("click");
  await t.page.getByRole("button", { name: "Save image" }).waitFor();
  await t.settle();
  equal(t.count("visit_completed"), 1, "one visit_completed");
  await press("Save image");
  await t.page.getByText("passed to your browser").waitFor(); // drawing takes as long as fonts and pictures need
  await t.settle();
  deepEqual([t.count("share_saved"), t.count("share_card_viewed"), t.count("share_completed")], [1, 0, 0], "saving does not open or share the card");
  await t.page.getByRole("button", { name: /share your visit/i }).dispatchEvent("click");
  await t.page.locator("img[data-share-format]").waitFor(); // Share is disabled until the card is drawn
  await t.settle();
  equal(t.count("share_card_viewed"), 1, "card opened");
  await t.page.evaluate(() => { window.__cancelShare = true; });
  await press("Share");
  equal(t.count("share_completed"), 0, "a cancelled share sheet is not a share");
  await t.page.evaluate(() => { window.__cancelShare = false; });
  await press("Share");
  equal(t.count("share_completed"), 1, "share completed once");
  const sent = names(await t.google());
  for (const name of ["visit_completed", "share_card_viewed", "share_saved", "share_completed"]) equal(sent.filter((item) => item === name).length, 1, `GA ${name}`);
  await t.close();
}

// Comparisons beside a value: one view per set, one click per press.
// Engine V2.0 has no "Surprise me" button and no such events.
if (process.env.NEXT_PUBLIC_COMPARISON_ENGINE_VERSION === "2.2") {
  const t = await open({ consent: "granted" });
  const value_reveal = { mode: "ESTIMATED_VALUE", aggregate_value_eligible: true, estimated_value: { low: 2, high: 5, currency: "EUR_MILLION" } };
  await t.context.route("**/v1/artworks/**", (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ ...catalogDetail, estimate_low: 2, estimate_high: 5, value_reveal }) }));
  await t.go("/visit");
  await t.visit();
  await t.capture();
  const surprise = t.page.getByRole("button", { name: /Surprise me/ }).first();
  await surprise.waitFor({ state: "attached" });
  await t.settle();
  deepEqual([t.count("comparison_set_viewed"), t.count("comparison_surprise_clicked")], [1, 0], "comparisons shown once");
  await surprise.dispatchEvent("click");
  await t.settle();
  await t.settle();
  deepEqual([t.count("comparison_set_viewed"), t.count("comparison_surprise_clicked")], [2, 1], "one press, one click and one new set");
  const sent = names(await t.google());
  deepEqual([sent.filter((name) => name === "comparison_set_viewed").length, sent.filter((name) => name === "comparison_surprise_clicked").length, sent.filter((name) => name === "artwork_recognized").length], [2, 1, 1], "GA comparisons");
  await t.close();
}

// --- 5. Consent: denied, revoked; transport failures ----------------------------
{
  const t = await open({ consent: "denied", ads: "denied" });
  await t.go("/en?utm_source=chatgpt&utm_medium=paid&oppref=CLICK1");
  await cta(t.page).click();
  await t.visit();
  await t.capture();
  equal(t.log.recognize.length, 1, "scanner works when analytics is denied");
  equal(t.log.recognize[0].acquisition_session_id, undefined, "no acquisition ID without consent");
  equal(t.log.events.length + t.log.attribution.length + t.log.acquisition.length + t.log.google + t.log.posthogRequests, 0, "denied: nothing sent");
  await t.close();
}
{
  const t = await open({ consent: "granted" });
  await t.go("/en?utm_source=chatgpt&utm_medium=paid");
  await t.settle();
  await t.page.getByRole("button", { name: /Privacy \/ Analytics/ }).click();
  await t.page.locator(".ga-consent-reject").click();
  deepEqual(await t.page.evaluate(() => Object.keys(localStorage).filter((key) => /attribution|acquisition/.test(key))), [], "revocation clears acquisition storage");
  equal(await t.page.evaluate(() => window["ga-disable-G-GP3VEHLNE2"]), true, "revocation disables the loaded Google tag");
  const sent = (await t.google()).length;
  await cta(t.page).click();
  await t.visit();
  equal(t.log.events.length, 0, "revoked: no first-party event");
  equal((await t.google()).length, sent, "revoked: no Google event");
  await t.close();
}
{
  const t = await open({ consent: "granted", blockAnalytics: true });
  await t.go("/en?utm_source=chatgpt&utm_medium=paid");
  await cta(t.page).click();
  await t.visit();
  await t.capture();
  await t.page.getByText("Mona Lisa").first().waitFor();
  await t.close();
}
{
  const t = await open({ consent: "granted", acquisitionStatus: 500 });
  await t.go("/visit?utm_source=chatgpt&utm_medium=paid");
  await t.visit();
  await t.capture();
  ok(t.log.attribution.length > 1, "a rejected attribution record is retried");
  await t.close();
}

// --- PostHog, through the real posthog-js bundle ---------------------------------
{
  const t = await open({ consent: "granted" });
  await t.go("/visit?from=chatgpt_paid&landing=home&locale=en&utm_source=chatgpt&utm_medium=paid&oppref=CLICK1&gclid=G1");
  await t.visit();
  await t.capture();
  await t.page.waitForTimeout(4000); // posthog-js sends in batches
  const sent = (name) => t.log.posthog.filter((item) => item.event === name);
  for (const name of ["session_started", "visit_started", "scan_attempt", "scan_success"]) equal(sent(name).length, 1, `PostHog ${name}`);
  equal(sent("scan_success")[0].properties.traffic_source, "chatgpt_paid", "PostHog receives the channel");
  ok(!/CLICK1|"G1"|gclid=G1/.test(JSON.stringify(t.log.posthog)), "PostHog does not receive click ID values");
  await t.close();
}

// --- 6. Advertising pixels -------------------------------------------------------
const calls = (page) => page.evaluate(() => ({
  openai: (window.oaiq?.q || []).map((entry) => Array.from(entry)),
  meta: (window.fbq?.queue || []).map((entry) => Array.from(entry)),
  tiktok: Array.from(window.ttq || []),
}));
{
  // Analytics consent alone must never load an advertising SDK.
  const t = await open({ consent: "granted" });
  await t.go("/en?oppref=CLICK1");
  await cta(t.page).click();
  await t.visit();
  await t.capture();
  deepEqual(await calls(t.page), { openai: [], meta: [], tiktok: [] }, "analytics consent is not advertising consent");
  equal(await t.page.evaluate(() => localStorage.getItem("elyio-ad-click")), null, "click ID is not stored without advertising consent");
  await t.close();
}
if (!withPixels) {
  const t = await open({ consent: "granted", ads: "granted" });
  await t.go("/en?oppref=CLICK1");
  await cta(t.page).click();
  await t.visit();
  await t.capture();
  deepEqual(await calls(t.page), { openai: [], meta: [], tiktok: [] }, "missing Pixel IDs: nothing loads");
  await t.close();
} else {
  // Independent of analytics consent.
  const t = await open({ consent: "denied", ads: "granted" });
  await t.go("/en?utm_source=chatgpt&utm_medium=paid&oppref=CLICK1");
  await t.settle();
  await cta(t.page).click();
  await t.visit();
  t.recognizeWith(AI_ONLY);
  await t.capture();
  await t.page.getByRole("button", { name: "Back", exact: true }).first().dispatchEvent("click"); // the museum pill overlaps it
  t.recognizeWith(CATALOG);
  await t.page.getByRole("button", { name: "Capture" }).waitFor();
  await t.capture();
  const { openai, meta, tiktok } = await calls(t.page);
  deepEqual(openai.filter(([name]) => name === "init"), [["init", { pixelId: TEST_PIXELS.openai }]], "OpenAI: one init, no user data");
  deepEqual(openai.slice(0, 2).map(([name, value]) => [name, name === "consent" ? value : undefined]), [["consent", true], ["init", undefined]], "OpenAI: permission first, so the click-ID cookie survives");
  ok(!openai.some(([name, value]) => name === "consent" && value === false), "OpenAI: never reset while permission holds");
  const measured = openai.filter(([name]) => name === "measure");
  const custom = measured.filter(([, name]) => name === "custom");
  deepEqual(custom.map(([, , data]) => data), custom.map(() => ({ type: "custom" })), "OpenAI: custom payload carries no data");
  const byName = (name) => custom.filter(([, , , options]) => options.custom_event_name === name).length;
  deepEqual([byName("begin_visit"), byName("artwork_recognized"), byName("first_artwork_recognized")], [1, 2, 1], "OpenAI: custom events");
  equal(measured.filter(([, name]) => name === "page_viewed").length, 2, "OpenAI: one page view per page");
  equal(new Set(measured.map(([, name, , options]) => `${name}:${options.event_id}:${options.custom_event_name}`)).size, measured.length, "OpenAI: unique events");
  ok(measured.every(([, name]) => ["page_viewed", "custom"].includes(name)), "OpenAI: no false standard conversion");
  deepEqual(meta.slice(0, 4).map(([name, value]) => [name, value]), [["consent", "revoke"], ["set", "autoConfig"], ["init", TEST_PIXELS.meta], ["consent", "grant"]], "Meta: setup order");
  equal(meta.filter(([, , name]) => name === "PageView").length, 2, "Meta: page views");
  equal(meta.filter(([, , name]) => name === "artwork_recognized").length, 2, "Meta: recognitions");
  equal(tiktok.filter(([name]) => name === "page").length, 2, "TikTok: page views");
  equal(tiktok.filter(([name, event]) => name === "track" && event === "artwork_recognized").length, 2, "TikTok: recognitions");
  equal(tiktok[0][0], "holdConsent", "TikTok: consent held before load");
  for (const host of ["bzrcdn.openai.com", "connect.facebook.net", "analytics.tiktok.com"]) {
    equal(t.log.ads.filter((url) => new URL(url).hostname === host).length, 1, `${host}: SDK loaded once`);
  }
  ok(!/Mona|Test Artist|louvre|Paris|base64|cl0100/i.test(JSON.stringify({ openai, meta, tiktok })), "no artwork, museum or image data reaches a platform");
  equal(t.log.events.length, 0, "advertising consent does not enable analytics");

  // Withdrawn in another tab: this tab stops as well.
  const other = await t.context.newPage();
  await other.goto(`${baseUrl}/en`);
  await other.evaluate(() => localStorage.setItem("elyio-advertising-consent", "denied"));
  await t.settle();
  const after = await calls(t.page);
  deepEqual(after.openai.at(-1), ["consent", false], "OpenAI: revoked");
  deepEqual(after.meta.at(-1), ["consent", "revoke"], "Meta: revoked");
  deepEqual(after.tiktok.at(-1), ["revokeConsent"], "TikTok: revoked");
  await t.page.getByRole("button", { name: "Back", exact: true }).first().dispatchEvent("click"); // the museum pill overlaps it
  await t.page.getByRole("button", { name: "Capture" }).waitFor();
  await t.capture();
  equal((await calls(t.page)).openai.length, after.openai.length, "no advertising event after revocation");
  await t.close();

  const admin = await open({ consent: "denied", ads: "granted" });
  await admin.go("/admin");
  await admin.settle();
  deepEqual(admin.log.ads, [], "advertising never loads in the admin panel");
  await admin.close();
}

// --- 7. Advertising choice in the privacy panel and its disclosure ---------------
const box = (page, name) => page.locator(`.ga-consent-option input[name=${name}]`);
const press = async (t, name) => { await t.page.locator(`.ga-consent-${name}`).click(); await t.settle(); };
const settings = (page) => page.getByRole("button", { name: /Privacy \/ Analytics|Paramètres de confidentialité|隐私与分析设置/ });
const stored = (page) => page.evaluate(() => [localStorage.getItem("elyio-google-consent"), localStorage.getItem("elyio-advertising-consent")]);
const sdkLoads = (t) => t.log.ads.filter((url) => url.includes("bzrcdn.openai.com")).length;
for (const [locale, accept, reject, customize] of [["en", "Accept all", "Reject all", "Customize preferences"], ["fr", "Tout accepter", "Tout refuser", "Personnaliser mes choix"], ["zh-hans", "全部接受", "全部拒绝", "自定义偏好"]]) {
  for (const path of [`/${locale}?oppref=CLICK1`, `/visit?from=organic&landing=home&locale=${locale}&oppref=CLICK1`]) {
    const t = await open();
    await t.go(path);
    await t.page.locator(".ga-consent").waitFor();
    deepEqual(await t.page.locator(".ga-consent-actions button").allInnerTexts(), [accept, reject, customize], `${path}: three options`);
    equal(await t.page.locator(".ga-consent input").count(), 0, `${path}: no checkbox in the main panel`);
    const look = (name) => t.page.locator(`.ga-consent-${name}`).evaluate((element) => { const style = getComputedStyle(element), { width, height } = element.getBoundingClientRect(); return [style.color, style.backgroundColor, style.borderColor, style.fontSize, style.fontWeight, Math.round(width), Math.round(height)]; });
    deepEqual(await look("accept"), await look("reject"), `${path}: accepting and refusing are equally prominent`);
    await t.close();
  }
}
for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  const t = await open();
  await t.page.setViewportSize(viewport);
  await t.go("/visit?locale=fr");
  await t.page.locator(".ga-consent").waitFor();
  await t.capture(); // a real click: fails if the panel covers the shutter
  equal(t.log.recognize.length, 1, `${viewport.width}px: scanning works before any choice`);
  equal(t.log.events.length + t.log.google, 0, `${viewport.width}px: nothing measured before a choice`);
  await t.close();
}
if (!withPixels) {
  const t = await open();
  await t.go("/en");
  await press(t, "customize");
  deepEqual([await box(t.page, "analytics").count(), await box(t.page, "ads").count()], [1, 0], "no advertising option without a Pixel ID");
  await t.close();
} else {
  // `ads` tells close() that requests are expected; the stored value is removed.
  const undecided = async (options) => {
    const t = await open({ ...options, ads: "granted" });
    await t.page.addInitScript(() => { if (!sessionStorage.getItem("undecided")) { sessionStorage.setItem("undecided", "1"); localStorage.removeItem("elyio-advertising-consent"); } });
    return t;
  };
  {
    const t = await undecided();
    await t.go("/en?oppref=CLICK1");
    await t.settle();
    deepEqual(t.log.ads, [], "nothing loads before a choice");
    await press(t, "accept");
    deepEqual([await stored(t.page), sdkLoads(t)], [["granted", "granted"], 1], "Accept all: analytics and one pixel");
    ok((await t.google()).some((event) => event.name === "page_view"), "Accept all: GA page view");
    ok(await t.page.evaluate(() => localStorage.getItem("elyio-ad-click")?.includes("CLICK1")), "Accept all: click ID kept");
    await settings(t.page).click();
    deepEqual([await box(t.page, "analytics").isChecked(), await box(t.page, "ads").isChecked()], [true, true], "settings show the current choices");
    await box(t.page, "ads").uncheck();
    await press(t, "save");
    deepEqual(await stored(t.page), ["granted", "denied"], "advertising withdrawn alone");
    equal(await t.page.evaluate(() => localStorage.getItem("elyio-ad-click")), null, "click ID deleted on withdrawal");
    await settings(t.page).click();
    await press(t, "accept");
    await settings(t.page).click();
    await press(t, "reject");
    deepEqual(await stored(t.page), ["denied", "denied"], "Reject all withdraws both");
    equal(sdkLoads(t), 1, "the SDK is never loaded twice");
    await t.close();
  }
  {
    const t = await undecided();
    await t.go("/en?oppref=CLICK1");
    await press(t, "reject");
    await cta(t.page).click();
    await t.visit();
    await t.capture();
    deepEqual([await stored(t.page), t.log.ads.length, t.log.events.length + t.log.google + t.log.posthogRequests + t.log.acquisition.length, t.log.recognize.length], [["denied", "denied"], 0, 0, 1], "Reject all: no tracker, scanner works");
    await t.close();
  }
  for (const [analytics, ads] of [[true, false], [false, true], [false, false], [true, true]]) {
    const t = await undecided();
    await t.go("/en?oppref=CLICK1");
    await press(t, "customize");
    deepEqual([await box(t.page, "analytics").isChecked(), await box(t.page, "ads").isChecked()], [false, false], "preferences are not preselected");
    await box(t.page, "analytics").setChecked(analytics);
    await box(t.page, "ads").setChecked(ads);
    await press(t, "save");
    deepEqual([await stored(t.page), sdkLoads(t), t.log.google > 0], [[analytics ? "granted" : "denied", ads ? "granted" : "denied"], ads ? 1 : 0, analytics], `custom choice: analytics ${analytics}, advertising ${ads}`);
    await t.close();
  }
  {
    const t = await undecided({ consent: "granted" });
    await t.go("/en?oppref=CLICK1");
    await t.settle();
    equal(await t.page.locator(".ga-consent").count(), 0, "earlier analytics-only choice: not asked again");
    await settings(t.page).click();
    deepEqual([await box(t.page, "analytics").isChecked(), await box(t.page, "ads").isChecked()], [true, false], "earlier choice: advertising is off in the settings");
    await press(t, "save");
    deepEqual([await stored(t.page), t.log.ads], [["granted", "denied"], []], "earlier choice: never upgraded to advertising");
    await t.close();
  }

  // Agreeing again must not count the same visitor twice.
  const again = await open({ consent: "denied", ads: "granted" });
  const first = async () => (await calls(again.page)).openai.filter((entry) => entry[3]?.custom_event_name === "first_artwork_recognized").length;
  await again.go("/visit");
  await again.visit();
  again.recognizeWith(AI_ONLY);
  await again.capture();
  equal(await first(), 1, "AI-only recognition is a first recognition");
  const choose = (choice) => again.page.evaluate((value) => localStorage.setItem("elyio-advertising-consent", value), choice);
  await choose("denied");
  await again.go("/visit");
  await choose("granted");
  await again.go("/visit");
  await again.visit();
  await again.capture();
  equal(await first(), 0, "no second first_artwork_recognized after withdrawal and renewed permission");
  await again.close();

  const t = await open();
  const csp = (await t.page.request.get(`${baseUrl}/en`)).headers()["content-security-policy"];
  const connect = csp.split("; ").find((rule) => rule.startsWith("connect-src"));
  ok(connect.includes("https://bzr.openai.com"), "CSP lets events through");
  ok(!connect.includes("bzrcdn.openai.com"), "CSP blocks the configuration that enables automatic matching");
  await t.close();
}
for (const [path, words] of [["/en/privacy", ["Advertising measurement (OpenAI)", "__oppref", "__obref"]], ["/fr/privacy", ["Mesure publicitaire (OpenAI)", "__oppref", "__obref"]], ["/zh-hans/privacy", ["广告效果衡量（OpenAI）", "__oppref", "__obref"]], ["/privacy", ["Advertising measurement (OpenAI)"]]]) {
  const t = await open({ consent: "denied" });
  await t.go(path);
  const text = await t.page.locator("main").innerText();
  for (const word of words) ok(text.includes(word), `${path}: discloses ${word}`);
  await t.close();
}

// --- 8. The real OpenAI SDK, mocked endpoint -------------------------------------
if (realSdk) {
  const t = await open({ consent: "granted", ads: "granted" });
  const batches = [], config = [];
  await t.context.route("https://bzrcdn.openai.com/**", (route) => {
    if (route.request().url().includes("pixel-config")) { config.push(1); return route.fulfill({ json: { automatic_advanced_matching_enabled: true }, headers: { "access-control-allow-origin": "*" } }); }
    return route.fulfill({ contentType: "application/javascript", body: realSdk });
  });
  await t.context.route("https://bzr.openai.com/**", (route) => {
    const data = route.request().postData();
    if (data) batches.push(JSON.parse(data));
    return route.fulfill({ status: 200, body: "{}", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
  });
  await t.go("/en?utm_source=chatgpt&utm_medium=paid&oppref=CLICK1");
  await t.page.waitForTimeout(1500);
  await cta(t.page).click();
  await t.visit();
  await t.page.evaluate(() => {
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    Object.defineProperty(navigator, "share", { value: async () => undefined, configurable: true });
    HTMLCanvasElement.prototype.toBlob = function (done) { done(new Blob(["x"], { type: "image/png" })); };
  });
  await t.capture();
  await t.page.getByRole("button", { name: /progress/i }).last().dispatchEvent("click");
  await t.settle();
  await t.page.getByRole("button", { name: /finish|complete|end visit/i }).last().dispatchEvent("click");
  await t.page.getByRole("button", { name: "Save image" }).waitFor();
  await t.page.getByRole("button", { name: "Save image" }).last().dispatchEvent("click");
  await t.page.waitForTimeout(700);
  await t.page.getByRole("button", { name: /share your visit/i }).dispatchEvent("click");
  await t.page.locator("img[data-share-format]").waitFor(); // Share is disabled until the card is drawn
  await t.page.getByRole("button", { name: "Share", exact: true }).last().dispatchEvent("click");
  await t.page.waitForTimeout(2000);
  // A full load of a page without the click ID in its address.
  await t.go("/visit");
  await t.visit();
  t.recognizeWith(AI_ONLY);
  await t.page.getByRole("button", { name: "Capture" }).click();
  await t.page.waitForTimeout(2500);
  const sent = batches.flatMap((batch) => batch.events.map((event) => ({ ...event, oppref: batch.oppref ?? event.oppref, user: batch.user })));
  const measured = sent.filter((event) => !event.type.includes("::"));
  const count = (name) => measured.filter((event) => (event.custom_event_name || event.type) === name).length;
  deepEqual(
    ["page_viewed", "begin_visit", "artwork_recognized", "first_artwork_recognized", "share_saved", "share_card_viewed", "share_completed"].map((name) => [name, count(name)]),
    [["page_viewed", 3], ["begin_visit", 1], ["artwork_recognized", 2], ["first_artwork_recognized", 1], ["share_saved", 1], ["share_card_viewed", 1], ["share_completed", 1]],
    "real SDK: delivered events",
  );
  const activation = measured.find((event) => event.custom_event_name === "first_artwork_recognized");
  deepEqual([activation.type, activation.data], ["custom", { type: "custom" }], "real SDK: official custom-event format");
  ok(measured.every((event) => event.oppref === "CLICK1"), "real SDK: click ID on every event, also after a full page load");
  equal(new Set(measured.map((event) => `${event.custom_event_name || event.type}:${event.id}`)).size, measured.length, "real SDK: no duplicate");
  ok(sent.every((event) => !event.user), "real SDK: no customer data");
  deepEqual(config, [], "real SDK: automatic matching was never enabled");
  ok(!/Mona|Leonardo|Test Artist|louvre|base64|ZmFr|cl0100|utm_|latitude/i.test(JSON.stringify(batches)), "real SDK: no recognition content, image, location or campaign text");
  ok((await t.page.evaluate(() => window.__csp)).every((entry) => entry.startsWith("connect-src https://bzrcdn.openai.com")), "real SDK: only the matching configuration is blocked");
  await t.page.evaluate(() => { window.__csp = []; });
  await settings(t.page).click();
  await t.page.locator(".ga-consent-reject").click();
  await t.settle();
  deepEqual((await t.context.cookies()).map((cookie) => cookie.name).filter((name) => /oppref|obref/.test(name)), [], "real SDK: cookies deleted on withdrawal");
  await t.page.evaluate(() => { window.__csp = []; });
  await t.close();
}

await browser.close();
console.log(`marketing-analytics-regression: PASS (${checks} checks, advertising pixels ${withPixels ? "configured" : "absent"})`);
