"""
vlm_client.py
=============
OpenRouter & OpenAI-compatible VLM client for `qwen/qwen3-vl-30b-a3b-instruct`
and cross-verifier models (`deepseek/deepseek-v4.1-flash`), including token
logprob alignment per JSON field and multi-turn `reasoning_details` preservation.
"""
from __future__ import annotations

import base64
import json
import math
import os
import re
from dataclasses import dataclass, field
from typing import Any, Type, TypeVar

import cv2
import numpy as np
import requests
from pydantic import BaseModel, ValidationError
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from schema import strict_json_schema

T = TypeVar("T", bound=BaseModel)

DEFAULT_MODEL = "qwen/qwen3-vl-30b-a3b-instruct"
DEFAULT_VERIFIER_MODEL = "deepseek/deepseek-v4.1-flash"

_SESSION_CACHE: dict[tuple[str, str], requests.Session] = {}


@dataclass
class VLMConfig:
    base_url: str = os.environ.get("OPENAI_BASE_URL", "https://openrouter.ai/api/v1")
    api_key: str = os.environ.get("OPENROUTER_API_KEY") or os.environ.get("OPENAI_API_KEY", "not-needed")
    model: str = os.environ.get("OCR_VLM_MODEL", DEFAULT_MODEL)
    verifier_model: str = os.environ.get("OCR_VERIFIER_MODEL", DEFAULT_VERIFIER_MODEL)
    temperature: float = 0.0
    frequency_penalty: float = 0.15
    max_tokens: int = 900
    timeout: float = 45.0
    logprobs: bool = True
    top_logprobs: int = 5
    # OpenRouter reasoning toggle: maps to {"reasoning": {"enabled": ...}}
    enable_reasoning: bool = False
    reasoning_effort: str | None = None
    # OpenRouter provider routing controls
    provider_only: list[str] | None = None
    allow_fallbacks: bool = True
    require_parameters: bool = False
    data_collection: str = "deny"
    # Image encoding (use ".webp" or ".jpg" with quality=92 to cut base64 payload size)
    image_ext: str = ".png"
    image_quality: int = 92
    extra_headers: dict[str, str] = field(default_factory=dict)


def _is_openrouter(base_url: str) -> bool:
    return "openrouter.ai" in base_url.lower()


def _get_session(cfg: VLMConfig) -> requests.Session:
    """Return a pooled `requests.Session` keyed by (base_url, api_key)."""
    key = (cfg.base_url.rstrip("/"), cfg.api_key)
    session = _SESSION_CACHE.get(key)
    if session is None:
        session = requests.Session()
        retry = Retry(
            total=3,
            backoff_factor=0.6,
            status_forcelist=(429, 500, 502, 503, 504),
            allowed_methods=frozenset(["POST"]),
        )
        adapter = HTTPAdapter(pool_connections=16, pool_maxsize=16, max_retries=retry)
        session.mount("https://", adapter)
        session.mount("http://", adapter)
        _SESSION_CACHE[key] = session
    return session


def _build_headers(cfg: VLMConfig) -> dict[str, str]:
    headers: dict[str, str] = {
        "Authorization": f"Bearer {cfg.api_key}",
        "Content-Type": "application/json",
    }
    if _is_openrouter(cfg.base_url):
        headers["HTTP-Referer"] = "https://produce.gob.pe/oaipcs-ocr"
        headers["X-Title"] = "PRODUCE OAIPCS Attendance OCR"
    headers.update(cfg.extra_headers)
    return headers


def _encode_image(img: np.ndarray, ext: str = ".png", quality: int = 92) -> tuple[str, str]:
    ext_norm = ext.lower() if ext.startswith(".") else f".{ext.lower()}"
    params: list[int] = []
    if ext_norm in (".jpg", ".jpeg"):
        mime = "image/jpeg"
        params = [cv2.IMWRITE_JPEG_QUALITY, quality]
    elif ext_norm == ".webp":
        mime = "image/webp"
        params = [cv2.IMWRITE_WEBP_QUALITY, quality]
    else:
        ext_norm = ".png"
        mime = "image/png"

    ok, buf = cv2.imencode(ext_norm, img, params)
    if not ok:
        raise RuntimeError(f"failed to encode image ({ext_norm}) for VLM request")
    return base64.b64encode(buf.tobytes()).decode("ascii"), mime


