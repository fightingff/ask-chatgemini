// Exercise the assembled, standalone page. Keep the browser offline and replace
// both speech APIs before any page script runs, including in recorded sessions.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const repo = path.resolve(__dirname, '..');

function mockSpeech() {
  const mock = window.mockSpeech = {sessions: [], spoken: [], canceled: 0};
  class Recognition {
    processLocally = false;
    static async available() { return 'available'; }
    start() { mock.sessions.push(this); }
    abort() { this.onend?.(); }
    emit(transcript, isFinal = true) {
      this.onresult({results: [{0: {transcript}, isFinal}]});
    }
  }
  class Utterance { constructor(text) { this.text = text; } }
  const synth = {
    getVoices: () => [{lang: 'zh-CN', localService: false}, {lang: 'zh-CN', localService: true}],
    speak: utterance => mock.spoken.push(utterance),
    cancel: () => mock.canceled++
  };
  for (const [name, value] of Object.entries({
    SpeechRecognition: Recognition, webkitSpeechRecognition: Recognition,
    speechSynthesis: synth, SpeechSynthesisUtterance: Utterance
  })) Object.defineProperty(window, name, {value});
}

async function openPanel(t, file = path.join(repo, 'docs', 'flow.html')) {
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined});
  const errors = [];
  t.after(async () => {
    await browser.close();
    assert.deepEqual(errors, []);
  });
  const page = await browser.newPage({reducedMotion: 'reduce', permissions: []});
  page.setDefaultTimeout(10000);
  await page.addInitScript(mockSpeech);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    if (route.request().url().startsWith('file:')) return route.continue();
    errors.push(route.request().url());
    return route.abort();
  });
  await page.goto(pathToFileURL(file).href);
  return page;
}

async function command(page, text) {
  const input = page.locator('#command');
  await input.fill(text);
  await input.press('Enter');
  assert.equal(await input.inputValue(), '');
}

async function progress(page, position, total) {
  const slider = page.locator('#progress');
  assert.equal(await slider.inputValue(), String(position));
  assert.equal(await slider.getAttribute('max'), String(total));
  assert.equal(await page.locator('#steps button').count(), total);
  assert.equal(await page.locator('#steps button[aria-pressed=true]').count(), 1);
  assert.equal(await page.locator('#steps button').nth(position - 1).getAttribute('aria-pressed'), 'true');
}

test('intent commands filter real playback, restore full rounds and reject ambiguous input', async t => {
  const page = await openPanel(t);
  const play = page.locator('#play');
  await command(page, '只看 Gemini 的回复');
  await progress(page, 1, 2);
  assert.equal(await page.locator('#steps .web').count(), 2);
  await command(page, '两倍速');
  assert.equal(await page.locator('#speed').textContent(), '2×');
  await command(page, '继续播放');
  assert.equal(await play.getAttribute('aria-pressed'), 'true');
  await page.waitForFunction(() => document.querySelector('#next').disabled);
  await progress(page, 2, 2);
  assert.equal(await play.getAttribute('aria-pressed'), 'false');
  const reply = await page.locator('#stage-body').textContent();
  await command(page, '显示所有');
  await progress(page, 4, 5);
  assert.equal(await page.locator('#stage-body').textContent(), reply);
  await command(page, '只看 Gemini');
  await command(page, '播放第二轮');
  await progress(page, 3, 5);
  assert.ok(await page.locator('#clear-filter').isHidden());
  assert.equal(await play.getAttribute('aria-pressed'), 'true');
  await command(page, '暂停');
  assert.equal(await play.getAttribute('aria-pressed'), 'false');
  await command(page, '不要跳到下一步');
  await command(page, '只看 Codex 和 Gemini');
  await command(page, '第九十九步');
  await progress(page, 3, 5);
  await command(page, '最终结论是什么');
  await progress(page, 5, 5);
  assert.equal(await page.evaluate(() => mockSpeech.sessions.length + mockSpeech.spoken.length), 0);
});

test('drag and model commands control the same camera, even after reading mode', async t => {
  const page = await openPanel(t);
  const canvas = page.locator('#signal-canvas');
  const view = () => canvas.evaluate(el => el.dataset.view.split(',').map(Number));
  const initial = await view();
  assert.deepEqual(initial, [0, 0, 1]);
  const {x, y, width, height} = await canvas.boundingBox();
  await page.mouse.move(x + width * .3, y + height * .35);
  await page.mouse.down();
  await page.mouse.move(x + width * .4, y + height * .5, {steps: 5});
  await page.mouse.up();
  const [yaw, pitch] = await view();
  assert.ok(yaw !== 0 && pitch !== 0);
  await command(page, '放大一点');
  assert.ok((await view())[2] > 1);
  await command(page, '重置视角');
  assert.deepEqual(await view(), initial);
  await command(page, '专注阅读');
  assert.ok(await canvas.isHidden());
  await command(page, '让双星转起来');
  assert.ok(await canvas.isVisible());
  assert.equal(await page.locator('#spin').getAttribute('aria-pressed'), 'true');
  await command(page, '停止旋转');
  assert.equal(await page.locator('#spin').getAttribute('aria-pressed'), 'false');
  await command(page, '缩小');
  assert.ok((await view())[2] < 1);
  await page.locator('#home-view').click();
  assert.deepEqual(await view(), initial);
});

