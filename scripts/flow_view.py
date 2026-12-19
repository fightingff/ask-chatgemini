#!/usr/bin/env python3
"""Record a skill run in a local information flow page."""

import argparse
from base64 import b64encode
from contextlib import contextmanager
import json
import mimetypes
import os
from pathlib import Path
import sys
import tempfile


TEMPLATE = Path(__file__).resolve().parents[1] / "docs" / "flow.html"
EVIDENCE_TAG = '<script type="application/json" id="run-evidence">'
STEPS_PREFIX = b',"steps":[\n'
SITES = {"codex": "Codex 本地", "antigravity": "Antigravity 本地", "gemini": "Gemini 网页"}
STATUSES = {"running": "进行中", "done": "已完成", "blocked": "受阻"}
IMAGE_TYPES = {"image/png", "image/jpeg", "image/webp", "image/gif"}
MAX_PREVIEW_BYTES = 4 * 1024 * 1024


def evidence_bounds(page):
    start_tag, end_tag = EVIDENCE_TAG, "</script>"
    if isinstance(page, bytes):
        start_tag, end_tag = start_tag.encode(), end_tag.encode()
    try:
        start = page.index(start_tag) + len(start_tag)
        return start, page.index(end_tag, start)
    except ValueError as error:
        raise ValueError("Missing run-evidence script in flow page") from error


def evidence_from(page):
    start, end = evidence_bounds(page)
    return page[start:end]


def read_history(path):
    # Each new step fits on one JSON line. Decode those lines separately so one
    # emoji doesn't expand the entire screenshot history to four-byte characters.
    with path.open("rb") as source:
        opening = EVIDENCE_TAG.encode()
        for line in source:
            if opening not in line:
                continue
            header = line.partition(opening)[2]
            if header.endswith(STEPS_PREFIX):
                try:
                    evidence = json.loads(header[:-len(STEPS_PREFIX)] + b"}")
                    steps = []
                    for row in source:
                        if row.startswith(b"]}</script>"):
                            evidence["steps"] = steps
                            return evidence
                        if steps:
                            if not row.startswith(b","):
                                break
                            row = row[1:]
                        steps.append(json.loads(row))
                except json.JSONDecodeError:
                    pass
            break
    # Earlier and externally formatted recordings use ordinary JSON.
    return json.loads(evidence_from(path.read_bytes()))


@contextmanager
def lock_run(page):
    # The recorder replaces flow.html on every update. Lock a stable file instead.
    with (page.parent / ".flow.lock").open("a+b") as lock:
        if os.name == "nt":
            import msvcrt
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX)
        yield


def default_host():
    parents = Path(__file__).resolve().parents
    if (Path.home() / ".gemini" / "config" / "skills" in parents or
            any(parent.parts[-2:] == (".agents", "skills") for parent in parents)):
        return "antigravity"
    return "codex"


def record(args):
    step = {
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
    with lock_run(args.page):
        evidence = None
        if args.page.exists():
            evidence = read_history(args.page)
        if evidence is None:
            evidence = {"steps": []}
        if not isinstance(evidence, dict) or not isinstance(evidence.get("steps"), list):
            raise ValueError("Invalid steps in existing flow page")
        local = args.site if args.site in ("codex", "antigravity") else None
        requested = args.host or local
        # No host field in recordings through v0.2.1. They were always Codex.
        previous = evidence.get("host", "codex") if evidence["steps"] else None
        host = previous or requested or default_host()
        if host not in ("codex", "antigravity") or any(
                value and value != host for value in (local, requested)):
            raise ValueError("Recording host mismatch. Use a separate directory for each host.")
        evidence["host"] = host
        step["site"] = SITES["gemini" if args.site == "gemini" else host]
        evidence.update(status=STATUSES[args.status], live=True, state=args.status)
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


def json_bytes(value):
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    return text.encode("utf-8", errors="backslashreplace")


def write_evidence(path, evidence):
    header = {**evidence, "pollVersion": True}
    steps = header.pop("steps")
    # Keep large image previews in separate byte strings while writing both snapshots.
    payload = [json_bytes(header)[:-1], STEPS_PREFIX]
    for index, step in enumerate(steps):
        if index:
            payload.append(b"\n,")
        payload.append(json_bytes(step))
    latest = payload[-1] if steps else b""
    payload.append(b"\n]}")
    template = TEMPLATE.read_bytes()
    start, end = evidence_bounds(template)
    # Commit the independent replay first. A failed live refresh must not lose a recorded step.
    write_local(path, template[:start], *payload, template[end:])
    try:
        write_local(path.with_suffix(".js"), b"window.receiveFlowEvidence(", *payload, b");\n")
        revision = len(steps)
        # A one-step update is worthwhile once it is smaller than half the snapshot.
        incremental = revision > 1 and 2 * len(latest) < sum(map(len, payload))
        if incremental:
            state = json_bytes({"state": header.get("state"), "status": header.get("status")})
            try:
                write_local(path.with_name("flow-step.js"), f"window.receiveFlowStep({revision},".encode(),
                            state[:-1], b',"step":', latest, b"});\n")
            except OSError:
                incremental = False  # The full snapshot is already available.
        flag = ",true" if incremental else ""
        write_local(path.with_name("flow-version.js"), f"window.receiveFlowVersion({revision}{flag});\n".encode())
    except OSError as error:
        print(f"Step saved to {path}. Reload the page to see it. Live refresh failed: {error}", file=sys.stderr)


def write_local(path, *parts):
    output = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
    pending = Path(output.name)
    try:
        with output:
            output.writelines(parts)
        os.replace(pending, path)
    finally:
        pending.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("page", type=Path, help="Path to flow.html in this run's directory")
    parser.add_argument("site", choices=[*SITES, "local"])
    parser.add_argument("--host", choices=("codex", "antigravity"), help="Host of the new recording")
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
