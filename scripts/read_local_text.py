#!/usr/bin/env python3
"""Read a UTF-8 file or an explicit line range for a Gemini prompt."""

import argparse
import codecs
import json
import os
import re
import stat
import sys
import unicodedata
from pathlib import Path


MAX_BYTES = 16 * 1024
MAX_SCAN_BYTES = 8 * 1024 * 1024
SCAN_CHUNK_BYTES = 64 * 1024


def parse_line_range(value):
    if not re.fullmatch(r"[0-9]+:[0-9]+", value):
        raise argparse.ArgumentTypeError("use START:END with 1-based inclusive line numbers")
    start, end = map(int, value.split(":"))
    if start < 1 or end < start:
        raise argparse.ArgumentTypeError("line numbers must satisfy 1 <= START <= END")
    return start, end


def read_line_range(source, start, end):
    excerpt = bytearray()
    scanned = 0
    line_number = 1

    while True:
        # Read one byte beyond each limit to distinguish a full result from truncation.
        limit = min(SCAN_CHUNK_BYTES, MAX_SCAN_BYTES - scanned + 1)
        if line_number >= start:
            limit = min(limit, MAX_BYTES - len(excerpt) + 1)
        chunk = source.readline(limit)
        if not chunk:
            break

        scanned += len(chunk)
        if scanned > MAX_SCAN_BYTES:
            raise ValueError(f"requested lines exceed the {MAX_SCAN_BYTES}-byte scan limit")
        if line_number >= start:
            if len(excerpt) + len(chunk) > MAX_BYTES:
                raise ValueError(f"selected lines exceed the {MAX_BYTES}-byte limit")
            excerpt.extend(chunk)

        if chunk.endswith(b"\n"):
            if line_number == end:
                return bytes(excerpt)
            line_number += 1

    if line_number == end and excerpt and not excerpt.endswith(b"\n"):
        return bytes(excerpt)
    raise ValueError("requested line range extends past end of file")


def read_local_text(path, lines=None):
    flags = os.O_RDONLY | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
    descriptor = os.open(path, flags)
    try:
        if not stat.S_ISREG(os.fstat(descriptor).st_mode):
            raise ValueError("only regular files are supported")
        with os.fdopen(descriptor, "rb", closefd=False) as source:
            data = read_line_range(source, *lines) if lines else source.read(MAX_BYTES + 1)
    finally:
        os.close(descriptor)

    if len(data) > MAX_BYTES:
        raise ValueError(f"file exceeds the {MAX_BYTES}-byte limit")

    has_bom = (lines is None or lines[0] == 1) and data.startswith(codecs.BOM_UTF8)
    try:
        text = data.decode("utf-8-sig" if has_bom else "utf-8")
    except UnicodeDecodeError as error:
        raise ValueError("file is not valid UTF-8") from error

    if lines and not text:
        raise ValueError("requested line range extends past end of file")
    if any(unicodedata.category(char) == "Cc" and char not in "\t\r\n" for char in text):
        raise ValueError("file contains binary control characters")

    payload = {"basename": path.name, "text": text, "utf8_bom": has_bom}
    if lines:
        payload["lines"] = {"start": lines[0], "end": lines[1]}
    return payload


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path, help="one explicitly selected local file")
    parser.add_argument(
        "--lines",
        type=parse_line_range,
        metavar="START:END",
        help="read the inclusive range of 1-based LF or CRLF lines",
    )
    args = parser.parse_args()

    try:
        payload = read_local_text(args.path, args.lines)
    except OSError as error:
        parser.exit(1, f"Could not read the input file: {error.strerror or 'I/O error'}.\n")
    except ValueError as error:
        parser.exit(1, f"Could not read the input file: {error}.\n")

    output = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    # Escape surrogate-escaped filename bytes while writing the UTF-8 text directly.
    sys.stdout.buffer.write(output.encode("utf-8", errors="backslashreplace") + b"\n")


if __name__ == "__main__":
    main()
