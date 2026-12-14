"""Serve the published anonymous snapshot to a local BilibiliSponsorBlock client."""
import argparse
import csv
import hashlib
import io
import json
import re
import sqlite3
import sys
import threading
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit


SNAPSHOTS = {
    "13ac20cc1ca80bab77432e8b04c180e3b514854fc1f3f8cbb8f398f7b8210f6f": "2026-12-12",
    "9d460cec64b5484771dd057c2780b126a8194afec86f80863bc795f8d608a1dc": "2026-11-22",
}
LICENSE = "https://creativecommons.org/licenses/by-nc-sa/4.0/"
SOURCE = "https://github.com/yingluom/BilibiliSponsorBlock/releases/tag/data-"
FIELDS = ["videoID", "cid", "startTime", "endTime", "category"]


def load_snapshot(archive, db):
    # Hash and import from the same open file. Identify the release by
    # its digest, even if the ZIP was renamed. Never extract files to disk.
    with archive.open("rb") as stream:
        digest = hashlib.sha256()
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
        date = SNAPSHOTS.get(digest.hexdigest())
        if not date:
            raise ValueError("SHA-256 mismatch. Expected an anonymous release ZIP from " + ", ".join(SNAPSHOTS.values()))
        stream.seek(0)
        with zipfile.ZipFile(stream) as bundle:
            with bundle.open(f"public-skip-segments-{date}.csv") as member:
                rows = csv.reader(io.TextIOWrapper(member, encoding="utf-8", newline=""))
                if next(rows, None) != FIELDS:
                    raise ValueError("Unexpected CSV header")
                schema = Path(__file__).resolve().parents[1] / "worker" / "schema.sql"
                db.executescript(schema.read_text(encoding="utf-8"))
                with db:
                    db.executemany("INSERT INTO public_segments VALUES (?,?,?,?,?)", rows)

    # Store one prefix per video. The main table already indexes each part and interval.
    db.create_function("hash_prefix", 1, lambda bv: hashlib.sha256(bv.encode()).hexdigest()[:4])
    with db:
        db.execute("CREATE TABLE video_prefixes (prefix TEXT, videoID TEXT, PRIMARY KEY(prefix, videoID)) WITHOUT ROWID")
        db.execute("INSERT INTO video_prefixes SELECT hash_prefix(videoID), videoID FROM public_segments GROUP BY videoID")
    db.execute("PRAGMA query_only=ON")
    segments, videos, parts = db.execute(
        "SELECT (SELECT COUNT(*) FROM public_segments), (SELECT COUNT(*) FROM video_prefixes), "
        "(SELECT COUNT(*) FROM (SELECT videoID,cid FROM public_segments GROUP BY videoID,cid))"
    ).fetchone()
    return {
        "snapshot": date, "readOnly": True, "license": "CC BY-NC-SA 4.0",
        "segments": segments, "videos": videos, "parts": parts,
    }


def segment_uuid(bv, cid, start, end, category):
    payload = json.dumps([bv, cid, start, end, category], separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def group_prefix_rows(rows):
    grouped = {}
    for row in rows:
        key = (row["videoID"], row["cid"])
        bucket = grouped.setdefault(key, {"videoID": row["videoID"], "cid": row["cid"], "segments": []})
        bucket["segments"].append({
            "segment": [row["startTime"], row["endTime"]],
            "cid": row["cid"],
            "category": row["category"],
            "actionType": "skip",
            "UUID": segment_uuid(row["videoID"], row["cid"], row["startTime"], row["endTime"], row["category"]),
        })
    return list(grouped.values())


class LocalMirror(ThreadingHTTPServer):
    def get_request(self):
        conn, address = super().get_request()
        conn.settimeout(3)
        return conn, address


class Handler(BaseHTTPRequestHandler):
    def log_request(self, code="-", size="-"):
        pass  # BV and CID stay out of console logs.

    def reply(self, status, data):
        body = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "public, max-age=300" if status == 200 else "no-store")
        self.send_header("Link", f'<{LICENSE}>; rel="license"')
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
        if status == 405:
            self.send_header("Allow", "GET, HEAD, OPTIONS")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
        self.send_header("Access-Control-Max-Age", "86400")
        self.end_headers()

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        url = urlsplit(self.path)
        path = re.sub(r"^/readonly(?=/|$)", "", url.path) or "/"
        date = self.server.stats["snapshot"]
        if path == "/api/ready":
            self.reply(200, {"ready": True, "readOnly": True, "snapshot": date})
        elif path == "/license":
            self.reply(200, {
                "attribution": "BilibiliSponsorBlock / 小电视空降助手及其社区贡献者",
                "license": "CC BY-NC-SA 4.0", "licenseUrl": LICENSE,
                "snapshot": date, "source": SOURCE + date,
            })
        elif path == "/api/stats":
            self.reply(200, self.server.stats)
        elif re.fullmatch(r"/api/skipSegments/[a-f0-9]{4}", path):
            prefix = path[-4:]
            with self.server.lock:
                rows = self.server.db.execute(
                    "SELECT videoID, cid, startTime, endTime, category FROM video_prefixes "
                    "JOIN public_segments USING (videoID) "
                    "WHERE prefix = ? ORDER BY videoID, cid, startTime, endTime, category", (prefix,)
                ).fetchall()
            self.reply(200, group_prefix_rows(rows))
        elif path == "/api/segments":
            try:
                params = parse_qs(url.query, keep_blank_values=True, max_num_fields=2)
                bv, = params.get("bv", [])
                cid, = params.get("cid", [])
                if not re.fullmatch(r"BV[0-9A-Za-z]{10}", bv) or not re.fullmatch(r"[1-9][0-9]{0,19}", cid):
                    raise ValueError
            except ValueError:
                self.reply(400, {"error": "valid_bv_and_cid_required"})
                return
            with self.server.lock:
                rows = self.server.db.execute(
                    "SELECT videoID, startTime, endTime, category FROM public_segments "
                    "WHERE videoID = ? AND cid = ? ORDER BY startTime, endTime, category", (bv, cid)
                ).fetchall()
            self.reply(200, [dict(row) for row in rows])
        else:
            self.reply(404, {"error": "not_found"})

    def reject_write(self):
        self.reply(405, {"error": "read_only"})

    do_POST = do_PUT = do_DELETE = do_PATCH = reject_write


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="published anonymous ZIP (" + ", ".join(SNAPSHOTS.values()) + ")")
    parser.add_argument("--host", default="127.0.0.1", help="Bind address (default 127.0.0.1; use 0.0.0.0 for LAN/NAS)")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("--port must be between 1 and 65535")
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.row_factory = sqlite3.Row
    try:
        stats = load_snapshot(args.archive, db)
        with LocalMirror((args.host, args.port), Handler) as server:
            server.stats = stats
            server.db = db
            server.lock = threading.Lock()
            display_host = "127.0.0.1" if args.host == "0.0.0.0" else args.host
            print(f"{stats['segments']} segments ready at http://{display_host}:{args.port}/readonly "
                  f"(snapshot {stats['snapshot']})", flush=True)
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    except (ValueError, OSError, sqlite3.Error, zipfile.BadZipFile) as exc:
        sys.exit(str(exc))
    finally:
        db.close()


if __name__ == "__main__":
    main()
