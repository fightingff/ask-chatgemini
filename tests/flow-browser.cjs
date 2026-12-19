// Run with node --test tests/flow-browser.cjs and Playwright available to Node.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright');

const repo = path.join(__dirname, '..');

test('live file replay follows new stages while preserving history, focus, and pictures', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gemini-flow-ui-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'flow.html');
  const picture = path.join(dir, 'test.png');
  fs.writeFileSync(picture, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=', 'base64'));
  function append(site, title, message, ...extra) {
    execFileSync(process.env.PYTHON || 'python3', ['-B', path.join(repo, 'scripts', 'flow_view.py'),
      file, site, title, '--message-file', '-', ...extra], {input: message});
  }
  const url = pathToFileURL(file).href;
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 390, height: 800}, reducedMotion: 'reduce'});
  const requests = [], errors = [];
  page.on('request', r => requests.push(new URL(r.url()).pathname.split('/').pop()));
  page.on('pageerror', e => errors.push(String(e)));
  const original = '请看图片。\n' + '用于检查窄屏阅读位置的一行。\n'.repeat(24);
  append('codex', '发出图片', original, '--attachment', picture, '--edge', '图片');
  await page.goto(url);
  const probes = () => requests.filter(name => name === 'flow-version.js').length;
  await page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/flow-version.js'));
  assert.ok(probes() >= 1);
  assert.equal(requests.filter(name => name === 'flow.js').length, 0);
  assert.equal(await page.locator('#attachments img').evaluate(img => img.naturalWidth), 1);
  for (const width of [390, 1100]) {
    await page.setViewportSize({width, height: 800});
    // The photo and the last line must be reachable without the dock covering the reading area.
    assert.ok(await page.locator('#attachments img').evaluate(img => {
      let reader = img.parentElement;
      while (reader && !['auto', 'scroll'].includes(getComputedStyle(reader).overflowY)) reader = reader.parentElement;
      if (!reader) return false;
      reader.scrollTop = reader.scrollHeight;
      const photo = img.getBoundingClientRect(), area = reader.getBoundingClientRect();
      const controls = document.querySelector('#replay-dock').getBoundingClientRect();
      return photo.top >= area.top && photo.bottom <= area.bottom + 1 && area.bottom <= controls.top + 1;
    }), 'attachment remains visible above controls at width ' + width);
  }
  await page.setViewportSize({width: 390, height: 800});

  append('gemini', '读图回复', '已读到图片。', '--edge', '回复');
  await page.getByText('已读到图片。', {exact: true}).waitFor();
  assert.ok(requests.includes('flow-step.js'));
  assert.ok(!requests.includes('flow.js'), 'a short reply should not reread earlier images');
  assert.equal(await page.locator('#signal-deck').getAttribute('data-stream'), 'inbound');
  assert.equal(await page.locator('#attachments img').count(), 0);
  await page.locator('#steps button').first().click();
  await page.locator('#steps button').first().focus();
  await page.evaluate(() => {
    window.viewed = {picture: document.querySelector('#attachments img'), focus: document.activeElement};
  });
  for (let i = 2; i < 10; i++) append('codex', '检查 ' + i, '详情 ' + i, '--status', i === 9 ? 'done' : 'running');
  await page.waitForFunction(() => document.querySelectorAll('#steps button').length === 10);
  assert.ok(requests.includes('flow.js'), 'catch up from the full recording after missing multiple steps');
  assert.deepEqual(await page.evaluate(() => [
    document.querySelector('#attachments img') === window.viewed.picture,
    document.activeElement === window.viewed.focus,
    document.querySelector('#stage-body').textContent,
    document.querySelector('#next').disabled,
    document.documentElement.scrollWidth <= innerWidth,
  ]), [true, true, original, false, true]);
  await page.locator('#steps button').nth(5).click();
  const error = await page.locator('#steps').evaluate(track => {
    const a = track.querySelector('.active').getBoundingClientRect(), b = track.getBoundingClientRect();
    return Math.abs((a.left + a.right - b.left - b.right) / 2);
  });
  assert.ok(error <= 2, 'selected node is centered on mobile');
  assert.equal(await page.evaluate(() => {
    const observer = new MutationObserver(() => {});
    observer.observe(document.querySelector('#steps'), {subtree: true, attributeFilter: ['aria-pressed']});
    document.querySelector('#next').click();
    const count = observer.takeRecords().length;
    observer.disconnect();
    return count;
  }), 2, 'only the former and current buttons change their pressed state');
  assert.equal(await page.locator('#latest').isVisible(), true);
  await page.locator('#latest').click();
  assert.equal(await page.locator('#latest').isVisible(), false);
  assert.equal(await page.locator('#stage-body').textContent(), '详情 9');
  assert.equal(await page.locator('#next').isDisabled(), true);
  assert.equal(await page.locator('#steps.is-transmitting').count(), 0);
  assert.deepEqual(errors, []);
});

