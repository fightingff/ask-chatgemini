const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs"),
  os = require("node:os");
const repo = path.resolve(__dirname, "..");
test("offline demo, prompt choices, keyboard controls, languages and narrow viewports", async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (req) => {
    if (!req.url().startsWith("file:")) errors.push(req.url());
  });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text) => (window.pasted = text) },
    }),
  );
  const go = async (file) => page.goto(pathToFileURL(path.resolve(repo, "docs", file)).href);
  await go("index.html");
  assert.equal(await page.locator(".ctas a.demo").getAttribute("href"), "flow.html?view=cinema");
  assert.equal(await page.locator(".voice-tip").getAttribute("href"), "flow.html");
  assert.equal(await page.locator(".ctas a:not(.demo)").getAttribute("href"), "#install");
  await page.locator("button.primary").click();
  assert.match(await page.evaluate(() => window.pasted), /fightingff\/ask-chatgemini/);
  await page.locator(".choice").last().click();
  assert.match(await page.locator("#quote").textContent(), /选了 B/);
  await page.click("#next");
  await page.click("#auto");
  assert.equal(await page.locator("#count").textContent(), "04 / 04");
  await page.click("#next");
  await page.click("#auto");
  await page.click("#auto");
  assert.equal(await page.locator("#count").textContent(), "02 / 04");
  for (const lang of ["zh-CN", "en"]) {
    assert.equal(await page.locator("html").getAttribute("lang"), lang);
    for (const width of [320, 390, 650, 768, 810, 1024, 1440]) {
      await page.setViewportSize({ width, height: 840 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.equal(
        await page.evaluate(
          () => document.querySelector(".ctas").scrollWidth <= document.querySelector(".ctas").clientWidth,
        ),
        true,
      );
    }
    const prompts = [];
    for (const b of await page.locator(".presets button").all()) {
      await b.click();
      await page.locator("[data-copy=task]").click();
      const v = await page.evaluate(() => window.pasted);
      assert.match(v, /^\$ask-chatgemini /);
      prompts.push(v);
    }
    assert.equal(new Set(prompts).size, 4);
    await page.click("#recipes [data-host=antigravity]");
    assert.equal(await page.locator("[data-host=antigravity][aria-pressed=true]").count(), 2);
    assert.equal(await page.locator("#command").textContent(), "/ask-chatgemini");
    await page.locator("[data-copy=task]").click();
    assert.match(await page.evaluate(() => window.pasted), /^\/ask-chatgemini /);
    await page.locator("button.primary").click();
    const request = await page.evaluate(() => window.pasted);
    assert.equal(request, await page.locator("#installtext").textContent());
    assert.match(request, /python3 scripts\/install_antigravity\.py/);
    const tag = (await page.locator(".version").getAttribute("href")).split("/").at(-1);
    assert.match(tag, /^v[0-9]+[.][0-9]+[.][0-9]+$/);
    assert.ok(request.includes(tag));
    assert.match(request, /Chrome/);
    assert.match(await page.locator("#browser-help").textContent(), /Settings → Browser/);
    for (const width of [320, 390, 820, 1440]) {
      await page.setViewportSize({ width, height: 840 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    await page.click("#lang");
    assert.equal(await page.locator("#command").textContent(), "/ask-chatgemini");
    await page.click("#install [data-host=codex]");
    assert.equal(await page.locator("#command").textContent(), "$ask-chatgemini");
    assert.equal(await page.locator("#app-guide").isVisible(), false);
  }
  await go("review.html");
  await page.locator(".option").first().press("Enter");
  assert.equal(await page.locator("#result").isVisible(), true);
  await page.locator(".sample button").first().click();
  assert.match(await page.evaluate(() => window.pasted), /skill-installer/);
  await go("index.html");
  await page.evaluate(() =>
    Object.defineProperty(navigator.clipboard, "writeText", {
      value: async () => {
        throw Error("Denied");
      },
    }),
  );
  await page.locator("button.primary").click();
  assert.equal(await page.locator("dialog").isVisible(), true);
  assert.match(await page.locator("textarea").inputValue(), /skill-installer/);
  assert.deepEqual(errors, []);
});
test("standalone public replay navigates without the private flow or network", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "share-review-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const run = (script, ...args) =>
    execFileSync(process.env.PYTHON || "python3", ["-B", path.resolve(repo, "scripts", script), ...args]);
  const src = path.join(tmp, "flow.html"),
    dst = path.join(tmp, "public.html");
  run("flow_view.py", src, "codex", "private-name");
  run("flow_view.py", src, "gemini", "private-name", "--status", "done");
  run("share_review.py", src, dst);
  assert.ok(!fs.readFileSync(dst, "utf8").includes("private-name"));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  const requests = [],
    errors = [];
  page.on("request", (req) => requests.push(req.url()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(pathToFileURL(dst).href);
  await page.keyboard.press("ArrowRight");
  assert.match(await page.locator("#who").textContent(), /Gemini/);
  await page.locator(".step").first().click();
  assert.match(await page.locator("#who").textContent(), /Codex/);
  assert.deepEqual(requests, [pathToFileURL(dst).href]);
  assert.deepEqual(errors, []);
});
