// Camera selection and recovery, with Chromium's fake camera behind the real
// getUserMedia API. CAMERA_TEST_URL defaults to http://localhost:3100.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = process.env.CAMERA_TEST_URL || "http://localhost:3100";
const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });

// A phone with a front and a rear camera, and a laptop with a webcam.
async function open(device, { errors = [], locale = "en" } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["camera"] });
  await context.route((url) => url.hostname !== "localhost", (route) => route.abort());
  await context.addInitScript(({ device, errors }) => {
    localStorage.setItem("elyio-google-consent", "denied");
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__opened = []; window.__errors = errors; window.__streams = [];
    navigator.mediaDevices.getUserMedia = async ({ video }) => {
      const id = video?.deviceId?.exact;
      const error = window.__errors.shift();
      if (error) throw new DOMException("test", error);
      const facing = id === "rear" || (device === "phone" && video?.facingMode) ? "rear" : device === "laptop" ? "webcam" : "front";
      const stream = await real({ video: true });
      const track = stream.getVideoTracks()[0], settings = track.getSettings();
      track.getSettings = () => ({ ...settings, facingMode: { rear: "environment", front: "user" }[facing] });
      window.__opened.push(facing); window.__streams.push(stream);
      return stream;
    };
    navigator.mediaDevices.enumerateDevices = async () => device === "laptop"
      ? [{ kind: "videoinput", deviceId: "webcam", label: "Integrated Webcam" }]
      : [{ kind: "videoinput", deviceId: "front", label: "camera2 1, facing front" }, { kind: "videoinput", deviceId: "rear", label: "camera2 0, facing back" }];
  }, { device, errors });
  const page = await context.newPage();
  await page.goto(`${baseUrl}/visit?locale=${locale}`);
  const opened = () => page.evaluate(() => window.__opened);
  const playing = () => page.waitForFunction(() => { const video = document.querySelector("video"); return video?.videoWidth > 0 && !video.paused && video.srcObject.getVideoTracks()[0].readyState === "live"; }, null, { timeout: 8000 });
  return { context, page, opened, playing };
}

{
  const t = await open("phone");
  await t.playing();
  assert.deepEqual(await t.opened(), ["rear"], "a phone opens the rear camera, once");
  // The system takes the camera away; it must come back on its own.
  await t.page.evaluate(() => { const track = window.__streams[0].getVideoTracks()[0]; track.stop(); track.dispatchEvent(new Event("ended")); });
  await t.page.waitForFunction(() => window.__opened.length === 2);
  await t.playing();
  await t.page.evaluate(() => { window.__streams[1].getVideoTracks()[0].stop(); document.dispatchEvent(new Event("visibilitychange")); });
  await t.page.waitForFunction(() => window.__opened.length === 3);
  await t.playing();
  assert.deepEqual(await t.opened(), ["rear", "rear", "rear"], "recovery uses the rear camera");
  await t.context.close();
}
{
  const t = await open("phone", { errors: ["NotReadableError", "AbortError"] });
  await t.playing();
  assert.deepEqual(await t.opened(), ["rear"], "a briefly busy rear camera is retried, not replaced by the front one");
  await t.context.close();
}
{
  const t = await open("phone-opening-front");
  await t.playing();
  assert.equal((await t.opened()).at(-1), "rear", "a wrongly opened front camera is replaced by the rear one");
  await t.context.close();
}
{
  const t = await open("laptop");
  await t.playing();
  assert.deepEqual(await t.opened(), ["webcam"], "a laptop uses its webcam");
  await t.context.close();
}
for (const [locale, text, retry] of [["en", "Camera access is off", "Try again"], ["fr", "L’accès à la caméra est désactivé", "Réessayer"], ["zh-hans", "相机权限已关闭", "重试"]]) {
  const t = await open("phone", { errors: ["NotAllowedError"], locale });
  await t.page.getByText(text).waitFor();
  assert.deepEqual(await t.opened(), [], `${locale}: a refusal is explained, not worked around`);
  await t.page.getByRole("button", { name: retry }).click();
  await t.playing();
  assert.deepEqual(await t.opened(), ["rear"], `${locale}: trying again works`);
  await t.context.close();
}
{
  const t = await open("phone", { errors: Array(4).fill("NotReadableError") });
  await t.page.getByText("The camera did not start").waitFor();
  assert.deepEqual(await t.opened(), [], "a camera that stays busy is reported");
  await t.context.close();
}
await browser.close();
console.log("camera-regression: PASS");
