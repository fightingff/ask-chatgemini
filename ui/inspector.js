// Look up passages in this recording. A temporary view always uses the full
// timeline, so switching speakers does not change a result's step number.
let explorer = null;
const sourcePanel = document.getElementById("sources");
const sourceList = document.getElementById("source-list");
const sourceHeading = document.getElementById("source-heading");
const refreshSources = document.getElementById("source-update");
const questions = document.querySelectorAll("[data-question]");
const pair = document.getElementById("pair");
const endpoints = [
  [localEndpoint.querySelector("button"), local],
  [webEndpoint.querySelector("button"), web],
];
const labels = { turn: "分歧线索", risk: "风险线索", check: "验证记录", search: "查找原文" };

function closeSources(restore = false) {
  if (!explorer) return;
  const { origin } = explorer;
  explorer = null;
  sourcePanel.hidden = true;
  sourceList.replaceChildren();
  pair.setAttribute("aria-pressed", "false");
  for (const button of questions) button.setAttribute("aria-pressed", "false");
  for (const item of steps.querySelectorAll(".linked")) item.classList.remove("linked");
  for (const mark of stage.querySelectorAll("mark")) {
    const parent = mark.parentNode;
    mark.replaceWith(mark.textContent);
    parent.normalize();
  }
  compare.hidden = currentMode !== "review";
  if (restore) {
    if (actor !== origin.actor) applyFilter(origin.actor);
    jump(visibleFlow().indexOf(origin.step));
    stage.scrollTop = origin.scroll;
  }
}

function markQuote(hit) {
  const field = facts.querySelector('[data-field="' + hit.field + '"]');
  const target = field || [stageBody, stageTitle].find((el) => el.textContent.includes(hit.quote));
  if (!target) return;
  const text = target.textContent;
  const at = text.indexOf(hit.quote);
  if (at < 0) return;
  if (field) inspection.open = true;
  const mark = document.createElement("mark");
  mark.textContent = hit.quote;
  target.replaceChildren(text.slice(0, at), mark, text.slice(at + hit.quote.length));
  const box = stage.getBoundingClientRect(),
    line = mark.getBoundingClientRect();
  if (line.bottom > box.bottom - 8 || line.top < box.top)
    stage.scrollTop += line.top - box.top - Math.max(16, (box.height - line.height) / 2);
}

function renderSource(step) {
  for (const [button, site] of endpoints) {
    button.setAttribute("aria-pressed", String(actor === site));
    button.title = actor === site ? "显示所有发言" : "只看 " + site;
  }
  if (!explorer) return;
  compare.hidden = true;
  if (explorer.pin) return;
  for (const button of sourceList.children) {
    const hit = explorer.hits[Number(button.dataset.result)];
    const selected = flows[currentMode][hit.index] === step;
    button.setAttribute("aria-pressed", String(selected));
    if (!selected) continue;
    markQuote(hit);
    const view = sourceList.getBoundingClientRect(),
      item = button.getBoundingClientRect();
    if (item.bottom > view.bottom || item.top < view.top) sourceList.scrollTop += item.top - view.top;
    if (item.right > view.right || item.left < view.left) sourceList.scrollLeft += item.left - view.left;
  }
}

function addSource({ index, quote }, result) {
  const step = flows[currentMode][index];
  const item = document.createElement(explorer.pin ? "div" : "button");
  item.className = "source-item" + (step.site === web ? " web" : "");
  const byline = document.createElement("span");
  byline.className = "source-byline";
  const number = document.createElement("b");
  number.textContent = String(index + 1).padStart(2, "0");
  const heading = document.createElement("span");
  heading.textContent = step.heading || step.title;
  byline.append(number, step.site === web ? "Gemini" : hostName, heading);
  const excerpt = document.createElement("span");
  excerpt.className = "source-quote";
  excerpt.textContent = quote;
  item.append(byline, excerpt);
  if (!explorer.pin) {
    item.type = "button";
    item.dataset.result = result;
    item.setAttribute("aria-label", "第" + (index + 1) + "步，" + step.site + "，" + quote);
    item.onclick = () => {
      endConversation();
      jump(index);
    };
  }
  sourceList.append(item);
  steps.children[index].classList.add("linked");
}

