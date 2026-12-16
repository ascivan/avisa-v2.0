"""
dedup.py
========
Builds a vector space over every extracted row (name + DNI + organización)
and flags near-duplicates -- the same person appearing more than once across
the batch (same event re-signed twice, or the same person attending several
different OAIPCS sessions on different dates with a digit misread in one of
the DNIs).

Two complementary signals, per the design discussion's "Cross-Row Entity
Reconciliation" idea, upgraded with real embeddings as requested:

1. DETERMINISTIC BLOCKING (cheap, exact): identical normalized DNI (8-digit
   final form) across two different row ids is an unambiguous duplicate/
   repeat-appearance -- no similarity threshold needed.

2. EMBEDDING SIMILARITY (fuzzy, catches OCR noise): cosine similarity over a
   vector built from the normalized, TOKEN-SORTED full name (so "GARCIA
   PEREZ JUAN" and "JUAN GARCIA PEREZ" -- which happens here because the
   form's column order itself changes between "APELLIDOS Y NOMBRES" and
   "NOMBRES Y APELLIDOS" templates -- land close together) plus the DNI
   digits. This catches the case the design conversation flagged: a DNI
   with one illegible digit on one date, but the same full name clearly
   legible and DNI readable on another date.

EMBEDDING BACKEND: tries an OpenAI-compatible /v1/embeddings endpoint first
(same base_url as the VLM -- vLLM/Ollama can usually serve a text-embedding
model alongside the VLM). Falls back to a pure local TF-IDF char-n-gram
vectorizer + cosine similarity if no embeddings endpoint is configured or
reachable -- fully offline, deterministic, and (confirmed below) already
good enough to catch the kinds of near-duplicates this dataset produces,
since Spanish names/surnames share a lot of character-level structure.
"""
from __future__ import annotations

import os
import re
import unicodedata
from dataclasses import dataclass, field

import numpy as np


def normalize_name_only(apellido_paterno: str | None, apellido_materno: str | None,
                         nombres: str | None) -> str:
    """Name-only normalized text, order-invariant (sorted tokens) so
    'GARCIA CLAVIJO JOSE LUIS' and 'JOSE LUIS GARCIA CLAVIJO' -- which really
    happens here because the form's column order flips between
    'APELLIDOS Y NOMBRES' and 'NOMBRES Y APELLIDOS' template variants --
    embed identically."""
    parts = [apellido_paterno, apellido_materno, nombres]
    tokens = []
    for p in parts:
        if p:
            tokens.extend(p.split())
    norm_tokens = sorted(t.upper() for t in tokens)
    name_part = " ".join(norm_tokens)
    name_part = "".join(c for c in unicodedata.normalize("NFD", name_part)
                         if unicodedata.category(c) != "Mn")
    return re.sub(r"[^A-Z ]", "", name_part).strip()


def normalize_for_embedding(apellido_paterno: str | None, apellido_materno: str | None,
                             nombres: str | None, dni_final: str | None,
                             organizacion: str | None = None) -> str:
    """Kept for backward-compat / display purposes. NOT used internally for
    similarity scoring anymore -- see the note in find_duplicates() below
    about why a single flattened name+DNI+org string underperforms."""
    name_part = normalize_name_only(apellido_paterno, apellido_materno, nombres)
    dni_part = f"DNI{dni_final}" if dni_final else ""
    org_part = (organizacion or "").upper()[:40]
    return f"{name_part} {dni_part} {org_part}".strip()


def dni_wildcard_similarity(a: str | None, b: str | None) -> float:
    """Digit-position similarity treating '?' (explicit illegible-digit
    marker the VLM is instructed to emit) as a wildcard matching anything.
    Returns a ratio in [0, 1]; different-length strings are only compared on
    their shared prefix length (penalized by length mismatch).

    DEBUGGED FINDING: an earlier version of this module folded DNI digits
    into the SAME flattened string as the name before embedding. Tested
    against a real-shaped case (same person, name 'JOSE LUIS' vs 'JOSE LUIZ'
    typo, DNI '22287360' vs one illegible trailing digit '2228736?'): the
    blended cosine similarity came out to 0.67 -- below any reasonable
    threshold -- because the missing org field and the '?' character
    diluted the signal. Splitting name-similarity and DNI-similarity into
    separate scores and combining them (rather than concatenating strings
    before embedding) fixes this: see find_duplicates()."""
    if not a or not b:
        return 0.0
    length = max(len(a), len(b))
    if length == 0:
        return 0.0
    matches = 0
    for ca, cb in zip(a, b):
        if ca == "?" or cb == "?" or ca == cb:
            matches += 1
    return matches / length


