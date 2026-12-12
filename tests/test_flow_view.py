import base64
from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stderr
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from threading import Barrier
import unittest
from unittest import mock

from scripts import flow_view


class FlowRecorderTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)
        self.page = self.folder / "flow.html"

    def append(self, title, *arguments, message=""):
        return subprocess.run(
            [sys.executable, "-B", flow_view.__file__, self.page, "codex", title,
             "--message-file", "-", *arguments],
            input=message, capture_output=True, text=True, timeout=20,
        )

    def evidence(self):
        return json.loads(flow_view.evidence_from(self.page.read_bytes()))

    def test_existing_embedded_history_survives_concurrent_cli_appends(self):
        image = self.folder / "screen.png"
        image.write_bytes(b"image bytes" * 30_000)
        message = "收到\n</script><b>在原对话中核对</b>"
        self.assertEqual(self.append("起点", "--attachment", image, message=message).returncode, 0)
        gate = Barrier(6)

        def append_together(index):
            gate.wait(timeout=10)
            result = self.append(str(index), message=f"回合 {index}")
            self.assertEqual(result.returncode, 0, result.stderr)

        with ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(append_together, range(6)))
        evidence = self.evidence()
        first, *others = evidence["steps"]
        self.assertEqual(first["message"], message)
        self.assertEqual(base64.b64decode(first["attachments"][0]["preview"].split(",")[1]), image.read_bytes())
        self.assertCountEqual([step["message"] for step in others], [f"回合 {i}" for i in range(6)])
        payload = (self.folder / "flow.js").read_bytes()
        self.assertEqual(json.loads(payload[len(b"window.receiveFlowEvidence("):-3]), evidence)
        probe = (self.folder / "flow-version.js").read_bytes()
        self.assertEqual(probe, b"window.receiveFlowVersion(7,true);\n")
        self.assertLess(len(probe), 100)
        delta = (self.folder / "flow-step.js").read_bytes()
        prefix = b"window.receiveFlowStep(7,"
        self.assertTrue(delta.startswith(prefix))
        self.assertEqual(json.loads(delta[len(prefix):-3]), {
            "step": others[-1], "state": evidence["state"], "status": evidence["status"],
        })
        self.assertLess(len(delta), 1024)

    def test_live_publish_error_keeps_committed_html_and_recovers_on_append(self):
        self.assertEqual(self.append("打开").returncode, 0)
        update = self.evidence()
        update["steps"].append({"title": "收到答复"})
        original_write = flow_view.write_local

        def fail_sidecar(path, *parts):
            if path.name == "flow.js":
                raise OSError("simulated interruption")
            original_write(path, *parts)

        with mock.patch.object(flow_view, "write_local", fail_sidecar), redirect_stderr(io.StringIO()) as errors:
            flow_view.write_evidence(self.page, update)
        self.assertIn("saved", errors.getvalue())
        self.assertEqual(self.evidence()["steps"], update["steps"])
        self.assertEqual((self.folder / "flow-version.js").read_text(), "window.receiveFlowVersion(1);\n")
        self.assertEqual(self.append("交付", "--status", "done").returncode, 0)
        recovered = self.evidence()
        self.assertEqual([step["title"] for step in recovered["steps"]], ["打开", "收到答复", "交付"])
        self.assertEqual(recovered["state"], "done")
        self.assertEqual((self.folder / "flow-version.js").read_text(), "window.receiveFlowVersion(3,true);\n")

    def test_large_new_picture_and_unwritable_delta_use_full_snapshot(self):
        self.assertEqual(self.append("开始").returncode, 0)
        image = self.folder / "new.png"
        image.write_bytes(b"synthetic" * 40000)
        self.assertEqual(self.append("收到图片", "--attachment", image, message="第一张图").returncode, 0)
        probe = self.folder / "flow-version.js"
        self.assertEqual(probe.read_text(), "window.receiveFlowVersion(2);\n")
        delta = self.folder / "flow-step.js"
        self.assertFalse(delta.exists())

        # The optional delta can fail on disk while the full snapshot is writable.
        delta.mkdir()
        result = self.append("完成", "--status", "done", message="最后一轮\n📷 </script>")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(probe.read_text(), "window.receiveFlowVersion(3);\n")
        evidence = self.evidence()
        payload = (self.folder / "flow.js").read_bytes()
        self.assertEqual(json.loads(payload[len(b"window.receiveFlowEvidence("):-3]), evidence)
        self.assertEqual(evidence["steps"][-1]["message"], "最后一轮\n📷 </script>")
        self.assertEqual(evidence["state"], "done")

    def test_appends_to_a_recording_from_the_two_file_format(self):
        legacy = {"state": "running", "live": True, "steps": [{"title": "旧步骤"}]}
        html = flow_view.TEMPLATE.read_text(encoding="utf-8")
        self.page.write_text(html.replace(flow_view.EVIDENCE_TAG + "null",
                                          flow_view.EVIDENCE_TAG + json.dumps(legacy)), encoding="utf-8")
        result = self.append("继续")
        self.assertEqual(result.returncode, 0, result.stderr)
        evidence = self.evidence()
        self.assertTrue(evidence["pollVersion"])
        self.assertEqual([step["title"] for step in evidence["steps"]], ["旧步骤", "继续"])

    def test_multiline_import_appends_and_malformed_history_is_preserved(self):
        template = flow_view.TEMPLATE.read_text(encoding="utf-8")
        older = {"title": "两行\n标题", "message": "之前的 📷"}
        body = '{"state":"running","steps":[\n' + json.dumps(older, indent=2) + '\n]}'
        self.page.write_text(template.replace(flow_view.EVIDENCE_TAG + "null", flow_view.EVIDENCE_TAG + body),
                             encoding="utf-8")
        result = self.append("补充", message="正文")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.evidence()["steps"][0], older)
        corrupt = self.page.read_bytes().replace(b'\n,{', b'\n{', 1)
        self.page.write_bytes(corrupt)
        self.assertNotEqual(self.append("无法追加").returncode, 0)
        self.assertEqual(self.page.read_bytes(), corrupt)


if __name__ == "__main__":
    unittest.main()
