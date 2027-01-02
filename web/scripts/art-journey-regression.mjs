import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

// Whole visits in a browser with every service mocked: unique works, one value
// on all screens and cards, time without breaks, confirmed museums only, the
// journey across visits, three cards in three formats, sharing and analytics.
// Build with NEXT_PUBLIC_COMPARISON_ENGINE_VERSION=2.2.
// JOURNEY_SHOTS=<dir> also saves screenshots and the exported images.
const baseUrl = process.env.JOURNEY_TEST_URL || "http://localhost:3100";
const shots = process.env.JOURNEY_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const MINUTE = 60_000;
const SIZES = { story: [1080, 1920], post: [1080, 1350], square: [1080, 1080] };
const json = (body) => ({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
const photo = `data:image/jpeg;base64,${readFileSync(new URL("../public/images/museums/khm-vienna/02-the-tower-of-babel.jpg", import.meta.url)).toString("base64")}`;
const LOUVRE = { id: "louvre", name: "Musée du Louvre", city: "Paris", lat: 48.8606, lng: 2.3376, geofence_radius_m: 300, experience_level: "FULL_EXPERIENCE", country_code: "FR" };
const KHM = { id: "khm", name: "Kunsthistorisches Museum", city: "Vienna", lat: 48.2037, lng: 16.3616, geofence_radius_m: 300, experience_level: "AI", country_code: "AT" };
// Answers of the recognition service; the estimates are made up for the test.
const ai = (artist, title, low, high) => ({ artist, title, low, high });
const BABEL = ai("Pieter Bruegel the Elder", "The Tower of Babel", 40, 60);
const LACE = ai("Johannes Vermeer", "The Lacemaker", 50, 100);
const TEXT = {
  en: { progress: "View visit progress", finish: "Complete visit", capture: /^Capture/, back: "Back", share: "Share your visit", journey: "My Art Journey", shareJourney: "Share your journey", discovery: "Share this discovery", surprise: "Surprise me", save: "Save image", card: "Share card", formats: ["Story", "Post", "Square"], louvre: "MY DAY AT THE LOUVRE", none: "MY ART JOURNEY", coverage: "Estimates available for 2 of 3 works" },
  fr: { progress: "Voir la progression de la visite", finish: "Terminer la visite", capture: /^(Capturer|Capture)/, back: "Retour", share: "Partager ma visite", journey: "Mon parcours artistique", shareJourney: "Partager mon parcours", discovery: "Partager cette découverte", surprise: "Surprenez-moi", save: "Enregistrer l’image", card: "Carte à partager", formats: ["Story", "Post", "Carré"], louvre: "MA JOURNÉE AU LOUVRE", none: "MON PARCOURS ARTISTIQUE", coverage: "Estimation disponible pour 2 œuvres sur 3" },
  "zh-Hans": { progress: "查看参观进度", finish: "结束参观", capture: /^(拍摄|拍照|Capture)/, back: "返回", share: "分享这次参观", journey: "我的艺术之旅", shareJourney: "分享艺术之旅", discovery: "分享这个发现", surprise: "换一个", save: "保存图片", card: "分享卡片", formats: ["快拍", "帖子", "方形"], louvre: "我的卢浮宫之旅", none: "我的艺术之旅", coverage: "3件作品中有2件有估值" },
};

const browser = await chromium.launch();

async function open({ locale = "en", position = null, museums = [LOUVRE, KHM], share = true, storage } = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1, acceptDownloads: true, ...(storage ? { storageState: storage } : {}),
    ...(position ? { permissions: ["geolocation"], geolocation: { latitude: position.lat, longitude: position.lng } } : {}),
  });
  await context.clock.install({ time: new Date("2027-01-02T10:00:00") });
  await context.addInitScript(({ image, canShare }) => {
    localStorage.setItem("elyio-google-consent", "granted");
    localStorage.setItem("elyio-advertising-consent", "denied");
    navigator.sendBeacon = () => false;
    Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { get: () => 768 });
    Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", { get: () => 1024 });
    navigator.mediaDevices.getUserMedia = async () => new MediaStream();
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...rest) { if (!(source instanceof HTMLVideoElement)) draw.call(this, source, ...rest); };
    const encode = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...args) { return this.width === 240 ? encode.apply(this, args) : image; }; // 240: the stored thumbnail
    // What the cards say is recorded from the drawing itself.
    window.drawn = [];
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      const width = this.measureText(text).width;
      const left = this.textAlign === "center" ? x - width / 2 : x;
      window.drawn.push({ text, left, right: left + width, y, size: parseFloat(this.font.match(/([\d.]+)px/)[1]), font: this.font, W: this.canvas.width, H: this.canvas.height });
      return fill.call(this, text, x, y, ...rest);
    };
    window.shared = [];
    navigator.canShare = () => canShare;
    navigator.share = async ({ files, ...rest }) => { window.shared.push({ name: files[0].name, size: files[0].size, rest }); if (window.cancelShare) throw new DOMException("closed", "AbortError"); };
  }, { image: photo, canShare: share });
  const events = [];
  const unknown = [];
  let answer = null;
  await context.route((url) => url.origin !== new URL(baseUrl).origin, (route) => {
    const { hostname, pathname } = new URL(route.request().url());
    if (pathname === "/v1/museums") return route.fulfill(json(museums));
    if (pathname === "/v1/recognize") return route.fulfill(json({ status: "matched", confidence: 0.97, artwork_id: null, recognition_mode: "ai_fallback", vision: {}, recognized_but_not_cataloged: { artist: answer.artist, title: answer.title, date: "1660", object_type: "painting", confidence: 0.97 } }));
    if (pathname === "/v1/indicative-value") return route.fulfill(json(answer.low ? { eligible: true, estimate: { low_eur: answer.low * 1e6, high_eur: answer.high * 1e6, currency: "EUR", valuation_band_id: "V09", confidence: "MEDIUM", short_reason: "Test", assumptions: ["Test"], model: "test", version: "ai-indicative-estimate-v4", generated_at: "2027-01-01T00:00:00Z", grounding_fingerprint: "test" } } : { eligible: false, estimate: null }));
    if (pathname === "/v1/events" && !/^(agent\.|acquisition\.)/.test(hostname)) { const event = route.request().postDataJSON(); if (event) { events.push(event); if (event.event_name === "journey_viewed") unknown.push(event); } return route.fulfill(json({ ok: true })); }
    if (pathname === "/v1/visits") return route.fulfill(json({ id: "visit", museum_id: "m" }));
    return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" }, body: "" });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (/same key|hydrat/i.test(message.text())) errors.push(message.text()); });
  const t = TEXT[locale];
  const visit = { context, page, events, errors, unknown, t, locale,
    async go() { await page.goto(`${baseUrl}/visit?locale=${locale === "zh-Hans" ? "zh-hans" : locale}`); await page.getByRole("button", { name: t.capture }).waitFor(); await page.waitForTimeout(700); },
    async scan(work) {
      answer = work;
      await visit.screen("camera");
      await page.getByRole("button", { name: t.capture }).waitFor();
      await page.waitForTimeout(600); // the camera starts
      await page.getByRole("button", { name: t.capture }).click({ timeout: 8000 });
      await page.getByRole("button", { name: t.discovery }).waitFor({ timeout: 8000 }).catch(async (error) => { console.error(await page.locator("body").innerText(), errors); throw error; });
      await page.waitForTimeout(300);
    },
    stored: () => page.evaluate(() => JSON.parse(localStorage.getItem("elyio-current-visit-v2"))?.state),
    async screen(name) { await page.evaluate((to) => { dispatchEvent(new PopStateEvent("popstate", { state: { ...history.state, elyioScreen: to } })); }, name); },
    count: (name) => events.filter((event) => event.event_name === name).length,
    async shot(name) { if (shots) await page.screenshot({ path: `${shots}/${locale}-${name}.png` }); },
  };
  return visit;
}

/** Opens every format of the visible share dialog; returns the drawn texts. */
async function cards(visit, name) {
  const { page, t } = visit;
  const result = {};
  for (const [index, [format, [width, height]]] of Object.entries(SIZES).entries()) {
    if (index) await page.evaluate(() => { window.drawn = []; });
    await page.getByRole("button", { name: t.formats[index], exact: true }).click();
    const image = page.locator(`img[data-share-format="${format}"]`);
    await image.waitFor({ timeout: 20_000 });
    assert.deepEqual(await image.evaluate(async (node) => { await node.decode(); return [node.naturalWidth, node.naturalHeight]; }), [width, height]);
    const drawn = await page.evaluate(() => window.drawn);
    for (const line of drawn) {
      assert.ok(line.left >= 20 && line.right <= width - 20, `${visit.locale} ${name} ${format}: "${line.text}" leaves the card (${line.left}–${line.right})`);
      assert.ok(line.y <= height - 20, `${name} ${format}: "${line.text}" below the card`);
    }
    // No line may run into the next one.
    const overlaps = drawn.flatMap((a, i) => drawn.slice(i + 1).filter((b) => a.y !== b.y && Math.abs(a.y - b.y) < Math.min(a.size, b.size) * 0.62 && a.left < b.right && b.left < a.right).map((b) => `${a.text} / ${b.text}`));
    assert.deepEqual(overlaps, [], `${visit.locale} ${name} ${format}`);
    result[format] = drawn.map((line) => line.text);
    assertClean(result[format], `${visit.locale} ${name} ${format}`);
    if (result[format].join(" ").includes("€")) assert.match(result[format].join(" "), /not an appraisal|pas une expertise|并非专业鉴定/, `${name} ${format}: no disclaimer`);
    const png = Buffer.from((await image.getAttribute("src")).split(",")[1], "base64");
    for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
      const chunk = png.toString("latin1", at + 4, at + 8);
      assert.ok(!["tEXt", "iTXt", "zTXt", "eXIf", "tIME"].includes(chunk), `metadata ${chunk} in the image`);
    }
    if (shots) {
      const source = await image.getAttribute("src");
      writeFileSync(`${shots}/${visit.locale}-card-${name}-${format}.png`, Buffer.from(source.split(",")[1], "base64"));
    }
  }
  await page.evaluate(() => { window.drawn = []; });
  return result;
}

