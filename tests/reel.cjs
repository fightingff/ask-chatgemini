// Run with node --test tests/reel.cjs and the isolated Playwright runtime.
// No microphone, display permission, downloads or network are needed.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

async function setup(t) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  const page = await browser.newPage({ offline: true, permissions: [] });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (!r.url().startsWith("blob:")) errors.push(r.url());
  });
  page.on("download", () => errors.push("unexpected download"));
  t.after(async () => {
    await browser.close();
    assert.deepEqual(errors, []);
  });
  await page.addScriptTag({ content: fs.readFileSync(path.resolve(__dirname, "../ui/reel.js"), "utf8") });
  await page.evaluate(() => {
    const capture = HTMLCanvasElement.prototype.captureStream;
    window.tracks = [];
    HTMLCanvasElement.prototype.captureStream = function (...args) {
      const stream = capture.apply(this, args);
      tracks.push(...stream.getTracks());
      return stream;
    };
    window.source = document.createElement("canvas");
    source.width = 720;
    source.height = 850;
  });
  return page;
}

test("reel stops every track on cancel, hidden page and render failures", async (t) => {
  const page = await setup(t);
  const result = await page.evaluate(async () => {
    const reel = createDuelReel({ canvas: source, onFrame() {} });
    const reason = (promise) =>
      promise.then(
        () => "resolved",
        (e) => e.name,
      );
    const first = reason(reel.record());
    const busy = await reason(reel.record());
    reel.cancel();
    const second = reason(reel.record());
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
    const error = await reason(
      createDuelReel({
        canvas: source,
        onFrame() {
          throw Error("no frame");
        },
      }).record(),
    );
    const media = window.MediaRecorder;
    window.MediaRecorder = undefined;
    const none = createDuelReel({ canvas: source, onFrame() {} });
    window.MediaRecorder = media;
    return [
      await first,
      busy,
      await second,
      error,
      tracks.map((t) => t.readyState),
      none.supported,
      await reason(none.record()),
    ];
  });
  assert.deepEqual(result, [
    "AbortError",
    "Error",
    "AbortError",
    "Error",
    ["ended", "ended", "ended"],
    false,
    "Error",
  ]);
});

test("a real silent recording decodes in portrait with five ordered shots", { timeout: 45000 }, async (t) => {
  const page = await setup(t);
  const data = await page.evaluate(async () => {
    const ctx = source.getContext("2d");
    const shots = new Set(),
      progress = [];
    const reel = createDuelReel({
      canvas: source,
      onFrame({ index, phase, time }) {
        if (!(phase >= 0 && phase <= 1 && time >= 0)) throw Error("frame out of bounds");
        shots.add(index);
        ctx.fillStyle = "#090d23";
        ctx.fillRect(0, 0, 720, 850);
        ctx.fillStyle = "#8deeee";
        ctx.fillRect(0, 420, 720 * phase, 8);
      },
      onProgress: (value) => progress.push(value),
    });
    const blob = await reel.record();
    const video = document.createElement("video");
    const url = URL.createObjectURL(blob);
    try {
      await new Promise((resolve, reject) => {
        video.onloadeddata = resolve;
        video.onerror = () => reject(Error(video.error.message));
        video.src = url;
      });
      return {
        size: blob.size,
        type: blob.type,
        shots: [...shots],
        width: video.videoWidth,
        height: video.videoHeight,
        tracks: tracks.map((t) => [t.kind, t.readyState]),
        first: progress[0],
        last: progress.at(-1),
        ordered: progress.every((p, i) => !i || p >= progress[i - 1]),
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  });
  assert.match(data.type, /^video\/(?:mp4|webm)/);
  assert.ok(data.size > 10000);
  assert.deepEqual(data.shots, [0, 1, 2, 3, 4]);
  assert.deepEqual([data.width, data.height], [720, 1280]);
  assert.deepEqual([data.first, data.last, data.ordered], [0, 1, true]);
  assert.deepEqual(data.tracks, [["video", "ended"]]);
});
