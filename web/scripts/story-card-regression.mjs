import assert from "node:assert/strict";
import { chromium } from "playwright";

// Drives the result card of an AI-recognized work: story pending, failed,
// retried and loaded, in each mode, with nothing floating over the text.
// The API is stubbed, so this does not judge the quality of the story itself.
// Run against a production build made with NEXT_PUBLIC_GA_MEASUREMENT_ID set:
// the privacy controls do not exist in development.
const baseUrl = process.env.STORY_TEST_URL || "http://localhost:3100";
const shots = process.env.STORY_TEST_SCREENSHOTS;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const json = (status, body) => ({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
const mode = (name) => ({ hook: `${name} hook`, why_it_matters: `${name} why`, look_closer: `${name} look`, deeper_context: `${name} context` });
const story = process.env.STORY_TEST_FIXTURE
  ? JSON.parse((await import("node:fs")).readFileSync(process.env.STORY_TEST_FIXTURE, "utf8"))
  : { version: "artwork-story-v1", locale: "en", normal: mode("normal"), simple: mode("simple"), kids: { ...mode("kids"), try_this: "kids activity" } };
const recognized = json(200, {
  status: "matched", artwork_id: null, confidence: 0.97, alternatives: [], result_source: "ai", catalog_match_status: "not_matched",
  recognized_but_not_cataloged: { artist: "Georges de La Tour", title: "The Cheat with the Ace of Diamonds" },
  vision: { recognized: true, object_type: "painting", period_guess: "circa 1635–1638", dominant_visual_features: ["A laptop screen displays a reproduction."] },
});
const museum = { id: "louvre", name: "Louvre", lat: 48.86, lng: 2.33, geofence_radius_m: 300, city: "Paris", experience_level: "CURATED" };

const browser = await chromium.launch({ headless: true, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, permissions: ["camera"], bypassCSP: true });
  await context.addInitScript(() => localStorage.setItem("elyio-google-consent", "denied"));
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const storyRequests = [];
  let answerStory; // resolves the pending story request
  await page.route(/\/v1\//, async (route) => {
    const url = route.request().url();
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.includes("/v1/recognize")) return route.fulfill(recognized);
    if (url.includes("/v1/museums")) return route.fulfill(json(200, [museum]));
    if (url.includes("/v1/artwork-story")) {
      storyRequests.push(route.request().postDataJSON());
      return route.fulfill(await new Promise((resolve) => { answerStory = resolve; }));
    }
    return route.fulfill(json(503, {}));
  });
  const shoot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
  const scan = async (locale) => {
    await page.goto(`${baseUrl}/visit?locale=${locale}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Capture" }).waitFor();
    await page.waitForFunction(() => document.querySelector("video")?.videoWidth > 0);
  };

  await scan("en");
  const museumPill = page.getByText("Museum not detected");
  await museumPill.waitFor();
  await page.getByRole("button", { name: "Capture" }).click();

  // The name does not wait for the story.
  await page.getByRole("heading", { name: "The Cheat with the Ace of Diamonds" }).waitFor();
  await page.getByText("Writing the story of this work").waitFor();
  await shoot("1-loading");
  assert.equal(await museumPill.count(), 0, "museum pill must not cover the result");
  assert.equal(await page.getByText("laptop").count(), 0, "raw photo description shown to the visitor");

  assert.ok(storyRequests[0].image_base64?.length > 1000, "the story must be checked against the visitor's photo");
  answerStory(json(502, {}));
  await page.getByText("its story didn't load").waitFor();
  await shoot("2-failed");
  assert.equal(await page.getByText("Why it matters").count(), 0, "empty or filler sections shown after a failure");
  await page.getByRole("button", { name: "Load the story again" }).click();
  await page.getByText("Writing the story of this work").waitFor();
  while (storyRequests.length < 2) await page.waitForTimeout(20);
  answerStory(json(200, story));

  for (const [label, key] of [["Normal", "normal"], ["Simple", "simple"], ["Kids", "kids"]]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    for (const field of ["hook", "why_it_matters", "look_closer", "deeper_context"]) {
      await page.getByText(story[key][field], { exact: true }).waitFor();
    }
    await page.evaluate(() => document.querySelector(".overflow-y-auto")?.scrollTo(0, 0));
    await shoot(`3-${key}-top`);
    await page.getByText(story[key].look_closer, { exact: true }).evaluate((node) => node.scrollIntoView({ block: "center" }));
    await shoot(`3-${key}-story`);
  }
  await page.getByText(story.kids.try_this, { exact: true }).waitFor();
  assert.equal(storyRequests.length, 2, "switching modes must not request the story again");

  const privacy = page.getByRole("button", { name: "Privacy / Analytics settings" });
  assert.equal(await privacy.count(), 1, "consent settings must stay reachable from the card");
  assert.equal(await privacy.evaluate((node) => getComputedStyle(node).position), "static", "consent button must not float over the text");
  await privacy.click();
  await page.getByText("Your privacy choice").waitFor();
  await page.getByRole("button", { name: "Decline" }).click();

  // A repeat scan of the same work opens with its story at once.
  await scan("en");
  await page.getByRole("button", { name: "Capture" }).click();
  await page.getByText(story.normal.hook, { exact: true }).waitFor();
  assert.equal(storyRequests.length, 2, "a known story must come from the device cache");

  await scan("fr");
  await page.getByRole("button", { name: "Capture" }).click();
  await page.getByText("Nous préparons l'histoire").waitFor();
  assert.equal(storyRequests.at(-1).locale, "fr");

  assert.deepEqual(pageErrors, []);
  console.log("story-card-regression: PASS (loading, failure, retry, three modes, cache, language, nothing over the text)");
} finally {
  await browser.close();
}