/** Only what the card is meant to say: no controls, no identifiers, no metadata. */
function assertClean(texts, name) {
  const forbidden = /@|https?:|uncataloged|visit-|\blat\b|\d+\.\d{3,}|Save image|Share card|Surprise|Privacy|Enregistrer|Surprenez|保存图片|换一个|隐私/i;
  for (const text of texts) assert.ok(!forbidden.test(text), `${name}: "${text}" does not belong on a card`);
}

const has = (texts, value) => texts.some((text) => text.includes(value));

try {
  for (const locale of Object.keys(TEXT)) {
    // A museum confirmed by position; the same work twice, one without a value.
    const visit = await open({ locale, position: LOUVRE });
    const { page, t } = visit;
    await visit.go();
    await visit.scan(BABEL);
    await page.clock.fastForward(5 * MINUTE);
    await visit.scan(ai("Pieter Bruegel the Elder", "The Tower of Babel", 0, 0));
    assert.equal((await visit.stored()).seen.length, 1, "a repeat scan is the same work");
    await page.clock.fastForward(90 * MINUTE); // lunch
    await visit.scan(LACE);
    await page.clock.fastForward(5 * MINUTE);
    await visit.scan(ai("Rembrandt", "The Carcass of an Ox", 0, 0));
    await page.getByRole("button", { name: t.discovery }).scrollIntoViewIfNeeded();
    await visit.shot("result");
    await page.getByRole("button", { name: t.discovery }).click();
    const discovery = await cards(visit, "discovery");
    assert.ok(has(discovery.story, "The Carcass of an Ox") || discovery.story.join(" ").includes("Carcass"), discovery.story.join("|"));
    assert.ok(!discovery.story.join(" ").includes("€"), "no estimate is invented for a work without one");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: t.progress }).click();
    await visit.shot("progress");
    await page.getByRole("button", { name: t.finish }).last().click();
    await page.getByRole("heading", { level: 1, name: t.louvre }).waitFor({ timeout: 6000 }).catch(async (error) => { console.error((await page.locator("body").innerText()).slice(0, 600), visit.errors, await visit.stored()); throw error; });
    const value = await page.locator("[data-recap-value]").getAttribute("data-recap-value");
    assert.match(value, /90M.*160M/, "40–60 once plus 50–100");
    assert.ok(await page.getByText(t.coverage).isVisible());
    assert.match(await page.locator("body").innerText(), /1[012] ?(m|分)/, "the 90-minute break is not counted");
    await visit.shot("recap");
    const comparison = page.locator("[data-recap-comparison]");
    assert.equal(await comparison.getAttribute("data-recap-comparison"), "ferrari_supercar");
    const before = visit.count("comparison_set_viewed");
    const shown = ["ferrari_supercar"];
    for (let press = 0; press < 6; press += 1) {
      await page.getByRole("button", { name: t.surprise, exact: true }).click();
      await page.clock.runFor(700);
      shown.push(await comparison.getAttribute("data-recap-comparison"));
      if (press === 0) await visit.shot("recap-surprise");
    }
    assert.equal(new Set(shown).size, shown.length, `repeated comparison: ${shown}`);
    await page.getByRole("button", { name: t.share }).click();
    const recap = await cards(visit, "recap");
    for (const format of Object.keys(SIZES)) {
      assert.ok(has(recap[format], value), `${format} card shows another value: ${recap[format].join("|")}`);
      assert.ok(has(recap[format], "elyio.co") && has(recap[format], t.coverage));
      const count = (await comparison.locator("div.leading-none").innerText()).trim();
      assert.ok(has(recap[format], count), `${format}: ${count} missing`);
    }
    await page.getByRole("dialog").getByRole("button", { name: t.share.split(" ")[0] === "Share" ? "Share" : locale === "fr" ? "Partager" : "分享", exact: true }).click();
    await page.waitForTimeout(200);
    const shared = await page.evaluate(() => window.shared);
    assert.equal(shared.length, 1);
    assert.equal(shared[0].name, "elyio-recap-square.png");
    assert.deepEqual(shared[0].rest, {}, "only the image is handed over");
    await visit.shot("share-sheet");
    await page.evaluate(() => { window.cancelShare = true; });
    await page.clock.runFor(700);
    await page.getByRole("dialog").getByRole("button", { name: locale === "en" ? "Share" : locale === "fr" ? "Partager" : "分享", exact: true }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("dialog").getByRole("button", { name: t.save }).click();
    assert.equal((await download).suggestedFilename(), "elyio-recap-square.png");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: t.journey, exact: true }).click();
    await page.getByRole("heading", { level: 1, name: t.none }).waitFor();
    await visit.shot("journey");
    await page.getByRole("button", { name: t.shareJourney }).click();
    const journey = await cards(visit, "journey");
    assert.ok(has(journey.story, locale === "zh-Hans" ? "卢浮宫" : "Louvre"));
    await page.waitForTimeout(500);
    assert.equal(visit.count("share_completed"), 1, "a closed share menu is not a share");
    assert.equal(visit.count("share_saved"), 1);
    assert.equal(visit.count("share_card_viewed"), 3, "one view per opened card, not per format");
    assert.equal(visit.count("recap_generated"), 1);
    assert.ok(visit.count("comparison_set_viewed") - before === 6, `${visit.count("comparison_set_viewed") - before} comparison views for 6 presses`);
    assert.equal(visit.unknown.length, 0, "journey_viewed is not accepted by the event API");
    assert.equal(visit.count("scan_success"), 4);
    assert.deepEqual(visit.errors, []);
    console.log(`${locale}: recap ${value}, comparisons ${shown.join(", ")}`);

    // The next day in another city: the first visit moves to the journey.
    const storage = await visit.context.storageState();
    await visit.context.close();
    const next = await open({ locale, position: KHM, storage });
    await next.context.clock.setSystemTime(new Date("2027-01-03T12:00:00"));
    await next.go();
    await next.scan(LACE); // seen in Paris already, here as a loan
    await next.scan(ai("Raphael", "Madonna in the Meadow", 100, 200));
    assert.equal((await next.stored()).seen.length, 2, "a new day is a new visit");
    await next.screen("journey");
    await next.page.getByRole("heading", { level: 1, name: t.none }).waitFor();
    const cells = await next.page.locator("dd").allInnerTexts();
    assert.deepEqual(cells, ["2", "4", "2", "2"], "museums, unique works, cities, countries");
    assert.match(await next.page.locator("body").innerText(), /190M.*360M/, "each work is valued once across visits");
    await next.shot("journey-two-museums");
    await next.page.getByRole("button", { name: t.shareJourney }).click();
    await cards(next, "journey-two-museums");
    await next.page.keyboard.press("Escape");
    await next.page.evaluate(() => document.querySelector("h1").parentElement.parentElement.scrollTo(0, 620));
    await next.shot("journey-museums");
    assert.deepEqual(next.errors, []);
    await next.context.close();
  }

  // No museum: no place is claimed anywhere, and phones without file sharing save.
  const visit = await open({ museums: [], share: false });
  await visit.go();
  await visit.scan(BABEL);
  assert.equal((await visit.stored()).museumRecord, null);
  await visit.screen("recap");
  await visit.page.getByRole("heading", { level: 1, name: "MY ART JOURNEY" }).waitFor();
  assert.ok(!/Louvre|Paris/.test(await visit.page.locator("body").innerText()));
  await visit.shot("recap-no-museum");
  await visit.page.getByRole("button", { name: "Share your visit" }).click();
  const texts = await cards(visit, "no-museum");
  assert.ok(!has(texts.story, "Louvre"));
  assert.equal(await visit.page.getByRole("dialog").getByRole("button", { name: "Share", exact: true }).count(), 0);
  await visit.page.keyboard.press("Escape");
  await visit.screen("journey");
  await visit.page.getByText("No museum confirmed yet").waitFor();
  assert.equal(await visit.page.locator("dd").count(), 2, "no zero museums, cities or countries");
  assert.deepEqual(visit.errors, []);
  await visit.context.close();

  // A work without an estimate gets none: not on the recap card, not in the journey.
  const unvalued = await open({ museums: [] });
  await unvalued.go();
  await unvalued.scan(ai("Rembrandt", "The Carcass of an Ox", 0, 0));
  await unvalued.page.getByRole("button", { name: unvalued.t.progress }).click();
  await unvalued.page.getByRole("button", { name: unvalued.t.finish }).last().click();
  await unvalued.page.getByRole("button", { name: unvalued.t.share }).waitFor();
  await unvalued.shot("recap-unvalued");
  assert.equal(await unvalued.page.locator("[data-recap-comparison]").count(), 0);
  await unvalued.page.getByRole("button", { name: unvalued.t.share }).click();
  for (const texts of Object.values(await cards(unvalued, "unvalued"))) assert.ok(!has(texts, "€"), texts.join("|"));
  await unvalued.page.keyboard.press("Escape");
  await unvalued.page.getByRole("button", { name: unvalued.t.journey, exact: true }).click();
  await unvalued.page.getByRole("heading", { level: 1, name: unvalued.t.none }).waitFor();
  assert.ok(!(await unvalued.page.locator("body").innerText()).includes("€"));
  await unvalued.context.close();

  // A museum the visitor names is shown as their statement, then confirmed by position.
  for (const locale of Object.keys(TEXT)) {
    const said = { en: /selected by the visitor/, fr: /indiqués? par le visiteur/, "zh-Hans": /参观者自行选择/ }[locale];
    const chosen = await open({ locale, museums: [LOUVRE] });
    await chosen.go();
    await chosen.scan(BABEL);
    await chosen.page.getByRole("button", { name: /Choose museum|Choisir un musée|选择博物馆/ }).click();
    await chosen.page.getByRole("button", { name: /Louvre/ }).click();
    assert.equal((await chosen.stored()).museumRecord.chosen, true);
    await chosen.screen("recap");
    await chosen.page.getByText(said).waitFor();
    await chosen.shot("recap-chosen");
    await chosen.page.getByRole("button", { name: chosen.t.share }).click();
    for (const texts of Object.values(await cards(chosen, "chosen"))) assert.ok(texts.some((text) => said.test(text)));
    await chosen.page.keyboard.press("Escape");
    await chosen.page.getByRole("button", { name: chosen.t.journey, exact: true }).click();
    await chosen.page.getByText({ en: "selected by you", fr: "indiqué par vous", "zh-Hans": "由你选择" }[locale]).waitFor();
    assert.match(await chosen.page.locator("body").innerText(), /not an appraisal|pas une expertise|并非专业鉴定/);
    await chosen.page.getByRole("button", { name: chosen.t.shareJourney }).click();
    for (const texts of Object.values(await cards(chosen, "chosen-journey"))) assert.ok(texts.some((text) => said.test(text)));
    assert.deepEqual(chosen.errors, []);
    await chosen.context.close();
  }

  // A visit stored by the previous version: repeats merged, no museum claimed.
  const legacy = await open({ museums: [] });
  await legacy.context.addInitScript(() => {
    if (localStorage.getItem("elyio-current-visit-v2")) return;
    const work = (id) => ({ id, title: { en: "The Lacemaker", fr: "La Dentellière", "zh-Hans": "花边女工" }, artist: "Johannes Vermeer", year: "1670", imageUrl: null, imageSourceType: "PLACEHOLDER" });
    localStorage.setItem("elyio-current-visit-v2", JSON.stringify({ version: 1, state: { screen: "camera", locale: "en", mode: "normal", museumId: "louvre", museumName: "Louvre Museum", visitStarted: true, startTime: Date.now() - 9e6, lastActivityAt: Date.now() - 6e4, seen: ["uncataloged:a", "uncataloged:b"], catalogArtworks: { "uncataloged:a": work("uncataloged:a"), "uncataloged:b": work("uncataloged:b") }, added: [], favorites: ["uncataloged:b"], favoriteOrder: ["uncataloged:b"], uncatalogedAdded: ["uncataloged:a"], missionsCompleted: {}, unlockedAchievements: {} } }));
  });
  await legacy.go();
  await legacy.screen("recap");
  await legacy.page.getByRole("heading", { level: 1, name: "MY ART JOURNEY" }).waitFor();
  const stored = await legacy.stored();
  console.log("legacy visit:", stored.seen, [...stored.favorites]);
  assert.equal(stored.seen.length, 1);
  assert.equal(stored.favorites.length, 1);
  assert.deepEqual(legacy.errors, []);
  await legacy.context.close();
  console.log("art-journey-regression: PASS");
} finally {
  await browser.close();
}
