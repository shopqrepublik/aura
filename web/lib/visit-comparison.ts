import { resolveScaleComparisonsForAmount } from "./scaleComparison";
import type { Locale, Mode } from "./types";

// The recap shows one comparison at a time. All numbers come from the existing
// comparison engine; this only collects its answers, each reference once.
export interface VisitComparison {
  id: string;
  category: string;
  count: string;
  label: string;
  engineVersion?: string;
}

const MODES: Mode[] = ["normal", "simple", "kids"];

export function visitComparisons(range: { low: number; high: number } | undefined, locale: Locale, context: { city: string | null; sessionId: string }): VisitComparison[] {
  if (!range) return [];
  const midpoint = (range.low + range.high) / 2;
  const found = new Map<string, VisitComparison>();
  for (let surpriseCounter = 0; surpriseCounter < 8; surpriseCounter += 1) {
    for (const mode of MODES) {
      const rows = resolveScaleComparisonsForAmount(midpoint, "EUR_MILLION", locale, mode, undefined, {
        ...context, artworkId: "visit-total", surpriseCounter, excludeIds: [...found.keys()],
      });
      for (const row of rows) {
        // The engine rounds anything small up to "~1", which would be untrue here.
        if (!row.monetary || found.has(row.referenceId) || /^~[01]$/.test(row.countLabel)) continue;
        const count = row.countLabel.replace(row.label, "").replace(/^~\s*/, "≈ ").trim();
        found.set(row.referenceId, { id: row.referenceId, category: row.category, count, label: row.label, engineVersion: row.engineVersion });
      }
    }
  }
  const all = [...found.values()];
  return [...all.filter((item) => item.id === "ferrari_supercar"), ...all.filter((item) => item.id !== "ferrari_supercar")];
}
