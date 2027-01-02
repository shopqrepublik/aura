"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ChevronDown, ScanLine, Share2 } from "lucide-react";
import ShareSheet from "@/components/ui/ShareSheet";
import { trackJourneyViewed } from "@/lib/analytics";
import type { AppState } from "@/lib/app-state";
import { loadJourney, workTitle, type JourneyWork } from "@/lib/art-journey";
import { SHARE_COPY } from "@/lib/share-copy";
import { journeyCard, journeyCells, journeyImages } from "@/lib/share-data";
import { SERIF_FAMILY } from "@/lib/share-fonts";
import type { Artwork, Locale } from "@/lib/types";
import { achievementsById, valueCoverage } from "@/lib/visit-game";
import { journeyTitle, museumName } from "@/lib/visit-names";
import { proxyImageUrl } from "@/lib/visitPalette";

const editorial = { fontFamily: SERIF_FAMILY } as const;
const tile = "rounded-[14px] border border-[#E3B964]/25 bg-[#F6E9D4]/[0.045]";
const heading = "text-[14px] font-semibold text-[#E3B964]";
const source = (url: string, width: number) => (/wikimedia\.org\//.test(url) ? proxyImageUrl(url, width) : url);

export default function JourneyScreen({ state, seenArtworks, onBack, onScan }: { state: AppState; seenArtworks: Artwork[]; onBack: () => void; onScan: () => void }) {
  const { locale } = state;
  const copy = SHARE_COPY[locale];
  // Read once per opening: nothing can be scanned while this screen is shown.
  const [journey] = useState(() => loadJourney(state, seenArtworks));
  const [sharing, setSharing] = useState(false);
  const achievements = achievementsById(journey.achievements, locale);
  const pictures = journeyImages(journey);
  const { unplaced } = journey;

  useEffect(() => {
    trackJourneyViewed({ works_count: journey.works.length, museums_count: journey.museums.length, visits_count: journey.museumVisits });
  }, [journey]);

  return (
    <div className="w-full h-full overflow-y-auto scrollbar-none bg-[#11100E] text-[#F6E9D4]">
      <div className="min-h-full px-5 pt-[max(14px,env(safe-area-inset-top))] pb-[calc(76px+env(safe-area-inset-bottom))]">
        <header className="flex items-center gap-3">
          <button type="button" onClick={onBack} aria-label={copy.back} className="-ml-2 w-11 h-11 flex items-center justify-center"><ArrowLeft className="w-5 h-5" /></button>
          <div className="text-[20px] tracking-[0.18em]" style={editorial}>ELYIO</div>
        </header>
        <h1 className="mt-2 text-center leading-[1.04] text-balance" style={{ ...editorial, fontSize: locale === "zh-Hans" ? "30px" : "clamp(30px, 9.2vw, 38px)" }}>{journeyTitle(locale)}</h1>

        {!journey.works.length ? (
          <div className="mt-10 text-center">
            <p className="text-[16px] leading-[23px] text-[#C8BFAF]">{copy.emptyJourney}</p>
            <button type="button" onClick={onScan} className="mt-6 w-full h-[52px] rounded-[14px] bg-[#F6E9D4] text-[#181714] text-[15px] font-semibold flex items-center justify-center gap-2.5"><ScanLine className="w-[18px] h-[18px]" />{copy.scan}</button>
          </div>
        ) : (
          <>
            <dl className={`${tile} mt-4 py-3 flex divide-x divide-[#E3B964]/25`}>
              {journeyCells(journey, locale).map((cell) => (
                <div key={cell.label} className="flex-1 min-w-0 px-1 text-center flex flex-col-reverse">
                  <dt className="mt-1 text-[12px] leading-[14px] text-[#C8BFAF] first-letter:uppercase">{cell.label}</dt>
                  <dd className="text-[27px] leading-none" style={editorial}>{cell.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2.5 text-center text-[14px] text-[#C8BFAF]">{[...(journey.museumVisits ? [copy.visits(journey.museumVisits)] : []), ...(journey.artists ? [copy.artists(journey.artists)] : [])].join("  ·  ")}</p>

            {pictures.length > 0 && (
              <div className="relative mt-4 aspect-[2.3] overflow-hidden rounded-[14px] border border-[#E3B964]/40 bg-[#F6E9D4]">
                {pictures.map((picture, index) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={picture.url} src={source(picture.url, 900)} alt="" className="absolute inset-y-0 h-full object-cover object-[50%_28%]"
                    style={pictures.length === 1 ? { left: 0, width: "100%" } : index === 0 ? { left: 0, width: "57%", clipPath: "polygon(0 0,100% 0,75% 100%,0 100%)" } : { right: 0, width: "57%", clipPath: "polygon(25.9% 0,100% 0,100% 100%,0.9% 100%)" }} />
                ))}
              </div>
            )}

            {journey.value && (
              <section className="mt-4 rounded-[14px] bg-gradient-to-b from-[#F9EBD3] to-[#F0DFC2] px-4 py-3 text-[#181714]">
                <div className="text-[clamp(28px,9vw,40px)] leading-none" style={editorial}>{journey.value.text}</div>
                <div className="mt-1.5 text-[13px] leading-[18px] text-[#4B453D]">{copy.total}{journey.value.works < journey.works.length && <><br />{valueCoverage(journey.value.works, journey.works.length, locale)}</>}<br />{copy.disclaimer}</div>
              </section>
            )}

            <section className="mt-6">
              <h2 className={heading}>{copy.yourMuseums}</h2>
              {!journey.museums.length && <p className="mt-2 text-[14px] leading-[20px] text-[#C8BFAF]">{copy.noMuseum}</p>}
              {journey.museums.map((museum) => (
                <WorkGroup key={museum.id} title={museumName(museum, locale)} works={museum.works} locale={locale}
                  detail={[copy.artworks(museum.works.length), copy.visits(museum.visits), museum.city, museum.chosen && copy.chosenShort].filter(Boolean).join(" · ")} />
              ))}
              {unplaced.length > 0 && <WorkGroup title={copy.withoutMuseum} works={unplaced} locale={locale} detail={copy.artworks(unplaced.length)} />}
            </section>

            {journey.favorites.length > 0 && (
              <section className="mt-6">
                <h2 className={heading}>{copy.favorites}</h2>
                <ul className="mt-2 space-y-2">{journey.favorites.map((work) => <WorkRow key={work.id} work={work} locale={locale} />)}</ul>
              </section>
            )}

            {achievements.length > 0 && (
              <section className="mt-6">
                <h2 className={heading}>{copy.achievements}</h2>
                <ul className="mt-2 space-y-2">
                  {achievements.map((achievement) => (
                    <li key={achievement.id} className={`${tile} px-3 py-2.5 flex items-center gap-3`}>
                      <div className="w-10 h-10 shrink-0 rounded-full bg-[#E3B964] text-[#181714] flex items-center justify-center text-[16px] font-semibold">{achievement.icon}</div>
                      <div><div className="text-[15px] font-medium">{achievement.title}</div><div className="text-[13px] leading-[17px] text-[#C8BFAF]">{achievement.description}</div></div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <button type="button" onClick={() => setSharing(true)} className="mt-6 w-full h-[54px] rounded-[14px] bg-[#F6E9D4] text-[#181714] text-[15px] font-semibold flex items-center justify-center gap-2.5"><Share2 className="w-[18px] h-[18px]" />{copy.shareJourney}</button>
          </>
        )}
        <p className="mt-4 text-center text-[13px] leading-[18px] text-[#A89F90]">{copy.localOnly}</p>
      </div>
      {sharing && <ShareSheet card={journeyCard(journey, achievements[0] || null, locale)} context={{ works_count: journey.works.length }} onClose={() => setSharing(false)} />}
    </div>
  );
}

function WorkGroup({ title, detail, works, locale }: { title: string; detail: string; works: JourneyWork[]; locale: Locale }) {
  return (
    <details className="group border-b border-[#E3B964]/20">
      <summary className="list-none [&::-webkit-details-marker]:hidden min-h-[68px] py-2 flex items-center gap-3 cursor-pointer">
        <Picture work={works.findLast((work) => work.image)} />
        <div className="flex-1 min-w-0"><div className="text-[16px] leading-[20px] font-medium">{title}</div><div className="text-[13px] leading-[17px] text-[#C8BFAF]">{detail}</div></div>
        <ChevronDown className="w-5 h-5 text-[#C8BFAF] transition-transform group-open:rotate-180" />
      </summary>
      <ul className="pb-3 space-y-2">{[...works].reverse().map((work) => <WorkRow key={work.id} work={work} locale={locale} />)}</ul>
    </details>
  );
}

function WorkRow({ work, locale }: { work: JourneyWork; locale: Locale }) {
  return (
    <li className="flex items-center gap-3">
      <Picture work={work} />
      <div className="min-w-0"><div className="text-[16px] leading-[19px]" style={editorial}>{workTitle(work, locale)}</div>{work.artist && <div className="text-[13px] text-[#C8BFAF]">{work.artist}</div>}</div>
    </li>
  );
}

function Picture({ work }: { work: JourneyWork | undefined }) {
  return (
    <div className="w-[64px] h-[46px] shrink-0 overflow-hidden rounded-[7px] bg-[#2A251E]">
      {work?.image
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={source(work.image, 240)} alt="" loading="lazy" className="w-full h-full object-cover object-[50%_28%]" />
        : <span aria-hidden="true" className="flex h-full items-center justify-center text-[22px] text-[#E3B964]/60" style={editorial}>E</span>}
    </div>
  );
}
