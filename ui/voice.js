// Embedded in the standalone replay. No network calls, microphone activation,
// language pack installation or speech until an explicit action.
function createVoice({ onText, onState, onError, confirmOnline = text => window.confirm(text) }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  const supported = typeof Recognition === "function";
  const canSpeak = Boolean(synth?.getVoices && synth.speak && synth.cancel && window.SpeechSynthesisUtterance);
  const lang = "zh-CN";
  const noSpeech = "没有听清，请再说一次或输入文字。";
  const noVoice = "未找到合适的本机音色，请先在系统中安装语音包。";
  const onlineNotice = "本机中文识别不可用。允许浏览器使用可能联网的语音识别吗？" +
    "开启麦克风后，说话内容可能会传给浏览器的语音服务。连续对话会多次识别。仅本页有效，取消后可直接打字。";
  let onlineAllowed = false;
  let failedLocal = false;
  let active = null;

  // Retire callbacks before aborting. Some engines synchronously fire onend
  // during cancellation, others deliver stale results after a new turn starts.
  function stop() {
    const old = active;
    if (!old) return;
    active = null;
    clearTimeout(old.timer);
    old.cleanup?.();
    try {
      if (old.started) old.input?.abort();
      if (old.output) synth.cancel();
    } catch { /* the engine may already have stopped */ }
    onState("idle");
  }

  function begin(state) {
    stop();
    const turn = { state };
    active = turn;
    onState(state);
    return turn;
  }

  function fail(turn, text) {
    if (active !== turn) return;
    stop();
    onError(text);
  }

  async function listen() {
    if (document.hidden) return false;
    if (!supported) {
      onError("此浏览器不支持语音识别，请输入文字。");
      return false;
    }
    const turn = begin("listening");
    try {
      const input = turn.input = new Recognition();
      input.lang = lang;
      input.continuous = false;
      input.interimResults = false;
      input.maxAlternatives = 1;
      let local = !failedLocal && "processLocally" in input;
      if (local && typeof Recognition.available === "function") {
        try {
          turn.timer = setTimeout(() => fail(turn, "检查本地语音服务超时，请重试。"), 6000);
          local = await Recognition.available({ langs: [lang], processLocally: true }) === "available";
        } catch {
          local = false;
        } finally {
          clearTimeout(turn.timer);
        }
      }
      if (active !== turn || document.hidden) return false;
      if (local) {
        input.processLocally = true;
        local = input.processLocally === true;
      }
      if (!local && !onlineAllowed) {
        const approved = await confirmOnline(onlineNotice);
        if (active !== turn || document.hidden) return false;
        if (approved !== true) {
          fail(turn, "未开启联网识别，可以直接输入指令。");
          return false;
        }
        onlineAllowed = true;
      }
      input.onresult = event => {
        if (active !== turn || document.hidden) return;
        const result = event.results[event.resultIndex ?? 0];
        if (!result?.isFinal) return;
        const text = result[0]?.transcript?.trim();
        stop();
        if (text) onText(text);
        else onError(noSpeech);
      };
      input.onend = () => fail(turn, noSpeech);
      input.onnomatch = input.onend;
      input.onerror = event => {
        if (active !== turn) return;
        if (local && event.error === "language-not-supported") {
          failedLocal = true;
          fail(turn, "本机缺少中文识别包。再次点击麦克风可选择联网识别。");
          return;
        }
        const message = {
          "no-speech": noSpeech,
          "not-allowed": "未获麦克风权限，请允许访问或输入文字。",
          "service-not-allowed": "浏览器不允许使用语音服务，请输入文字。",
          "audio-capture": "无法使用麦克风，请检查输入设备。",
          "language-not-supported": "浏览器不支持中文识别，请输入文字。",
          network: "语音识别服务连接失败，请重试或输入文字。"
        };
        fail(turn, message[event.error] || "语音识别中断，请再试一次。");
      };
      turn.timer = setTimeout(() => fail(turn, noSpeech), 20000);
      turn.started = true;
      input.start();
      return true;
    } catch {
      fail(turn, "无法启动语音识别，请检查浏览器权限或输入文字。");
      return false;
    }
  }

  function speak(text) {
    if (document.hidden || !text?.trim()) return false;
    if (!canSpeak) {
      onError("此浏览器不支持朗读。");
      return false;
    }
    const turn = begin("speaking");
    // Keep utterances short enough for engines with per-utterance limits.
    const chunks = text.trim().match(/[^。！？!?\n]{1,96}[。！？!?\n]?|[。！？!?\n]{1,96}/gu)
      .map(part => part.trim()).filter(Boolean);
    let index = 0;
    function next() {
      if (active !== turn) return;
      if (document.hidden || index === chunks.length) return stop();
      try {
        const utterance = new window.SpeechSynthesisUtterance(chunks[index++]);
        utterance.voice = turn.voice;
        utterance.lang = turn.voice.lang;
        if (!utterance.voice?.localService) return fail(turn, noVoice);
        turn.output = utterance;
        utterance.onend = () => {
          if (active !== turn || turn.output !== utterance) return;
          turn.output = null;
          clearTimeout(turn.timer);
          next();
        };
        utterance.onerror = () => {
          if (turn.output === utterance) fail(turn, "本机朗读中断，请重试。");
        };
        turn.timer = setTimeout(utterance.onerror, 60000);
        synth.speak(utterance);
      } catch {
        fail(turn, "无法启动本机朗读。");
      }
    }
    function chooseVoice() {
      if (active !== turn || turn.voice) return;
      try {
        const voices = synth.getVoices().filter(voice => voice.localService === true);
        const zh = voices.find(v => /^zh[-_]CN/i.test(v.lang)) ||
          voices.find(v => /^(zh|cmn)([-_]|$)/i.test(v.lang));
        const en = voices.find(v => /^en([-_]|$)/i.test(v.lang));
        turn.voice = /\p{Script=Han}/u.test(text) ? zh : en || zh;
        if (!turn.voice) return;
        clearTimeout(turn.timer);
        turn.cleanup();
        next();
      } catch {
        fail(turn, noVoice);
      }
    }
    // Some browsers populate the voice list only after the first call.
    turn.cleanup = () => synth.removeEventListener?.("voiceschanged", chooseVoice);
    turn.timer = setTimeout(() => fail(turn, noVoice), 1600);
    synth.addEventListener?.("voiceschanged", chooseVoice);
    chooseVoice();
    return active === turn;
  }

  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  window.addEventListener("pagehide", stop);
  return { supported, canSpeak, listen, speak, stop, get state() { return active?.state || "idle"; } };
}
