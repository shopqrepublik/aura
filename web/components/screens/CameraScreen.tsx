"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, X } from "lucide-react";
import { haptics } from "@/lib/haptics";
import { tt } from "@/lib/i18n";
import { CameraCancelled, openRearCamera } from "@/lib/camera";
import type { AppState } from "@/lib/app-state";

// "02 CAMERA" — bg/guide/shutter classNames mined from the HTML reference.
// Real capture logic ported from frontend/app.js (tryStartCamera +
// captureFrameBase64): getUserMedia -> <video> -> draw to a 512px-wide
// canvas -> JPEG base64, same as the old PWA sends to /v1/recognize.
//
// "Auto-capture on" in the reference copy is decorative — there is no
// client-side artwork detection here (that would need real computer vision
// running continuously, which is out of scope); capture is still a manual
// shutter tap, exactly like the old frontend. Flagged in the README as a
// label without behavior behind it, not silently implied as real.
const CAMERA_MESSAGES: Record<AppState["locale"], { denied: string; unavailable: string; retry: string }> = {
  en: { denied: "Camera access is off. Allow the camera for elyio.co in your browser settings, then try again.", unavailable: "The camera did not start. Another app may be using it.", retry: "Try again" },
  fr: { denied: "L’accès à la caméra est désactivé. Autorisez la caméra pour elyio.co dans les réglages du navigateur, puis réessayez.", unavailable: "La caméra n’a pas démarré. Une autre application l’utilise peut-être.", retry: "Réessayer" },
  "zh-Hans": { denied: "相机权限已关闭。请在浏览器设置中允许 elyio.co 使用相机，然后重试。", unavailable: "相机未能启动，可能正被其他应用使用。", retry: "重试" },
};

