// Shared by the text bar, the command samples and final speech transcripts.
// The model has no access to executable code or to a host/browser bridge.
const command = document.getElementById("command");
const mic = document.getElementById("mic");
const read = document.getElementById("read");
const send = document.getElementById("send-command");
const guide = document.getElementById("guide");
const response = document.getElementById("response");
const clearFilter = document.getElementById("clear-filter");
let responseTimer;
let filtered = null,
  actor = null;
function visibleFlow() {
  return filtered || flows[currentMode];
}
function say(message, audible = false, spoken = message) {
  clearTimeout(responseTimer);
  response.textContent = message;
  response.hidden = false;
  responseTimer = setTimeout(() => (response.hidden = true), message.length > 24 ? 5800 : 3200);
  if (audible) voice.speak(spoken);
}
const talk = document.getElementById("talk");
const hangup = document.getElementById("hangup");
let talking = false,
  listenTimer,
  deadline;
function endConversation() {
  clearTimeout(listenTimer);
  clearTimeout(deadline);
  talking = false;
  hangup.hidden = true;
  voice.stop();
}
function listenAgain() {
  clearTimeout(listenTimer);
  if (!talking || document.hidden) return;
  listenTimer = setTimeout(() => {
    if (talking && !document.hidden && voice.state === "idle") voice.listen();
  }, 550);
}
const voice = createVoice({
  onText: (text) => executeCommand(text, true),
  onError: (message) => {
    endConversation();
    say(message);
  },
  onState(state) {
    deck.dataset.voice = state;
    updateScene();
    if (state === "idle") listenAgain();
    mic.setAttribute("aria-pressed", String(state === "listening"));
    mic.title = state === "listening" ? "停止听写" : "点击说一句";
    read.setAttribute("aria-pressed", String(state === "speaking"));
    read.title = state === "speaking" ? "停止朗读" : "朗读这一步";
    command.placeholder =
      state === "listening"
        ? "正在听，请说一句…"
        : state === "speaking"
          ? "正在朗读，点喇叭停止"
          : "试试「为什么改主意」";
  },
});

