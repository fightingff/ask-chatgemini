import codecs
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "read_local_text.py"


class ReadLocalTextTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.source = Path(directory.name) / "source.txt"

    def run_reader(self, contents, *arguments):
        self.source.write_bytes(contents)
        return subprocess.run(
            [sys.executable, str(SCRIPT), *arguments, "--", str(self.source)],
            capture_output=True,
            text=True,
            timeout=5,
        )

    def read(self, contents, *arguments):
        result = self.run_reader(contents, *arguments)
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    def assert_rejected(self, contents, message, *arguments):
        result = self.run_reader(contents, *arguments)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(result.stdout, "")
        self.assertIn(message, result.stderr)

    def test_whole_file_keeps_previous_payload(self):
        content = "甲\r\n乙"
        payload = self.read(codecs.BOM_UTF8 + content.encode("utf-8"))
        self.assertEqual(payload, {"basename": "source.txt", "text": content, "utf8_bom": True})
        self.assertEqual(self.read(b"")["text"], "")

    def test_range_marks_inclusive_lines_and_preserves_line_endings(self):
        data = codecs.BOM_UTF8 + "甲\r\n\ufeff乙\r\n丙".encode("utf-8")
        first = self.read(data, "--lines", "1:1")
        self.assertEqual(first["text"], "甲\r\n")
        self.assertTrue(first["utf8_bom"])
        excerpt = self.read(data, "--lines", "2:3")
        self.assertEqual(excerpt["text"], "\ufeff乙\r\n丙")
        self.assertFalse(excerpt["utf8_bom"])
        self.assertEqual(excerpt["lines"], {"start": 2, "end": 3})

    def test_small_range_from_large_file(self):
        contents = b"outside " + b"x" * (100 * 1024) + b"\nselected\r\nblank next\n\nexcluded\n"
        self.assert_rejected(contents, "file exceeds")
        excerpt = self.read(contents, "--lines", "2:4")
        self.assertEqual(excerpt["text"], "selected\r\nblank next\n\n")

    def test_range_rejects_invalid_bounds_and_missing_lines(self):
        for bounds in ("0:1", "2:1", "1:"):
            with self.subTest(bounds=bounds):
                self.assert_rejected(b"line\n", "error:", "--lines", bounds)
        for contents in (b"", codecs.BOM_UTF8, b"only one\n"):
            with self.subTest(contents=contents):
                self.assert_rejected(contents, "past end of file", "--lines", "1:2")
        self.assert_rejected(codecs.BOM_UTF8, "past end of file", "--lines", "1:1")

    def test_selected_line_must_fit_without_truncation(self):
        limit = 16 * 1024
        self.assertEqual(len(self.read(b"x" * limit, "--lines", "1:1")["text"]), limit)
        self.assert_rejected(b"x" * (limit + 1), "selected lines exceed", "--lines", "1:1")
        self.assert_rejected(b"skip\n\xff", "not valid UTF-8", "--lines", "2:2")
        self.assert_rejected(b"skip\n\x00", "binary control characters", "--lines", "2:2")

    def test_scan_limit_bounds_even_a_single_skipped_line(self):
        prefix = b"x" * (8 * 1024 * 1024 - 3)
        contents = prefix + b"\nok"
        self.assertEqual(self.read(contents, "--lines", "2:2")["text"], "ok")
        self.assert_rejected(b"x" + contents, "scan limit", "--lines", "2:2")


if __name__ == "__main__":
    unittest.main()