test('speech takes one final transcript, acknowledges it locally and reads the selected reply', async t => {
  const page = await openPanel(t);
  assert.equal(await page.evaluate(() => mockSpeech.sessions.length), 0);
  await page.locator('#mic').click();
  await page.waitForFunction(() => mockSpeech.sessions.length === 1);
  assert.ok(await page.evaluate(() => mockSpeech.sessions[0].processLocally));
  await page.evaluate(() => mockSpeech.sessions[0].emit('下一步', false));
  await progress(page, 1, 5);
  await page.evaluate(() => {
    mockSpeech.sessions[0].emit('下一步。');
    mockSpeech.sessions[0].emit('下一步。');
  });
  await progress(page, 2, 5);
  const spoken = await page.evaluate(() => mockSpeech.spoken.map(u => [u.text, u.voice.localService]));
  assert.equal(spoken.length, 1);
  assert.match(spoken[0][0], /Gemini/);
  assert.equal(spoken[0][1], true);
  await page.evaluate(() => mockSpeech.spoken[0].onend());
  await page.locator('#read').click();
  assert.equal(await page.locator('#read').getAttribute('aria-pressed'), 'true');
  const start = await page.evaluate(() => mockSpeech.spoken.at(-1).text);
  assert.ok(start.length > 0 && (await page.locator('#stage-body').textContent()).startsWith(start));
  await page.locator('#read').click();
  assert.equal(await page.locator('#read').getAttribute('aria-pressed'), 'false');
  assert.ok(await page.evaluate(() => mockSpeech.canceled > 0));
});

test('Antigravity recording keeps filtered updates and commands usable on a narrow panel', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ask-antigravity-ui-'));
  const file = path.join(dir, 'flow.html');
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  function append(site, title, ...args) {
    execFileSync(process.env.PYTHON || 'python3', ['-B', path.join(repo, 'scripts', 'flow_view.py'),
      file, site, title, '--message-file', '-', ...args], {input: title});
  }
  append('antigravity', '准备连接');
  append('local', '首轮发问', '--edge', '提问');
  append('gemini', '第一轮回答', '--edge', '回复');
  const page = await openPanel(t, file);
  assert.equal(await page.locator('#host-name').textContent(), 'Antigravity');
  assert.ok(await page.locator('#demo-tools').isHidden());
  await command(page, '只看 Antigravity');
  await progress(page, 1, 2);
  for (const [width, height] of [[320, 568], [390, 844], [768, 680]]) {
    await page.setViewportSize({width, height});
    await page.locator('#command').fill('测试输入较长的面板操作指令');
    const fits = await page.evaluate(() => {
      const rect = s => document.querySelector(s).getBoundingClientRect();
      return document.documentElement.scrollWidth <= innerWidth &&
        rect('#command').width > 0 && rect('#clear-filter').right <= innerWidth &&
        rect('#current-stage').bottom <= rect('#replay-dock').top + 1 &&
        rect('#replay-dock').bottom <= innerHeight + 1;
    });
    assert.ok(fits, 'controls fit while filtering at width ' + width);
  }
  await command(page, '只看 Gemini 的回复');
  await progress(page, 1, 1);
  append('local', '本地复核');
  append('local', '第二轮追问', '--edge', '追问');
  append('gemini', '第二轮回答', '--edge', '回复', '--status', 'done');
  await page.getByText('第二轮回答', {exact: true}).last().waitFor();
  await progress(page, 2, 2);
  assert.match(await page.locator('#stage-label').textContent(), /Gemini → Antigravity/);
  await command(page, '跳到第二轮');
  await progress(page, 5, 6);
  assert.equal(await page.locator('#stage-body').textContent(), '第二轮追问');
  await command(page, '问答模式');
  await progress(page, 5, 6);
});

test('hands-free mode reopens after a local response and hangup rejects stale results', async t => {
  const page = await openPanel(t);
  await page.locator('#help').click();
  await page.locator('#talk').click();
  await page.waitForFunction(() => mockSpeech.sessions.length === 1);
  const hangup = page.locator('#hangup');
  assert.ok(await hangup.isVisible());
  await page.evaluate(() => mockSpeech.sessions[0].emit('只看 Gemini 的回复'));
  await progress(page, 1, 2);
  assert.equal(await page.locator('#mic').getAttribute('aria-pressed'), 'false');
  await page.evaluate(() => mockSpeech.spoken.at(-1).onend());
  await page.waitForFunction(() => mockSpeech.sessions.length === 2);
  await page.evaluate(() => mockSpeech.sessions[1].emit('下一步'));
  await progress(page, 2, 2);
  await hangup.click();
  assert.ok(await hangup.isHidden());
  await page.evaluate(() => {
    mockSpeech.spoken.at(-1).onend();
    mockSpeech.sessions[1].emit('上一条');
  });
  await progress(page, 2, 2);
  assert.equal(await page.locator('#mic').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('#read').getAttribute('aria-pressed'), 'false');
});
