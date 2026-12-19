"use strict";
const one = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
let english = new URLSearchParams(location.search).get("lang") === "en";
const tr = (zh, en) => (english ? en : zh);
let antigravity = new URLSearchParams(location.search).get("host") === "antigravity";
const host = () => (antigravity ? "Antigravity" : "Codex");
const command = () => (antigravity ? "/ask-chatgemini" : "$ask-chatgemini");
const install = () =>
  antigravity
    ? tr(
        "从 https://github.com/fightingff/ask-chatgemini 下载 v0.3.0 源码，核对仓库、版本和安装脚本，在源码根目录运行 python3 scripts/install_antigravity.py。检查技能可用性，保留已有安装，不连接个人 Chrome。",
        "Download the v0.3.0 source from https://github.com/fightingff/ask-chatgemini. Verify the repository, tag and installer, then run python3 scripts/install_antigravity.py in the source root. Check skill availability. Preserve existing installations and do not connect to my personal Chrome.",
      )
    : tr(
        "用 $skill-installer 从 https://github.com/fightingff/ask-chatgemini 安装技能，版本 v0.3.0，路径 .，安装名 ask-chatgemini。",
        "Use $skill-installer to install https://github.com/fightingff/ask-chatgemini with --ref v0.3.0 --path . --name ask-chatgemini.",
      );
function renderHost() {
  all("[data-host]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.host === host().toLowerCase())),
  );
  one("#app-name").textContent = host().toUpperCase();
  one("#command").textContent = command();
  one("#install-title").textContent = antigravity
    ? tr("01　复制到 Antigravity App 发送", "01　Send this prompt in Antigravity App")
    : tr("01　复制到 Codex 桌面端发送", "01　Send this prompt in Codex desktop");
  one("#installtext").textContent = install();
  one("#invoke").textContent = antigravity
    ? tr(
        "在新对话中输入 /ask-chatgemini。未识别时检查 ~/.gemini/config/skills/ask-chatgemini/ 下是否有 SKILL.md。",
        "Type /ask-chatgemini in a new chat. If it’s missing, check for SKILL.md in ~/.gemini/config/skills/ask-chatgemini/.",
      )
    : tr(
        "新对话里输入 $ask-chatgemini。未识别时重启 Codex。可以先试试离线复盘。",
        "Type $ask-chatgemini in a new chat. Restart Codex if the skill is missing. Try an offline replay first.",
      );
  one("#browser-help").textContent = antigravity
    ? tr(
        "个人账号的 App v2.30.0+ 正逐步开放内置浏览器代理。在 Settings → Browser 核对后登录 Gemini。若提示需要 Chrome，或使用 IDE、CLI，技能会给出可手动发送的提示词。",
        "Built-in browser automation is rolling out to personal accounts in App v2.30.0+. Check Settings → Browser before signing in to Gemini. If Chrome is required, or you use the IDE or CLI, the skill provides a prompt to send manually.",
      )
    : tr(
        "首次在线使用时在内置浏览器登录 Gemini 网页版。用量以各自产品页面为准。",
        "Sign in to Gemini Web in the built-in browser for your first live review. Check each product for usage details.",
      );
  one("#app-guide").hidden = !antigravity;
}
for (const button of all("[data-host]")) {
  button.onclick = () => {
    antigravity = button.dataset.host === "antigravity";
    renderHost();
  };
}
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
    "Ask Chat Gemini · 在 Codex 和 Antigravity 里用 Gemini 网页版",
    "Ask Chat Gemini · Gemini Web for Codex and Antigravity",
  );
  text.forEach(([n, zh]) => {
    if (english) n.textContent = n.dataset.en;
    else n.innerHTML = zh;
  });
  one("#lang span").textContent = tr("EN", "中");
  renderHost();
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
    const target = host();
    const message = isInstall ? install() : command() + " " + tr(...recipes[pick][2]);
    try {
      await navigator.clipboard.writeText(message);
      clearTimeout(toast);
      one(".toast").textContent = tr(
        "已复制，粘贴到 " + target + " 对话框发送",
        "Copied. Paste into " + target + " to continue.",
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
