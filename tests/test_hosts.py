import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from scripts import flow_view, share_review


class RecordingHosts(unittest.TestCase):
    def test_antigravity_session_and_public_copy(self):
        with tempfile.TemporaryDirectory() as root:
            page = Path(root) / 'flow.html'

            def append(site, *options, ok=True):
                return subprocess.run([sys.executable, '-B', flow_view.__file__, page,
                                       site, 'private-title', *options],
                                      capture_output=True, text=True, check=ok)

            append('antigravity', '--host', 'antigravity')
            append('gemini')
            append('local', '--status', 'done')
            info = flow_view.read_history(page)
            self.assertEqual(info['host'], 'antigravity')
            self.assertEqual([s['site'] for s in info['steps']],
                             ['Antigravity 本地', 'Gemini 网页', 'Antigravity 本地'])
            self.assertNotEqual(append('codex', ok=False).returncode, 0)
            self.assertEqual(flow_view.read_history(page), info)
            dest = page.with_name('public.html')
            share_review.export(page, dest)
            public = dest.read_text()
            self.assertIn('Antigravity × Gemini', public)
            self.assertNotIn('private-title', public)
            self.assertNotIn('Codex', public)
