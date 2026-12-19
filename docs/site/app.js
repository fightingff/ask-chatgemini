"use strict";
const one = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
let english = new URLSearchParams(location.search).get("lang") === "en";
const tr = (zh, en) => (english ? en : zh);
const install = () =>
  tr(
    "用 $skill-installer 从 https://github.com/fightingff/ask-chatgemini 安装技能，分支 main，路径 .，安装名 ask-chatgemini。",
    "Use $skill-installer to install https://github.com/fightingff/ask-chatgemini with --ref main --path . --name ask-chatgemini.",
  );
const recipes = [
  [
    ["两轮交叉评审", "Cross-review"],
    ["用反例检查双方的首选", "Challenge both answers"],
    [
      "做两轮交叉评审。自动保存时显示 A「保存」还是 B「已保存」？只发送这道虚构题和相关追问，先独立判断，再请 Gemini 用断网举反例，最后给一句文案和一个验收办法。不读取项目。",
      "Compare “Save” and “Saved” for an autosaving app. Choose independently, then have Gemini challenge the choice with a network outage. Return the copy and one test. Only send this fictional task and the follow-up. Do not read project files.",
    ],
    ["只用虚构题目 · 两轮", "Fictional task · 2 rounds"],
  ],
  [
    ["设计复查", "Design review"],
    ["让 Gemini 复查修改效果", "Check a design change"],
    [
      "只发送我提供的两张脱敏演示截图。你与 Gemini 分别判断哪一版更容易找到选中项，核对读数，再请它在原对话举一个窄屏反例。不要修改文件。",
      "Only send the two anonymized demo screenshots I provide. Independently compare how easy it is to spot a selected item, verify a visible detail, then ask Gemini to challenge the pick on a narrow screen. Do not modify files.",
    ],
    ["需要两张脱敏截图", "Attach two redacted images"],
  ],
  [
    ["代码验证", "Code check"],
    ["把真实测试结果带回原对话", "Follow up with test evidence"],
    [
      "请 Gemini 针对我贴出的公开函数提出一个最容易遗漏的边界条件。在本地用临时测试验证，再把脱敏后的通过或失败结论带回同一对话。不发送仓库或日志。",
      "Ask Gemini for one overlooked edge case in the public function I paste. Verify with a temporary local test and bring the redacted pass or fail verdict to the same chat. Do not send the repo or logs.",
    ],
    ["需要一段可公开的代码", "Paste public code"],
  ],
  [
    ["脱敏分享", "Private export"],
    ["只分享协作过程", "Share the sequence only"],
    [
      "把我指定的本地 flow.html 导出成独立脱敏回放。只保留步骤编号、角色和操作类型，检查原文、路径和附件没有进入副本。不连接 Gemini，不对外发布。",
      "Export the local flow.html I specify to a standalone replay with step numbers, roles and action types only. Verify that raw text, paths and attachments are absent. Do not connect to Gemini or publish.",
    ],
    ["仅在本地处理", "Local only"],
  ],
];
let pick = 0,
  step = 0,
  selection = -1,
  timer = null;
