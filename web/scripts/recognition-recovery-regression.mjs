import assert from "node:assert/strict";
import { chromium } from "playwright";

// Drives the real scanner UI through technical failure, retry, AI-only,
// catalog and no-match responses. The API is stubbed: this checks what the
// visitor sees for each contract response, not recognition quality.
const baseUrl = process.env.RECOGNITION_TEST_URL || "http://localhost:3100";
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const json = (status, body) => ({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
const base = { confidence: 0.96, alternatives: [], recognition_request_id: "rec_test00abcdef" };
const responses = {
  providerDown: json(502, { detail: { error_code: "RECOGNITION_PROVIDER_ERROR", recognition_request_id: "rec_test00abcdef" } }),
  databaseDown: json(503, { detail: { error_code: "DATABASE_UNAVAILABLE" } }),
  ai: json(200, { ...base, status: "matched", artwork_id: null, result_source: "ai", catalog_match_status: "not_attempted", recognized_but_not_cataloged: { artist: "Leonardo da Vinci", title: "Mona Lisa" }, vision: { recognized: true } }),
  catalog: json(200, { ...base, status: "matched", artwork_id: "orsay_rf_1995_10", result_source: "catalog", catalog_match_status: "matched" }),
  noMatch: json(200, { ...base, confidence: 0, status: "no_match", artwork_id: null }),
};

const browser = await chromium.launch({ headless: true, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["camera"], bypassCSP: true });
  await context.addInitScript(() => {
    localStorage.setItem("elyio-google-consent", "denied");
    window.__cameraRequests = 0;
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (constraints) => { window.__cameraRequests += 1; return original(constraints); };
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let next = responses.providerDown;
  const requests = [];
  await page.route(/\/v1\//, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (!route.request().url().includes("/v1/recognize")) return route.fulfill(json(503, { detail: { error_code: "DATABASE_UNAVAILABLE" } }));
    requests.push(route.request().postDataJSON());
    return next ? route.fulfill(next) : undefined; // undefined: never answers
  });

  const capture = page.getByRole("button", { name: "Capture" });
  const retry = page.getByRole("button", { name: "Retry recognition" });
  const unavailable = page.getByText("Recognition is temporarily unavailable");
  const notIdentified = page.getByText("We could not identify this artwork");
  const openScanner = async () => {
    await page.goto(`${baseUrl}/visit?locale=en`, { waitUntil: "domcontentloaded" });
    await capture.waitFor();
    await page.waitForFunction(() => document.querySelector("video")?.videoWidth > 0);
  };

  await openScanner();
  assert.equal(await page.evaluate(() => window.__cameraRequests), 1, "camera must be requested exactly once");

  for (const failure of [responses.providerDown, responses.databaseDown]) {
    next = failure;
    await capture.click();
    await unavailable.waitFor();
    assert.equal(await notIdentified.count(), 0, "technical failure shown as no-match");
  }
  assert.ok(!("museum_id" in requests[0]), "unknown museum must omit museum_id");

  next = responses.ai;
  await retry.click();
  await page.getByText("Mona Lisa").first().waitFor();
  await page.getByText("Leonardo da Vinci").first().waitFor();
  assert.equal(requests.at(-1).image_base64, requests.at(-2).image_base64, "retry must resend the same frame");

  await openScanner();
  next = responses.catalog;
  await capture.click();
  await page.getByText("Gustave Courbet").first().waitFor();

  await openScanner();
  next = responses.noMatch;
  await capture.click();
  await notIdentified.waitFor();
  assert.equal(await unavailable.count(), 0, "honest no-match shown as technical failure");
  assert.equal(await page.getByTestId("scan-progress").count(), 0, "progress disappears with the answer");

  next = null;
  await capture.click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("elyio-current-visit-v2")).state.scanStatus === "scanning");
  const progress = page.getByTestId("scan-progress");
  await progress.waitFor();
  assert.equal(await progress.locator("img").count(), 2, "the captured photo is shown while scanning");
  const revealed = () => progress.locator(".scan-develop-bar").evaluate((bar) => bar.getBoundingClientRect().width / bar.parentElement.getBoundingClientRect().width);
  const early = await revealed();
  await page.waitForTimeout(1500);
  const later = await revealed();
  assert.ok(later > early && later < 1, "progress moves and never claims completion");
  await openScanner();
  assert.ok(await capture.isEnabled(), "reload during a scan must not disable the shutter");

  assert.deepEqual(pageErrors, []);
  console.log("recognition-recovery-regression: PASS (502, 503, retry, AI result, catalog result, no-match, reload mid-scan, single camera request)");
} finally {
  await browser.close();
}
