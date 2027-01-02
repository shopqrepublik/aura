// Builds lib/data/image-rights.json: the licence of every catalogue image on
// Wikimedia Commons. Only images listed there as public domain, CC0 or CC BY
// may be drawn on a card that visitors share.
// Usage: node scripts/build-image-rights.mjs <file with one image URL per line>
import fs from "node:fs";

const local = JSON.parse(fs.readFileSync(new URL("../lib/data/artworks.json", import.meta.url), "utf8")).map((artwork) => artwork.imageUrl);
const listed = process.argv[2] ? fs.readFileSync(process.argv[2], "utf8").split(/\s+/) : [];
const fileName = (url) => {
  const last = url.includes("/thumb/") ? url.split("/").at(-2) : url.split("/").at(-1);
  return decodeURIComponent(last).replace(/_/g, " ");
};
const urls = [...local, ...listed, "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f9/Mona_Lisa%2C_by_Leonardo_da_Vinci%2C_from_C2RMF_natural_color.jpg/960px-x.jpg"];
const names = [...new Set(urls.filter((url) => /wikimedia\.org\//.test(url)).map(fileName))].sort();
const unrepeat = (value) => value.replace(/^(.+?)\1$/, "$1"); // hidden duplicates in Commons markup
const text = (html = "") => unrepeat(html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim());

const images = {};
const counts = {};
for (let i = 0; i < names.length; i += 40) {
  const batch = names.slice(i, i + 40);
  const body = new URLSearchParams({ action: "query", format: "json", formatversion: "2", redirects: "1", prop: "imageinfo", iiprop: "extmetadata", iiextmetadatafilter: "LicenseShortName|Artist", titles: batch.map((name) => `File:${name}`).join("|") });
  const response = await fetch("https://commons.wikimedia.org/w/api.php", { method: "POST", body, headers: { "User-Agent": "image-rights-check/1.0" } });
  const { query } = await response.json();
  const moved = new Map([...(query.normalized || []), ...(query.redirects || [])].map(({ from, to }) => [from, to]));
  const pages = new Map(query.pages.map((page) => [page.title, page]));
  for (const name of batch) {
    let title = `File:${name}`;
    while (moved.has(title)) title = moved.get(title);
    const meta = pages.get(title)?.imageinfo?.[0]?.extmetadata;
    const licence = meta?.LicenseShortName?.value || "unknown";
    counts[licence] = (counts[licence] || 0) + 1;
    if (/^(public domain|cc0|pdm)/i.test(licence)) images[name] = 1;
    else if (/^CC BY \d/.test(licence) && text(meta.Artist?.value)) images[name] = `${text(meta.Artist.value).slice(0, 60)} / ${licence}`;
  }
}
const out = { source: "Wikimedia Commons file pages", checkedAt: new Date().toISOString().slice(0, 10), note: "1 = public domain or CC0; text = credit required by CC BY. Files not listed may not be used on shared cards.", images };
fs.writeFileSync(new URL("../lib/data/image-rights.json", import.meta.url), `${JSON.stringify(out, null, 0).replace(/,"/g, ',\n"')}\n`);
console.log(names.length, "files,", Object.keys(images).length, "allowed", counts);
