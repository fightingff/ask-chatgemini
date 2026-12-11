#!/usr/bin/env python3
"""Record a skill run in a local information flow page."""

import argparse
from base64 import b64encode
import json
import mimetypes
import os
from pathlib import Path
import re
import sys
import tempfile


TEMPLATE = Path(__file__).resolve().parents[1] / "docs" / "flow.html"
EVIDENCE = re.compile(r'(<script type="application/json" id="run-evidence">)(.*?)(</script>)', re.S)
SITES = {"codex": "Codex 本地", "gemini": "Gemini 网页"}
STATUSES = {"running": "进行中", "done": "已完成", "blocked": "受阻"}
IMAGE_TYPES = {"image/png", "image/jpeg", "image/webp", "image/gif"}
MAX_PREVIEW_BYTES = 4 * 1024 * 1024


def evidence_from(page):
    return EVIDENCE.search(page).group(2)


def record(args):
    if args.page.exists():
        evidence = json.loads(evidence_from(args.page.read_text(encoding="utf-8")))
    else:
        evidence = {"steps": []}
    evidence["status"] = STATUSES[args.status]
    evidence["live"] = True
    evidence["state"] = args.status
    step = {
        "site": SITES[args.site],
        "title": args.title,
        **{key: getattr(args, key) for key in ("action", "data", "check", "example", "edge")},
    }
    if args.message_file:
        source = sys.stdin.buffer.read() if args.message_file == Path("-") else args.message_file.read_bytes()
        step["message"] = source.decode("utf-8")
    attachments = [describe_attachment(path) for path in args.attachment]
    attachments.extend({"name": name} for name in args.attachment_name)
    if attachments:
        step["attachments"] = attachments
    evidence["steps"].append(step)
    write_evidence(args.page, evidence)


def describe_attachment(path):
    if not path.is_file():
        raise ValueError(f"Attachment is not a regular file: {path}")
    mime, _ = mimetypes.guess_type(path.name)
    attachment = {"name": path.name}
    if mime in IMAGE_TYPES and path.stat().st_size <= MAX_PREVIEW_BYTES:
        with path.open("rb") as source:
            data = source.read(MAX_PREVIEW_BYTES + 1)
        if len(data) <= MAX_PREVIEW_BYTES:
            attachment["preview"] = f"data:{mime};base64,{b64encode(data).decode('ascii')}"
    return attachment


def write_evidence(path, evidence):
    payload = json.dumps(evidence, ensure_ascii=False).replace("<", r"\u003c")
    page = EVIDENCE.sub(lambda match: match[1] + payload + match[3], TEMPLATE.read_text(encoding="utf-8"), count=1)
    write_local(path.with_suffix(".js"), f"window.receiveFlowEvidence({payload});\n")
    write_local(path, page)


def write_local(path, text):
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", encoding="utf-8", delete=False) as output:
        pending = Path(output.name)
        try:
            output.write(text)
            output.flush()
            os.replace(pending, path)
        finally:
            pending.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("page", type=Path, help="Path to flow.html in this run's directory")
    parser.add_argument("site", choices=SITES)
    parser.add_argument("title")
    parser.add_argument("--status", choices=STATUSES, default="running")
    for key in ("action", "data", "check", "example", "edge"):
        parser.add_argument(f"--{key}", default="")
    parser.add_argument("--message-file", type=Path, help="Read the confirmed chat message from a UTF-8 file or '-' for stdin")
    parser.add_argument("--attachment", action="append", type=Path, default=[], help="Record a local attachment and embed a small raster preview")
    parser.add_argument("--attachment-name", action="append", default=[], help="Record the name of an attachment without a local preview")
    args = parser.parse_args()
    if args.page.name != "flow.html":
        parser.error("The run page must be named flow.html")
    try:
        record(args)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(args.page.resolve().as_uri())


if __name__ == "__main__":
    main()
