"use client";

import { useEffect, useRef, useState } from "react";
import { useElyioApp, type AppState } from "@/lib/app-state";
import { useAuth } from "@/lib/useAuth";
import { identify, track, trackOncePerSession, trackSessionStartedOnce } from "@/lib/analytics";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { useMuseumDetection } from "@/lib/geolocation";
import { museumName } from "@/lib/visit-names";
import type { Locale } from "@/lib/types";
import HomeScreen from "@/components/screens/HomeScreen";
import CameraScreen from "@/components/screens/CameraScreen";
import CardScreen from "@/components/screens/CardScreen";
import UncatalogedCardScreen from "@/components/screens/UncatalogedCardScreen";
import ProgressScreen from "@/components/screens/ProgressScreen";
import JourneyScreen from "@/components/screens/JourneyScreen";
import RecapScreen from "@/components/screens/RecapScreen";
import DesktopShell from "@/components/desktop/DesktopShell";
import VisitToast from "@/components/ui/VisitToast";
import { museumRecord } from "@/lib/art-journey";
import type { Museum } from "@/lib/api";
import type { Artwork } from "@/lib/types";

// The real, working ELYIO app — state-machine driven, talks to the existing
// backend (lib/api.ts), same 5-screen flow and nav map as the old PWA
// (frontend/index.html data-nav attributes): Camera <-> Progress/Home,
// Card -> Camera, Progress -> Camera/Recap, Recap -> new visit.
//
// Extracted out of AppPage (desktop rebuild spec §22/§41/§42) so the exact
// same live screens/state render two ways from ONE tree: full-viewport on
// mobile, inside PhoneFrame.tsx on desktop -- never a forked copy of the
// business logic.
function AppScreens({
  state,
  seenArtworks,
  actions,
}: {
  state: AppState;
  seenArtworks: Artwork[];
  actions: ReturnType<typeof useElyioApp>["actions"];
}) {
  return (
    <>
      {state.screen === "home" && (
        <HomeScreen
          state={state}
          seenArtworks={seenArtworks}
          onStartVisit={actions.startVisit}
          onSetLocale={actions.setLocale}
          onOpenJourney={() => actions.goto("journey")}
        />
      )}
      {state.screen === "camera" && (
        <CameraScreen
          state={state}
          onCapture={actions.recognizeFrame}
          onGoProgress={() => actions.goto("progress")}
          onGoHome={() => actions.goto("home")}
        />
      )}
      {/* Phase 2 §2 -- Tier 1 (real catalog match) vs Tier 2 (recognized but
          not cataloged) are two different screens sharing the "card" slot,
          branched on which of currentArtwork/uncatalogedSighting app-state.ts
          set -- never the same component with fields blanked out (see
          UncatalogedCardScreen's doc comment for why). */}
      {state.screen === "card" && state.currentArtwork && (
        <CardScreen
          state={state}
          onSetMode={actions.setMode}
          onBack={() => actions.goto("camera")}
          onAddToVisit={actions.addToVisit}
          onToggleFavorite={actions.toggleFavorite}
          onGoProgress={() => actions.goto("progress")}
        />
      )}
      {state.screen === "card" && !state.currentArtwork && state.uncatalogedSighting && (
        <UncatalogedCardScreen
          state={state}
          onBack={() => actions.goto("camera")}
          onSetMode={actions.setMode}
          onAddToVisit={actions.addUncatalogedToVisit}
          onToggleFavorite={actions.toggleUncatalogedFavorite}
          onGoProgress={() => actions.goto("progress")}
        />
      )}
      {state.screen === "progress" && (
        <ProgressScreen
          state={state}
          seenArtworks={seenArtworks}
          onBack={() => actions.goto("camera")}
          onContinueScanning={() => actions.goto("camera")}
          onCompleteVisit={actions.completeVisit}
          onOpenJourney={() => actions.goto("journey")}
        />
      )}
      {state.screen === "recap" && (
        <RecapScreen
          state={state}
          seenArtworks={seenArtworks}
          onBack={() => actions.goto(state.visitStarted ? "progress" : "home")}
          onNewVisit={actions.newVisit}
          onOpenJourney={() => actions.goto("journey")}
        />
      )}
      {state.screen === "journey" && (
        <JourneyScreen
          state={state}
          seenArtworks={seenArtworks}
          onBack={() => actions.goto(!state.visitStarted ? "home" : !seenArtworks.length ? "camera" : state.completedAt ? "recap" : "progress")}
          onScan={() => actions.goto(state.visitStarted ? "camera" : "home")}
        />
      )}
      {/* The recap shows the same achievements itself. */}
      {state.screen !== "recap" && state.screen !== "journey" && <VisitToast
        state={state}
        seenArtworks={seenArtworks}
        onDismissAchievement={actions.dismissAchievementToast}
        onDismissMission={actions.dismissMissionToast}
      />}
    </>
  );
}

