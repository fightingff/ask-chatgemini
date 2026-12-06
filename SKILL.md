---
name: ask-chatglm
description: Ask 智谱清言 (chatglm.cn) a question through the in-app browser in one low-token call - new session, GLM-5.3 with 极致 thinking, context inlined as Markdown, answer returned as raw text. Use when the user wants chatglm.cn / Zhipu Qingyan to research, analyze, compare, review, draft, or calculate something.
---

# ask-chatglm

One `cua_repl` call per question: new session -> verify GLM-5.3 + 极致 -> send -> wait -> print only the answer.

## Ask like this (non-negotiable)

**「ask」的意义就是把组织答案的主动权交给 chatglm。** 你负责把任务、上下文和边界说清楚；答案怎么组织、写多长、用什么体裁，交给它。

Write the prompt in **Chinese**, the way a person would say it out loud: verb first, plain prose, first person, no template voice, no filler.

- Open with one of `调研 / 分析 / 对比 / 评审 / 方案 / 计算 / 写作 / 翻译 / 代码 / 总结` + object + goal, in a single sentence.
- **简单信息不要用 Markdown。** 写「现在是 2026-10-11，我想借鉴他人的 skill 体系来组织自己的 Agent 工作流」，不要写成 `## 背景` + 项目符号。Markdown 只留给真正需要结构的内容：代码/日志/配置（带语言标注的代码块，附路径或行号）、≥3 条需要并排对照的事实、需要逐列对照的表格。
- Constrain the **content**, not the **shape**. Say what must or must not be covered (scope, evidence requirements, 不要客套), then stop. The answer's organization, length, and format belong to chatglm: never prescribe an outline, section list, word cap, field set, or table layout unless the user explicitly asks for a format.
- Never write: 你好 / 请帮我 / 谢谢 / 以下是我的问题 / 希望你… / 作为一个… / decorative emoji / a restatement of the task.

Bad: `你好，可以帮我看看这个登录流程吗？谢谢！`
Good: `分析一下这个登录流程，找出最可能导致线上失败的环节。现在是 2026-10-11，我关心服务端和客户端的交互，不用讨论 UI 视觉；不确定的地方标一下推断依据。`

Read [references/prompt-spec.md](references/prompt-spec.md) when the prompt carries pasted logs/code or several requirements; skip it for a one-line question.

## Token rules

- Never call `cua.getTab`, `cua.createBrowserTab`, or `getAXState()`: each dumps the whole accessibility tree (1.5k-2.5k tokens).
- Bind quietly: `agent.browsers.get("2")` -> `browser.tabs.list()` / `tabs.get(id)`; when no tab exists use `tabs.new()` + `goto()`.
- Read facts with tiny `playwright.evaluate` returns. The only output of a run is the answer.
- Keep the whole run inside a single call.
- Pass `timeout_ms: 600000` (10 分钟) to `cua_repl`. The default 30 s cuts the call off mid-answer (the question is already sent by then, so the page keeps generating while the REPL state resets). A normal run costs ~30-60 s wall time; the 10 分钟上限是给长思考留的余量。

## Driver

Adapt `question`, then paste the block as ONE `cua_repl` call.

