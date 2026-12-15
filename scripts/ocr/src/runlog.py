"""
runlog.py -- per-run structured + human-readable logging.

Every run gets its own folder  <log_root>/<run_id>/  containing
  run.log        human-readable, DEBUG level (also INFO on the console)
  events.jsonl   every event, one JSON object per line (machine-readable)
  results.jsonl  one record per FINAL output row (what ended up in the CSV)
  summary.json   outcome of the run (written even if the run crashes)
and <log_root>/latest_run.txt points at the newest run folder (no symlinks:
Google Drive / Colab mounts do not support them reliably).

Contract: a run that reaches the end always emits >=1 `page_result` event per
page and a `run_end` event with an explicit status. A run that produced zero
rows is NOT reported as success (status NO_ROWS).
"""
from __future__ import annotations

import json
import logging
import platform
import subprocess
import sys
import threading
import time
import traceback
import uuid
from collections import Counter
from contextlib import contextmanager
from pathlib import Path

from cache import _json_default

ROOT_LOGGER = "ocr"


class RunLogger:
    def __init__(self, log_root: str | Path, verbose: bool = False, run_id: str | None = None):
        self.run_id = run_id or f"{time.strftime('%Y%m%dT%H%M%S')}_{uuid.uuid4().hex[:6]}"
        self.dir = Path(log_root) / self.run_id
        self.dir.mkdir(parents=True, exist_ok=True)
        self.t0 = time.perf_counter()
        self.started = time.strftime("%Y-%m-%dT%H:%M:%S")
        self.counters: Counter = Counter()
        self._lock = threading.Lock()
        self._events = open(self.dir / "events.jsonl", "a", encoding="utf-8", buffering=1)
        self._results = open(self.dir / "results.jsonl", "a", encoding="utf-8", buffering=1)

        self.log = logging.getLogger(ROOT_LOGGER)
        self.log.setLevel(logging.DEBUG)
        self.log.propagate = False
        for h in list(self.log.handlers):      # a previous run in the same interpreter (Colab!)
            self.log.removeHandler(h)
            try:
                h.close()
            except Exception:
                pass
        fmt = logging.Formatter("%(asctime)s | %(levelname)-7s | %(threadName)-12s | %(name)s | %(message)s")
        fh = logging.FileHandler(self.dir / "run.log", encoding="utf-8")
        fh.setLevel(logging.DEBUG); fh.setFormatter(fmt)
        ch = logging.StreamHandler(sys.stdout)
        ch.setLevel(logging.DEBUG if verbose else logging.INFO)
        ch.setFormatter(logging.Formatter("%(asctime)s | %(levelname)-7s | %(message)s", "%H:%M:%S"))
        self.log.addHandler(fh); self.log.addHandler(ch)
        (Path(log_root) / "latest_run.txt").write_text(str(self.dir) + "\n", encoding="utf-8")

    # -- structured events --------------------------------------------------
    def _write(self, fh, rec: dict) -> None:
        line = json.dumps(rec, ensure_ascii=False, default=_json_default)
        with self._lock:
            fh.write(line + "\n")
            fh.flush()

    def event(self, kind: str, **data) -> None:
        self.counters[f"event:{kind}"] += 1
        self._write(self._events, {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"),
                                   "t": round(time.perf_counter() - self.t0, 3),
                                   "run_id": self.run_id, "event": kind, **data})

    def result(self, **data) -> None:
        self.counters["results"] += 1
        self._write(self._results, {"run_id": self.run_id, **data})

    @contextmanager
    def stage(self, name: str, **data):
        self.log.info("=== stage start: %s %s", name, data or "")
        self.event("stage_start", stage=name, **data)
        t = time.perf_counter()
        try:
            yield
        except BaseException as exc:
            dt = round(time.perf_counter() - t, 3)
            self.log.error("=== stage FAILED: %s after %.2fs: %r", name, dt, exc)
            self.event("stage_end", stage=name, ok=False, seconds=dt, error=repr(exc))
            raise
        dt = round(time.perf_counter() - t, 3)
        self.log.info("=== stage end:   %s (%.2fs)", name, dt)
        self.event("stage_end", stage=name, ok=True, seconds=dt)

    def exception(self, where: str, exc: BaseException) -> None:
        tb = traceback.format_exc()
        self.log.error("%s: %r\n%s", where, exc, tb)
        self.event("error", where=where, error=repr(exc), traceback=tb)

    # -- environment snapshot ----------------------------------------------
    def environment(self) -> dict:
        env = {"python": sys.version.split()[0], "platform": platform.platform()}
        for mod in ("cv2", "numpy", "pydantic", "rapidfuzz", "openai", "pymupdf", "pypdfium2", "sklearn"):
            try:
                m = __import__(mod)
                env[mod] = getattr(m, "__version__", getattr(m, "VersionBind", "?"))
            except Exception:
                env[mod] = None
        try:
            env["tesseract"] = subprocess.run(["tesseract", "--version"], capture_output=True, text=True,
                                              timeout=10).stdout.splitlines()[0]
        except Exception:
            env["tesseract"] = None
        return env

    def finish(self, summary: dict) -> dict:
        summary = {"run_id": self.run_id, "log_dir": str(self.dir), "started": self.started,
                   "finished": time.strftime("%Y-%m-%dT%H:%M:%S"),
                   "seconds": round(time.perf_counter() - self.t0, 3), **summary}
        self.event("run_end", **{k: v for k, v in summary.items() if k != "pages"})
        (self.dir / "summary.json").write_text(
            json.dumps(summary, ensure_ascii=False, indent=2, default=_json_default), encoding="utf-8")
        self.log.info("RUN %s: status=%s rows=%s seconds=%s  logs -> %s", self.run_id,
                      summary.get("status"), summary.get("rows_out"), summary["seconds"], self.dir)
        for fh in (self._events, self._results):
            try:
                fh.close()
            except Exception:
                pass
        return summary