@dataclass
class RowForDedup:
    row_id: str  # e.g. "p06_r03"
    name_text: str  # output of normalize_name_only(...)
    dni_final: str | None  # final/padded DNI digits, may contain '?' for illegible positions
    text: str = ""  # legacy combined text, display/debug only
    event_id: int | None = None


@dataclass
class DuplicateMatch:
    other_row_id: str
    similarity: float
    match_type: str  # "EXACT_DNI" | "FUZZY_NAME_DNI"
    scope: str = "UNKNOWN"  # "SAME_EVENT_DUPLICATE" | "CROSS_EVENT_ATTENDEE" | "UNKNOWN"


def _try_remote_embeddings(texts: list[str]) -> np.ndarray | None:
    """Mirrors vlm_client.VLMConfig's provider defaulting so a single
    OPENROUTER_API_KEY is enough to light up real embeddings here too
    (previously this function only looked at OPENAI_BASE_URL/OPENAI_API_KEY,
    so setting just OPENROUTER_API_KEY -- as vlm_client.py already expects --
    silently fell back to local TF-IDF instead of calling OpenRouter).

    - OPENROUTER_API_KEY (or OPENAI_API_KEY) set, no OPENAI_BASE_URL -> calls
      OpenRouter's /embeddings endpoint (the same default vlm_client.py uses).
    - OPENAI_BASE_URL set (e.g. a self-hosted vLLM/Ollama server) -> used as
      given, with no key required (local servers usually don't check one).
    - Neither set -> returns None, same as before (local TF-IDF fallback).
    """
    explicit_base_url = os.environ.get("OPENAI_BASE_URL")
    api_key = os.environ.get("OPENROUTER_API_KEY") or os.environ.get("OPENAI_API_KEY")
    if not explicit_base_url and not api_key:
        return None
    base_url = explicit_base_url or "https://openrouter.ai/api/v1"
    try:
        from openai import OpenAI
        client = OpenAI(base_url=base_url, api_key=api_key or "x")
        model = os.environ.get("OCR_EMBEDDING_MODEL", "qwen/qwen3-embedding-0.6b")
        resp = client.embeddings.create(model=model, input=texts)
        return np.array([d.embedding for d in resp.data])
    except Exception as e:
        print(f"[dedup] remote embeddings unavailable ({e}); falling back to local TF-IDF vectors.")
        return None


def _local_tfidf_embeddings(texts: list[str]) -> np.ndarray:
    """
    DEBUGGED FINDING: a batch where every row's name came back empty (e.g.
    an all-"FILA_VACIA" page, or -- as happened running the real pipeline
    end-to-end in --mock mode, where no VLM call ever populates a name --
    makes every document an empty string. TfidfVectorizer then raises
    `ValueError: empty vocabulary` and crashes the whole batch, which is the
    wrong failure mode for what should just be "these rows have no useful
    name signal to dedup on". This is not only a mock-mode artifact: a real
    batch full of signature-only/blank rows hits the same path. Guard it.
    """
    from sklearn.feature_extraction.text import TfidfVectorizer
    non_empty = [t for t in texts if t.strip()]
    if not non_empty:
        return np.zeros((len(texts), 1))
    vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), min_df=1)
    try:
        matrix = vec.fit_transform([t if t.strip() else " " for t in texts])
    except ValueError:
        return np.zeros((len(texts), 1))
    return matrix.toarray()