export default function CameraScreen({
  state,
  onCapture,
  onGoProgress,
  onGoHome,
  preview = false,
}: {
  state: AppState;
  onCapture: (imageBase64: string) => void;
  onGoProgress: () => void;
  onGoHome: () => void;
  // Static-mockup mode for the landing page's Screens showcase: never
  // requests camera permission just because the card scrolled into view.
  preview?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hasCamera, setHasCamera] = useState(false);
  const [cameraProblem, setCameraProblem] = useState<"denied" | "unavailable" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [flashing, setFlashing] = useState(false);

  useEffect(() => {
    if (preview) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    let acquiring = false;
    const video = videoRef.current;

    async function acquire() {
      if (acquiring || cancelled) return;
      acquiring = true;
      try {
        const s = await openRearCamera(() => cancelled);
        stream = s;
        // videoRef is safe to use unconditionally now — the <video> element
        // is always mounted (see render below), never conditionally swapped
        // in after this resolves, which used to leave the ref null here.
        if (video) {
          video.srcObject = s;
          const tryPlay = () => video.play().catch(() => {});
          tryPlay();
          // Some mobile browsers (notably iOS Safari) can reject the first
          // play() call made immediately after srcObject assignment, before
          // the track has actually negotiated a frame size. Retrying once
          // metadata is known is a normal recovery step, not a redesign.
          video.addEventListener("loadedmetadata", tryPlay, { once: true });
        }
        // The phone can take the camera away (a call, another app).
        s.getVideoTracks()[0]?.addEventListener("ended", resume, { once: true });
        setHasCamera(true);
        setCameraProblem(null);
      } catch (error) {
        if (cancelled || error instanceof CameraCancelled) return;
        setHasCamera(false);
        setCameraProblem((error as Error)?.name === "NotAllowedError" ? "denied" : "unavailable");
      } finally {
        acquiring = false;
      }
    }

    // Returning to the page: restart a camera the system stopped meanwhile.
    function resume() {
      if (cancelled || !stream || document.visibilityState !== "visible") return;
      if (stream.getVideoTracks()[0]?.readyState === "live") { void video?.play().catch(() => {}); return; }
      stream.getTracks().forEach((t) => t.stop());
      void acquire();
    }

    void acquire();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [preview, attempt]);

  useEffect(() => {
    haptics.detect();
  }, []);

  function captureFrameBase64(): string | null {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return null;
    canvas.width = 512;
    canvas.height = Math.round(512 * (video.videoHeight / video.videoWidth));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
  }

  function handleShutter() {
    haptics.shutter();
    setFlashing(true);
    setTimeout(() => setFlashing(false), 400);
    const frame = captureFrameBase64();
    if (frame) onCapture(frame);
  }

  const failed = state.scanStatus === "not_identified";
  const networkError = state.scanStatus === "network_error";
  const serviceError = state.scanStatus === "service_error";
  const scanning = state.scanStatus === "scanning";

  return (
    <div className="relative w-full h-full bg-[#0A0A0A] overflow-hidden">
      <div className="absolute inset-0">
        {/* Always mounted, even before the stream is ready — a conditional
            swap here left videoRef null exactly when getUserMedia resolved,
            so the stream never actually got attached to it. The gradient
            fallback now overlays it instead of replacing it. */}
        <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
        {!hasCamera && (
          <div className="absolute inset-0 w-full h-full bg-[radial-gradient(100%_100%_at_50%_40%,#8FA8C8_0%,#6B7EA8_25%,#4A5A85_55%,#1A2333_100%)] opacity-90" />
        )}
        <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_40%,#d6e8ff_0%,transparent_100%)] opacity-30 pointer-events-none" />
      </div>

      {flashing && <div className="absolute inset-0 bg-white animate-flash pointer-events-none z-30" />}

      {/* Same regression the "Scan next artwork" fix addressed on
          CardScreen: this used to be an icon with no visible label
          (aria-label only, invisible to a sighted user), which is exactly
          the kind of undiscoverable affordance that left people stuck
          without a way to reach Progress/Recap. The text makes the
          destination explicit instead of relying on an arrow glyph being
          self-evident on a first real visit. */}
      <button
        type="button"
        onClick={onGoProgress}
        aria-label="Visit progress"
        className="absolute top-[54px] left-4 z-20 h-9 pl-2.5 pr-3.5 rounded-full bg-black/40 backdrop-blur flex items-center gap-1.5"
      >
        <ArrowUp className="w-4 h-4 text-white" />
        <span className="text-[12px] font-semibold text-white tracking-[-0.01em]">{tt("progress_label", state.locale)}</span>
      </button>
      <button
        type="button"
        onClick={onGoHome}
        aria-label="Close"
        className="absolute top-[54px] right-4 z-20 w-9 h-9 rounded-full bg-black/40 backdrop-blur flex items-center justify-center"
      >
        <X className="w-4 h-4 text-white" />
      </button>

      <div className="relative z-10 pt-[54px] text-center">
        {scanning ? (
          <div
            style={{ fontFamily: "var(--font-editorial)" }}
            className="text-[19px] font-medium tracking-[-0.01em] text-[#F5EBDD] drop-shadow"
          >
            {tt("scanning", state.locale)}
          </div>
        ) : (
          <div className="text-[15px] font-[600] text-white tracking-[-0.01em] drop-shadow">
            {networkError
              ? tt("recognition_network_error", state.locale)
              : serviceError
                ? tt("recognition_service_error", state.locale)
              : failed
                ? tt("we_could_not_identify", state.locale)
                : tt("frame_artwork_fully", state.locale)}
          </div>
        )}
        <div className="mt-2 flex items-center justify-center gap-1.5 h-3">
          {scanning ? (
            <>
              <div className="w-[5px] h-[5px] rounded-full bg-[#F5E6B8] animate-scan-dot" style={{ animationDelay: "0ms" }} />
              <div className="w-[5px] h-[5px] rounded-full bg-[#F5E6B8] animate-scan-dot" style={{ animationDelay: "180ms" }} />
              <div className="w-[5px] h-[5px] rounded-full bg-[#F5E6B8] animate-scan-dot" style={{ animationDelay: "360ms" }} />
            </>
          ) : (
            <div className="text-[12px] text-white/60 font-medium">{tt("hold_steady", state.locale)}</div>
          )}
        </div>
      </div>

      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[264px] h-[352px] z-10">
        <div className={`absolute inset-0 border rounded-[8px] transition-colors ${scanning ? "border-[#F5E6B8]/40" : "border-white/15"}`} />
        <div
          className={`absolute -top-[1px] -left-[1px] w-8 h-8 border-t-[2.5px] border-l-[2.5px] rounded-tl-[10px] transition-colors ${scanning ? "border-[#F5E6B8] animate-scan-glow" : "border-white"}`}
        />
        <div
          className={`absolute -top-[1px] -right-[1px] w-8 h-8 border-t-[2.5px] border-r-[2.5px] rounded-tr-[10px] transition-colors ${scanning ? "border-[#F5E6B8] animate-scan-glow" : "border-white"}`}
          style={scanning ? { animationDelay: "0.4s" } : undefined}
        />
        <div
          className={`absolute -bottom-[1px] -left-[1px] w-8 h-8 border-b-[2.5px] border-l-[2.5px] rounded-bl-[10px] transition-colors ${scanning ? "border-[#F5E6B8] animate-scan-glow" : "border-white"}`}
          style={scanning ? { animationDelay: "0.8s" } : undefined}
        />
        <div
          className={`absolute -bottom-[1px] -right-[1px] w-8 h-8 border-b-[2.5px] border-r-[2.5px] rounded-br-[10px] transition-colors ${scanning ? "border-[#F5E6B8] animate-scan-glow" : "border-white"}`}
          style={scanning ? { animationDelay: "1.2s" } : undefined}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          {cameraProblem ? (
            <div role="alert" className="mx-4 mt-4 self-start rounded-2xl bg-black/65 px-4 py-4 text-center text-[13px] leading-snug text-white backdrop-blur">
              <p>{CAMERA_MESSAGES[state.locale][cameraProblem]}</p>
              <button type="button" onClick={() => { setCameraProblem(null); setAttempt((n) => n + 1); }} className="mt-3 h-10 rounded-full bg-[#F5E6B8] px-5 font-semibold text-[#181714]">{CAMERA_MESSAGES[state.locale].retry}</button>
            </div>
          ) : (<>
          {scanning ? (
            <div className="relative w-[52px] h-[52px] flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-[#F5E6B8]/20" />
              <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#F5E6B8] animate-scan-ring" />
              <div className="w-2 h-2 bg-[#F5E6B8] rounded-full" />
            </div>
          ) : (
            <div className="w-[52px] h-[52px] rounded-full border-2 border-white/30 flex items-center justify-center">
              <div className="w-2 h-2 bg-white rounded-full" />
            </div>
          )}
          </>)}
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />

      {(networkError || serviceError) && state.pendingRecognitionImageBase64 && (
        <div className="absolute left-1/2 bottom-[132px] -translate-x-1/2 z-20 flex flex-col items-center gap-1">
          <button type="button" onClick={() => onCapture(state.pendingRecognitionImageBase64 as string)} className="h-[38px] px-4 rounded-full bg-[#F5E6B8] text-[#181714] text-[13px] font-semibold shadow-[0_8px_24px_rgba(0,0,0,0.32)] active:scale-[0.98] transition-transform">
            {tt("retry_recognition", state.locale)}
          </button>
          {state.recognitionRequestId && <span className="text-[10px] text-white/70">{state.locale === "fr" ? "Référence" : state.locale === "zh-Hans" ? "参考" : "Reference"}: {state.recognitionRequestId.slice(-6).toUpperCase()}</span>}
        </div>
      )}

      <div className="absolute bottom-0 left-0 right-0 z-20 pb-[34px] pt-8 bg-gradient-to-t from-black/60 to-transparent flex flex-col items-center gap-6">
        <div className="flex items-center gap-12">
          <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-xl" />
          <button
            type="button"
            onClick={handleShutter}
            disabled={scanning}
            aria-label="Capture"
            className="w-[72px] h-[72px] rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,0.25),0_8px_24px_rgba(0,0,0,0.4)] flex items-center justify-center active:scale-95 transition-transform disabled:opacity-60"
          >
            <div className="w-[62px] h-[62px] rounded-full border border-black/10" />
          </button>
          <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-xl flex items-center justify-center" />
        </div>
      </div>
    </div>
  );
}
