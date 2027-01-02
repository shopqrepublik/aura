// The museum in the real app: detected, asked for, chosen or unknown, and what
// that means for recognition, the recap and My Art Journey. Services are mocked;
// the directory is a copy of the public one with its original coordinates.
//   MUSEUM_TEST_URL, MUSEUM_SHOTS=<dir>
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const baseUrl = process.env.MUSEUM_TEST_URL || "http://localhost:3100";
const shots = process.env.MUSEUM_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const directory = read("./fixtures/museum-directory.json").sort((a, b) => (a.experience_level === "CURATED" ? 0 : 1) - (b.experience_level === "CURATED" ? 0 : 1));
const { places } = read("../lib/data/museum-places.json");
const photo = `data:image/jpeg;base64,${readFileSync(new URL("../public/images/museums/musee-d-orsay/04-bal-du-moulin-de-la-galette.jpg", import.meta.url)).toString("base64")}`;
const json = (body) => ({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
const STREET = { lat: 48.86035, lng: 2.32515 };
const TEXT = {
  en: { which: "Which museum are you in?", none: /^Museum not detected/, other: "Another museum", share: "Share your visit", journey: "My Art Journey", said: "Museum selected by the visitor.", said2: /selected by you/, orsay: "MY DAY AT THE MUSÉE D'ORSAY", progress: "View visit progress", finish: "Complete visit", select: "SELECT YOUR MUSEUM", start: "Start visit", near: "Near you" },
  fr: { which: "Dans quel musée êtes-vous ?", none: /^Musée non détecté/, other: "Un autre musée", share: "Partager ma visite", journey: "Mon parcours artistique", said: "Musée indiqué par le visiteur.", said2: /indiqué par vous/, progress: "Voir la progression de la visite", finish: "Terminer la visite" },
  "zh-Hans": { which: "您在哪座博物馆？", none: /^未检测到博物馆/, other: "其他博物馆", share: "分享这次参观", journey: "我的艺术之旅", said: "博物馆由参观者自行选择。", said2: /由你选择/, progress: "查看参观进度", finish: "结束参观" },
};

const browser = await chromium.launch();
async function open({ locale = "en", at = null, accuracy = 15, fixes, storage } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1, ...(storage ? { storageState: storage } : {}) });
  await context.addInitScript(({ image, list }) => {
    localStorage.setItem("elyio-google-consent", "denied");
    localStorage.setItem("elyio-advertising-consent", "denied");
    Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { get: () => 768 });
    Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", { get: () => 1024 });
    navigator.mediaDevices.getUserMedia = async () => new MediaStream();
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...rest) { if (!(source instanceof HTMLVideoElement)) draw.call(this, source, ...rest); };
    const encode = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...args) { return this.width === 240 ? encode.apply(this, args) : image; };
    window.asked = 0;
    const answer = (done, fail) => {
      const fix = list[Math.min(window.asked++, list.length - 1)];
      setTimeout(() => (fix ? done({ coords: { latitude: fix.lat, longitude: fix.lng, accuracy: fix.accuracy } }) : fail({ code: 1, message: "denied" })), 30);
    };
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: answer } });
  }, { image: photo, list: fixes || [at && { ...at, accuracy }] });
  const scans = [];
  await context.route((url) => url.origin !== new URL(baseUrl).origin, (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/v1/museums") return route.fulfill(json(directory));
    if (pathname === "/v1/recognize") {
      scans.push(route.request().postDataJSON().museum_id ?? null);
      return route.fulfill(json({ status: "matched", confidence: 0.97, artwork_id: null, recognition_mode: "ai_fallback", vision: {}, recognized_but_not_cataloged: { artist: "Edgar Degas", title: "L'Absinthe", date: "1876", object_type: "painting", confidence: 0.97 } }));
    }
    if (pathname === "/v1/indicative-value") return route.fulfill(json({ eligible: false, estimate: null }));
    if (pathname === "/v1/visits") return route.fulfill(json({ id: "visit", museum_id: "m" }));
    return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" }, body: "" });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const t = TEXT[locale];
  const visit = {
    context, page, scans, errors, t,
    picker: page.locator("[data-museum-picker]"),
    async go() { await page.goto(`${baseUrl}/visit?locale=${locale === "zh-Hans" ? "zh-hans" : locale}`); await page.getByRole("button", { name: "Capture" }).waitFor(); await page.waitForTimeout(500); },
    record: () => page.evaluate(() => JSON.parse(localStorage.getItem("elyio-current-visit-v2")).state.museumRecord),
    async scan() { const before = scans.length; await page.getByRole("button", { name: "Capture" }).click(); await page.getByRole("heading", { name: "L'Absinthe" }).waitFor(); assert.equal(scans.length, before + 1); await page.waitForTimeout(300); return scans.at(-1); },
    async recap() { await page.getByRole("button", { name: t.progress }).click(); await page.getByRole("button", { name: t.finish }).last().click(); await page.getByRole("button", { name: t.share }).waitFor(); return page.getByRole("heading", { level: 1 }).innerText(); },
    shot: (name) => shots && page.screenshot({ path: `${shots}/${locale}-${name}.png` }),
    async close() { assert.deepEqual(errors, []); await context.close(); },
  };
  return visit;
}

try {
  // Every French guide, from a point inside it: named, sent with the scan.
  for (const { id, name } of directory.filter((m) => m.experience_level === "CURATED")) {
    const visit = await open({ at: places[id] });
    await visit.go();
    assert.deepEqual([(await visit.record())?.id, (await visit.record())?.chosen], [id, undefined], `${name} detected`);
    assert.equal(await visit.picker.count(), 0);
    assert.equal(await visit.scan(), id, `${name}: its catalogue is used`);
    await visit.close();
  }

  // Between Orsay and its neighbour: asked, in every language, without blocking.
  for (const locale of Object.keys(TEXT)) {
    const visit = await open({ locale, at: STREET });
    await visit.go();
    assert.equal(await visit.record(), null, "nothing assumed");
    await visit.page.getByText(visit.t.which).waitFor();
    const options = await visit.picker.getByRole("button").allInnerTexts();
    assert.equal(options.length, 3, options.join());
    assert.ok(options.includes(visit.t.other));
    await visit.shot("ask");
    const box = await visit.picker.boundingBox();
    assert.ok(box.y >= 100 && box.y + box.height < 246, "between the top bar and the frame");
    await visit.picker.getByRole("button", { name: /Orsay|奥赛/ }).click();
    assert.deepEqual([(await visit.record()).id, (await visit.record()).chosen], ["orsay", true]);
    assert.equal(await visit.picker.count(), 0, "asked once");
    assert.equal(await visit.scan(), "orsay");
    const title = await visit.recap();
    if (locale === "en") assert.equal(title.replace(/\s+/g, " "), visit.t.orsay);
    await visit.page.getByText(visit.t.said).waitFor();
    await visit.shot("recap");
    await visit.page.getByRole("button", { name: visit.t.journey, exact: true }).click();
    await visit.page.getByText(visit.t.said2).waitFor();
    // A later position in the street keeps the choice; one inside confirms it.
    await visit.page.reload();
    await visit.page.waitForTimeout(700);
    assert.equal((await visit.record()).chosen, true);
    await visit.close();
  }

  // No answer: the scan still works, without a museum.
  const silent = await open({ at: STREET });
  await silent.go();
  assert.equal(await silent.scan(), null);
  assert.equal(await silent.recap(), "MY ART JOURNEY");
  await silent.close();

  // A rough position asks; a better one that follows answers by itself.
  const rough = await open({ at: places.louvre, accuracy: 900 });
  await rough.go();
  assert.equal(await rough.record(), null);
  assert.ok((await rough.picker.getByRole("button").count()) <= 4);
  await rough.shot("rough");
  await rough.close();
  const better = await open({ fixes: [{ ...places.louvre, accuracy: 900 }, { ...places.louvre, accuracy: 12 }] });
  await better.go();
  assert.equal((await better.record()).id, "louvre");
  assert.equal(await better.picker.count(), 0);
  await better.close();
  const late = await open({ fixes: [{ ...places.louvre, accuracy: 900 }, null] });
  await late.go();
  assert.equal(await late.picker.getAttribute("data-museum-picker"), "nearby", "a failed second position keeps the choice");
  await late.close();

  // No geolocation: the whole list, as before.
  const denied = await open();
  await denied.go();
  await denied.page.getByRole("button", { name: denied.t.none }).click();
  await denied.shot("denied");
  await denied.picker.getByRole("button", { name: "Musée de l'Orangerie" }).click();
  assert.equal(await denied.scan(), "orangerie");
  await denied.close();

  // The visitor's own choice is kept while the position allows it, not elsewhere.
  const own = await open({ at: { lat: 48.8627, lng: 2.334 }, accuracy: 25 });
  await own.go();
  await own.picker.getByRole("button", { name: /arts décoratifs/i }).click();
  await own.scan();
  const storage = await own.context.storageState();
  await own.close();
  const same = await open({ storage, at: { lat: 48.8623, lng: 2.335 }, accuracy: 60 });
  await same.go();
  assert.equal((await same.record()).id, "museofile_m5021");
  await same.close();
  const moved = await open({ storage, at: places.orsay });
  await moved.go();
  assert.deepEqual([(await moved.record()).id, (await moved.record()).chosen], ["orsay", undefined]);
  await moved.close();
  const between = await open({ storage, at: STREET });
  await between.go();
  await between.page.getByText(between.t.which).waitFor();
  await between.close();

  // Home no longer takes the first museum of the list for an unknown one.
  const home = await open({ at: STREET });
  await home.go();
  await home.page.getByRole("button", { name: "Close" }).click();
  await home.page.getByText(home.t.select, { exact: true }).waitFor();
  await home.page.waitForTimeout(400);
  await home.shot("home");
  await home.page.getByRole("button", { name: /Continue/ }).click();
  assert.equal(await home.scan(), null, "no museum is invented");
  await home.page.evaluate(() => dispatchEvent(new PopStateEvent("popstate", { state: { ...history.state, elyioScreen: "home" } })));
  await home.page.getByText(home.t.select, { exact: true }).click();
  await home.page.locator("[data-nearby-museums]").waitFor();
  await home.shot("home-sheet");
  await home.page.locator("[data-nearby-museums]").getByRole("button", { name: /Orsay/ }).click();
  await home.page.getByRole("button", { name: /Continue/ }).click();
  assert.deepEqual([(await home.record()).id, (await home.record()).chosen], ["orsay", true]);
  assert.equal(await home.scan(), "orsay");
  await home.close();
  console.log("museum-choice-regression: PASS");
} finally {
  await browser.close();
}
