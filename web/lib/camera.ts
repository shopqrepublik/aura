"use client";

export class CameraCancelled extends Error {}

const BUSY_RETRY_MS = [300, 700, 1500];
// Android labels look like "camera2 0, facing back"; iOS translates them.
const REAR_LABEL = /back|rear|environment|arri[eè]re|trasera|posteriore|r[uü]ck|后|後|задн/i;

const stop = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());
const errorName = (error: unknown) => (error as Error)?.name;

/**
 * Opens the rear camera. A temporarily busy camera is retried, never replaced
 * by "any camera": on a phone that is the selfie camera. Only a device without
 * a rear camera (a laptop) gets the one it has.
 */
export async function openRearCamera(isCancelled: () => boolean): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("No camera API", "NotFoundError");

  const open = async (video: MediaTrackConstraints) => {
    for (let retry = 0; ; retry += 1) {
      if (isCancelled()) throw new CameraCancelled();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
        if (isCancelled()) { stop(stream); throw new CameraCancelled(); }
        return stream;
      } catch (error) {
        const busy = errorName(error) === "NotReadableError" || errorName(error) === "AbortError";
        if (!busy || retry >= BUSY_RETRY_MS.length) throw error;
        await new Promise((resolve) => setTimeout(resolve, BUSY_RETRY_MS[retry]));
      }
    }
  };

  // `ideal`, not `exact`: some browsers reject an exact rear-lens request even
  // when a usable camera exists. Exactly one stream in the normal case: iOS
  // Safari shows a blank preview when two are opened in quick succession.
  const stream = await open({ facingMode: { ideal: "environment" } });
  const track = stream.getVideoTracks()[0];
  if (track?.getSettings().facingMode === "environment" || REAR_LABEL.test(track?.label || "")) return stream;
  // Some browsers do not report which way a camera faces; names are readable
  // now that access is granted.
  const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
  const rear = devices.find((device) => device.kind === "videoinput" && REAR_LABEL.test(device.label));
  if (!rear) return stream;
  stop(stream); // most phones cannot run two cameras at once
  return open({ deviceId: { exact: rear.deviceId } });
}
