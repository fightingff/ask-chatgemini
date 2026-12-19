// Run alongside the existing live recording tests with Playwright available.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const url = pathToFileURL(path.join(__dirname, '..', 'docs', 'flow.html')).href;

test('review playback is offline, keyboard accessible and sized for narrow panels', async t => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined});
  t.after(() => browser.close());
  const page = await browser.newPage({reducedMotion: 'reduce'});
  const errors = [];
  page.on('request', request => { if (!request.url().startsWith('file:')) errors.push(request.url()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  assert.equal(await page.locator('#steps button').count(), 5);
  assert.equal(await page.locator('#status').textContent(), '离线示例');
  assert.ok(await page.locator('#compare').isVisible());
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#progress').inputValue(), '2');
  assert.match(await page.locator('.variant.chosen').textContent(), /通高绿边/);
  await page.keyboard.press('ArrowRight');
  assert.match(await page.locator('.variant.chosen').textContent(), /两格短边/);
  await page.locator('#speed').click();
  assert.equal(await page.locator('#speed').textContent(), '1.5×');
  await page.locator('#play').click();
  await page.locator('#progress').press('End');
  assert.ok(await page.locator('#next').isDisabled());
  assert.equal(await page.locator('#play').getAttribute('aria-pressed'), 'false');
  assert.match(await page.locator('#stage-body').textContent(), /计时测试还没有做/);
  for (const [width, height] of [[320, 568], [390, 820], [610, 1050], [800, 660], [1280, 800]]) {
    await page.setViewportSize({width, height});
    const bounds = await page.evaluate(() => {
      const stage = document.querySelector('#current-stage').getBoundingClientRect();
      const controls = document.querySelector('#replay-dock').getBoundingClientRect();
      return [document.documentElement.scrollWidth <= innerWidth, stage.height > 100,
        stage.bottom <= controls.top + 1, controls.bottom <= innerHeight + 1];
    });
    assert.deepEqual(bounds, [true, true, true, true], 'fits ' + width);
  }
  await page.goto(url + '?mode=ask');
  assert.equal(await page.locator('#steps button').count(), 3);
  assert.ok(await page.locator('#compare').isHidden());
  assert.deepEqual(errors, []);
});

test('extra details are readable without replacing the original message', async t => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url + '?mode=work');
  const message = await page.locator('#stage-body').textContent();
  await page.locator('#play').click();
  await page.locator('#inspection summary').click();
  await page.waitForFunction(() => document.querySelector('#play').getAttribute('aria-pressed') === 'false');
  assert.equal(await page.locator('#stage-body').textContent(), message);
  assert.match(await page.locator('#facts').textContent(), /文件名/);
  await page.locator('#next').click();
  assert.equal(await page.locator('#inspection').getAttribute('open'), null);
});

test('reading mode keeps the selected message and leaves room for a longer reply', async t => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 390, height: 810}});
  await page.goto(url);
  const focus = page.locator('#focus-mode');
  const stage = page.locator('#current-stage');
  const deck = page.locator('#signal-deck');
  await page.locator('#next').click();
  const before = await stage.boundingBox();
  const message = await page.locator('#stage-body').textContent();
  await page.locator('#play').click();
  await focus.click();
  assert.ok(await deck.isHidden());
  assert.equal(await page.locator('#play').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('#stage-body').textContent(), message);
  assert.ok((await stage.boundingBox()).height > before.height + 100);
  await page.locator('#next').click();
  await focus.click();
  assert.ok(await deck.isVisible());
  assert.equal(await deck.getAttribute('data-stream'), 'outbound');
  assert.equal(await page.locator('#progress').inputValue(), '3');
  assert.equal(await page.locator('#latest').isVisible(), false);
  await page.locator('#progress').press('End');
  assert.equal(await page.locator('#bridge-direction').isVisible(), false);
  assert.equal(await page.locator('#steps.is-transmitting').count(), 0);
});