def build_embeddings(texts: list[str]) -> np.ndarray:
    emb = _try_remote_embeddings(texts)
    if emb is None:
        emb = _local_tfidf_embeddings(texts)
    # L2-normalize so dot product == cosine similarity
    norms = np.linalg.norm(emb, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return emb / norms


def find_duplicates(
    rows: list[RowForDedup],
    name_similarity_threshold: float = 0.80,
    dni_similarity_threshold: float = 0.85,
    combined_threshold: float = 0.80,
    name_weight: float = 0.6,
) -> dict[str, list[DuplicateMatch]]:
    """
    Returns {row_id: [DuplicateMatch, ...]} for every row with at least one
    likely duplicate elsewhere in the batch.

    Two independent similarity signals are combined rather than one
    flattened string embedding (see the note on dni_wildcard_similarity for
    why): name embedding similarity (catches typos / OCR noise in the name,
    and is order-invariant across the two column-order template variants)
    and DNI wildcard similarity (catches a single illegible digit without
    letting it drag down the whole score). A pair counts as a duplicate if
    EITHER (a) DNI matches exactly (cheap, unambiguous, see Pass 1), or
    (b) the weighted blend of name-sim and DNI-sim clears
    combined_threshold AND each individual signal clears a floor -- this
    stops two SIMILAR BUT DIFFERENT people with no DNI at all from being
    flagged purely because their names rhyme.

    O(n^2) sweep is fine for typical attendance-sheet batch sizes (hundreds
    of rows); for much larger batches swap in
    sklearn.neighbors.NearestNeighbors(metric="cosine") on the name
    embeddings for blocking before the pairwise DNI check.
    """
    if len(rows) < 2:
        return {}

    results: dict[str, list[DuplicateMatch]] = {}
    event_by_id = {r.row_id: r.event_id for r in rows}

    def _scope(a_id: str, b_id: str) -> str:
        ea, eb = event_by_id.get(a_id), event_by_id.get(b_id)
        if ea is not None and eb is not None:
            return "SAME_EVENT_DUPLICATE" if ea == eb else "CROSS_EVENT_ATTENDEE"
        return "UNKNOWN"

    # Pass 1: exact DNI blocking (cheap, unambiguous)
    dni_groups: dict[str, list[str]] = {}
    for r in rows:
        if r.dni_final and "?" not in r.dni_final:
            dni_groups.setdefault(r.dni_final, []).append(r.row_id)
    for dni, ids in dni_groups.items():
        if len(ids) > 1:
            for rid in ids:
                others = [i for i in ids if i != rid]
                results.setdefault(rid, []).extend(
                    DuplicateMatch(other_row_id=o, similarity=1.0, match_type="EXACT_DNI",
                                   scope=_scope(rid, o)) for o in others
                )

    # Pass 2: blended name-embedding + DNI-wildcard similarity sweep
    name_emb = build_embeddings([r.name_text for r in rows])
    name_sim_matrix = name_emb @ name_emb.T
    n = len(rows)
    for i in range(n):
        for j in range(i + 1, n):
            if rows[j].row_id in [m.other_row_id for m in results.get(rows[i].row_id, [])
                                   if m.match_type == "EXACT_DNI"]:
                continue
            name_sim = float(name_sim_matrix[i, j])
            dni_sim = dni_wildcard_similarity(rows[i].dni_final, rows[j].dni_final)
            combined = name_weight * name_sim + (1 - name_weight) * dni_sim
            floor_ok = name_sim >= name_similarity_threshold or dni_sim >= dni_similarity_threshold
            if combined >= combined_threshold and floor_ok and name_sim >= 0.5:
                scope = _scope(rows[i].row_id, rows[j].row_id)
                results.setdefault(rows[i].row_id, []).append(
                    DuplicateMatch(other_row_id=rows[j].row_id, similarity=combined,
                                   match_type="FUZZY_NAME_DNI", scope=scope))
                results.setdefault(rows[j].row_id, []).append(
                    DuplicateMatch(other_row_id=rows[i].row_id, similarity=combined,
                                   match_type="FUZZY_NAME_DNI", scope=scope))

    return results


def duplicates_column(row_id: str, dup_map: dict[str, list[DuplicateMatch]]) -> str:
    """Render the per-row 'posibles_duplicados' CSV cell."""
    matches = dup_map.get(row_id, [])
    if not matches:
        return ""
    parts = [f"{m.other_row_id}:{m.match_type}:{m.scope}:{m.similarity:.2f}" for m in matches]
    return "; ".join(parts)


# ---------------------------------------------------------------------------
# R-3: fusión de filas fragmentadas (renglón partido en dos filas adyacentes)
# ---------------------------------------------------------------------------

def _parse_row_id(row_id: str | None) -> tuple[int, int] | None:
    """Extrae (page, row_index) de un row_id tipo 'p16_r04'."""
    m = re.match(r"^p(\d+)_r(\d+)$", str(row_id or ""))
    if not m:
        return None
    return int(m.group(1)), int(m.group(2))


def _row_page_and_index(row: dict) -> tuple[int | None, int | None]:
    """Obtiene página e índice de fila desde el dict o desde su row_id."""
    page = row.get("page")
    idx = row.get("row_index")
    parsed = _parse_row_id(row.get("row_id"))
    if parsed:
        if page is None:
            page = parsed[0]
        if idx is None:
            idx = parsed[1]
    try:
        page = int(page) if page is not None else None
    except (TypeError, ValueError):
        page = None
    try:
        idx = int(idx) if idx is not None else None
    except (TypeError, ValueError):
        idx = None
    return page, idx


def _name_tokens(row: dict) -> set[str]:
    """Tokens normalizados (sin acentos, mayúsculas) de los campos de nombre de una fila."""
    tokens: set[str] = set()
    for key in ("apellido_paterno", "apellido_materno", "nombres"):
        value = row.get(key)
        if not value:
            continue
        for token in str(value).split():
            norm = "".join(
                c for c in unicodedata.normalize("NFD", token.upper())
                if unicodedata.category(c) != "Mn"
            )
            norm = re.sub(r"[^A-Z]", "", norm)
            if norm:
                tokens.add(norm)
    return tokens


def _clean_dni(value) -> str:
    """Normaliza un DNI crudo igual que cross_check_dni_celular (solo dígitos y '?')."""
    return re.sub(r"[^0-9?]", "", str(value or ""))


def _digit_tokens(text: str | None) -> set[str]:
    """R-3: extrae secuencias numéricas de texto_crudo para comparar DNIs sin falsos substrings."""
    return set(re.findall(r"\d{7,9}", str(text or "")))


def _is_possible_split_row(row: dict, meta: dict | None) -> bool:
    """True si la fila está marcada como posible renglón partido (advertencia, meta o 1 token)."""
    if meta:
        if meta.get("possible_split_row") or meta.get("posible_renglon_partido"):
            return True
    if "POSIBLE_RENGLON_PARTIDO" in str(row.get("advertencias") or ""):
        return True
    try:
        from postprocess import flag_possible_split_row
        return bool(flag_possible_split_row(
            row.get("apellido_paterno"), row.get("apellido_materno"), row.get("nombres")
        ))
    except Exception:
        tokens: list[str] = []
        for key in ("apellido_paterno", "apellido_materno", "nombres"):
            value = row.get(key)
            if value and str(value).strip():
                tokens.extend(str(value).split())
        return len(tokens) == 1


def _fragments_are_complementary(a: dict, b: dict) -> bool:
    """R-3: criterio equivalente a cross_check_dni_celular para fragmentos complementarios.

    Acepta si los DNI no se contradicen (iguales, uno aparece en el texto del otro,
    o falta en uno) y los nombres comparten tokens o uno es un fragmento de un token.
    """
    da = _clean_dni(a.get("dni_final"))
    db = _clean_dni(b.get("dni_final"))
    ta = str(a.get("texto_crudo") or "")
    tb = str(b.get("texto_crudo") or "")
    if da and db:
        if da == db:
            dni_ok = True
        elif da in _digit_tokens(tb) or db in _digit_tokens(ta):
            dni_ok = True
        elif dni_wildcard_similarity(da, db) >= 0.85:
            dni_ok = True
        else:
            dni_ok = False
    else:
        # Si falta DNI en uno de los fragmentos, no hay contradicción; decide el nombre.
        dni_ok = True
    if not dni_ok:
        return False
    na = _name_tokens(a)
    nb = _name_tokens(b)
    if na and nb:
        if na & nb:
            return True
        # Un fragmento de un solo token puede ser continuación (p. ej. segundo apellido).
        if len(na) == 1 or len(nb) == 1:
            return True
        return False
    return True


def _merge_two_rows(base: dict, other: dict) -> dict:
    """Fusiona dos fragmentos en una sola fila de salida conservando ambos en la nota."""
    merged = dict(base)
    for key, value in other.items():
        if key in ("row_id", "page", "row_index", "advertencias", "posibles_duplicados"):
            continue
        cur = merged.get(key)
        if isinstance(value, bool):
            merged[key] = bool(cur) or value
        elif cur is None or (isinstance(cur, str) and not cur.strip()):
            merged[key] = value
        elif key == "texto_crudo" and isinstance(value, str) and value.strip() and value != cur:
            merged[key] = f"{cur} | {value}"

    adv_parts: list[str] = []
    merged_fragments: list[str] = []
    for row in (base, other):
        adv = str(row.get("advertencias") or "").strip()
        if not adv:
            continue
        for part in [p.strip() for p in adv.split(";") if p.strip()]:
            if part.startswith("FILAS_FUSIONADAS:"):
                for frag in part.split(":", 1)[1].split("+"):
                    frag = frag.strip()
                    if frag and frag not in merged_fragments:
                        merged_fragments.append(frag)
                continue
            if part not in adv_parts:
                adv_parts.append(part)
    for rid in (base.get("row_id"), other.get("row_id")):
        if rid and str(rid) not in merged_fragments:
            merged_fragments.append(str(rid))
    if merged_fragments:
        adv_parts.append("FILAS_FUSIONADAS: " + "+".join(merged_fragments))
    merged["advertencias"] = "; ".join(adv_parts)

    dup_parts: list[str] = []
    for row in (base, other):
        dup = str(row.get("posibles_duplicados") or "").strip()
        if not dup:
            continue
        for part in [p.strip() for p in dup.split(";") if p.strip()]:
            if part not in dup_parts:
                dup_parts.append(part)
    merged["posibles_duplicados"] = "; ".join(dup_parts)
    return merged


def merge_split_rows(
    rows_out: list[dict],
    row_meta: dict[str, dict] | None = None,
) -> list[dict]:
    """R-3: fusiona filas fragmentadas adyacentes de la misma página.

    Interfaz para pipeline.py: recibe `all_rows_out` (dicts con row_id, page,
    apellido_paterno, apellido_materno, nombres, dni_final, advertencias, etc.)
    y opcionalmente `row_meta`. Dos filas de la misma página con row_index
    consecutivo, al menos una marcada POSIBLE_RENGLON_PARTIDO y con DNI/nombre
    complementarios, se fusionan en una sola fila de salida conservando ambos
    fragmentos en la nota `FILAS_FUSIONADAS: p16_r04+p16_r05`.

    Devuelve la nueva lista de filas; si se pasa `row_meta`, actualiza el meta
    de la fila base y elimina el del fragmento absorbido.
    """
    if len(rows_out) < 2:
        return list(rows_out)

    out: list[dict] = []
    i = 0
    n = len(rows_out)
    while i < n:
        current = rows_out[i]
        page, ridx = _row_page_and_index(current)
        last_idx = ridx
        j = i + 1
        merged_any = False
        while j < n and page is not None and last_idx is not None:
            nxt = rows_out[j]
            npage, nridx = _row_page_and_index(nxt)
            if npage != page or nridx is None or nridx != last_idx + 1:
                break
            cur_id = current.get("row_id")
            nxt_id = nxt.get("row_id")
            id_cur = str(cur_id) if cur_id is not None else None
            id_nxt = str(nxt_id) if nxt_id is not None else None
            meta_cur = row_meta.get(id_cur) if (row_meta and id_cur) else None
            meta_nxt = row_meta.get(id_nxt) if (row_meta and id_nxt) else None
            if not (
                (_is_possible_split_row(current, meta_cur) or _is_possible_split_row(nxt, meta_nxt))
                and _fragments_are_complementary(current, nxt)
            ):
                break
            current = _merge_two_rows(current, nxt)
            if row_meta is not None and id_cur is not None:
                merged_meta = dict(meta_cur or {})
                if meta_nxt:
                    for key, value in meta_nxt.items():
                        if key == "merged_fragments":
                            continue
                        merged_meta.setdefault(key, value)
                frags = list(merged_meta.get("merged_fragments") or [])
                if id_cur not in frags:
                    frags.insert(0, id_cur)
                if id_nxt and id_nxt not in frags:
                    frags.append(id_nxt)
                merged_meta["merged_fragments"] = frags
                merged_meta["possible_split_row"] = True
                row_meta[id_cur] = merged_meta
                if id_nxt is not None:
                    row_meta.pop(id_nxt, None)
            last_idx = nridx
            j += 1
            merged_any = True
        out.append(current)
        i = j if merged_any else i + 1
    return out


# Alias explícito para integradores que prefieran el nombre descriptivo.
merge_adjacent_split_rows = merge_split_rows
