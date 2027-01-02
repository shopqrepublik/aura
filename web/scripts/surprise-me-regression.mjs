import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

// The comparison list on a real result card, built with
// NEXT_PUBLIC_COMPARISON_ENGINE_VERSION=2.2: repeated presses and mode changes
// never repeat a row or leave an old one behind. All services are mocked.
const baseUrl = process.env.SURPRISE_TEST_URL || "http://localhost:3100";
const LOCALES = [["en", /Surprise me/, ["Normal", "Simple", "Kids"]], ["fr", /Surprenez-moi/, ["Normal", "Simple", "Enfants"]], ["zh-Hans", /换一组/, ["普通", "简易", "儿童"]]];
const ROWS = [3, 2, 3];
const photo = `data:image/jpeg;base64,${readFileSync(new URL("../public/images/museums/khm-vienna/02-the-tower-of-babel.jpg", import.meta.url)).toString("base64")}`;
const json = (body) => ({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
const museum = (city) => ({ id: "m", name: "Test Museum", city, lat: 48.2, lng: 16.36, geofence_radius_m: 500, experience_level: "AI", country_code: "AT" });

const browser = await chromium.launch();
try {
  // Without a museum, then in a city that has no comparisons of its own.
  for (const [locale, surprise, modes] of LOCALES) for (const city of [null, "Vienna"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...(city ? { permissions: ["geolocation"], geolocation: { latitude: 48.2, longitude: 16.36 } } : {}) });
    await context.addInitScript((image) => {
      localStorage.setItem("elyio-google-consent", "granted");
      localStorage.setItem("elyio-advertising-consent", "denied");
      navigator.sendBeacon = () => false;
      Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { get: () => 768 });
      Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", { get: () => 1024 });
      navigator.mediaDevices.getUserMedia = async () => new MediaStream();
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (source, ...rest) { if (!(source instanceof HTMLVideoElement)) draw.call(this, source, ...rest); };
      HTMLCanvasElement.prototype.toDataURL = () => image;
    }, photo);
    const events = [];
    await context.route((url) => url.origin !== new URL(baseUrl).origin, (route) => {
      const { hostname, pathname } = new URL(route.request().url());
      if (pathname === "/v1/museums") return route.fulfill(json(city ? [museum(city)] : []));
      if (pathname === "/v1/recognize") return route.fulfill(json({ status: "matched", confidence: 0.97, artwork_id: null, recognition_mode: "ai_fallback", vision: {}, recognized_but_not_cataloged: { artist: "Pieter Bruegel the Elder", title: "The Tower of Babel", date: "1563", object_type: "painting", confidence: 0.97 } }));
      if (pathname === "/v1/indicative-value") return route.fulfill(json({ eligible: true, estimate: { low_eur: 20_000_000, high_eur: 40_000_000, currency: "EUR", valuation_band_id: "V09", confidence: "MEDIUM", short_reason: "Test", assumptions: ["Test"], model: "test", version: "ai-indicative-estimate-v4", generated_at: "2027-01-01T00:00:00Z", grounding_fingerprint: "test" } }));
      if (pathname === "/v1/events" && !/^(agent\.|acquisition\.)/.test(hostname)) { const event = route.request().postDataJSON(); if (event) events.push(event); return route.fulfill(json({ ok: true })); }
      if (pathname === "/v1/visits") return route.fulfill(json({ id: "visit", museum_id: "m" }));
      return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" }, body: "" });
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (/same key/.test(message.text())) errors.push(message.text()); });
    await page.goto(`${baseUrl}/visit?locale=${locale === "zh-Hans" ? "zh-hans" : locale}`);
    await page.waitForTimeout(city ? 1500 : 500); // the position resolves before the scan
    await page.getByRole("button", { name: /^(Capture|Capturer|拍摄|拍照)/ }).click();
    const button = page.getByRole("button", { name: surprise });
    await button.waitFor();
    const rows = () => button.locator("xpath=../div[2]/div").evaluateAll((list) => list.map((row) => row.querySelector("span:last-child").textContent));
    const check = async (mode, step) => {
      const list = await rows();
      const founder = list.some((text) => /founder|fondat|创始人/i.test(text)) ? 1 : 0; // the joke row, 1% of sets in any mode
      assert.equal(list.length, ROWS[mode] + founder, `${locale}/${city} ${step}: ${list}`);
      assert.equal(new Set(list).size, list.length, `${locale}/${city} ${step}: repeated row: ${list}`);
      return list.join(" | ");
    };
    let shown = await check(0, "first view");
    for (const mode of [0, 1, 2, 0, 2, 1, 0]) {
      await page.getByRole("button", { name: modes[mode], exact: true }).click();
      shown = await check(mode, `mode ${modes[mode]}`);
      for (let press = 1; press <= 6; press += 1) {
        await button.click();
        const next = await check(mode, `${modes[mode]} press ${press}`);
        if (mode !== 2) assert.notEqual(next, shown, `${locale}/${city} ${modes[mode]} press ${press} changed nothing`);
        shown = next;
      }
    }
    for (let press = 0; press < 10; press += 1) await button.evaluate((node) => node.click()); // impatient visitor
    await check(0, "rapid presses");

    await page.waitForTimeout(600);
    const named = (name) => events.filter((event) => event.event_name === name);
    for (const event of named("comparison_set_viewed")) {
      const ids = event.properties.comparison_ids;
      assert.equal(new Set(ids).size, ids.length, `repeated id in analytics: ${ids}`);
      assert.equal(event.properties.engine_version, "scale-comparison-v2.2.0");
    }
    const keys = named("comparison_set_viewed").map((event) => `${event.properties.mode}|${event.properties.comparison_ids}`);
    assert.equal(new Set(keys).size, keys.length, "the same set counted twice");
    const clicks = named("comparison_surprise_clicked").length;
    // The same click repeated within 500 ms is dropped by the analytics layer, and this test is fast.
    assert.ok(clicks >= 20 && clicks <= 52, `${clicks} clicks reported`);
    assert.equal(named("scan_success").length, 1, "comparisons must not count as recognitions");
    assert.deepEqual(errors, []);
    console.log(`${locale} / ${city || "no museum"}: 52 presses, 7 mode changes, ${keys.length} sets viewed, ${clicks} clicks reported`);
    await context.close();
  }
  console.log("surprise-me-regression: PASS");
} finally {
  await browser.close();
}