test('missed or stale incremental files recover while a selected reply stays readable', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gemini-flow-recover-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'flow.html');
  const delta = path.join(dir, 'flow-step.js');
  const source = path.join(dir, 'writer');
  fs.mkdirSync(source);
  function append(message, status = 'running') {
    execFileSync(process.env.PYTHON || 'python3', ['-B', path.join(repo, 'scripts', 'flow_view.py'),
      path.join(source, 'flow.html'), 'gemini', '读回', '--message-file', '-', '--status', status], {input: message});
  }
  function publish() {
    // Offer the new revision only after arranging the intended failure on the live copy.
    for (const name of ['flow.js', 'flow-version.js']) {
      const pending = path.join(dir, name + '.new');
      fs.copyFileSync(path.join(source, name), pending);
      fs.renameSync(pending, path.join(dir, name));
    }
  }
  append('最初消息');
  fs.copyFileSync(path.join(source, 'flow.html'), file);
  publish();
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined});
  t.after(() => browser.close());
  const page = await browser.newPage({reducedMotion: 'reduce'});
  const requests = [];
  page.on('request', req => requests.push(new URL(req.url()).pathname.split('/').pop()));
  await page.goto(pathToFileURL(file).href);
  await page.getByText('最初消息', {exact: true}).waitFor();
  append('有待选取的正文');
  const stale = fs.readFileSync(path.join(source, 'flow-step.js'));
  publish();
  await page.getByText('有待选取的正文', {exact: true}).waitFor();
  assert.ok(requests.includes('flow.js'));
  await page.locator('#stage-body').evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  append('更新后的正文', 'done');
  fs.writeFileSync(delta, stale);
  publish();
  await page.waitForFunction(() => document.querySelectorAll('#steps button').length === 3);
  assert.equal(await page.evaluate(() => getSelection().toString()), '有待选取的正文');
  assert.equal(await page.locator('#stage-body').innerText(), '有待选取的正文');
  assert.equal(requests.filter(name => name === 'flow.js').length, 2);
  await page.locator('#next').click();
  assert.equal(await page.locator('#stage-body').innerText(), '更新后的正文');
});

test('short desktop replay has finite motion, directional feedback and independent controls', async t => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1280, height: 840}});
  await page.goto(pathToFileURL(path.join(repo, 'docs', 'flow.html')).href);
  await page.locator('[data-mode="ask"]').click();
  assert.equal(await page.locator('#steps.is-transmitting').count(), 0);
  assert.equal(await page.locator('.rail #play').count(), 0);
  const {rail, first, last} = await page.locator('#steps').evaluate(el => ({
    rail: el.getBoundingClientRect().width,
    first: el.firstElementChild.getBoundingClientRect().left,
    last: el.lastElementChild.getBoundingClientRect().right,
  }));
  assert.ok(last - first < rail * .75);
  const arrows = () => page.evaluate(() => [
    document.querySelector('#bridge-direction').textContent,
    document.querySelector('#steps .active .step-junction').textContent,
  ]);
  assert.deepEqual(await arrows(), ['→', '→']);
  await page.locator('#next').click();
  assert.deepEqual(await arrows(), ['←', '←']);
  assert.equal(await page.locator('#signal-deck').getAttribute('data-stream'), 'inbound');
  assert.equal(await page.locator('#steps.is-transmitting').count(), 1);
  await page.waitForFunction(() => !document.querySelector('#steps.is-transmitting'));
  await page.locator('#play').click();
  assert.equal(await page.locator('#play').getAttribute('aria-pressed'), 'true');
  await page.locator('#play').click();
  assert.equal(await page.locator('#steps.is-transmitting').count(), 0);
  await page.locator('#play').click();
  await page.waitForFunction(() => document.querySelector('#next').disabled);
  assert.equal(await page.locator('#play').getAttribute('aria-pressed'), 'false');
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.locator('#previous').click();
  assert.equal(await page.locator('#steps.is-transmitting').count(), 0);
});