// Lives at "/" (root) so an installed icon or a bare domain visit lands
// visitors straight in the working app, not the developer-facing design
// system — that one moved to /design (app/design/page.tsx).
//
// Below the desktop breakpoint (spec §39: <1100px, which covers today's
// mobile AND the not-yet-designed tablet range unchanged): the original
// full-viewport-on-phone / boxed-on-black-on-wider-screens behavior,
// byte-for-byte. At >=1100px: DesktopShell (desktop rebuild spec §68 Phase
// 1) instead of the black box. isDesktop starts `null` (see useIsDesktop)
// and the mobile branch is the fallback during that window, so a real
// mobile visitor never sees any flash of desktop layout — only a real
// desktop visitor briefly sees the old boxed layout for one paint before
// this resolves true.
export default function ElyioApp({
  directToScanner = false,
  initialLocale,
}: {
  directToScanner?: boolean;
  initialLocale?: Locale;
}) {
  const { state, seenArtworks, actions } = useElyioApp({ directToScanner, initialLocale });
  const { user } = useAuth();
  const isDesktop = useIsDesktop();
  const detection = useMuseumDetection({ enabled: directToScanner });
  const startingVisit = useRef(false);
  const entryTracked = useRef(false);
  const appliedMuseum = useRef<Museum | null>(null);

  useEffect(() => {
    if (!window.history.state?.elyioScreen) {
      window.history.replaceState({ ...(window.history.state || {}), elyioScreen: state.screen }, "", window.location.href);
    }
    const onPopState = (event: PopStateEvent) => {
      const screen = event.state?.elyioScreen;
      if (screen === "home" || screen === "camera" || screen === "card" || screen === "progress" || screen === "recap" || screen === "journey") {
        actions.restoreScreen(screen);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [actions, state.screen]);

  useEffect(() => {
    if (!directToScanner || state.visitStarted || startingVisit.current) return;
    startingVisit.current = true;
    void actions.startVisit(detection.museum?.id, detection.museum?.name, detection.museum?.city || detection.museum?.region || null, museumRecord(detection.museum));
  }, [actions, detection.museum, directToScanner, state.visitStarted]);

  useEffect(() => {
    if (!directToScanner || !state.visitStarted || !detection.museum || detection.status !== "detected") return;
    // One position fix is applied once: after "New visit" it may be outdated.
    if (appliedMuseum.current === detection.museum) return;
    appliedMuseum.current = detection.museum;
    if (state.museumRecord?.id === detection.museum.id && !state.museumRecord.chosen) return;
    // The visitor's own choice stands while the position does not rule it out.
    if (state.museumRecord?.chosen && state.museumRecord.id !== detection.museum.id && detection.nearby.some((m) => m.id === state.museumRecord?.id)) return;
    actions.setMuseumContext(museumRecord(detection.museum)!, detection.museum.city || detection.museum.region || null);
  }, [actions, detection.museum, detection.nearby, detection.status, directToScanner, state.museumRecord, state.visitStarted]);

  useEffect(() => {
    // Once per page load: restoring a stored visit changes the locale, which
    // is not another app open.
    if (entryTracked.current) return;
    entryTracked.current = true;
    trackSessionStartedOnce({ locale: state.locale });
    track("app_opened", { locale: state.locale, display_mode: window.matchMedia?.("(display-mode: standalone)")?.matches ? "standalone" : "browser" }, { entry: true });

    // `from` marks an entry through a site CTA. Where the visitor came from is
    // resolved in lib/attribution.ts and added to every event.
    const query = new URLSearchParams(window.location.search);
    if (!query.get("from")) return;
    const landingPage = query.get("landing") || "unknown";
    const museumSlug = /^museum:(.+)$/.exec(landingPage)?.[1];
    trackOncePerSession("seo_begin_visit", `elyio-begin-visit:${landingPage}`, {
      landing_page: landingPage,
      landing_locale: query.get("locale") || state.locale,
      ...(museumSlug ? { museum_slug: museumSlug } : {}),
    });
  }, [state.locale]);

  // Links every event fired after this point (visit_started onward, per
  // useAuth's SIGNED_IN-gated onboarding_completed) to the real Supabase
  // user_id. posthog-js merges the pre-login anonymous distinct_id (used
  // for e.g. language_selected on Home before sign-in) into this identity
  // automatically -- see lib/analytics.ts.
  useEffect(() => {
    if (user) identify(user.id);
  }, [user]);

  // Asked when no museum is known, or when the position fits only other ones.
  const askMuseum = state.museumRecord
    ? detection.status === "manual-prompt" && detection.nearby.length > 0 && !detection.nearby.some((m) => m.id === state.museumRecord?.id)
    : detection.status === "manual-prompt" || detection.status === "manual-confirmed";

  const screens = (
    <AppScreens
      state={state}
      seenArtworks={seenArtworks}
      actions={actions}
    />
  );

  // display:contents -- a landmark for the accessibility tree only. It
  // generates no box of its own, so it changes nothing about either
  // branch's actual layout (fixed/inset-0 sizing below, DesktopShell's own
  // layout) -- pixel-identical either way, just now reachable as <main>.
  // Round 6, Block 5 -- DesktopShell no longer takes the live screens tree
  // as children; its hero phone now renders HeroPhonePreview (a static
  // curated Card-screen reveal) instead, so `screens` isn't passed here at
  // all. Real mobile below is unaffected -- still the live AppScreens tree.
  if (isDesktop && !directToScanner) {
    return (
      <main style={{ display: "contents" }}>
        <DesktopShell locale={state.locale} onSetLocale={actions.setLocale} />
      </main>
    );
  }

  return (
    <main style={{ display: "contents" }}>
      <div className="fixed inset-0 flex items-center justify-center bg-[#111111] sm:p-6">
        <div className="relative w-full h-full sm:max-w-[430px] sm:h-[min(932px,100vh)] sm:rounded-[44px] sm:overflow-hidden bg-[#FAFAF9] sm:shadow-[0_40px_80px_rgba(0,0,0,0.5)]">
          {/* `useElyioApp` seeds `state.screen` to "camera" whenever
              `directToScanner` is true, so `screens` below already renders
              CameraScreen from the very first paint -- no separate
              pre-visitStarted branch here. A second parallel <CameraScreen>
              used to render in this slot while `!state.visitStarted`, then
              get swapped for the "real" one the instant `startVisit`
              flipped `visitStarted` (screen state unchanged), which meant
              two separate getUserMedia acquisitions in quick succession for
              one visit -- the root cause of the iOS Safari blank-preview
              bug (stream/track reported live, video never painted a
              frame). One CameraScreen instance now survives that
              transition untouched. */}
          {screens}
          {directToScanner && state.visitStarted && askMuseum && (state.screen === "camera" || state.screen === "card") && detection.museums.length > 0 && <OptionalMuseumPicker locale={state.locale} museums={detection.museums} nearby={detection.nearby} onSelect={(museum) => { detection.confirmManually(museum.id); actions.setMuseumContext(museumRecord(museum, true)!, museum.city || museum.region || null); track("museum_selected", { museum_id: museum.id, source: "scanner_optional" }); }} />}
        </div>
      </div>
    </main>
  );
}

const PICKER = {
  en: { which: "Which museum are you in?", none: "Museum not detected · Choose museum", other: "Another museum" },
  fr: { which: "Dans quel musée êtes-vous ?", none: "Musée non détecté · Choisir un musée", other: "Un autre musée" },
  "zh-Hans": { which: "您在哪座博物馆？", none: "未检测到博物馆 · 选择博物馆", other: "其他博物馆" },
} as const;

/** Never blocks the scanner: a scan works without an answer. */
function OptionalMuseumPicker({ locale, museums, nearby, onSelect }: { locale: Locale; museums: Museum[]; nearby: Museum[]; onSelect: (museum: Museum) => void }) {
  const [open, setOpen] = useState(false);
  const copy = PICKER[locale];
  const rest = museums.filter((museum) => !nearby.includes(museum));
  return (
    <div className="absolute left-3 right-3 top-[104px] z-30" data-museum-picker={nearby.length ? "nearby" : "all"}>
      <div className="flex items-center justify-between gap-2">
        {nearby.length > 0 && <div className="rounded-full bg-black/65 px-3 py-2 text-xs text-white backdrop-blur">{copy.which}</div>}
        <button type="button" aria-expanded={open} className="min-h-9 rounded-full bg-black/65 px-3 py-2 text-left text-xs text-white backdrop-blur" onClick={() => setOpen((value) => !value)}>{nearby.length ? copy.other : copy.none}</button>
      </div>
      {nearby.length > 0 && !open && <div className="mt-1.5 flex flex-wrap gap-1.5">
        {nearby.map((museum) => <button key={museum.id} type="button" title={museum.name} className="min-h-9 max-w-[230px] truncate rounded-full bg-[#F7F0E4] px-3 py-2 text-left text-xs font-semibold text-[#181714]" onClick={() => onSelect(museum)}>{museumName(museum, locale)}</button>)}
      </div>}
      {open && <div className="mt-2 max-h-48 overflow-y-auto rounded-2xl bg-black/85 p-2">{rest.map((museum) => <button key={museum.id} type="button" className="block w-full rounded-xl px-3 py-2 text-left text-sm text-white hover:bg-white/10" onClick={() => onSelect(museum)}>{museum.name}</button>)}</div>}
    </div>
  );
}
