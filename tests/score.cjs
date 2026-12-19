// No speakers, audio device, server or microphone. Exercise the real Web Audio
// graph through PCM rendered in memory, including effects and limiting.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

async function setup(t) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || undefined,
    args: ["--mute-audio"],
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ permissions: [], offline: true });
  await page.evaluate(() => {
    window.renders = [];
    window.AudioContext = class Silent extends OfflineAudioContext {
      constructor() {
        super(2, 48000 * 3, 48000);
        renders.push(this);
      }
      status = "suspended";
      get state() {
        return this.status;
      }
      async resume() {
        this.status = "running";
      }
      async suspend() {
        this.status = "suspended";
      }
      async close() {
        this.status = "closed";
      }
    };
  });
  await page.addScriptTag({ path: path.resolve(__dirname, "../ui/score.js") });
  return page;
}

test("duel score starts on demand, pauses while hidden, releases resources and rejects stale starts", async (t) => {
  const page = await setup(t);
  const states = await page.evaluate(async () => {
    const score = createDuelScore();
    score.cue({ index: 2 });
    score.charge(1);
    score.burst(1);
    const states = [renders.length];
    const pending = score.enable();
    score.disable();
    states.push(await pending, renders[0].state);
    states.push(await score.enable(), await score.enable(), renders.length);
    for (const hidden of [true, false]) {
      Object.defineProperty(document, "hidden", { value: hidden, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
      states.push(renders[1].state);
    }
    score.dispose();
    states.push(await score.enable());
    return states;
  });
  assert.deepEqual(states, [0, false, "closed", true, true, 2, "suspended", "running", false]);
  await page.waitForFunction(() => renders.every((context) => context.state === "closed"), null, {
    timeout: 2000,
  });
});

test("stereo cues, held charge and impact are audible, distinct and bounded under repeated input", async (t) => {
  const page = await setup(t);
  const stats = await page.evaluate(async () => {
    const buffers = [];
    for (const effect of ["bed", "local", "web", "resolve", "charge", "burst"]) {
      const score = createDuelScore();
      if (!(await score.enable())) throw Error("missing audio graph");
      for (let i = 0; i < 20; i++) {
        if (["local", "web", "resolve"].includes(effect))
          score.cue({ index: i, web: effect === "web", final: effect === "resolve" });
        if (effect === "charge") score.charge(i / 12);
        if (effect === "burst") {
          score.charge(NaN);
          score.cue({ index: 3 });
          score.burst(4);
        }
      }
      const buffer = await renders.at(-1).startRendering();
      score.dispose();
      const l = buffer.getChannelData(0),
        r = buffer.getChannelData(1);
      const prev = buffers.at(-1);
      let peak = 0,
        energy = 0,
        stereo = 0,
        delta = 0;
      for (let i = 0; i < l.length; i++) {
        peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
        energy += l[i] ** 2 + r[i] ** 2;
        stereo += (l[i] - r[i]) ** 2;
        if (prev) delta += (l[i] - prev.l[i]) ** 2;
      }
      buffers.push({ effect, l, peak, rms: Math.sqrt(energy / (2 * l.length)), stereo, delta });
    }
    return buffers.map(({ l, ...stats }) => stats);
  });
  for (const s of stats) {
    t.diagnostic(s.effect + " peak " + s.peak.toFixed(3) + ", RMS " + s.rms.toFixed(3));
    assert.ok(s.peak < 0.245 && s.rms > 0.004 && s.rms < 0.09);
    assert.ok(s.stereo > 1);
    if (s.effect !== "bed") assert.ok(s.delta > 0.1);
  }
});
