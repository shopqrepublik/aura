"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import ShareSheet from "@/components/ui/ShareSheet";
import type { AppState } from "@/lib/app-state";
import { SHARE_COPY } from "@/lib/share-copy";
import { discoveryCard } from "@/lib/share-data";
import type { Artwork } from "@/lib/types";
import { getIndicativeEligibleValue } from "@/lib/valueReveal";
import { visitComparisons } from "@/lib/visit-comparison";

/** Shares one artwork from its result card. */
export default function ShareDiscoveryButton({ artwork, state }: { artwork: Artwork; state: AppState }) {
  const [card, setCard] = useState<ReturnType<typeof discoveryCard> | null>(null);
  const open = () => {
    const value = getIndicativeEligibleValue(artwork);
    const comparisons = visitComparisons(value?.currency === "EUR" ? value : undefined, state.locale, { city: state.museumRecord?.city || null, sessionId: String(state.startTime || artwork.id) });
    setCard(discoveryCard(artwork, state.museumRecord, comparisons[0], state.locale));
  };
  return (
    <>
      <button type="button" onClick={open} className="w-full h-[50px] rounded-[14px] bg-[rgba(24,23,20,0.055)] border border-[rgba(24,23,20,0.06)] text-[#25231F] text-[15px] font-medium flex items-center justify-center gap-2">
        <Share2 className="w-4 h-4" />{SHARE_COPY[state.locale].shareDiscovery}
      </button>
      {card && <ShareSheet card={card} context={{ works_count: 1, museum_id: state.museumRecord?.id }} onClose={() => setCard(null)} />}
    </>
  );
}