talk.onclick = () => {
  guide.close();
  if (!voice.supported || !voice.canSpeak) {
    say("当前浏览器不支持双向语音，可以直接输入指令。");
    command.focus();
    return;
  }
  talking = true;
  hangup.hidden = false;
  deadline = setTimeout(() => {
    endConversation();
    say("本次连续对话已结束");
  }, 90000);
  voice.listen();
};
hangup.onclick = () => {
  endConversation();
  say("连续对话已结束");
};
window.addEventListener("pagehide", endConversation);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) endConversation();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") endConversation();
});
function applyFilter(site) {
  const previous = visibleFlow()[currentStep];
  const list = flows[currentMode];
  const subset = site ? list.filter((s) => s.site === site) : null;
  if (subset && !subset.length) return false;
  stopPlayback();
  closeSources();
  actor = site;
  filtered = subset;
  clearFilter.hidden = !actor;
  clearFilter.textContent = (site === web ? "Gemini" : hostName) + " ×";
  clearFilter.setAttribute("aria-label", "恢复全部步骤");
  rebuildTrack(Math.max(0, visibleFlow().indexOf(previous)));
  return true;
}
function jump(index) {
  stopPlayback();
  selectStep(index, true);
}
function currentText() {
  return stageBody.textContent || stageTitle.textContent;
}
function executeCommand(raw, audible = false) {
  if (!audible && talking) endConversation();
  voice.stop();
  const text = raw.trim();
  if (!text) return;
  const { action, value } = interpretIntent(text.replace(/antigravity|安提格拉维蒂/gi, "Codex"));
  const reply = (message, spoken = message) =>
    say(audible ? "「" + text.slice(0, 28) + "」 " + message : message, audible, spoken);
  if (/^(?:打开|进入)?(?:交锋)?剧场[。！!]?$/u.test(text)) {
    endConversation();
    cinema.start();
    return;
  }
  if (routeInquiry(text, audible, reply)) return;
  const flow = visibleFlow();
  const describe = () => visibleFlow()[currentStep].site + " · " + stageTitle.textContent;
  switch (action) {
    case "help":
      endConversation();
      stopPlayback();
      guide.showModal();
      return;
    case "read":
      stopPlayback();
      voice.speak(currentText());
      return;
    case "stopVoice":
      endConversation();
      say("已停止语音");
      return;
    case "pause":
      stopPlayback();
      return reply("已暂停");
    case "play":
      if (playButton.disabled) return reply("当前只有一步");
      if (playbackTimer === null) playButton.click();
      return reply("正在播放");
    case "first":
    case "last":
    case "next":
    case "prev":
    case "step": {
      const i =
        action === "first"
          ? 0
          : action === "last"
            ? flow.length - 1
            : action === "next"
              ? currentStep + 1
              : action === "prev"
                ? currentStep - 1
                : value - 1;
      if (i < 0 || i >= flow.length) return reply(i < 0 ? "已经是第一步" : "当前只有 " + flow.length + " 步");
      jump(i);
      if (action === "first" && /播放|再播/.test(text) && !playButton.disabled) playButton.click();
      return reply(describe());
    }
    case "round": {
      // A round begins at a confirmed outgoing message, excluding preparation
      // and local verification steps, which have no transfer edge.
      const source = flows[currentMode];
      const starts = source.filter((s) => s.site === local && s.edge);
      if (!starts[value - 1]) return reply("当前记录有 " + starts.length + " 轮已发送的问题");
      if (actor) applyFilter(null);
      jump(source.indexOf(starts[value - 1]));
      const playing = /(播|放|play)/i.test(text) && !nextButton.disabled;
      if (playing) playButton.click();
      return reply((playing ? "开始播放第" : "已跳到第") + value + " 轮");
    }
    case "speed":
      rateIndex = rates.indexOf(value);
      showSpeed();
      return reply("已切换到 " + value + " 倍速");
    case "all":
      applyFilter(null);
      return reply("显示全部步骤");
    case "gemini":
    case "codex": {
      const name = action === "gemini" ? "Gemini" : hostName;
      if (!applyFilter(action === "gemini" ? web : local)) return reply("还没有 " + name + " 的记录");
      return reply(
        "只看 " + name + " · " + visibleFlow().length + " 步",
        /怎么说|说了什么|什么意见|what did/i.test(text) ? currentText() : "现在只看 " + name,
      );
    }
    case "status":
      return reply("第 " + (currentStep + 1) + " 步，共 " + flow.length + " 步 · " + describe());
    case "summary": {
      if (evidence?.state === "running") return reply("任务进行中，还没有最终结论");
      if (evidence?.state === "blocked") return reply("任务受阻，最后一步记录了原因");
      if (actor) applyFilter(null);
      jump(visibleFlow().length - 1);
      return reply(
        currentMode === "review" ? "最终方案 · " + stageTitle.textContent : "已打开最后一步",
        currentText(),
      );
    }
    case "focus":
    case "scene":
      if (deck.hidden !== (action === "focus")) focusMode.click();
      return reply(deck.hidden ? "已进入专注阅读" : "已显示双星");
    case "spin":
    case "freeze":
    case "zoomIn":
    case "zoomOut":
    case "reset": {
      if (deck.hidden) focusMode.click();
      if (!updateScene.act(action)) return reply("此环境无法绘制 3D 场景");
      return reply(
        {
          spin: "已开启自转",
          freeze: "已固定视角",
          zoomIn: "已拉近",
          zoomOut: "已拉远",
          reset: "视角已复位",
        }[action],
      );
    }
    case "ask":
    case "work":
    case "files":
    case "review":
      if (evidence) return reply("正在查看本地记录，不能切换到演示");
      renderMode(action);
      return reply("已打开" + document.querySelector('[data-mode="' + action + '"]').textContent + "示例");
    default:
      return reply("没听懂，试试「下一步」或「帮助」");
  }
}

document.getElementById("command-form").onsubmit = (e) => {
  e.preventDefault();
  if (e.isComposing) return;
  const text = command.value;
  command.value = "";
  send.hidden = true;
  executeCommand(text);
};
command.oninput = () => (send.hidden = !command.value.trim());
mic.onclick = () => {
  if (talking || voice.state === "listening") {
    endConversation();
    return;
  }
  stopPlayback();
  response.hidden = true;
  if (!voice.supported) command.focus();
  voice.listen();
};
read.onclick = () => executeCommand(voice.state === "speaking" ? "停止朗读" : "朗读");
clearFilter.onclick = () => executeCommand("显示所有");
document.getElementById("help").onclick = () => {
  endConversation();
  stopPlayback();
  guide.showModal();
};
document.getElementById("dismiss").onclick = () => guide.close();
for (const text of [
  "打开剧场",
  "他们为什么改主意",
  "有哪些风险",
  "还有什么没验证",
  "查找 绿边",
  "下一处",
  "对照",
  "返回原处",
  "播放第二轮",
  "只看 Gemini 的回复",
  "显示所有",
  "最终结论是什么",
  "现在到哪一步了",
  "朗读当前消息",
  "一点五倍速",
  "下一步",
  "专注阅读",
  "显示双星",
  "放大",
  "缩小",
  "停止旋转",
  "转起来",
  "重置视角",
]) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.onclick = () => {
    guide.close();
    executeCommand(text);
  };
  document.getElementById("samples").append(button);
}
