import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

// Makes the example cards on the homepage with the real app: a visit to the
// Musée d'Orsay with works of the ELYIO catalogue and estimates that the
// production service gave for them. Recognition is replayed, never called.
// Usage: node scripts/build-share-examples.mjs <output folder> [--record]
// --record asks the live estimate service for works missing in the JSON file.
const [out, flag] = process.argv.slice(2);
const baseUrl = process.env.SHARE_EXAMPLES_URL || "http://localhost:3100";
const file = new URL("./share-example-estimates.json", import.meta.url);
const estimates = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
mkdirSync(out, { recursive: true });
const json = (body) => ({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
const ORANGERIE = { id: "orangerie", name: "Musée de l'Orangerie", city: "Paris", lat: 48.8638, lng: 2.3227, geofence_radius_m: 150, experience_level: "FULL_EXPERIENCE", country_code: "FR" };
const ORSAY = { id: "orsay", name: "Musée d'Orsay", city: "Paris", lat: 48.86, lng: 2.3266, geofence_radius_m: 150, experience_level: "FULL_EXPERIENCE", country_code: "FR" };
const RIJKS = { id: "rijksmuseum", name: "Rijksmuseum", city: "Amsterdam", lat: 52.36, lng: 4.8852, geofence_radius_m: 300, experience_level: "AI", country_code: "NL" };
const VISITS = [
  { museum: ORANGERIE, day: "2026-12-29T10:00:00", ids: ["orangerie_inv_20100", "orangerie_inv_20106", "orangerie_inv_20103"] },
  { museum: ORSAY, day: "2027-01-02T10:00:00", ids: ["orsay_rf_2739", "orsay_rf_1984", "orsay_rf_2849", "orsay_rf_1984_164", "orsay_rf_1975_19"] },
];
const TEXT = {
  en: { discovery: "Share this discovery", progress: "View visit progress", finish: "Complete visit", share: "Share your visit", journey: "My Art Journey", shareJourney: "Share your journey", formats: ["Story", "Post", "Square"] },
  fr: { discovery: "Partager cette découverte", progress: "Voir la progression de la visite", finish: "Terminer la visite", share: "Partager ma visite", journey: "Mon parcours artistique", shareJourney: "Partager mon parcours", formats: ["Story", "Post", "Carré"] },
  "zh-Hans": { discovery: "分享这个发现", progress: "查看参观进度", finish: "结束参观", share: "分享这次参观", journey: "我的艺术之旅", shareJourney: "分享艺术之旅", formats: ["快拍", "帖子", "方形"] },
};

const browser = await chromium.launch();
for (const locale of Object.keys(TEXT)) {
  const t = TEXT[locale];
  let storage;
  for (const visit of VISITS) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ["geolocation"], geolocation: { latitude: visit.museum.lat, longitude: visit.museum.lng }, storageState: storage });
    await context.clock.install({ time: new Date(visit.day) });
    await context.addInitScript(() => {
      localStorage.setItem("elyio-google-consent", "denied");
      localStorage.setItem("elyio-advertising-consent", "denied");
      Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { get: () => 768 });
      Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", { get: () => 1024 });
      navigator.mediaDevices.getUserMedia = async () => new MediaStream();
      navigator.canShare = () => true;
    });
    let id;
    await context.route((url) => url.origin !== new URL(baseUrl).origin, async (route) => {
      const { pathname, hostname } = new URL(route.request().url());
      if (hostname === "api.elyio.co" && route.request().method() === "GET" && /image/.test(pathname)) return route.continue();
      if (hostname.endsWith("wikimedia.org")) return route.continue();
      if (pathname === "/v1/museums") return route.fulfill(json([ORANGERIE, ORSAY, RIJKS]));
      if (pathname === "/v1/recognize") return route.fulfill(json({ status: "matched", confidence: 0.97, artwork_id: id, recognition_mode: "catalog", vision: {} }));
      if (pathname === "/v1/indicative-value") {
        const { title } = route.request().postDataJSON();
        if (!estimates[title] && flag === "--record") {
          estimates[title] = await (await route.fetch()).json();
          writeFileSync(file, `${JSON.stringify(estimates, null, 2)}\n`);
          console.log("recorded", title, estimates[title].estimate?.low_eur, estimates[title].estimate?.high_eur);
        }
        return route.fulfill(json(estimates[title] || { eligible: false, estimate: null }));
      }
      return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" }, body: "" });
    });
    const page = await context.newPage();
    const shot = async (name) => { await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/${locale}-${name}.png` }); };
    const cards = async (name) => {
      for (const [index, format] of ["story", "post", "square"].entries()) {
        await page.getByRole("button", { name: t.formats[index], exact: true }).click();
        const source = await page.locator(`img[data-share-format="${format}"]`).getAttribute("src", { timeout: 30_000 });
        writeFileSync(`${out}/${locale}-card-${name}-${format}.png`, Buffer.from(source.split(",")[1], "base64"));
      }
      await shot(`sheet-${name}`);
      await page.keyboard.press("Escape");
    };
    await page.goto(`${baseUrl}/visit?locale=${locale === "zh-Hans" ? "zh-hans" : locale}`);
    for (id of visit.ids) {
      await page.evaluate(() => dispatchEvent(new PopStateEvent("popstate", { state: { ...history.state, elyioScreen: "camera" } })));
      await page.getByRole("button", { name: "Capture" }).waitFor();
      await page.waitForTimeout(900);
      await page.getByRole("button", { name: "Capture" }).click();
      await page.getByRole("button", { name: t.discovery }).waitFor();
      await page.clock.fastForward(16 * 60_000);
    }
    await page.locator("button[aria-pressed]").last().click(); // the favorite
    if (visit.museum === ORSAY) {
      await page.getByRole("button", { name: t.discovery }).click();
      await cards("discovery");
    }
    await page.getByRole("button", { name: t.progress }).click();
    await page.getByRole("button", { name: t.finish }).last().click();
    await page.getByRole("button", { name: t.share }).waitFor();
    if (visit.museum === ORSAY) {
      await shot("recap");
      await page.getByRole("button", { name: t.share }).scrollIntoViewIfNeeded();
      await shot("recap-bottom");
      await page.getByRole("button", { name: t.share }).click();
      await cards("recap");
      await page.getByRole("button", { name: t.journey, exact: true }).click();
      await shot("journey");
      await page.locator("details summary").first().click();
      await page.locator("details").first().scrollIntoViewIfNeeded();
      await shot("journey-museum");
      await page.getByRole("button", { name: t.shareJourney }).click();
      await cards("journey");
    }
    storage = await context.storageState();
    await context.close();
  }
  console.log(`${locale}: done`);
}
await browser.close();
