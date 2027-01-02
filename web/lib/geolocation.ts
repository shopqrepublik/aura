"use client";

import { useEffect, useRef, useState } from "react";
import { getMuseums, type Museum } from "./api";
import museumPlaces from "./data/museum-places.json";
import { locateMuseum, type MuseumPlace } from "./museum-location";

const PLACES: Record<string, MuseumPlace> = museumPlaces.places;
/** A first position worse than this is worth asking for a better one. */
const GOOD_ACCURACY_M = 30;

// "checking" and "manual-prompt" render identically in the chip (both are
// the honest "we don't know yet / didn't confirm via GPS" state) --
// kept as separate values so the UI can show a non-interactive "Locating…"
// pill for the brief moment before the first position callback resolves,
// rather than a tappable "Select your museum" button that might change
// under the user's finger mid-tap.
export type MuseumStatus = "checking" | "detected" | "manual-prompt" | "manual-confirmed";

// Museums come from the backend's /v1/museums. Where they really stand comes from
// lib/data/museum-places.json when that was checked, and from the directory
// otherwise. A position that fits several museums, or is too vague, names none:
// `nearby` lists the possible ones for the visitor to choose from.
export function useMuseumDetection({ enabled = true }: { enabled?: boolean } = {}) {
  // Always starts "checking" on BOTH server and client -- a lazy
  // initializer branching on `typeof navigator !== "undefined"` looked safe
  // (a read-only check) but isn't: it runs during render on the server
  // (navigator is undefined there -> "manual-prompt") AND during the
  // client's first hydration render (navigator always exists in a browser
  // -> "checking"), producing two different initial trees and a real
  // hydration mismatch (confirmed live: server rendered the tappable
  // "manual-prompt" button branch, client's first paint rendered the
  // non-interactive "checking" pill branch instead). Capability detection
  // now only happens inside the effect, which never runs during SSR --
  // same pattern this app already uses for RecapScreen/ProgressScreen's
  // `now` starting null.
  const [status, setStatus] = useState<MuseumStatus>("checking");
  const [museums, setMuseums] = useState<Museum[]>([]);
  const [museum, setMuseum] = useState<Museum | null>(null);
  const [nearby, setNearby] = useState<Museum[]>([]);
  const manualChosen = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const watchdog = window.setTimeout(() => {
      if (!cancelled) setStatus("manual-prompt");
    }, 5_000);
    getMuseums()
      .then((list) => {
        if (cancelled) return;
        setMuseums(list);

        if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
          setStatus("manual-prompt");
          return;
        }
        // Explicit, visible permission request on Home-screen mount (§6 step 2)
        // -- not a silent navigator.permissions.query() precheck. Never blocks
        // the app: any failure (denied, timeout, position unavailable) or a
        // position that isn't within ANY known museum's own radius both just
        // fall back to manual confirmation (§4.1 -- GPS/geofence OR manual,
        // both valid paths).
        const locate = (retry: boolean) => navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            if (cancelled || manualChosen.current) return;
            const accuracy = coords.accuracy ?? 0;
            const found = locateMuseum({ lat: coords.latitude, lng: coords.longitude, accuracy }, list, PLACES);
            setNearby(found.nearby);
            setMuseum(found.museum);
            setStatus(found.museum ? "detected" : "manual-prompt");
            // The first position is often a rough one from the network.
            if (!found.museum && retry && accuracy > GOOD_ACCURACY_M) locate(false);
          },
          () => { if (!cancelled && retry && !manualChosen.current) setStatus("manual-prompt"); },
          { enableHighAccuracy: true, timeout: retry ? 10_000 : 20_000, maximumAge: retry ? 60_000 : 0 }
        );
        locate(true);
      })
      .catch(() => {
        if (!cancelled) setStatus("manual-prompt");
      });

    return () => {
      cancelled = true;
      window.clearTimeout(watchdog);
    };
  }, [enabled]);

  const confirmManually = (museumId: string) => {
    const picked = museums.find((m) => m.id === museumId);
    if (!picked) return;
    manualChosen.current = true;
    setMuseum(picked);
    setStatus("manual-confirmed");
  };

  return { status, museums, museum, nearby, confirmManually };
}
