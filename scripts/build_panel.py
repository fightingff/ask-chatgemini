#!/usr/bin/env python3
"""Keep the single-file replay usable in exported recordings and on GitHub Pages."""

import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "docs" / "flow.html"
MODULES = ("space", "intent", "voice", "evidence", "inspector",
           "horizon", "lens2d", "score", "reel", "cinema", "console")


def build(source):
    for module in MODULES:
        start, end = f"// start embedded {module}\n", f"// end embedded {module}"
        if source.count(start) != 1 or source.count(end) != 1:
            raise ValueError(f"Missing or repeated embedded region: {module}")
        left, rest = source.split(start)
        _, right = rest.split(end)
        code = (ROOT / "ui" / f"{module}.js").read_text(encoding="utf-8")
        if "</script" in code.lower():
            raise ValueError(f"Unsafe closing script tag in {module}")
        source = left + start + code.rstrip() + "\n" + end + right
    return source


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    current = OUTPUT.read_text(encoding="utf-8")
    if args.check:
        if current != build(current):
            raise SystemExit("Run python3 scripts/build_panel.py and commit docs/flow.html")
    else:
        OUTPUT.write_text(build(current), encoding="utf-8")
