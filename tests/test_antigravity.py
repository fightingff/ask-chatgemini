"""Exercise the installed bundle without accessing the user's skill directories."""

import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from scripts import flow_view
from scripts import install_antigravity as installer


class AntigravityInstallTest(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name).resolve()
        self.env = {**os.environ, "HOME": str(self.root), "USERPROFILE": str(self.root)}

    def run_cli(self, *args):
        return subprocess.run(
            [sys.executable, "-B", *args], env=self.env, cwd=self.root,
            text=True, capture_output=True, check=True, timeout=20,
        )

    def test_global_install_supports_recording_and_private_export(self):
        dest = self.root / ".gemini/config/skills/ask-chatgemini"
        self.run_cli(installer.__file__, "--dry-run")
        self.assertFalse((self.root / ".gemini").exists())
        self.run_cli(installer.__file__)
        page = self.root / "flow.html"
        writer = dest / "scripts/flow_view.py"
        self.run_cli(writer, page, "local", "private-topic")
        self.run_cli(writer, page, "gemini", "reply", "--host", "antigravity", "--status", "done")
        data = flow_view.read_history(page)
        self.assertEqual(data["host"], "antigravity")
        self.assertEqual([s["site"] for s in data["steps"]], ["Antigravity 本地", "Gemini 网页"])
        public = self.root / "public.html"
        self.run_cli(dest / "scripts/share_review.py", page, public)
        output = public.read_text(encoding="utf-8")
        self.assertIn("Antigravity × Gemini", output)
        self.assertNotIn("private-topic", output)

    def test_workspace_bundle_is_self_contained_and_never_overwrites(self):
        dest = installer.install(self.root)
        self.assertEqual(dest, self.root / ".agents/skills/ask-chatgemini")
        self.assertEqual({p.relative_to(dest).as_posix() for p in dest.rglob("*") if p.is_file()},
                         set(installer.FILES))
        for page in dest.rglob("*.md"):
            for link in re.findall(r"\]\(([^)]+)\)", page.read_text(encoding="utf-8")):
                if not link.startswith(("https://", "#")):
                    self.assertTrue((page.parent / link.split("#")[0]).is_file(), link)
        (dest / "SKILL.md").write_text("custom", encoding="utf-8")
        with self.assertRaises(FileExistsError):
            installer.install(self.root)
        self.assertEqual((dest / "SKILL.md").read_text(encoding="utf-8"), "custom")

    def test_rejects_unwanted_files_and_linked_resources(self):
        project = self.root / "project"
        project.mkdir()
        source = self.root / "source"
        for name in installer.FILES:
            path = source / name
            path.parent.mkdir(exist_ok=True, parents=True)
            shutil.copyfile(installer.SOURCE / name, path)
        (source / "docs/private.html").write_text("private", encoding="utf-8")
        with patch.object(installer, "SOURCE", source):
            dest = installer.install(project)
            self.assertFalse((dest / "docs/private.html").exists())
            (source / "SKILL.md").unlink()
            try:
                (source / "SKILL.md").symlink_to(source / "docs/private.html")
            except OSError as exc:
                self.skipTest(f"Symlinks unavailable: {exc}")
            with self.assertRaises(ValueError):
                installer.install(self.root)
        self.assertFalse((self.root / ".agents").exists())
        (self.root / ".agents").symlink_to(source, target_is_directory=True)
        with self.assertRaises(ValueError):
            installer.install(self.root)
        self.assertFalse((source / "skills").exists())

    def test_failed_copy_leaves_no_partial_installation(self):
        with patch.object(installer.shutil, "copyfile", side_effect=OSError("disk full")):
            with self.assertRaises(OSError):
                installer.install(self.root)
        self.assertEqual(list((self.root / ".agents/skills").iterdir()), [])


if __name__ == "__main__":
    unittest.main()