def _strip_json_fences(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def extract_field_logprobs(raw_text: str, logprobs_obj: dict[str, Any] | None) -> dict[str, list[float]]:
    """Map token logprobs from OpenRouter `choices[0].logprobs.content`
    back to character spans of each JSON key's string value."""
    if not raw_text or not isinstance(logprobs_obj, dict):
        return {}
    content_tokens = logprobs_obj.get("content")
    if not content_tokens:
        return {}

    char_probs: list[float] = []
    reconstructed: list[str] = []
    for tok_info in content_tokens:
        if not isinstance(tok_info, dict):
            continue
        tok = tok_info.get("token")
        lp = tok_info.get("logprob")
        if tok is None or lp is None:
            continue
        prob = min(1.0, max(0.0, math.exp(float(lp))))
        reconstructed.append(tok)
        char_probs.extend([prob] * len(tok))

    joined = "".join(reconstructed)
    if len(joined) != len(char_probs):
        return {}

    field_probs: dict[str, list[float]] = {}
    # Handles escaped characters (e.g. \" or \\) inside string values
    pattern = r'"([^"\\]*(?:\\.[^"\\]*)*)"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"'
    for m in re.finditer(pattern, joined):
        key = m.group(1)
        val_start, val_end = m.span(2)
        if val_end > val_start:
            field_probs[key] = char_probs[val_start:val_end]
    return field_probs


def compute_field_confidence_priors(
    raw_text: str, logprobs_obj: dict[str, Any] | None
) -> tuple[float | None, float | None]:
    """Return (min_digit_prob_for_dni, geomean_prob_for_name) from token logprobs."""
    fp = extract_field_logprobs(raw_text, logprobs_obj)
    dni_probs = fp.get("dni_crudo")
    min_dni = min(dni_probs) if dni_probs else None

    name_probs: list[float] = []
    for k in ("apellido_paterno", "apellido_materno", "nombres"):
        if k in fp:
            name_probs.extend(fp[k])
    if name_probs:
        safe = [max(p, 1e-6) for p in name_probs]
        geomean_name = math.exp(sum(math.log(p) for p in safe) / len(safe))
    else:
        geomean_name = None

    return min_dni, geomean_name


def _build_payload(
    *,
    model: str,
    messages: list[dict[str, Any]],
    schema: Type[T],
    cfg: VLMConfig,
    enable_reasoning: bool | None = None,
    logprobs: bool | None = None,
    provider_only: list[str] | None = None,
    allow_fallbacks: bool | None = None,
) -> dict[str, Any]:
    use_reasoning = cfg.enable_reasoning if enable_reasoning is None else enable_reasoning
    use_logprobs = cfg.logprobs if logprobs is None else logprobs
    only_list = cfg.provider_only if provider_only is None else provider_only
    fallbacks = cfg.allow_fallbacks if allow_fallbacks is None else allow_fallbacks

    payload: dict[str, Any] = {
        "model": model,
        "messages": messages,
        "temperature": cfg.temperature,
        "frequency_penalty": cfg.frequency_penalty,
        "max_tokens": cfg.max_tokens,
        "response_format": {
            "type": "json_schema",
            "json_schema": {
                "name": schema.__name__,
                "strict": True,
                "schema": strict_json_schema(schema),
            },
        },
    }

    if use_logprobs:
        payload["logprobs"] = True
        payload["top_logprobs"] = cfg.top_logprobs

    if _is_openrouter(cfg.base_url):
        reasoning_cfg: dict[str, Any] = {"enabled": use_reasoning}
        if use_reasoning and cfg.reasoning_effort:
            reasoning_cfg["effort"] = cfg.reasoning_effort
        payload["reasoning"] = reasoning_cfg

        provider_cfg: dict[str, Any] = {}
        if only_list:
            provider_cfg["only"] = only_list
        if not fallbacks:
            provider_cfg["allow_fallbacks"] = False
        if cfg.require_parameters:
            provider_cfg["require_parameters"] = True
        if cfg.data_collection:
            provider_cfg["data_collection"] = cfg.data_collection
        if provider_cfg:
            payload["provider"] = provider_cfg

    return payload


def _post_chat_completion(
    payload: dict[str, Any],
    schema: Type[T],
    cfg: VLMConfig,
) -> tuple[T | None, dict[str, Any]]:
    session = _get_session(cfg)
    endpoint = f"{cfg.base_url.rstrip('/')}/chat/completions"
    resp = session.post(
        endpoint,
        headers=_build_headers(cfg),
        data=json.dumps(payload),
        timeout=cfg.timeout,
    )
    if not resp.ok:
        raise RuntimeError(f"OpenRouter API error {resp.status_code}: {resp.text}")

    body = resp.json()
    choice = body["choices"][0]
    message = choice.get("message") or {}
    raw_text = message.get("content") or ""
    cleaned = _strip_json_fences(raw_text)
    lp_obj = choice.get("logprobs")
    min_dni_prob, name_geomean = compute_field_confidence_priors(cleaned, lp_obj)

    # Preserve unmodified assistant turn (including `reasoning_details`) for multi-turn follow-ups
    assistant_turn: dict[str, Any] = {
        "role": "assistant",
        "content": raw_text,
    }
    if "reasoning_details" in message and message["reasoning_details"] is not None:
        assistant_turn["reasoning_details"] = message["reasoning_details"]

    meta: dict[str, Any] = {
        "model": body.get("model", payload["model"]),
        "provider": body.get("provider"),
        "finish_reason": choice.get("finish_reason"),
        "raw_text": raw_text,
        "reasoning_details": message.get("reasoning_details"),
        "assistant_message": assistant_turn,
        "min_dni_prob": min_dni_prob,
        "name_geomean": name_geomean,
        "usage": body.get("usage"),
    }

    try:
        data = json.loads(cleaned)
        obj = schema.model_validate(data)
        return obj, meta
    except (json.JSONDecodeError, ValidationError) as e:
        meta["parse_error"] = str(e)
        return None, meta


def call_vlm_structured(
    image: np.ndarray,
    system_prompt: str,
    user_instruction: str,
    schema: Type[T],
    cfg: VLMConfig | None = None,
) -> tuple[T | None, dict[str, Any]]:
    """Primary structured VLM extraction (reasoning disabled by default for low latency)."""
    cfg = cfg or VLMConfig()
    b64, mime = _encode_image(image, ext=cfg.image_ext, quality=cfg.image_quality)

    messages: list[dict[str, Any]] = [
        {"role": "system", "content": system_prompt},
        {
            "role": "user",
            "content": [
                {"type": "text", "text": user_instruction},
                {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}},
            ],
        },
    ]

    payload = _build_payload(
        model=cfg.model,
        messages=messages,
        schema=schema,
        cfg=cfg,
    )
    obj, meta = _post_chat_completion(payload, schema, cfg)
    meta["messages"] = messages + [meta["assistant_message"]]
    return obj, meta


