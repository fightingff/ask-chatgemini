#!/usr/bin/env python3
"""Export an offline replay of a recording's structure and approved captions only."""

import argparse
import base64
import hashlib
import html
import json
import os
from pathlib import Path
import unicodedata

if __package__:
    from .flow_view import SITES, read_history
else:
    from flow_view import SITES, read_history


def step_type(step):
    """Return constants only. Never fall back to a title, edge, attachment or site."""
    message = isinstance(step.get("message"), str) and bool(step["message"])
    if step.get("site") == SITES["codex"]:
        return ("codex", "Codex", "发送消息" if message else "本地操作")
    if step.get("site") == SITES["antigravity"]:
        return ("local", "Antigravity", "发送消息" if message else "本地操作")
    if step.get("site") == SITES["gemini"]:
        return ("gemini", "Gemini", "收到回复" if message else "网页操作")
    return ("other", "记录", "其他步骤")


def unique_keys(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate step number in captions.")
    return result


def read_captions(path, count):
    if path is None:
        return {}
    try:
        captions = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_keys)
    except (UnicodeError, json.JSONDecodeError, RecursionError):
        raise ValueError("Use a UTF-8 JSON object for captions.") from None
    if not isinstance(captions, dict) or not captions:
        raise ValueError("Supply at least one approved caption or omit --captions.")
    allowed = {str(i) for i in range(1, count + 1)}
    for key, text in captions.items():
        if key not in allowed:
            raise ValueError("Each caption key must be a step number starting at 1.")
        if not isinstance(text, str) or not text.strip() or len(text) > 160:
            raise ValueError("Each caption needs 1 to 160 characters of public text.")
        if any(unicodedata.category(c) in {"Cc", "Cf", "Cs", "Zl", "Zp"} for c in text):
            raise ValueError("Use single-line captions without control characters.")
    return captions


STYLE = """
:root{color-scheme:dark;--fg:#f0f3ff;--muted:#adb5cf;--mint:#76f6d6;--purple:#d7afff;--line:#34354c;
  font:16px/1.6 system-ui,"PingFang SC",sans-serif;color:var(--fg);background:#090a13}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(ellipse at 76% 0%,#241b3a,transparent 58%)}
main{max-width:930px;min-height:100vh;padding:clamp(20px,5vw,60px) clamp(16px,4vw,40px);margin:auto}
header,footer,nav,.row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header,footer{justify-content:space-between;color:var(--muted)}
header strong{letter-spacing:.09em;color:var(--fg)}
header i{color:var(--mint);font-style:normal}
h1{font-size:clamp(28px,5vw,44px);line-height:1.25;letter-spacing:-.025em;margin:38px 0 6px}
small,p,footer{color:var(--muted);font-size:14px}
p{margin:0 0 20px}
.codex,.local{--accent:var(--mint)}.gemini{--accent:var(--purple)}.other{--accent:var(--muted)}
#focus{border:1px solid #494662;border-radius:22px;overflow:hidden;margin-bottom:24px;
  background:linear-gradient(120deg,#161a2c,#1e1931)}
#focus>div,nav{padding:20px clamp(16px,4vw,32px)}
#who,.role{color:var(--accent);font-weight:700}
#count,header,.number,footer{font-family:ui-monospace,Menlo,monospace;font-size:14px}
#count{margin-left:auto;color:var(--muted)}
h2{font-size:clamp(24px,3.6vw,34px);margin:6px 0}
#copy{overflow-wrap:anywhere;min-height:3.2em}
#focus>div#rail{padding:0;background:#34354c;height:3px}
#progress{width:100%;height:100%;background:var(--accent);transform-origin:left}
nav{gap:8px;flex-wrap:wrap}
button{font:inherit;cursor:pointer;border:1px solid #494962;color:inherit;background:#24253b;border-radius:10px;
  padding:8px 14px}
button:hover{border-color:#bbb5d5}button:disabled{opacity:.45;cursor:auto}
button:focus-visible{outline:2px solid var(--mint);outline-offset:3px}
#play{background:var(--mint);color:#0f1621;font-weight:700;border-color:transparent;margin-left:auto}
ol{padding:0;margin:0;list-style:none}
li{border-bottom:1px solid var(--line)}
.step{text-align:left;width:100%;display:grid;gap:10px;align-items:center;
  grid-template-columns:3em 7em auto 1fr;background:transparent;border:1px solid transparent;padding:13px 10px}
.step[aria-current=step]{background:#1c1d31;border-left:3px solid var(--accent)}
.step:disabled{opacity:1}.number{color:var(--muted)}
.caption{color:#cfd4ea;overflow-wrap:anywhere}
footer{border-top:1px solid var(--line);padding-top:16px;margin-top:30px}
@media(max-width:600px){
  .step{grid-template-columns:2.5em 5em 1fr;gap:4px}.caption{grid-column:2/-1}
  button{padding:9px;font-size:14px}nav{gap:6px}#focus>div,nav{padding:16px}
}
@media(prefers-reduced-motion:no-preference){#progress{transition:transform .35s ease}}
"""

