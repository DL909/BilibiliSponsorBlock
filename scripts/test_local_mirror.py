"""Regression coverage for the snapshot importer and extension lookup contract."""
import hashlib
import json
import sqlite3
import tempfile
import threading
import unittest
import zipfile
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch

import local_mirror as mirror


class LocalMirrorTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.archive = Path(folder.name) / "data.zip"
        with zipfile.ZipFile(self.archive, "w") as z:
            z.writestr("public-skip-segments-2026-11-22.csv",
                       "videoID,cid,startTime,endTime,category\n"
                       "BV1111wBbE2a,101,5.0,7.5,sponsor\n"
                       "BV1111wBbE2a,202,2.1,4.2,intro\n")
        self.db = sqlite3.connect(":memory:", check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.addCleanup(self.db.close)

    def test_mismatched_archive_rejected_before_import(self):
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            mirror.load_snapshot(self.archive, self.db)

    def test_new_snapshot_selected_by_digest_even_when_renamed(self):
        with zipfile.ZipFile(self.archive, "w") as z:
            z.writestr("public-skip-segments-2026-12-12.csv",
                       "videoID,cid,startTime,endTime,category\n"
                       "BV1111wBbE2a,101,5,6,sponsor\n"
                       "BV1111wBbE2a,101,7,8,sponsor\n")
        digest = hashlib.sha256(self.archive.read_bytes()).hexdigest()
        with patch.dict(mirror.SNAPSHOTS, {digest: "2026-12-12"}):
            stats = mirror.load_snapshot(self.archive, self.db)
        self.assertEqual(stats["snapshot"], "2026-12-12")
        self.assertEqual((stats["segments"], stats["videos"], stats["parts"]), (2, 1, 1))

    def test_read_only_and_part_specific(self):
        digest = hashlib.sha256(self.archive.read_bytes()).hexdigest()
        with patch.dict(mirror.SNAPSHOTS, {digest: "2026-11-22"}):
            stats = mirror.load_snapshot(self.archive, self.db)
            self.assertEqual(stats["segments"], 2)
        with self.assertRaises(sqlite3.OperationalError):
            self.db.execute("DELETE FROM public_segments")
        with mirror.LocalMirror(("127.0.0.1", 0), mirror.Handler) as server:
            server.stats = stats
            server.db = self.db
            server.lock = threading.Lock()
            queries = []
            self.db.set_trace_callback(queries.append)
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                prefix = hashlib.sha256(b"BV1111wBbE2a").hexdigest()[:4]
                for method, path, status, value in [
                    ("GET", "api/segments?bv=BV1111wBbE2a&cid=101", 200,
                     [{"videoID": "BV1111wBbE2a", "startTime": 5.0, "endTime": 7.5, "category": "sponsor"}]),
                    ("GET", "api/segments?bv=BV1111wBbE2a&cid=303", 200, []),
                    ("GET", "api/segments?bv=BV1111wBbE2a&cid=101&cid=202", 400, None),
                    ("GET", "api/ready", 200, {"ready": True, "readOnly": True, "snapshot": "2026-11-22"}),
                    ("GET", "license", 200, {
                        "attribution": "BilibiliSponsorBlock / 小电视空降助手及其社区贡献者",
                        "license": "CC BY-NC-SA 4.0", "licenseUrl": mirror.LICENSE,
                        "snapshot": "2026-11-22", "source": mirror.SOURCE + "2026-11-22",
                    }),
                    ("GET", "api/stats", 200, {"snapshot": "2026-11-22", "readOnly": True, "license": "CC BY-NC-SA 4.0", "segments": 2, "videos": 1, "parts": 2}),
                    ("GET", f"api/skipSegments/{prefix}", 200, None),
                    ("POST", "api/segments", 405, None),
                    ("GET", "api/unknown", 404, None),
                ]:
                    with self.subTest(path=path, method=method):
                        c = HTTPConnection(*server.server_address, timeout=3)
                        try:
                            c.request(method, "/readonly/" + path)
                            r = c.getresponse()
                            self.assertEqual(r.status, status)
                            self.assertEqual(r.getheader("Access-Control-Allow-Origin"), "*")
                            payload = json.load(r)
                            if value is not None:
                                self.assertEqual(payload, value)
                            elif path == f"api/skipSegments/{prefix}":
                                self.assertEqual(len(payload), 2)
                                self.assertEqual(payload[0]["segments"][0]["segment"], [5.0, 7.5])
                        finally:
                            c.close()
                self.assertFalse(any("COUNT(" in query.upper() for query in queries))
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
