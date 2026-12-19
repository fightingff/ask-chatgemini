#!/usr/bin/env python3
"""Install the offline Ask Chat Gemini skill bundle for Google Antigravity."""

import argparse
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory


SOURCE = Path(__file__).resolve().parents[1]
NAME = "ask-chatgemini"
# Never copy recordings, local test outputs, user data or repository metadata.
FILES = (
    "SKILL.md",
    "docs/flow.html",
    "docs/review.html",
    "references/antigravity.md",
    "references/file-transfer.md",
    "references/flow-view.md",
    "references/prompt-spec.md",
    "references/review.md",
    "references/share.md",
    "references/ui-reference.md",
    "scripts/flow_view.py",
    "scripts/install_antigravity.py",
    "scripts/read_local_text.py",
    "scripts/share_review.py",
)


def install(workspace=None, dry_run=False):
    root = Path.home() if workspace is None else workspace.expanduser()
    if not root.is_dir():
        raise ValueError(f"Choose an existing workspace directory: {root}")
    parent = root.resolve()
    parts = (".gemini", "config", "skills") if workspace is None else (".agents", "skills")
    for part in parts:
        parent = parent / part
        if parent.is_symlink():
            raise ValueError(f"Refusing to follow a linked skill directory: {parent}")
    dest = parent / NAME
    if dest.exists() or dest.is_symlink():
        raise FileExistsError(f"Already exists: {dest}. Back up or move it before installing.")
    for name in FILES:
        source = SOURCE / name
        if not source.is_file() or source.resolve() != source:
            raise ValueError(f"Missing or linked bundle file: {name}")
    if dry_run:
        return dest
    parent.mkdir(parents=True, exist_ok=True)
    # Build outside the one-level skill scan. A failed copy exposes no partial skill.
    with TemporaryDirectory(dir=parent) as temp:
        bundle = Path(temp) / NAME
        for name in FILES:
            target = bundle / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(SOURCE / name, target)
        bundle.rename(dest)
    return dest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace", type=Path, help="Use PROJECT/.agents/skills instead of ~/.gemini/config/skills")
    parser.add_argument("--dry-run", action="store_true", help="Check the bundle and destination without writing")
    args = parser.parse_args()
    try:
        dest = install(args.workspace, args.dry_run)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print("Would install:" if args.dry_run else "Installed:", dest)
    if not args.dry_run:
        print("In Antigravity App try: /ask-chatgemini 离线演示，不联系 Gemini。")


if __name__ == "__main__":
    main()
