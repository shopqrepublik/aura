"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Heart } from "lucide-react";
import SegmentControl from "@/components/ui/SegmentControl";
import ProvenanceReveal from "@/components/ui/ProvenanceReveal";
import { tt } from "@/lib/i18n";
import PrivacySettingsLink from "@/components/ui/PrivacySettingsLink";
import { loadArtworkStory, type ArtworkStory } from "@/lib/artwork-story";
import { generatedValueReveal, quietNoTrustedContext, storyForLocale } from "@/lib/generated-enrichment";
import type { AppState } from "@/lib/app-state";
import type { Locale, Mode } from "@/lib/types";
import { trackGoogleEvent } from "@/lib/analytics";

const viewedStoryKeys = new Set<string>();

export default function UncatalogedCardScreen({
  state,
  onBack,
  onSetMode,
  onAddToVisit,
  onToggleFavorite,
  onGoProgress,
  onStoryLoaded,
}: {
  state: AppState;
  onBack: () => void;
  onSetMode: (mode: Mode) => void;
  onAddToVisit: () => void;
  onToggleFavorite: () => void;
  onGoProgress: () => void;
  onStoryLoaded: (sightingId: string, locale: Locale, story: ArtworkStory) => void;
}) {
  const sighting = state.uncatalogedSighting;
  useEffect(() => {
    if (!sighting || state.cardOpenedAt == null) return;
    const storyKey = `${state.cardOpenedAt}:${sighting.id}`;
    if (viewedStoryKeys.has(storyKey)) return;
    viewedStoryKeys.add(storyKey);
    trackGoogleEvent("story_viewed", { locale: state.locale, museum_slug: state.museumId || undefined, museum_city: state.museumCity || undefined, recognition_mode: "ai_fallback", catalog_status: "uncataloged", source_surface: "scanner" });
  }, [sighting, state.cardOpenedAt, state.locale, state.museumCity, state.museumId]);

  const enrichment = sighting?.enrichment;
  const sightingId = sighting?.id;
  const imageUrl = sighting?.imageUrl;
  const story = enrichment ? storyForLocale(enrichment, state.locale) : null;
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${sightingId}:${state.locale}:${attempt}`;
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const storyMissing = !story;
  useEffect(() => {
    if (!enrichment || !sightingId || !storyMissing) return;
    let cancelled = false;
    loadArtworkStory(enrichment, state.locale, imageUrl)
      .then((loaded) => { if (!cancelled) onStoryLoaded(sightingId, state.locale, loaded); })
      .catch(() => { if (!cancelled) setFailedKey(requestKey); });
    return () => { cancelled = true; };
  }, [enrichment, imageUrl, onStoryLoaded, requestKey, sightingId, state.locale, storyMissing]);
  if (!sighting || !enrichment) return null;

  const content = story ? story[state.mode] || story.normal : null;
  const storyFailed = !content && failedKey === requestKey;
  const artist = enrichment.displayArtist || sighting.artist || tt("uncataloged_unknown_artist", state.locale);
  const title = enrichment.displayTitle || sighting.title || tt("uncataloged_unknown_title", state.locale);
  const isAdded = state.uncatalogedAdded.has(sighting.id);
  const isFavorite = state.favorites.has(sighting.id);
  const valueReveal = sighting.valueReveal || generatedValueReveal(enrichment, state.locale);
  const metaLine = [enrichment.displayDate, enrichment.objectType, enrichment.movementOrPeriod]
    .filter(Boolean)
    .filter((value, index, values) => values.indexOf(value) === index)
    .join(" · ");

  return (
    <div className="w-full h-full bg-[#F7F3EC] flex flex-col overflow-y-auto scrollbar-none">
      <div className="shrink-0 relative aspect-[4/3] w-full overflow-hidden bg-[#EDE8E1]">
        {sighting.imageUrl ? (
          <img
            src={sighting.imageUrl}
            alt={title}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-[linear-gradient(105deg,#E7E1D6_0%,#DAD3C6_50%,#CFC7B8_100%)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/10" />
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="absolute top-4 left-4 w-9 h-9 rounded-full bg-black/40 backdrop-blur flex items-center justify-center"
        >
          <ArrowLeft className="w-4 h-4 text-white" />
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Favorite"
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/40 backdrop-blur flex items-center justify-center"
        >
          <Heart className={`w-4 h-4 ${isFavorite ? "text-[#F3D5C0] fill-[#F3D5C0]" : "text-white"}`} />
        </button>
      </div>

      <div
        className="rounded-t-[30px] -mt-4 relative z-10 flex-1 px-5 pt-5 pb-[32px]"
        style={{
          backgroundColor: "#FBF8F2",
          boxShadow: "0 -16px 45px rgba(22,19,15,0.09), inset 0 1px 0 rgba(255,255,255,0.80)",
        }}
      >
        <SegmentControl mode={state.mode} locale={state.locale} onChange={onSetMode} />

        <div className="mt-5 text-[11px] font-semibold tracking-[0.16em] uppercase text-[#696763]">
          {artist.toUpperCase()}
        </div>
        <h1
          className="mt-1 font-medium leading-[0.98] text-[#181714]"
          style={{ fontFamily: "var(--font-editorial)", fontSize: "clamp(30px, 7.7vw, 38px)", letterSpacing: 0 }}
        >
          {title}
        </h1>

        {metaLine && <p className="mt-2 text-[13px] leading-[18px] text-[#68665f]">{metaLine}</p>}

        {content && <p className="mt-5 text-[19px] leading-[25px] text-[#24231F] font-medium tracking-[-0.01em]">{content.hook}</p>}
        {!content && !storyFailed && <StorySkeleton label={tt("story_loading", state.locale)} />}
        {storyFailed && (
          <div role="alert" className="mt-5 rounded-[16px] bg-[rgba(140,106,76,0.10)] px-4 py-3.5">
            <p className="text-[15px] leading-[21px] text-[#3E3A34]">{tt("story_failed", state.locale)}</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-2 text-[14px] font-semibold text-[#181714] underline underline-offset-4">
              {tt("story_retry", state.locale)}
            </button>
          </div>
        )}

        {valueReveal ? (
          <div>
            <ProvenanceReveal
              valueReveal={valueReveal}
              accent="#8C6A4C"
              inventoryNumber={sighting.id}
              locale={state.locale}
              mode={state.mode}
              museumCity={state.museumCity}
              artworkId={sighting.id}
              comparisonSessionId={state.visitId || String(state.startTime || "direct-session")}
              museumId={state.museumId}
            />
          </div>
        ) : (
          <p className="mt-4 text-[12px] leading-[17px] text-[#77736d]">{quietNoTrustedContext(state.locale)}</p>
        )}

        {content && <>
        <Section label={tt("why_it_matters_label", state.locale)}>
          {content.whyItMatters}
        </Section>

        <div
          className="mt-5 rounded-[16px] px-4 py-3.5"
          style={{ background: "rgba(140,106,76,0.10)", borderLeft: "2px solid rgba(140,106,76,0.70)" }}
        >
          <div className="text-[10px] font-semibold tracking-[0.15em] uppercase text-[#696763]">
            {tt("look_closer_label", state.locale)}
          </div>
          <p className="mt-1.5 text-[16px] leading-[22px] text-[#272622]">{content.lookCloser}</p>
        </div>

        <Section label={state.locale === "fr" ? "Contexte" : state.locale === "zh-Hans" ? "背景" : "Context"}>
          {content.deeperContext}
        </Section>
        {state.mode === "kids" && content.funFactOrMission && (
          <Section label={tt("story_try_this", state.locale)}>{content.funFactOrMission}</Section>
        )}
        </>}

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={onAddToVisit}
            className="w-full h-[54px] rounded-[14px] text-[16px] font-medium tracking-[-0.01em] bg-[#181714] text-[#FAF7F0] shadow-[0_7px_18px_rgba(20,18,15,0.12)] active:scale-[0.98] transition-transform"
          >
            {isAdded ? tt("added_check", state.locale) : tt("add_to_my_visit", state.locale)}
          </button>
          <button
            type="button"
            onClick={onBack}
            className="w-full h-[50px] rounded-[14px] bg-[rgba(24,23,20,0.055)] border border-[rgba(24,23,20,0.06)] text-[#25231F] text-[15px] font-medium tracking-[-0.01em]"
          >
            {tt("scan_next_artwork", state.locale)}
          </button>
          <button
            type="button"
            onClick={onGoProgress}
            className="w-full text-center text-[13px] font-semibold text-[#67635C] pt-1"
          >
            {tt("view_visit_progress", state.locale)}
          </button>
          <PrivacySettingsLink locale={state.locale} />
        </div>
      </div>
    </div>
  );
}

function StorySkeleton({ label }: { label: string }) {
  return (
    <div className="mt-5" role="status">
      <p className="text-[14px] leading-[20px] text-[#68665f]">{label}</p>
      <div aria-hidden className="mt-3 space-y-2.5 animate-pulse motion-reduce:animate-none">
        <div className="h-4 w-full rounded bg-[rgba(24,23,20,0.08)]" />
        <div className="h-4 w-4/5 rounded bg-[rgba(24,23,20,0.08)]" />
      </div>
    </div>
  );
}

function Section({ label, children }: { label: string; children: string }) {
  return (
    <div className="mt-5">
      <div className="text-[10px] font-semibold tracking-[0.15em] uppercase text-[#696763]">{label}</div>
      <p className="mt-2 text-[15px] leading-[21px] text-[#3E3A34]">{children}</p>
    </div>
  );
}
