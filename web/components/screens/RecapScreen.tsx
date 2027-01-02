"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Dices, Download, Share2 } from "lucide-react";
import ShareSheet, { saveShareCard } from "@/components/ui/ShareSheet";
import { track } from "@/lib/analytics";
import type { AppState } from "@/lib/app-state";
import { artworkArtistDisplayName } from "@/lib/artist-display";
import { resolveTitle } from "@/lib/artworks";
import { comparisonArt } from "@/lib/comparison-art";
import { COMPARISON_ENGINE_V22_VERSION } from "@/lib/comparisonEngineV22";
import { cardImage } from "@/lib/image-rights";
import { SHARE_COPY } from "@/lib/share-copy";
import { countCell, featuredArtwork, recapCard } from "@/lib/share-data";
import { ITALIC_FAMILY, SERIF_FAMILY } from "@/lib/share-fonts";
import type { Artwork } from "@/lib/types";
import { visitComparisons, type VisitComparison } from "@/lib/visit-comparison";
import { visitGame } from "@/lib/visit-game";
import { visitHeadline } from "@/lib/visit-names";
import { proxyImageUrl } from "@/lib/visitPalette";

const editorial = { fontFamily: SERIF_FAMILY } as const;
const tile = "rounded-[14px] border border-[#E3B964]/25 bg-[#F6E9D4]/[0.045]";

