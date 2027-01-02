// When does Comparison Engine V2.2 stop being used? Reads the real engine and
// catalogue and changes nothing. Exit code 1 when fewer than WARN_DAYS remain
// (30, or the first argument). See docs/operations/COMPARISON_PRICE_REFRESH.md.
import fs from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";

const warnDays = Number(process.argv[2] || 30);
const DAY = 86_400_000;
const lib = new URL("../lib/", import.meta.url);
const require = createRequire(new URL("comparisonEngineV22.ts", lib));
const source = ts.transpileModule(fs.readFileSync(new URL("comparisonEngineV22.ts", lib), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
const context = { exports: {}, require, process, URL, Intl, Date, Set, Map };
vm.runInNewContext(source, context);
const { catalogReadiness } = context.exports;
const catalog = require("./data/comparison-v2.2-core.json");

const now = new Date();
const { ready, eligible } = catalogReadiness(catalog, now);
if (!ready) {
  console.error("Comparison Engine V2.2 is NOT in use: its catalogue does not pass the launch gate, so visitors get V2.0.");
  process.exit(1);
}
// One expired reference can be enough: the gate needs every city and category.
const expiries = [...new Set(eligible.map((item) => Date.parse(item.valid_until)))].sort((a, b) => a - b);
const end = expiries.find((expiry) => !catalogReadiness(catalog, new Date(expiry + 1)).ready);
const days = Math.floor((end - now.getTime()) / DAY);
console.log(`V2.2 is in use with ${eligible.length} verified prices. It stops at ${new Date(end).toISOString()} (${days} days left).`);
for (const item of eligible) console.log(`  ${item.valid_until}  ${item.id.padEnd(24)} EUR ${String(item.calculation_price_eur).padEnd(9)} ${item.source_url}`);
if (days < warnDays) {
  console.error(`Fewer than ${warnDays} days left: re-verify the prices above.`);
  process.exit(1);
}