PLAYER = """
const byId = id => document.getElementById(id);
const steps = [...document.querySelectorAll('.step')];
const prev = byId('prev'), next = byId('next'), play = byId('play');
let current = 0, timer;
function stop() {
  clearInterval(timer);
  timer = undefined;
  play.textContent = current === steps.length - 1 ? '重播' : '播放';
}
function show(n) {
  steps[current].removeAttribute('aria-current');
  current = Math.max(0, Math.min(n, steps.length - 1));
  const row = steps[current];
  row.setAttribute('aria-current', 'step');
  const value = name => row.querySelector('.' + name).textContent;
  byId('focus').className = row.parentElement.className;
  byId('who').textContent = value('role');
  byId('what').textContent = value('kind');
  byId('copy').textContent = value('caption') || '此步骤仅展示操作类型。';
  byId('count').textContent = (current + 1) + ' / ' + steps.length;
  byId('progress').style.transform = 'scaleX(' + ((current + 1) / steps.length) + ')';
  prev.disabled = current === 0;
  next.disabled = current === steps.length - 1;
  if (next.disabled || timer === undefined) stop();
}
function select(n) { stop(); show(n); }
steps.forEach((step, i) => {
  step.disabled = false;
  step.onclick = () => {
    select(i);
    byId('focus').scrollIntoView({block:'nearest'});
  };
});
prev.onclick = () => select(current - 1);
next.onclick = () => select(current + 1);
play.onclick = () => {
  if (timer !== undefined) return stop();
  if (next.disabled) show(0);
  timer = setInterval(() => show(current + 1), 4000);
  play.textContent = '暂停';
};
document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.key === 'ArrowLeft') select(current - 1);
  if (e.key === 'ArrowRight') select(current + 1);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
show(0);
if (steps.length === 1) byId('controls').hidden = true;
byId('focus').hidden = false;
"""


def replay(steps, captions, host=None):
    label = "Antigravity" if host == "antigravity" else "Codex"
    rows = []
    for i, step in enumerate(steps, 1):
        color, actor, kind = step_type(step)
        # A caption is the only user-supplied string in the output, in a text node.
        caption = html.escape(captions.get(str(i), ""))
        rows.append(
            f'<li class="{color}"><button type="button" class="step" disabled>'
            f'<span class="number">{i:02}</span><span class="role">{actor}</span>'
            f'<span class="kind">{kind}</span><span class="caption">{caption}</span>'
            '</button></li>'
        )
    summary = f"含 {len(captions)} 条另附摘要" if captions else "仅展示步骤类型"
    digest = base64.b64encode(hashlib.sha256(PLAYER.encode()).digest()).decode()
    return f"""<!doctype html>
<html lang="zh-Hans"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; script-src 'sha256-{digest}'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ask Chat Gemini · 协作回放</title><style>{STYLE}
[hidden]{{display:none!important}}</style></head>
<body><main>
<header><strong><i>▰▰</i> ASK CHAT GEMINI</strong><span>离线回放</span></header>
<h1>{label} × Gemini</h1>
<p>共 {len(rows)} 个步骤 · {summary} · 未附原始对话或文件</p>
<section id="focus" hidden aria-label="回放">
<div aria-live="polite" aria-atomic="true"><div class="row">
<strong id="who"></strong><span id="count"></span></div>
<h2 id="what"></h2><div id="copy"></div></div>
<div id="rail"><div id="progress"></div></div>
<nav id="controls" aria-label="查看步骤"><button id="prev">← 上一步</button>
<button id="next">下一步 →</button><button id="play">播放</button></nav>
</section>
<ol aria-label="全部步骤">{''.join(rows)}</ol>
<footer>ASK CHAT GEMINI<span>本地快照 · 不会自动更新</span></footer>
</main><script>{PLAYER}</script></body></html>
"""


def export(page, output, captions_path=None):
    if output.name.lower() == "flow.html" or output.suffix.lower() != ".html":
        raise ValueError("Choose a new .html file other than flow.html.")
    try:
        data = read_history(page)
    except (ValueError, RecursionError):
        raise ValueError("Cannot read the recording. Check the flow.html file.") from None
    steps = data.get("steps") if isinstance(data, dict) else None
    if not isinstance(steps, list) or not steps or not all(isinstance(s, dict) for s in steps):
        raise ValueError("Expected a recording with at least one step.")
    captions = read_captions(captions_path, len(steps))
    payload = replay(steps, captions, data.get("host")).encode("utf-8")
    # Only create new files. Never replace the recording or an existing link.
    with open(output, "xb", opener=private_output) as target:
        target.write(payload)
    return len(steps), len(captions)


def private_output(path, flags):
    return os.open(path, flags, 0o600)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("recording", type=Path, help="The private flow.html recorded by flow_view.py")
    parser.add_argument("output", type=Path, help="A new .html file in an existing directory")
    parser.add_argument("--captions", type=Path, help="UTF-8 JSON mapping step numbers to approved public text")
    args = parser.parse_args()
    try:
        count, summaries = export(args.recording, args.output, args.captions)
    except FileExistsError:
        parser.error("Output already exists. Choose a new filename.")
    except OSError:
        parser.error("Cannot access files. Check paths, permissions and free space.")
    except ValueError as exc:
        parser.error(str(exc))
    print(f"Exported {count} steps and {summaries} supplied captions. Review the HTML before sharing.")


if __name__ == "__main__":
    main()
