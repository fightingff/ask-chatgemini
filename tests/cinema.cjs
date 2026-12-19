// Test the assembled, offline panel and a recording produced by the real writer.
// All recognition is synthetic. There is no device, network or speaker access.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFileSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const repo = path.resolve(__dirname, "..");

async function open(t, { file = path.join(repo, "docs", "flow.html"), query = "", software = true } = {}) {
  const browser = await chromium.launch({ args: ["--mute-audio"] });
  const page = await browser.newPage({
    offline: true,
    permissions: [],
    reducedMotion: "reduce",
    viewport: { width: 900, height: 650 },
  });
  const errors = [];
  t.after(async () => {
    await browser.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(7500);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("download", () => errors.push("unexpected download"));
  await page.route("**/*", (route) => {
    if (route.request().url().startsWith("file:")) return route.continue();
    errors.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript((force2D) => {
    if (force2D) {
      const context = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type.includes("webgl") ? null : context.call(this, type, ...args);
      };
    }
    let fullscreen = null;
    Object.defineProperties(document, {
      fullscreenEnabled: { value: true },
      fullscreenElement: { get: () => fullscreen },
      exitFullscreen: {
        value: async () => {
          fullscreen = null;
        },
      },
    });
    Element.prototype.requestFullscreen = async function () {
      fullscreen = this;
    };
    class Recognition {
      processLocally = false;
      start() {
        window.fakeMic = this;
      }
      abort() {
        window.fakeMic = null;
      }
    }
    for (const [key, value] of Object.entries({
      webkitSpeechRecognition: Recognition,
      SpeechRecognition: Recognition,
      speechSynthesis: undefined,
      AudioContext: undefined,
      webkitAudioContext: undefined,
      MediaRecorder: undefined,
    }))
      Object.defineProperty(window, key, { value });
  }, software);
  await page.goto(pathToFileURL(file).href + query);
  return page;
}

async function selected(page, step) {
  const state = await page.evaluate(() => {
    const $ = (id) => document.getElementById(id);
    return {
      slider: Number($("progress").value),
      ruler: Array.from($("film-ruler").children, (b,i) => b.getAttribute("aria-current") === "true" ? i+1 : 0).filter(Boolean),
      synced: $("film-title").textContent === $("stage-title").textContent,
    };
  });
  assert.deepEqual(state, { slider: step, ruler: [step], synced: true });
}

test("voice opens a shared timeline, keyboard playback and clean view return to the same step", async (t) => {
  const page = await open(t);
  assert.ok(await page.evaluate(() => SpeechRecognition.name === "Recognition" && !window.speechSynthesis));
  await page.locator("#mic").click();
  await page.evaluate(() =>
    fakeMic.onresult({ results: [{ isFinal: true, 0: { transcript: "打开剧场。" } }] }),
  );
  const cinema = page.locator("#cinema");
  assert.ok(await cinema.isVisible());
  assert.equal(await page.evaluate(() => !!window.fakeMic), false);
  await page.keyboard.press("ArrowRight");
  await selected(page, 2);
  await page.keyboard.press("3");
  assert.equal(await page.locator('[data-shot="2"]').getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Space");
  assert.equal(await page.locator("#film-play").getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("#play").getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Space");
  assert.equal(await page.locator("#film-play").getAttribute("aria-pressed"), "false");
  await page.keyboard.press("h");
  // Let the browser clear focus from controls that clean view has hidden.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await page.locator("#film-title").isHidden());
  await page.keyboard.press("h");
  assert.ok(await page.locator("#film-title").isVisible());
  await page.keyboard.press("h");
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("#film-title").isVisible());
  await page.locator("#cine-web").click();
  await selected(page, 4);
  await page.locator("#screen").click();
  assert.ok(await page.evaluate(() => Boolean(document.fullscreenElement)));
  await page.locator("#film-more").click();
  assert.equal(await page.evaluate(() => document.fullscreenElement), null);
  assert.ok(await cinema.isHidden());
  assert.equal(await page.locator("#cosmos canvas").count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.id), "current-stage");
  await page.keyboard.press("ArrowLeft");
  await page.evaluate(() => document.documentElement.requestFullscreen());
  await page.locator("#launch-film").click();
  await selected(page, 3);
  assert.equal(await page.locator("[data-shot='0']").getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Escape");
  assert.ok(await cinema.isHidden());
  assert.ok(await page.evaluate(() => Boolean(document.fullscreenElement)));
  await page.locator("#next").click();
  assert.equal(await page.locator("#progress").inputValue(), "4");
});

test("Esc returns to the active evidence and preserves the original reading position", async (t) => {
  const page = await open(t);
  await page.locator("#steps button").nth(3).click();
  await page.locator("[data-kind=turn]").click();
  const original = await page.locator("#stage-body mark").textContent();
  await page.locator("#launch-film").click();
  await selected(page, 3);
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("#sources").isVisible());
  assert.equal(await page.locator("#stage-body mark").textContent(), original);
  await page.locator("#source-back").click();
  assert.equal(await page.locator("#progress").inputValue(), "4");
});

test("cinema fits portrait and landscape, nested export cannot steal timeline shortcuts", async (t) => {
  const page = await open(t, { query: "?view=cinema" });
  assert.equal(await page.locator("#cinema").getAttribute("data-renderer"), "2d");
  for (const [width, height] of [
    [320, 568],
    [393, 852],
    [844, 390],
    [768, 1024],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    const clipped = await page.evaluate(() => {
      const keys = [
        "#leave",
        "#nucleus",
        "#film-play",
        "#film-clean",
        "#film-title",
        "#film-more",
        "#film-ruler",
      ];
      return keys.filter((id) => {
        const { left, right, top, bottom, width, height } = document.querySelector(id).getBoundingClientRect();
        return !width || !height || left < -1 || right > innerWidth + 1 || top < -1 || bottom > innerHeight + 1;
      });
    });
    assert.deepEqual(clipped, [], String(width));
  }
  await page.locator("#soundtrack").click();
  assert.equal(await page.locator("#soundtrack").getAttribute("aria-pressed"), "false");
  assert.ok(await page.locator("#film-notice").isVisible());
  await page.locator("#make-reel").click();
  assert.ok(await page.locator("#film-export").isVisible());
  await page.keyboard.press("ArrowRight");
  await selected(page, 1);
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("#film-export").isHidden());
  assert.ok(await page.locator("#cinema").isVisible());
  await page.locator("#leave").click();
  await page.locator('[data-mode="ask"]').click();
  await page.locator("#launch-film").click();
  assert.ok(await page.locator("#make-reel").isHidden());
  assert.equal(await page.locator("#film-ruler button").count(), 3);
});

test("automatic backend, context loss recovery and a held core produce a single jump", async (t) => {
  const page = await open(t, { software: false, query: "?view=cinema" });
  const cinema = page.locator("#cinema");
  const backend = await cinema.getAttribute("data-renderer");
  t.diagnostic("selected renderer: " + backend);
  assert.ok(["webgl", "2d"].includes(backend));
  if (backend === "webgl") {
    await page.locator("#cosmos canvas").evaluate((el) => el.dispatchEvent(new Event("webglcontextlost")));
  }
  assert.equal(await cinema.getAttribute("data-renderer"), "2d");
  const canvas = page.locator("#cosmos canvas");
  assert.equal(await canvas.count(), 1);
  assert.ok(
    await canvas.evaluate((el) => {
      const pixels = el.getContext("2d").getImageData(0, Math.floor(el.height * 0.45), el.width, 1).data;
      return new Set(pixels).size > 10;
    }),
  );
  const core = page.locator("#nucleus"),
    box = await core.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForFunction(
    () => Number(document.querySelector("#nucleus").style.getPropertyValue("--hold")) > 0.4,
  );
  await selected(page, 1);
  await page.mouse.up();
  await selected(page, 2);
  assert.equal(await core.evaluate((el) => el.classList.contains("charging")), false);
});

test("a private recording ignores demo deep links, follows appends and never opens export", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cinema-fixture-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "flow.html");
  function append(site, title, message, ...options) {
    execFileSync(
      process.env.PYTHON || "python3",
      ["-B", path.join(repo, "scripts", "flow_view.py"), file, site, title, "--message-file", "-", ...options],
      { input: message },
    );
  }
  append("antigravity", "发出问题", "模拟本地内容", "--edge", "问题");
  const page = await open(t, { file, query: "?mode=review&view=cinema" });
  assert.ok(await page.locator("#cinema").isHidden());
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator("#launch-film").click();
  assert.equal(await page.locator("#film-who").textContent(), "Antigravity");
  assert.ok(await page.locator("#make-reel").isHidden());
  await page.evaluate(() => document.querySelector("#make-reel").click());
  assert.ok(await page.locator("#film-export").isHidden());
  const message = "模拟正文 <img src=x onerror=alert(1)> </script> 🪐";
  append("gemini", "读到回复", message, "--edge", "回复", "--status", "done");
  await page.locator("#film-ruler button").nth(1).waitFor();
  await selected(page, 2);
  assert.equal(await page.locator("#film-line").textContent(), message);
  assert.equal(await page.locator("#film-line img").count(), 0);
  await page.locator("#film-more").click();
  assert.equal(await page.locator("#stage-body").textContent(), message);
  await page.locator("#command").fill("只看 Gemini 的回复");
  await page.locator("#command").press("Enter");
  await page.locator("#launch-film").click();
  await selected(page, 1);
  assert.ok(await page.locator("#film-play").isDisabled());
  assert.ok(await page.locator("#cine-local").isDisabled());
  assert.ok(await page.locator("#make-reel").isHidden());
});