```js
const question = `调研一下 GitHub 上的 mattpocock/skills。现在是 2026-10-11，我想借鉴别人的 skill 体系来组织自己的 Agent 工作流，想知道它是什么、解决什么问题、内部结构怎么组织、有哪些代表性内容。只用仓库里能验证的信息，无法确认的标"未确认"，别编造 star 数和提交时间，也不用跟其他同类仓库比。`;
const newSession = true;   // false = 继续当前会话
const ensureModel = true;
const timeoutSec = 600;    // 答案等待上限：10 分钟

const br = await agent.browsers.get("2");
const hit = (await br.tabs.list()).find((t) => /chatglm\.cn/.test(t.url || ""));
const tab = hit ? await br.tabs.get(hit.id) : await br.tabs.new();
const pw = tab.playwright;
if (!hit) {
  await tab.goto("https://chatglm.cn/");
  await pw.waitForLoadState({ state: "domcontentloaded" }).catch(() => {});
}

const chip = () =>
  pw.evaluate(() => {
    const c = document.querySelector(".think-label-think");
    return c ? c.closest("div").innerText.replace(/\s+/g, "") : "?";
  });
const openPop = async () => {
  if ((await pw.locator(".think-mode-list:visible").count()) === 0) {
    await pw.locator(".think-label-think").click();
    await pw.waitForTimeout(700);
  }
};

if (newSession) {
  // 侧边栏折叠时 “新对话” 文本不可见，用 .new-session（图标态也可点）
  const fresh = pw.locator(".new-session");
  await ((await fresh.count()) ? fresh.first().click() : pw.getByText("新对话").first().click());
  await pw.waitForTimeout(1200);
}

let model = await chip();
if (ensureModel && model !== "GLM-5.3极致") {
  await openPop();
  await pw.locator(".think-mode-list > .think-mode-item").filter({ hasText: "GLM-5.3" }).first().click();
  await pw.waitForTimeout(700);
  await openPop();
  await pw.locator(".item-think:visible").click(); // 展开“思考强度”子菜单
  await pw.waitForTimeout(800);
  await pw.locator(".think-submenu > .think-mode-item").filter({ hasText: "极致" }).first().click();
  await pw.waitForTimeout(800);
  model = await chip();
}
const web = await pw.evaluate(() => {
  const s = document.querySelector(".think-mode-switch");
  return s && /is-checked/.test(s.className) ? "on" : s ? "off" : "unknown";
});

const box = pw.locator("textarea").first();
await box.click();
await box.press("Control+a");
await box.press("Delete");
await box.fill(question);
await box.press("Enter");

// 读答案：排除思考态容器（思考内容也会挂在 .answer-content-wrap 上）
const readAnswer = () =>
  pw.evaluate(() => {
    const vis = (el) => {
      const b = el.getBoundingClientRect();
      return b.width > 0 && b.height > 0;
    };
    const wraps = [...document.querySelectorAll(".answer-content-wrap:not(.text-advance-thinking)")];
    const last = wraps.length ? wraps[wraps.length - 1] : null;
    const busy = [...document.querySelectorAll(".search-loading-container,.loading-text")].some(vis);
    return { text: last ? last.innerText.trim() : "", busy };
  });

let prev = "";
let stable = 0;
let ans = "";
for (let i = 0; i < timeoutSec; i++) {
  await pw.waitForTimeout(1000);
  const s = await readAnswer();
  if (s.busy || !s.text) {
    stable = 0; // 检索/思考阶段不判定完成
    prev = s.text;
    continue;
  }
  ans = s.text;
  if (s.text === prev) {
    if (++stable >= 3) break;
  } else {
    stable = 0;
  }
  prev = s.text;
}

await tab.markDeliverable(); // 想让标签页随回合结束关闭就删掉这行
nodeRepl.write(`model=${model} web=${web} len=${ans.length}\n` + (ans || "(超时：未取到答案，可在页面里确认，或读 references/ui-reference.md)"));
```

## Behavior notes

- Model must be `GLM-5.3` (never `GLM-Flash`) with thinking level `极致`. Verify with `.think-label-think` and fix only on mismatch - the choice persists per account, so the common case costs nothing.
- 联网模式 is on by default and has no reachable control in the UI: the switch always reads `is-checked` and lives in a `display: none` popover. Report its state as `web=on/off`; never try to toggle it.
- Default is a new session. Pass `newSession: false` only when the user asks to 继续 / 追问 / 接着问.
- The sidebar collapses to icons at narrow widths, so never key the new-session click on the `新对话` text alone - use `.new-session`.
- Return the raw answer. Do not summarize, re-wrap, or annotate it unless the user asks.
- Asking requires a logged-in account (the sidebar shows `积分`). If sending does nothing or the page asks to log in, report that instead of retrying.
- If the answer keeps growing past `timeoutSec`, return the last text and mark it as unfinished.

## Troubleshooting

Selector failures, timing pitfalls, and the debug recipe: [references/ui-reference.md](references/ui-reference.md).
