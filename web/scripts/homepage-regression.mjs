import assert from "node:assert/strict";
import { chromium } from "playwright";

// The three public homepages: content, SEO, links, layout and demonstrations.
// Everything outside the tested site is blocked, and its API is never called.
const baseUrl = process.env.HOMEPAGE_TEST_URL || "http://localhost:3100";
const SITE = "https://www.elyio.co";
const LOCALES = [["en", "en", /^English$/], ["fr", "fr", /^Français$/], ["zh-hans", "zh-Hans", /^简体中文$/]];
const WIDTHS = [320, 360, 390, 430, 820, 1280, 1440];

const browser = await chromium.launch({ headless: true });
const requests = [];
async function open(path, { width = 1440, height = 900, consent = "denied" } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, permissions: ["clipboard-read", "clipboard-write"] });
  await context.route((url) => url.origin !== new URL(baseUrl).origin, (route) => { requests.push(route.request().url()); return route.abort(); });
  if (consent) await context.addInitScript((value) => { localStorage.setItem("elyio-google-consent", value); localStorage.setItem("elyio-advertising-consent", value); }, consent);
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
  await page.goto(`${baseUrl}${path}`, { waitUntil: "load" });
  return page;
}

try {
  const museumLinks = {};
  for (const [locale, language] of LOCALES) {
    // Server HTML, as a crawler without JavaScript reads it.
    const response = await fetch(`${baseUrl}/${locale}`);
    assert.equal(response.status, 200);
    const html = await response.text();
    const context = await browser.newContext({ javaScriptEnabled: false });
    const raw = await context.newPage();
    await raw.route("**/*", (route) => route.abort());
    await raw.setContent(html);
    const seo = await raw.evaluate(() => ({
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content,
      canonical: [...document.querySelectorAll('link[rel="canonical"]')].map((link) => link.getAttribute("href")),
      alternates: Object.fromEntries([...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((link) => [link.hreflang, link.getAttribute("href")])),
      robots: [...document.querySelectorAll('meta[name="robots"]')].map((meta) => meta.content).join(),
      og: Object.fromEntries([...document.querySelectorAll('meta[property^="og:"]')].map((meta) => [meta.getAttribute("property"), meta.content])),
      h1: [...document.querySelectorAll("h1")].map((h1) => h1.textContent.trim()),
      levels: [...document.querySelectorAll("main :is(h1,h2,h3,h4)")].map((heading) => Number(heading.tagName[1])),
      faq: [...document.querySelectorAll(".hp-faq details")].map((item) => [item.querySelector("summary").textContent, item.querySelector("p").firstChild.textContent]),
      museums: [...document.querySelectorAll(".hp-directory a")].map((link) => link.getAttribute("href")),
      cities: [...document.querySelectorAll(".hp-city h3")].map((city) => city.textContent),
      counts: [...document.querySelectorAll(".hp-presence li strong")].map((count) => Number(count.textContent)),
      comparisons: [...document.querySelectorAll(".hp-compare li")].map((row) => [row.children[0].textContent, row.children[1].textContent]),
      internal: [...document.querySelectorAll('a[href^="/"]')].map((link) => link.getAttribute("href")),
      images: [...document.querySelectorAll("img")].map((image) => [image.alt, image.loading]),
      jsonLd: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent),
      text: document.querySelector(".hp").textContent,
    }));
    await context.close();

    const own = `${SITE}/${locale}`;
    assert.deepEqual(seo.canonical, [own]);
    assert.deepEqual(seo.alternates, { en: `${SITE}/en`, fr: `${SITE}/fr`, "zh-Hans": `${SITE}/zh-hans`, "x-default": `${SITE}/en` });
    assert.ok(!/noindex/.test(seo.robots) && !/noindex/.test(response.headers.get("x-robots-tag") || ""), "homepage must be indexable");
    assert.ok(seo.title.includes("ELYIO") && seo.description.length > 40);
    assert.equal(seo.og["og:title"], seo.title);
    assert.equal(seo.og["og:url"], own);
    assert.equal((await fetch(seo.og["og:image"].replace(SITE, baseUrl))).status, 200, "social image");
    assert.equal(seo.h1.length, 1);
    seo.levels.reduce((previous, level) => { assert.ok(level <= previous + 1, `heading level jumps from ${previous} to ${level}`); return level; }, 0);
    assert.equal(seo.faq.length, 8);
    const faq = seo.jsonLd["@graph"].find((node) => node["@type"] === "FAQPage").mainEntity;
    assert.deepEqual(faq.map((item) => [item.name, item.acceptedAnswer.text]), seo.faq.map(([q, a]) => [q, a.trim()]), "structured data must repeat the visible FAQ");
    assert.equal(seo.museums.length, 26);
    assert.equal(new Set(seo.museums).size, 26, "no duplicate museum");
    assert.equal(new Set(seo.cities).size, seo.cities.length, "every city once");
    assert.deepEqual(seo.counts, [26, 15, 8]);
    assert.ok(seo.images.every(([alt]) => alt), "image without alt text");
    assert.notEqual(seo.images[0][1], "lazy", "hero image must not be lazy");
    assert.ok(!/0[.,]8 ?s/.test(seo.text), "unsupported speed claim");
    if (locale !== "en") assert.ok(!/\b(the|your|with|museum guide|painting)\b/i.test(seo.text.replace(/The National Gallery|Victoria and Albert Museum/g, "")), `English text on /${locale}`);
    assert.equal(seo.comparisons.length, 3);
    for (const [count, label] of seo.comparisons) assert.ok(/\d/.test(count) && !count.includes(label), `comparison "${count}" / "${label}"`);
    museumLinks[locale] = seo.museums;
    for (const href of new Set(seo.internal.filter((link) => !link.startsWith("/visit")))) {
      const target = await fetch(`${baseUrl}${href}`, { redirect: "manual" });
      assert.equal(target.status, 200, `${href} from /${locale}`);
    }

    // Layout at every required width.
    for (const width of WIDTHS) {
      const page = await open(`/${locale}`, { width, height: width < 800 ? 740 : 900 });
      const layout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - innerWidth,
        clipped: [...document.querySelectorAll(".hp :is(h1 span,h2,h3,p,a,button,strong,li,dd)")].filter((node) => { const box = node.getBoundingClientRect(); return box.width && getComputedStyle(node).visibility !== "hidden" && (box.right > innerWidth + 1 || box.left < -1); }).map((node) => node.textContent.slice(0, 40)),
        small: [...document.querySelectorAll(".hp *")].filter((node) => [...node.childNodes].some((child) => child.nodeType === 3 && child.data.trim()) && parseFloat(getComputedStyle(node).fontSize) < 13).map((node) => node.textContent.slice(0, 40)),
        header: [...document.querySelectorAll(".hp-nav > *")].map((node) => node.getBoundingClientRect()).filter((box) => box.width).map((box) => [box.left, box.right]),
        cta: document.querySelector('[data-ga-begin-visit="landing_hero"]').getBoundingClientRect().bottom,
        language: document.documentElement.lang,
      }));
      assert.ok(layout.overflow <= 0, `/${locale} ${width}: horizontal scroll ${layout.overflow}px`);
      assert.deepEqual(layout.clipped, [], `/${locale} ${width}: clipped`);
      assert.deepEqual(layout.small, [], `/${locale} ${width}: text below 13px`);
      layout.header.sort((a, b) => a[0] - b[0]).forEach((box, index, all) => index && assert.ok(box[0] >= all[index - 1][1] - 0.5, `/${locale} ${width}: header overlaps`));
      assert.ok(layout.cta < 740, `/${locale} ${width}: hero button is below the first screen (${layout.cta})`);
      assert.equal(layout.language, language);
      assert.deepEqual(page.errors, []);
      await page.context().close();
    }
  }
  const slugs = (locale) => museumLinks[locale].map((href) => href.replace(`/${locale}/`, "/"));
  assert.deepEqual(slugs("fr"), slugs("en"));
  assert.deepEqual(slugs("zh-hans"), slugs("en"));

  // Demonstrations: they work, and count as nothing.
  const page = await open("/en", { consent: "granted" });
  await page.evaluate(() => { window.dataLayer = window.dataLayer || []; window.__before = window.dataLayer.length; });
  await page.waitForTimeout(1500);
  requests.length = 0;
  const before = await page.evaluate(() => window.dataLayer.length);
  await page.getByRole("tab", { name: "Kids" }).click();
  assert.ok(await page.getByText("Somebody here is cheating!").isVisible());
  assert.ok(!(await page.getByText("A card game becomes a study").isVisible()));
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.getByRole("tab", { name: "Normal" }).getAttribute("aria-selected"), "true");
  const rows = () => page.locator(".hp-compare").innerText();
  const first = await rows();
  const seen = new Set([first]);
  const surprise = page.getByRole("button", { name: "Surprise me" });
  // Engine V2.0 has a single set for this amount, and then there is no button.
  if (process.env.NEXT_PUBLIC_COMPARISON_ENGINE_VERSION === "2.2" || (await surprise.count())) {
    for (let press = 0; press < 12; press += 1) { await surprise.click(); seen.add(await rows()); }
    assert.ok(seen.size >= 4, `only ${seen.size} comparison sets`);
  }
  await page.getByRole("button", { name: "Reveal a clue" }).click();
  assert.ok(await page.getByText("two more figures in the doorway").isVisible());
  await page.getByRole("button", { name: "Copy this example" }).click();
  await page.getByText("Example copied").waitFor();
  await page.getByPlaceholder("Search by museum or city").fill("vienna");
  assert.equal(await page.locator(".hp-directory li").count(), 1);
  await page.locator(".hp-faq summary").first().click();
  await page.waitForTimeout(500);
  const sent = await page.evaluate((from) => window.dataLayer.slice(from).map((entry) => JSON.stringify([...(entry.length ? entry : [entry])])), before);
  assert.ok(!sent.some((entry) => /recognized|comparison|share|begin_visit|camera/.test(entry)), `demo sent ${sent}`);
  assert.deepEqual(requests.filter((url) => /recognize|openai|indicative-value/.test(url)), [], "demo reached a paid or advertising endpoint");
  await page.context().close();

  // Scanner links keep the campaign, and the language.
  for (const [locale] of LOCALES) {
    const tagged = await open(`/${locale}?utm_source=chatgpt&utm_medium=paid&utm_campaign=test&oppref=abc`);
    await tagged.waitForFunction(() => document.querySelector('a[href*="oppref="]')); // added on hydration
    const visits = await tagged.locator('a[href^="/visit"]').evaluateAll((links) => links.map((link) => [link.dataset.gaBeginVisit, link.href]));
    assert.ok(visits.length >= 4);
    for (const [surface, href] of visits) {
      const query = new URL(href).searchParams;
      assert.ok(surface, "scanner link without begin_visit");
      assert.deepEqual([query.get("locale"), query.get("landing"), query.get("from"), query.get("utm_campaign"), query.get("oppref")], [locale, "home", "chatgpt_paid", "test", "abc"]);
    }
    await tagged.context().close();
  }

  // Phone: menu, folded directory, consent panel beside a reachable button.
  for (const [width, height] of [[320, 568], [390, 844]]) {
    const phone = await open("/fr", { width, height, consent: null });
    const panel = phone.locator(".ga-consent");
    await panel.waitFor();
    for (const surface of ["landing_header"].concat(height > 600 ? ["landing_hero"] : [])) await phone.locator(`[data-ga-begin-visit="${surface}"]`).click({ trial: true });
    await phone.getByRole("button", { name: "Tout refuser" }).click();
    await phone.locator(".hp-menu summary").click();
    await phone.locator(".hp-menu a", { hasText: "Musées" }).first().click();
    assert.equal(await phone.locator(".hp-menu").evaluate((menu) => menu.open), false);
    assert.equal(await phone.locator(".hp-directory-list").isVisible(), false);
    await phone.getByRole("button", { name: "Voir les 26 musées" }).click();
    assert.ok(await phone.getByRole("link", { name: "Petit Palais" }).isVisible());
    await phone.evaluate(() => scrollTo(0, 4000));
    await phone.locator('[data-ga-begin-visit="landing_header"]').click({ trial: true }); // the sticky scanner button
    await phone.locator(".hp-languages a", { hasText: "EN" }).click();
    await phone.waitForURL("**/en");
    await phone.context().close();
  }
  console.log("homepage-regression: PASS");
} finally {
  await browser.close();
}
