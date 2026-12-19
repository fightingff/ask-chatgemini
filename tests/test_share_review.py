"""Offline tests of the public replay boundary and command-line tool."""

import base64
import hashlib
import html
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from scripts import flow_view, share_review


class PublicReplayTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.page = self.root / "flow.html"
        self.output = self.root / "public.html"
        self.captions = self.root / "captions.json"

    def cli(self, *args):
        return subprocess.run(
            [sys.executable, "-B", share_review.__file__, self.page, self.output, *args],
            capture_output=True, text=True, timeout=10,
        )

    def record(self, steps):
        flow_view.write_evidence(self.page, {"steps": steps, "state": "private state"})

    def test_recorded_private_data_never_leaves_input(self):
        secret = "sensitive-example"
        image = self.root / f"{secret}.png"
        image.write_bytes(b"sample binary payload" * 50)
        for site in ("codex", "gemini"):
            subprocess.run(
                [sys.executable, "-B", flow_view.__file__, self.page, site, secret,
                 "--message-file", "-", "--attachment", image, "--attachment-name", secret,
                 "--action", secret, "--check", secret, "--example", secret,
                 "--data", secret, "--edge", f"https://example.test/{secret}"],
                input=secret + "</script>\n" + str(image), capture_output=True, text=True,
                timeout=10, check=True,
            )
        original = self.page.read_bytes()
        self.assertIn(secret.encode(), original)
        existing = set(self.root.iterdir())
        result = self.cli()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(set(self.root.iterdir()) - existing, {self.output})
        self.assertEqual(self.page.read_bytes(), original)
        page = self.output.read_text(encoding="utf-8")
        for marker in (secret, str(self.root), "data:image", "example.test", "run-evidence",
                       "flow-version.js", "flow-step.js", "flow.js", "<img", "<a ",
                       "http:", "https:", "src=", base64.b64encode(image.read_bytes()).decode()):
            self.assertNotIn(marker, page + result.stdout + result.stderr)
        self.assertIn("发送消息", page)
        self.assertIn("收到回复", page)
        self.assertIn("default-src 'none'", page)
        script = page.partition("<script>")[2].partition("</script>")[0]
        self.assertTrue(script)
        digest = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
        self.assertIn("script-src 'sha256-" + digest + "'", page)

    def test_only_step_order_roles_and_message_presence_change_output(self):
        def generate(value):
            steps = [{"site": site, "title": value, "private": value}
                     for site in [flow_view.SITES["codex"], flow_view.SITES["gemini"], value]]
            steps[-1]["message"] = value
            self.record(steps)
            path = self.root / (value + ".html")
            share_review.export(self.page, path)
            return path.read_text(encoding="utf-8")

        page = generate("secret-a")
        self.assertEqual(page, generate("secret-b"))
        self.assertIn("其他步骤", page)
        self.assertIn("本地操作", page)
        self.assertIn("网页操作", page)
        self.assertNotIn("private state", page)

    def test_approved_captions_are_text_only(self):
        self.record([{"title": "hidden"}, {"site": "Gemini 网页"}])
        caption = '公开摘要 </script><img src=x onerror="alert(1)"> & 引号'
        self.captions.write_text(json.dumps({"2": caption}), encoding="utf-8")
        result = self.cli("--captions", self.captions)
        self.assertEqual(result.returncode, 0, result.stderr)
        page = self.output.read_text(encoding="utf-8")
        self.assertEqual(page.count(html.escape(caption)), 1)
        self.assertNotIn("<img", page)
        self.assertEqual(page.count("</script>"), 1)
        self.assertNotIn("innerHTML", page)
        self.assertIn("含 1 条另附摘要", page)

    def test_invalid_or_ambiguous_captions_fail_closed(self):
        self.record([{"site": "Codex 本地"}])
        for item in [{}, [], {"1": " "}, {"01": "a"}, {"0": "a"}, {"2": "b"},
                     {"1": 2}, {"1": ["bad"]}, {"1": "a" * 161}, {"1": "A\u202eB"},
                     {"1": "A\nB"}, {"1": "\ud800"}]:
            with self.subTest(item=item):
                self.captions.write_text(json.dumps(item), encoding="utf-8")
                with self.assertRaises(ValueError):
                    share_review.export(self.page, self.output, self.captions)
                self.assertFalse(self.output.exists())
        self.captions.write_text('{"1":"secret-a","1":"secret-b"}', encoding="utf-8")
        result = self.cli("--captions", self.captions)
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn("secret", result.stderr)
        self.assertFalse(self.output.exists())

    def test_rejects_missing_or_invalid_steps(self):
        for data in ("", "null", '{"steps":[]}', '{"steps":[0]}', '{"steps":{}}'):
            self.page.write_text(flow_view.EVIDENCE_TAG + data + "</script>", encoding="utf-8")
            with self.assertRaises(ValueError):
                share_review.export(self.page, self.output)
            self.assertFalse(self.output.exists())

    def test_no_overwrite_or_recording_destination(self):
        self.record([{"title": "first"}])
        original = self.page.read_bytes()
        self.output.write_bytes(b"keep me")
        with self.assertRaises(FileExistsError):
            share_review.export(self.page, self.output)
        for destination in [self.page, self.root / "another.txt", self.root / "FLOW.HTML"]:
            with self.assertRaises(ValueError):
                share_review.export(self.page, destination)
        self.assertEqual(self.output.read_bytes(), b"keep me")
        self.assertEqual(self.page.read_bytes(), original)


if __name__ == "__main__":
    unittest.main()
