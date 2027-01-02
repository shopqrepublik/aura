"use client";

import { useEffect, useState } from "react";
import { tt } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

// The server reports no progress, so nothing here claims a percentage or a
// processing step. The picture develops at the pace of real scans (45 days to
// 2027-01-02: median 7-10 s, 90% within 12 s), slows down, and never completes
// by itself. Timings live in globals.css (.scan-develop).
const SLOW_AFTER_S = 14;
const QUESTION_S = 4;

const COPY: Record<Locale, { look: string; slow: string; questions: string[] }> = {
  en: {
    look: "Meanwhile, look at the work",
    slow: "Still looking…",
    questions: ["What did you notice first?", "Where does your eye go next?", "Which detail would you miss from a distance?", "What changes when you step closer?"],
  },
  fr: {
    look: "En attendant, regardez l’œuvre",
    slow: "Encore un instant…",
    questions: ["Qu’avez-vous remarqué en premier ?", "Où va ensuite votre regard ?", "Quel détail vous échapperait de loin ?", "Qu’est-ce qui change en vous approchant ?"],
  },
  "zh-Hans": {
    look: "等待时，请看看这件作品",
    slow: "仍在识别…",
    questions: ["你最先注意到什么？", "接着，你的目光移向哪里？", "远看时会错过哪个细节？", "走近一些，看到的有什么不同？"],
  },
};

/** Mounted only while a scan is running. `frame` is the captured photo. */
export default function ScanProgress({ frame, locale }: { frame: string | null; locale: Locale }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const copy = COPY[locale];
  const question = copy.questions[Math.floor(seconds / QUESTION_S) % copy.questions.length];
  const src = frame ? `data:image/jpeg;base64,${frame}` : null;

  return (
    <div className="absolute inset-0 z-[5] pointer-events-none" data-testid="scan-progress">
      {/* A local data URL of the visitor's own photo: nothing for next/image to optimize. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className="absolute inset-0 w-full h-full object-cover grayscale brightness-50" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className="scan-develop absolute inset-0 w-full h-full object-cover" />}
      <div className="absolute left-1/2 top-1/2 h-[352px] w-[264px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[8px]">
        <div className="scan-develop-line absolute inset-0"><div className="h-[2px] w-full bg-[#F5E6B8] shadow-[0_0_16px_4px_rgba(245,230,184,0.55)]" /></div>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/60 to-transparent px-4 pb-4 pt-12 text-center text-[#F5EBDD]">
          <p role="status" className="text-[11px] font-medium text-[#F5E6B8]">{seconds >= SLOW_AFTER_S ? copy.slow : tt("scanning", locale)} <span className="sr-only">{copy.look}</span></p>
          <p key={question} aria-hidden="true" style={{ fontFamily: "var(--font-editorial)" }} className="scan-question mt-1 flex min-h-[46px] items-center justify-center text-[19px] leading-[1.2]">{question}</p>
          <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-white/20"><div className="scan-develop-bar h-full w-full origin-left rounded-full bg-[#F5E6B8]" /></div>
        </div>
      </div>
    </div>
  );
}
