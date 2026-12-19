const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = (file) => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
const find = vm.runInNewContext(read("ui/evidence.js") + "; findEvidence");
const sample = read("docs/flow.html").match(/const flows = ([\s\S]*?);\s*const steps =/)[1];
const review = vm.runInNewContext("(" + sample + ")", { local: "Codex 本地", web: "Gemini 网页" }).review;

function lookup(q, steps = review) {
  const { kind, hits } = find(q, steps);
  assert.ok(hits.length <= 3);
  assert.equal(new Set(hits.map((h) => h.quote)).size, hits.length);
  for (const { quote, field, index } of hits) {
    assert.ok(quote && steps[index][field].includes(quote));
    assert.ok(quote.length <= 96);
  }
  return { kind, hits };
}

test("review answers cite the challenge, its neighboring opinions and outstanding check", () => {
  for (const q of ["为什么改主意", "他们的分歧在哪？", "哪一步有分歧", "Why did they change their minds?"]) {
    const { kind, hits } = lookup(q);
    assert.equal(kind, "turn");
    assert.deepEqual(
      Array.from(hits, (h) => h.index),
      [2, 1, 3],
    );
    assert.match(hits[0].quote, /多条绿线会和它抢视线/);
    assert.match(hits[1].quote, /通高绿边/);
  }
  for (const q of ["还有什么风险", "What could go wrong?"]) {
    const { kind, hits } = lookup(q);
    assert.equal(kind, "risk");
    assert.equal(hits[0].index, 3);
    assert.match(hits[0].quote, /高达五行/);
  }
  for (const q of ["哪些没验证", "怎么验证", "What has not been tested?"]) {
    const { kind, hits } = lookup(q);
    assert.equal(kind, "check");
    assert.equal(hits[0].index, 4);
    assert.match(hits[0].quote, /计时测试还没有做/);
  }
});

test("recordings do not need a host, a fixed timeline length or heading fields", () => {
  for (const host of ["Codex 本地", "Antigravity 本地"]) {
    const steps = [
      { site: host, message: "请审阅这段 CSV 导入器。" },
      { site: "Gemini 网页", message: "I recommend skipping all empty rows." },
      { site: host, message: "Counterexample: empty rows mark group boundaries." },
      { site: "Gemini 网页", message: "Instead of skipping rows, preserve boundaries." },
      { site: host, check: "Unit tests passed. Regression checks are pending." },
      { site: host, data: "A retry could cause data loss." },
    ];
    assert.equal(lookup("where do they disagree?", steps).hits[0].index, 2);
    assert.equal(lookup("what risks remain?", steps).hits[0].field, "data");
    assert.equal(lookup("哪些没验证", steps).hits[0].field, "check");
    assert.equal(lookup("search for CSV", steps).hits[0].index, 0);
  }
});

test("search is literal, de-duplicates excerpts and never interpolates the query as code", () => {
  const text = "准备。".repeat(150) + " [a-z]+ <img onerror=boom> 🐳";
  const steps = [{ message: text }, { message: text }, { check: null }, null];
  for (const q of ["搜 [a-z]+", "查找 <img onerror=boom>", "find 🐳"]) {
    const { hits, kind } = lookup(q, steps);
    assert.equal(kind, "search");
    assert.equal(hits.length, 1);
    assert.ok(hits[0].quote.includes("onerror=boom"));
  }
  assert.equal(lookup("查找 .*", steps).hits.length, 0);
  for (const q of ["为什么改主意", "还有什么风险", "怎么验证", "搜 abc"]) {
    assert.equal(lookup(q, [{ message: "今天下午开会。" }]).hits.length, 0);
    assert.equal(lookup(q, []).hits.length, 0);
  }
});

test("commands, negation and external actions stay out of evidence mode", () => {
  for (const q of [
    "播放第二轮",
    "最终结论是什么",
    "朗读当前消息",
    "只看 Gemini 的回复",
    "停止旋转",
    "现在到哪一步了",
    "不想看风险",
    "别查找反例",
    "请发给 Gemini 验证",
    "不要再讨论分歧",
    "Ask Gemini what could go wrong",
    "send the tests to Codex",
    "play",
    "next",
    null,
    [],
  ])
    assert.equal(find(q, review), null, q);
});