export default function RecapScreen({ state, seenArtworks, onBack, onNewVisit, onOpenJourney }: {
  state: AppState;
  seenArtworks: Artwork[];
  onBack: () => void;
  onNewVisit: () => void;
  onOpenJourney: () => void;
}) {
  const { locale } = state;
  const copy = SHARE_COPY[locale];
  const game = visitGame(state, seenArtworks);
  const { valueMoment, topAchievement, favoriteArtwork } = game.recap;
  const featured = featuredArtwork(game, seenArtworks);
  const museum = state.museumRecord;
  const context = { works_count: game.metrics.artworksCount, museum_id: museum?.id };

  // Collected once per opened recap; nothing that feeds it changes meanwhile.
  const [comparisons] = useState(() => visitComparisons(valueMoment.range, locale, { city: museum?.city || null, sessionId: String(state.startTime || "visit") }));
  const [step, setStep] = useState(0);
  const comparison = comparisons.length ? comparisons[step % comparisons.length] : undefined;
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState<"" | "busy" | "saved" | "failed">("");
  const card = recapCard(game, featured, museum, comparison, locale);

  useEffect(() => {
    track("recap_generated", { ...context, artists_count: game.metrics.artistsCount });
    if (comparison) trackComparison("comparison_set_viewed", comparison, museum?.id);
    // Once per opened recap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function surprise() {
    const next = comparisons[(step + 1) % comparisons.length];
    trackComparison("comparison_surprise_clicked", next, museum?.id);
    trackComparison("comparison_set_viewed", next, museum?.id);
    setStep(step + 1);
  }

  async function save() {
    setSaving("busy");
    setSaving((await saveShareCard(card, context)) ? "saved" : "failed");
  }

  const image = featured && cardImage(featured)?.url || featured?.imageUrl;
  return (
    <div className="w-full h-full overflow-y-auto scrollbar-none bg-[#11100E] text-[#F6E9D4]">
      <div className="min-h-full px-5 pt-[max(14px,env(safe-area-inset-top))] pb-[calc(76px+env(safe-area-inset-bottom))]">
        <header className="flex items-center gap-3">
          <button type="button" onClick={onBack} aria-label={copy.back} className="-ml-2 w-11 h-11 flex items-center justify-center"><ArrowLeft className="w-5 h-5" /></button>
          <div className="text-[20px] tracking-[0.18em]" style={editorial}>ELYIO</div>
        </header>

        <h1 className="mt-2 text-center leading-[1.02] text-balance" style={{ ...editorial, fontSize: locale === "zh-Hans" ? "30px" : "clamp(30px, 9.2vw, 38px)" }}>{visitHeadline(museum, locale)}</h1>
        {museum?.chosen && <p className="mt-1.5 text-center text-[13px] text-[#C8BFAF]">{copy.chosenMuseum}</p>}

        {!seenArtworks.length ? (
          <p className="mt-10 text-center text-[15px] leading-[22px] text-[#C8BFAF]">{copy.noRecap}</p>
        ) : (
          <>
            {image && (
              <div className="mt-4 aspect-[1.36] overflow-hidden rounded-[14px] border border-[#E3B964]/40 bg-[#1B1814]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={/wikimedia\.org\//.test(image) ? proxyImageUrl(image, 1200) : image} alt={resolveTitle(featured!, locale)} data-image-source-type={featured!.imageSourceType || "REFERENCE_REAL"} className="w-full h-full object-cover object-[50%_28%]" />
              </div>
            )}

            <div className="mt-3 grid grid-cols-3 gap-2.5">
              {[copy.artworks(game.metrics.artworksCount), copy.artists(game.metrics.artistsCount)].map((phrase) => {
                const { value, label } = countCell(phrase);
                return <Stat key={label} value={value} label={label} />;
              })}
              <Stat value={game.metrics.durationLabel} label={copy.time} />
            </div>

            {featured && (
              <section className="mt-4">
                <div className="text-[13px] font-semibold text-[#E3B964]">{favoriteArtwork ? copy.favorite : copy.highlight}</div>
                <h2 className="mt-0.5 text-[24px] leading-[28px]" style={editorial}>{resolveTitle(featured, locale)}</h2>
                <div className="text-[14px] text-[#C8BFAF]">{artworkArtistDisplayName(featured, locale)}</div>
              </section>
            )}

            {valueMoment.kind !== "none" && (
              <section className="mt-4 rounded-[14px] bg-gradient-to-b from-[#F9EBD3] to-[#F0DFC2] px-4 py-3 text-[#181714]" data-recap-value={valueMoment.valueText}>
                <div className="leading-none whitespace-nowrap" style={{ ...editorial, fontSize: `clamp(24px, ${valueMoment.valueText.length > 11 ? 9 : 11.5}vw, 48px)` }}>{valueMoment.valueText}</div>
                <div className="mt-1.5 text-[13px] leading-[18px] text-[#4B453D]">
                  {valueMoment.range ? copy.estimate : valueMoment.subtitle}
                  {valueMoment.coverage && <><br />{valueMoment.coverage}</>}
                </div>
              </section>
            )}

            {comparison && (
              <section className="mt-4 grid grid-cols-[1fr_1.15fr] items-center" aria-live="polite" data-recap-comparison={comparison.id}>
                <div className="h-[84px] pr-3 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={comparisonArt(comparison.id).url} alt="" className={comparisonArt(comparison.id).photo ? "w-full" : "h-[62px]"} />
                </div>
                <div className="border-l border-[#E3B964]/40 pl-4">
                  <div className="text-[32px] leading-none" style={editorial}>{comparison.count}</div>
                  <div className="mt-1.5 text-[13px] leading-[17px] font-semibold">{comparison.label}</div>
                  <div className="mt-1 text-[12px] leading-[15px] text-[#C8BFAF]">{copy.midpoint}</div>
                </div>
              </section>
            )}

            <div className={`mt-4 grid gap-2.5 ${comparisons.length > 1 && topAchievement ? "grid-cols-2" : ""}`}>
              {comparisons.length > 1 && (
                <button type="button" onClick={surprise} className={`${tile} min-h-[56px] px-3 flex items-center justify-center gap-2.5 text-[14px] font-medium`}><Dices className="w-5 h-5" />{copy.surprise}</button>
              )}
              {topAchievement && (
                <div className={`${tile} min-h-[56px] px-3 py-2 flex items-center gap-2.5`} title={topAchievement.description}>
                  <div className="w-9 h-9 shrink-0 rounded-full bg-[#E3B964] text-[#181714] flex items-center justify-center text-[15px] font-semibold">{topAchievement.icon}</div>
                  <div><div className="text-[12px] text-[#E3B964]">{copy.achievement}</div><div className="text-[14px] leading-[17px] font-medium">{topAchievement.title}</div></div>
                </div>
              )}
            </div>

            <div className="mt-4 space-y-2.5">
              <button type="button" onClick={() => setSharing(true)} className="w-full h-[52px] rounded-[14px] bg-[#F6E9D4] text-[#181714] text-[15px] font-semibold flex items-center justify-center gap-2.5"><Share2 className="w-[18px] h-[18px]" />{copy.shareVisit}</button>
              <button type="button" onClick={save} disabled={saving === "busy"} className={`${tile} w-full h-[50px] text-[15px] font-medium flex items-center justify-center gap-2.5 disabled:opacity-60`}><Download className="w-[18px] h-[18px]" />{saving === "busy" ? copy.generating : copy.save}</button>
              <p role="status" className="text-center text-[13px] text-[#C8BFAF]">{saving === "saved" ? copy.saved : saving === "failed" ? copy.failed : ""}</p>
            </div>
            {valueMoment.range && <p className="mt-1 text-center text-[14px] text-[#C8BFAF]" style={{ fontFamily: locale === "zh-Hans" ? undefined : ITALIC_FAMILY, fontStyle: locale === "zh-Hans" ? undefined : "italic" }}>{copy.disclaimer}</p>}
          </>
        )}

        <div className="mt-4 grid grid-cols-1 divide-y divide-[#E3B964]/20 border-y border-[#E3B964]/20">
          <button type="button" onClick={onOpenJourney} className="min-h-[52px] flex items-center justify-between text-[15px] font-medium">{copy.openJourney}<ArrowRight className="w-4 h-4 text-[#E3B964]" /></button>
          <button type="button" onClick={onNewVisit} className="min-h-[52px] flex items-center justify-between text-[15px] font-medium">{copy.newVisit}<ArrowRight className="w-4 h-4 text-[#E3B964]" /></button>
        </div>
      </div>
      {sharing && <ShareSheet card={card} context={context} onClose={() => setSharing(false)} />}
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className={`${tile} px-1 py-2.5 text-center`}>
      <div className={`${value.length > 5 ? "text-[19px] leading-[25px]" : "text-[25px] leading-none"} whitespace-nowrap`} style={editorial}>{value}</div>
      <div className="mt-1.5 text-[12px] leading-[14px] text-[#C8BFAF] first-letter:uppercase">{label}</div>
    </div>
  );
}

/** The same events as on the result card; the older engine never sent them. */
function trackComparison(event: "comparison_set_viewed" | "comparison_surprise_clicked", comparison: VisitComparison, museumId?: string) {
  if (comparison.engineVersion !== COMPARISON_ENGINE_V22_VERSION) return;
  track(event, { surface: "recap", museum_id: museumId, comparison_ids: [comparison.id], categories: [comparison.category], engine_version: comparison.engineVersion });
}
