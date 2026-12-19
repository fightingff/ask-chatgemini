const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const source = fs.readFileSync(require("node:path").join(__dirname, "../ui/voice.js"), "utf8");
const local = { lang: "zh-CN", localService: true };
const remote = { lang: "zh-CN", localService: false };

function setup({ available = "available", confirm = () => true, voices = [remote, local], supported = true } = {}) {
  const inputs = [], spoken = [], states = [], errors = [], texts = [], prompts = [];
  const timers = new Set();
  const document = Object.assign(new EventTarget(), { hidden: false });
  class Recognition {
    processLocally = false;
    static available = () => available;
    constructor() { inputs.push(this); }
    start() { this.running = true; }
    abort() { this.running = false; this.onend(); }
    emit(transcript, isFinal = true) {
      this.onresult({ results: [{ 0: { transcript }, isFinal }] });
    }
  }
  const synth = Object.assign(new EventTarget(), {
    voices,
    getVoices() { return this.voices; },
    speak(utterance) { spoken.push(utterance); },
    cancel() { spoken.at(-1)?.onerror(); }
  });
  const window = new EventTarget();
  if (supported) Object.assign(window, {
    webkitSpeechRecognition: Recognition, speechSynthesis: synth,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } }
  });
  const create = vm.runInNewContext(source + "\ncreateVoice", {
    window, document,
    setTimeout(fn) { timers.add(fn); return fn; },
    clearTimeout(fn) { timers.delete(fn); }
  });
  const voice = create({
    onText: v => texts.push(v), onError: v => errors.push(v), onState: v => states.push(v),
    confirmOnline: message => { prompts.push(message); return confirm(); }
  });
  return { voice, inputs, spoken, states, errors, texts, prompts, synth, document, timers };
}

test("local recognition listens once and drops partial, duplicate and stale callbacks", async () => {
  const { voice, inputs, prompts, texts, states, errors, timers } = setup();
  assert.equal(voice.state, "idle");
  assert.equal(inputs.length, 0);
  await voice.listen();
  assert.equal(inputs[0].processLocally, true);
  assert.equal(inputs[0].lang, "zh-CN");
  assert.equal(inputs[0].continuous, false);
  assert.equal(prompts.length, 0);
  inputs[0].emit("上一", false);
  inputs[0].emit(" 上一步 ");
  inputs[0].emit("下一步");
  assert.deepEqual(texts, ["上一步"]);
  assert.deepEqual(states, ["listening", "idle"]);
  assert.equal(inputs[0].running, false);
  assert.deepEqual(errors, []);
  assert.equal(timers.size, 0);
});

test("remote-capable recognition requires consent, remembered only in this controller", async () => {
  const { voice, inputs, prompts } = setup({ available: "downloadable", confirm: () => prompts.length > 1 });
  assert.equal(await voice.listen(), false);
  assert.equal(inputs[0].running, undefined);
  assert.match(prompts[0], /语音服务/);
  assert.equal(await voice.listen(), true);
  assert.equal(inputs[1].processLocally, false);
  await voice.listen();
  assert.equal(prompts.length, 2);
  assert.equal(inputs[1].running, false);
  assert.equal(inputs[2].running, true);
});

test("hiding or cancelling during confirmation cannot start the microphone later", async () => {
  let resolve;
  const { voice, inputs, document } = setup({
    available: "unavailable", confirm: () => new Promise(r => { resolve = r; })
  });
  const pending = voice.listen();
  await Promise.resolve();
  document.hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  resolve(true);
  assert.equal(await pending, false);
  assert.equal(voice.state, "idle");
  assert.equal(inputs[0].running, undefined);
});

test("input and local readback interrupt one another without processing stale results", async () => {
  const { voice, inputs, spoken, texts, errors, timers } = setup();
  await voice.listen();
  assert.equal(voice.speak("第一句。第二句。"), true);
  assert.equal(inputs[0].running, false);
  inputs[0].emit("暂停");
  assert.deepEqual(texts, []);
  assert.equal(spoken[0].voice, local);
  spoken[0].onend();
  assert.equal(spoken[1].text, "第二句。");
  await voice.listen();
  spoken[1].onend();
  assert.equal(voice.state, "listening");
  inputs[1].onerror({ error: "not-allowed" });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /麦克风权限/);
  assert.equal(timers.size, 0);
});

test("remote-only voice never receives text, even after a delayed voiceschanged event", () => {
  const { voice, spoken, synth, timers, errors } = setup({ voices: [remote] });
  voice.speak("私有消息");
  assert.equal(spoken.length, 0);
  [...timers][0]();
  assert.match(errors[0], /本机/);
  synth.voices = [local];
  synth.dispatchEvent(new Event("voiceschanged"));
  assert.equal(spoken.length, 0);
  assert.equal(voice.state, "idle");
});

test("unavailable APIs give text fallback without throwing", async () => {
  const { voice, errors } = setup({ supported: false });
  assert.equal(voice.supported, false);
  assert.equal(voice.canSpeak, false);
  assert.equal(await voice.listen(), false);
  assert.equal(voice.speak("测试"), false);
  assert.equal(errors.length, 2);
});

test("speech skips blank paragraphs and waits for first available local voice", () => {
  const { voice, spoken, synth, timers } = setup({ voices: [] });
  voice.speak("长回复。\n\n第二段");
  synth.voices = [local];
  synth.dispatchEvent(new Event("voiceschanged"));
  assert.equal(spoken[0].text, "长回复。");
  spoken[0].onend();
  assert.equal(spoken[1].text, "第二段");
  spoken[1].onend();
  assert.equal(voice.state, "idle");
  assert.equal(timers.size, 0);
});

test("timed-out availability check cannot start a stale recognition", async () => {
  let resolve;
  const { voice, timers, inputs } = setup({ available: new Promise(r => { resolve = r; }) });
  const pending = voice.listen();
  [...timers][0]();
  resolve("available");
  assert.equal(await pending, false);
  assert.equal(voice.state, "idle");
  assert.equal(inputs[0].running, undefined);
});