function select(n) {
  pick = n;
  const item = recipes[n];
  all(".presets button").forEach((b, i) => b.setAttribute("aria-pressed", String(i === n)));
  one("#scenario").textContent = tr(...item[1]);
  one("#words").textContent = tr(...item[2]);
  one("#requires").textContent = tr(...item[3]);
}
const slides = [
  [
    ["你来选", "Your pick"],
    [
      "绿边标出空闲的显卡。试选一版，看看当时两个模型各自给了什么理由。",
      "Green marks an idle GPU. Pick a design to see how the two models made their case.",
    ],
  ],
  [
    ["Gemini"],
    [
      "把整条左边缘点亮，视线就能沿着卡片快速扫过。只给编号加底色，容易让人误以为那是光标。",
      "Light up the whole left edge for quick scanning. A colored number alone could be mistaken for the cursor.",
    ],
  ],
  [
    ["Codex"],
    [
      "如果四五张卡同时空闲，整排绿线会和选中框抢视线。把绿边缩到卡号和第一行指标旁边，怎么样？",
      "What if five cards are idle? All those bright lines compete with the selection border. What if we mark just the top two rows?",
    ],
  ],
  [
    ["最后采用 B", "Shipped B"],
    [
      "Gemini 也改选了短边，并提醒高卡片里它可能不够显眼。最终保留两格绿边，稍微提亮卡号。尚未做计时测试。",
      "Gemini switched to the short marker but flagged tall cards as a risk. We shipped two green rows with a brighter GPU number. No timed user study yet.",
    ],
  ],
];
function frame(n) {
  step = n;
  const [[zh, en], line] = slides[n];
  one("#count").textContent = "0" + (n + 1) + " / 04";
  const sp = one("#speaker");
  sp.textContent = (english ? en : zh) || zh;
  sp.style.color = n === 1 ? "var(--purple)" : "var(--aqua)";
  const intro =
    selection < 0
      ? ""
      : tr("你选了 " + (selection ? "B" : "A") + "。", "You chose " + (selection ? "B" : "A") + ". ");
  one("#quote").textContent = (n === 1 ? intro : "") + tr(...line);
  all(".track button").forEach((b, i) => b.setAttribute("aria-current", String(i === n)));
  all(".choice").forEach((b, i) =>
    b.setAttribute("aria-pressed", String((n === 0 ? selection : n === 1 ? 0 : 1) === i)),
  );
  one("#next").textContent =
    n === 3
      ? tr("重新选择 ↺", "Start over ↺")
      : tr(["看第一轮 →", "看反例 →", "看最终选择 →"][n], ["First take →", "Challenge →", "Decision →"][n]);
}
function pause() {
  clearInterval(timer);
  timer = null;
  one("#auto use").setAttribute("href", "#play");
  one("#auto span").textContent = tr("自动播放", "Play");
}
function go(n) {
  pause();
  if (n === 0) selection = -1;
  frame(n);
}
one("#next").onclick = () => go((step + 1) % 4);
one("#auto").onclick = () => {
  if (timer) return pause();
  if (step === 3) {
    selection = -1;
    frame(0);
  }
  frame(step + 1);
  if (step === 3) return pause();
  one("#auto use").setAttribute("href", "#pause");
  one("#auto span").textContent = tr("暂停", "Pause");
  timer = setInterval(() => {
    frame(step + 1);
    if (step === 3) pause();
  }, 5200);
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
all(".choice").forEach(
  (b, i) =>
    (b.onclick = () => {
      selection = i;
      go(1);
      if (one(".decision").getBoundingClientRect().bottom > window.innerHeight)
        one(".actions").scrollIntoView({ block: "nearest" });
    }),
);
const text = all("[data-en]").map((n) => [n, n.innerHTML]);
function render() {
  document.documentElement.lang = english ? "en" : "zh-CN";
  document.title = tr(
    "Ask Chat Gemini · 让 Codex 和 Gemini 互相挑刺",
    "Ask Chat Gemini · A second opinion in Codex",
  );
  text.forEach(([n, zh]) => {
    if (english) n.textContent = n.dataset.en;
    else n.innerHTML = zh;
  });
  one("#lang span").textContent = tr("EN", "中");
  one("#installtext").textContent = install();
  all(".choice").forEach((b, i) => {
    b.querySelector(".gpus")?.remove();
    const g = document.createElement("div");
    g.className = "gpus";
    [
      [9, 10],
      [5, 2],
      [86, 78],
      [2, 9],
    ].forEach(([load, memory], k) => {
      const item = document.createElement("div");
      item.className = "gpu" + (k === 2 ? " busy" : "");
      item.innerHTML =
        "<b>GPU 0" +
        k +
        "</b>" +
        [load, memory]
          .map(
            (v, j) =>
              '<div class="metric">' +
              (j ? tr("显存", "VRAM") : tr("算力", "GPU")) +
              '<i style="--pct:' +
              Math.max(v, 6) +
              '%"></i>' +
              v +
              "%</div>",
          )
          .join("");
      g.append(item);
    });
    b.append(g);
  });
  one(".track").replaceChildren(
    ...slides.map((s, i) => {
      const b = document.createElement("button");
      b.setAttribute("aria-label", tr("第 " + (i + 1) + " 步", "Step " + (i + 1)));
      b.onclick = () => go(i);
      return b;
    }),
  );
  one(".presets").replaceChildren(
    ...recipes.map((r, i) => {
      const b = document.createElement("button");
      b.innerHTML = "<span>0" + (i + 1) + "</span>" + tr(...r[0]);
      b.onclick = () => select(i);
      return b;
    }),
  );
  select(pick);
  pause();
  frame(step);
}
one("#lang").onclick = () => {
  english = !english;
  render();
};
let toast;
for (const b of all("[data-copy]"))
  b.onclick = async () => {
    const isInstall = b.dataset.copy === "install";
    const message = isInstall ? install() : "$ask-chatgemini " + tr(...recipes[pick][2]);
    try {
      await navigator.clipboard.writeText(message);
      clearTimeout(toast);
      one(".toast").textContent = tr(
        "已复制，粘贴到 Codex 对话框发送",
        "Copied. Paste into Codex to continue.",
      );
      one(".toast").classList.add("show");
      toast = setTimeout(() => one(".toast").classList.remove("show"), 3100);
    } catch {
      const box = one("textarea");
      box.value = message;
      one("dialog").showModal();
      box.focus();
      box.select();
    }
  };
render();
