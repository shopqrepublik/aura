"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Download, Share2 } from "lucide-react";
import { track } from "@/lib/analytics";
import { renderShareCard, SHARE_FORMATS, type ShareCardData, type ShareFormat } from "@/lib/share-card";
import { SHARE_COPY } from "@/lib/share-copy";

const FORMATS = Object.keys(SHARE_FORMATS) as ShareFormat[];

interface ShareContext { works_count: number; museum_id?: string | null }

function imageFile(blob: Blob, card: ShareCardData, format: ShareFormat) {
  return new File([blob], `elyio-${card.type}-${format}.png`, { type: "image/png" });
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Safari reads the address after the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The site's security policy allows data: images, not blob: ones. */
function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Save without opening the preview. Resolves to false if no image was made. */
export async function saveShareCard(card: ShareCardData, context: ShareContext, format: ShareFormat = "story", method = "download"): Promise<boolean> {
  const blob = await renderShareCard(card, format).catch(() => null);
  if (!blob) return false;
  download(blob, imageFile(blob, card, format).name);
  track("share_saved", { ...context, method, card_type: card.type, format });
  return true;
}

/** Preview of a card in three formats, with the phone's share menu or a download. */
export default function ShareSheet({ card, context, onClose }: { card: ShareCardData; context: ShareContext; onClose: () => void }) {
  const copy = SHARE_COPY[card.locale];
  const [format, setFormat] = useState<ShareFormat>("story");
  const [images, setImages] = useState<Partial<Record<ShareFormat, { blob: Blob; url: string }>>>({});
  const [message, setMessage] = useState("");
  const [canShare] = useState(() => {
    try { return !!navigator.canShare?.({ files: [new File([""], "elyio.png", { type: "image/png" })] }); } catch { return false; }
  });
  const dialog = useRef<HTMLDivElement>(null);
  const viewed = useRef(false);
  const image = images[format];

  // Each format is drawn when it is first shown, so that a tap on Share can
  // open the share menu at once: phones refuse it after a delay.
  const drawn = Boolean(image);
  useEffect(() => {
    if (drawn) return;
    let active = true;
    void renderShareCard(card, format).then(async (blob) => blob && { blob, url: await dataUrl(blob) }).catch(() => null).then((drawn) => {
      if (!active) return;
      if (!drawn) { setMessage(copy.failed); return; }
      setImages((known) => ({ ...known, [format]: drawn }));
      if (viewed.current) return;
      viewed.current = true;
      track("share_card_viewed", { ...context, card_type: card.type });
    });
    return () => { active = false; };
    // The card is fixed while the sheet is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format, drawn]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => before?.focus?.();
  }, []);

  const save = useCallback((method: string) => {
    if (!image) return;
    download(image.blob, imageFile(image.blob, card, format).name);
    setMessage(copy.saved);
    track("share_saved", { ...context, method, card_type: card.type, format });
  }, [card, context, copy.saved, format, image]);

  async function share() {
    if (!image) return;
    const details = { ...context, card_type: card.type, format };
    setMessage("");
    track("share_clicked", details);
    if (!canShare) { save("download_fallback"); return; }
    track("share_started", details);
    try {
      await navigator.share({ files: [imageFile(image.blob, card, format)] });
      // The share menu accepted the image. Whether it was published anywhere
      // is unknown, so nothing is claimed on screen.
      track("share_completed", { ...details, method: "web_share_files" });
    } catch (error) {
      // Closing the menu is not an error.
      if ((error as Error)?.name !== "AbortError") save("download_fallback");
    }
  }

  // Outside the app frame, so that nothing floating covers the buttons.
  return createPortal(
    <div
      ref={dialog} role="dialog" aria-modal="true" aria-label={copy.card} tabIndex={-1}
      onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}
      className="fixed inset-0 z-[90] bg-[#0B0A08] text-[#F6E9D4] outline-none"
    >
      <div className="mx-auto h-full max-w-[460px] px-5 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onClose} aria-label={copy.back} className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center"><ArrowLeft className="w-5 h-5" /></button>
          <div className="text-[13px] font-semibold">{copy.card}</div>
          <div className="w-11" />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-[12px] bg-white/[0.07] p-1">
          {FORMATS.map((name, index) => (
            <button key={name} type="button" aria-pressed={format === name} onClick={() => { setFormat(name); setMessage(""); }}
              className={`h-10 rounded-[9px] text-[13px] font-semibold ${format === name ? "bg-[#F3E8D7] text-[#181714]" : "text-[#F6E9D4]"}`}>{copy.formats[index]}</button>
          ))}
        </div>
        <div className="mt-4 flex-1 min-h-0 flex items-center justify-center">
          {image
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={image.url} alt={[card.headline.before, card.headline.main, card.headline.after].filter(Boolean).join(" ")} data-share-format={format} className="max-h-full max-w-full rounded-[14px] border border-white/10" />
            : <p className="text-[14px] text-[#C8BFAF]" role="status">{message || copy.generating}</p>}
        </div>
        <p role="status" className="min-h-[36px] pt-2 text-center text-[13px] leading-[17px] text-[#C8BFAF]">{image ? message : ""}</p>
        <div className={`grid gap-3 ${canShare ? "grid-cols-2" : ""}`}>
          {canShare && (
            <button type="button" onClick={share} disabled={!image} className="h-[52px] rounded-[14px] bg-[#F3E8D7] text-[#181714] text-[15px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60"><Share2 className="w-4 h-4" />{copy.share}</button>
          )}
          <button type="button" onClick={() => save("download")} disabled={!image}
            className={`h-[52px] rounded-[14px] text-[15px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60 ${canShare ? "bg-white/[0.08] border border-white/15 text-[#F3E8D7]" : "bg-[#F3E8D7] text-[#181714]"}`}><Download className="w-4 h-4" />{copy.save}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