def verify_vlm_structured(
    prior_meta: dict[str, Any],
    followup_instruction: str,
    schema: Type[T],
    cfg: VLMConfig | None = None,
    use_verifier_model: bool = False,
) -> tuple[T | None, dict[str, Any]]:
    """Second-pass verification with reasoning enabled.
    If `use_verifier_model=False`, continues the same model's conversation while
    passing back `reasoning_details` unmodified. If `True`, routes to `cfg.verifier_model`."""
    cfg = cfg or VLMConfig()
    target_model = cfg.verifier_model if use_verifier_model else cfg.model

    base_messages: list[dict[str, Any]] = list(prior_meta.get("messages") or [])
    if not base_messages and "assistant_message" in prior_meta:
        base_messages = [prior_meta["assistant_message"]]

    # When switching to a different model family (e.g. DeepSeek), strip Qwen-specific reasoning_details
    if use_verifier_model:
        sanitized: list[dict[str, Any]] = []
        for msg in base_messages:
            clean_msg = {k: v for k, v in msg.items() if k != "reasoning_details"}
            sanitized.append(clean_msg)
        base_messages = sanitized

    messages = base_messages + [{"role": "user", "content": followup_instruction}]

    payload = _build_payload(
        model=target_model,
        messages=messages,
        schema=schema,
        cfg=cfg,
        enable_reasoning=True,
        logprobs=False if use_verifier_model else cfg.logprobs,
    )
    obj, meta = _post_chat_completion(payload, schema, cfg)
    meta["messages"] = messages + [meta["assistant_message"]]
    return obj, meta