function startView(view) {
  stopPlayback();
  const origin = explorer?.origin || { actor, step: visibleFlow()[currentStep], scroll: stage.scrollTop };
  closeSources();
  if (actor) applyFilter(null);
  explorer = { ...view, origin };
  sourcePanel.hidden = false;
  sourcePanel.classList.toggle("pinned", Boolean(view.pin));
  refreshSources.hidden = true;
  response.hidden = true;
  pair.setAttribute("aria-pressed", String(Boolean(view.pin)));
  for (const b of questions) b.setAttribute("aria-pressed", String(b.dataset.kind === view.kind));
  if (view.pin) {
    sourceHeading.textContent = "已固定 · 选择另一步对照";
    addSource(view.pin);
  } else {
    sourceHeading.textContent = labels[view.kind] + " · " + view.hits.length + " 处";
    view.hits.forEach(addSource);
  }
  sourceList.scrollTop = sourceList.scrollLeft = 0;
}

function routeInquiry(raw, audible, reply) {
  const text = raw.replace(/[。？?!！]+$/, "").trim();
  if (/^(返回原处|收起结果|退出对照|关闭对照|取消对照)$/.test(text)) {
    if (explorer) closeSources(text === "返回原处");
    if (audible) reply("已回到时间轴");
    return true;
  }
  if (/^(对照|并排对照|固定这一?步|固定当前消息)$/.test(text)) {
    if (explorer?.pin && text === "对照") {
      closeSources(true);
      return true;
    }
    const list = flows[currentMode];
    if (list.length < 2) {
      reply("收到第二条消息后就能对照了");
      return true;
    }
    const view = visibleFlow();
    const index = list.indexOf(view[currentStep]);
    const other = view[currentStep + 1] || view[currentStep - 1] || list[index + 1] || list[index - 1];
    startView({ pin: { index, quote: currentText() } });
    jump(list.indexOf(other));
    if (audible) reply("已固定第" + (index + 1) + "步，可以选择另一步对照");
    return true;
  }
  if (/^[上下]一(处|条证据|条结果)$/.test(text)) {
    const hits = explorer?.hits;
    if (!hits) {
      reply("先问问「分歧在哪」或查找关键词");
      return true;
    }
    const i = hits.findIndex((hit) => hit.index === currentStep);
    const hit = hits[i + (text.startsWith("上") ? -1 : 1)];
    if (!hit) reply("这个方向没有更多结果了");
    else {
      jump(hit.index);
      if (audible) reply("第" + (hit.index + 1) + "步", hit.quote);
    }
    return true;
  }
  const answer = findEvidence(text, flows[currentMode]);
  if (!answer) return false;
  if (!answer.hits.length) {
    closeSources();
    reply("这段记录里没找到匹配的原文");
    return true;
  }
  startView({ ...answer, query: text });
  const first = answer.hits[0];
  jump(first.index);
  if (audible) reply(sourceHeading.textContent, flows[currentMode][first.index].site + "，" + first.quote);
  return true;
}

for (const button of questions) {
  button.onclick = () =>
    executeCommand(explorer?.kind === button.dataset.kind ? "返回原处" : button.dataset.question);
}
for (const [button, site] of endpoints) {
  button.onclick = () => {
    endConversation();
    if (!applyFilter(actor === site ? null : site)) say("还没有 " + site + " 的记录");
  };
}
pair.onclick = () => executeCommand("对照");
refreshSources.onclick = () => executeCommand(explorer.query);
document.getElementById("source-back").onclick = () => executeCommand("返回原处");
document.getElementById("source-close").onclick = () => executeCommand("收起结果");
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !guide.open && !cinema.root.open && !event.isComposing) closeSources();
});
