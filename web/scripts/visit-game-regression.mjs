import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) {
    console.error(`visit-game regression failed: ${message}`);
    process.exit(1);
  }
}

const visitGameSource = readFileSync(new URL("../lib/visit-game.ts", import.meta.url), "utf8");
const appStateSource = readFileSync(new URL("../lib/app-state.ts", import.meta.url), "utf8");

assert(visitGameSource.includes("billion_euro_visitor"), "Billion Euro Visitor achievement missing");
assert(visitGameSource.includes("summary.hasIndicativeValue && summary.indicativeValueLow >= 1000"), "Billion Euro Visitor must use the conservative low bound, not artist benchmarks or corrupted high ranges");
assert(visitGameSource.includes('kind: "indicative_total"'), "Indicative total value moment missing");
assert(visitGameSource.includes('kind: "market_context"'), "Biggest market moment fallback missing");
assert(visitGameSource.includes("valueRevealNumericContext"), "Market moment should use trusted value reveal numeric context");
assert(!visitGameSource.includes("estimatedValueHigh += numeric"), "Market context must not be summed as estimate");
assert(appStateSource.includes("recordCatalogDiscovery") && appStateSource.includes("recordUncatalogedDiscovery"), "Successful recognitions must auto-record visit discoveries");
assert(appStateSource.includes('source: "auto_sighting"'), "Auto-sightings must be distinguishable from manual/favorite actions");
assert(appStateSource.includes("appendUnique"), "Visit discoveries must dedupe repeated scans");
assert(!appStateSource.includes("nextAdded.delete(id);"), "Add-to-visit must not remove successful discoveries from the canonical visit summary");
assert(appStateSource.includes('imageSourceType: "VISITOR_CAPTURE"'), "Visitor-captured scans must be explicitly marked as VISITOR_CAPTURE");
assert(appStateSource.includes('return "PLACEHOLDER"'), "Placeholder images must be explicitly classified as PLACEHOLDER");
assert(appStateSource.includes("withCapturedScanFallbackImage"), "Catalog placeholder images must be replaceable by the captured scan");
assert(appStateSource.includes("elyio-current-visit-v2"), "Anonymous visit local persistence/version invalidation missing");
assert(appStateSource.includes("favoriteOrder"), "Favorite order persistence missing");
assert(appStateSource.includes('track("achievement_unlocked"'), "Achievement analytics missing");
assert(appStateSource.includes('track("mission_completed"'), "Mission completion analytics missing");

const cardSource = readFileSync(new URL("../lib/share-card.ts", import.meta.url), "utf8");
const cardData = readFileSync(new URL("../lib/share-data.ts", import.meta.url), "utf8");
const rights = readFileSync(new URL("../lib/image-rights.ts", import.meta.url), "utf8");
for (const size of ["width: 1080, height: 1920", "width: 1080, height: 1350", "width: 1080, height: 1080"]) assert(cardSource.includes(size), `Share card format missing: ${size}`);
assert(cardSource.includes("disclaimer"), "A card with an estimate must say that it is not an appraisal");
assert(cardData.includes("visitGame") || cardData.includes("valueMoment.valueText"), "The card must take its value from the summary shown on screen");
assert(rights.includes(`"VISITOR_CAPTURE"`), "Only allowed catalogue pictures and the visitor's own photos may be drawn, never placeholders");
assert(!visitGameSource.includes("startTime"), "Visit time must be active time, not time since the start");

console.log("visit-game regression passed");
