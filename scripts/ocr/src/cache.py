"""
cache.py -- content-addressed, atomic, per-stage result cache.

Why content-addressed: the key is derived from the PIXELS of the thing being
processed (rendered page / row strip) plus a fingerprint of everything that
could change the answer (DPI, model, temperature, prompts, JSON schema, and the
source code of the modules involved). Consequences:
  * re-running the same PDF is a no-op for every page/row already computed;
  * appending pages to a PDF only computes the new pages (page numbers are NOT
    part of the key, so a shifted page still hits);
  * editing a prompt, the model or the layout code invalidates exactly the
    stages that depend on it -- no stale answers, no manual cache clearing.

Only SUCCESSFUL results are stored (callers must not put() errors/None), so a
transient API failure is retried on the next run instead of being frozen.
Writes are atomic (tmp file + os.replace) so a crash/Colab disconnect can never
leave a half-written entry; unreadable entries are treated as misses.
"""
from __future__ import annotations

import hashlib
import json
import os
import tempfile
import threading
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

SRC_DIR = Path(__file__).parent
ENVELOPE_VERSION = 1


def _json_default(o):
    if isinstance(o, np.integer):
        return int(o)
    if isinstance(o, np.floating):
        return float(o)
    if isinstance(o, np.ndarray):
        return o.tolist()
    if isinstance(o, (set, tuple)):
        return list(o)
    return str(o)


def hash_image(img: np.ndarray) -> str:
    h = hashlib.sha256()
    h.update(str(img.shape).encode())
    h.update(np.ascontiguousarray(img).tobytes())
    return h.hexdigest()[:24]


def hash_file(path: str, chunk: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while block := f.read(chunk):
            h.update(block)
    return h.hexdigest()


def code_version(*filenames: str) -> str:
    """Hash of the source of the named modules (relative to src/)."""
    h = hashlib.sha256()
    for name in filenames:
        h.update(name.encode())
        h.update((SRC_DIR / name).read_bytes())
    return h.hexdigest()[:12]


def fingerprint(**parts) -> str:
    blob = json.dumps(parts, sort_keys=True, default=_json_default, ensure_ascii=False)
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()[:16]


class Cache:
    """stage -> key -> JSON payload.  Thread-safe.  `namespace` keeps mock and
    real results apart so a plumbing test can never poison real output."""

    def __init__(self, root: str | Path, enabled: bool = True, refresh: bool = False,
                 namespace: str = "real"):
        self.root = Path(root) / namespace
        self.enabled = enabled
        self.refresh = refresh          # ignore reads, still write (forces recompute)
        self.namespace = namespace
        self.stats: dict[str, Counter] = defaultdict(Counter)
        self._lock = threading.Lock()
        if enabled:
            self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, stage: str, key: str) -> Path:
        return self.root / stage / key[:2] / f"{key}.json"

    def _bump(self, stage: str, what: str) -> None:
        with self._lock:
            self.stats[stage][what] += 1

    def get(self, stage: str, key: str):
        if not self.enabled:
            self._bump(stage, "disabled")
            return None
        if self.refresh:
            self._bump(stage, "refresh_bypass")
            return None
        p = self._path(stage, key)
        if not p.exists():
            self._bump(stage, "miss")
            return None
        try:
            env = json.loads(p.read_text(encoding="utf-8"))
            if env.get("v") != ENVELOPE_VERSION or env.get("key") != key:
                raise ValueError("envelope mismatch")
            self._bump(stage, "hit")
            return env["payload"]
        except Exception:
            self._bump(stage, "corrupt")
            try:
                p.unlink()
            except OSError:
                pass
            return None

    def put(self, stage: str, key: str, payload) -> bool:
        if not self.enabled:
            return False
        p = self._path(stage, key)
        p.parent.mkdir(parents=True, exist_ok=True)
        env = {"v": ENVELOPE_VERSION, "key": key, "created": time.strftime("%Y-%m-%dT%H:%M:%S"),
               "payload": payload}
        fd, tmp = tempfile.mkstemp(dir=p.parent, suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(env, f, ensure_ascii=False, default=_json_default)
            os.replace(tmp, p)
        except Exception:
            try:
                os.unlink(tmp)
            except OSError:
                pass
            self._bump(stage, "write_error")
            return False
        self._bump(stage, "write")
        return True

    def summary(self) -> dict:
        return {stage: dict(c) for stage, c in self.stats.items()}
