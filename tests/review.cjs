const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const html = fs.readFileSync(require("node:path").join(__dirname, "../docs/review.html"), "utf8");
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function demo(clipboard) {
  const choices = [0, 1].map(() => ({
    setAttribute(k, v) {
      this[k] = v;
    },
  }));
  const buttons = Array.from(html.matchAll(/<pre>(.*?)<\/pre><button>(.*?)<\/button>/g), (m) => ({
    previousElementSibling: { textContent: m[1] },
    textContent: m[2],
  }));
  const nodes = {
    "#answer": { focus() {} },
    "#result": { hidden: true, scrollIntoView() {} },
    "#status": {},
  };
  const sel = {
    removeAllRanges() {},
    addRange(range) {
      this.selected = range.value;
    },
  };
  const document = {
    querySelector: (s) => nodes[s],
    querySelectorAll: (s) => (s === ".option" ? choices : buttons),
    createRange: () => ({
      selectNodeContents(e) {
        this.value = e.textContent;
      },
    }),
  };
  vm.runInNewContext(code, {
    document,
    navigator: { clipboard },
    window: { getSelection: () => sel },
    setTimeout: (fn) => fn(),
  });
  return { choices, nodes, buttons, sel };
}
test("both designs and both responses", () => {
  assert.equal(html.match(/<svg /g).length, 2);
  assert.doesNotMatch(html, /BOARD_[AB]|<script src|<img src|gemini\.google\.com\/app\/|\/Users\//);
  const { choices, nodes } = demo();
  assert.equal(nodes["#result"].hidden, true);
  for (const i of [0, 1, 0]) {
    choices[i].onclick();
    assert.equal(nodes["#result"].hidden, false);
    assert.ok(nodes["#answer"].textContent.includes(i ? "选了 B" : "选了 A"));
    assert.equal(choices[1 - i]["aria-pressed"], "false");
  }
});
test("copy installation request or first prompt", async () => {
  let copied;
  const { buttons } = demo({ writeText: (v) => (copied = v) });
  assert.equal(buttons.length, 2);
  await buttons[0].onclick();
  assert.match(copied, /github.com\/fightingff\/ask-chatgemini/);
  await buttons[1].onclick();
  assert.match(copied, /\$ask-chatgemini/);
});
test("clipboard unavailable selects the exact text", async () => {
  const { buttons, sel } = demo();
  for (const b of buttons) {
    await b.onclick();
    assert.equal(sel.selected, b.previousElementSibling.textContent);
  }
});
