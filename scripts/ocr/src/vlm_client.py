"""
vlm_client.py
=============
OpenRouter & OpenAI-compatible VLM client for `qwen/qwen3-vl-30b-a3b-instruct`
and cross-verifier models (`deepseek/deepseek-v4.1-flash-1214`), with independent
per-model endpoint and provider routing (e.g., DeepInfra for Qwen, Cloudflare
for DeepSeek), token logprob alignment per JSON field, and multi-turn
`reasoning_details` preservation.
"""
from __future__ import annotations

import base64
import getpass
import json
import math
import os
import re
import sys
import threading
from dataclasses import dataclass, field
from typing import Any, Literal, Type, TypeVar

import cv2
import numpy as np
import requests
from pydantic import BaseModel, Field, ValidationError
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from schema import strict_json_schema

T = TypeVar("T", bound=BaseModel)

DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_MODEL = "qwen/qwen3-vl-30b-a3b-instruct"
DEFAULT_VERIFIER_MODEL = "deepseek/deepseek-v4.1-flash-1214"
OPENROUTER_API_KEY = "sk-or-v1-xxxx"

_SESSION_CACHE: dict[tuple[str, str], requests.Session] = {}
_INTERACTIVE_LOCK = threading.Lock()
_RUNTIME_CFG_OVERRIDES: dict[str, Any] = {}

EndpointRole = Literal["primary", "verifier"]


class VLMConfigurationError(RuntimeError):
    """Raised on fatal auth, credit, model ID, parameter, or provider-routing errors
    that cannot be resolved by retrying the exact same request."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        error_kind: str = "config_error",
        role: EndpointRole = "primary",
        base_url: str = "",
        model: str = "",
        requested_providers: list[str] | None = None,
        available_providers: list[str] | None = None,
        failed_routing_step: str | None = None,
        raw_body: str = "",
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.error_kind = error_kind
        self.role: EndpointRole = role
        self.base_url = base_url
        self.model = model
        self.requested_providers = requested_providers or []
        self.available_providers = available_providers or []
        self.failed_routing_step = failed_routing_step
        self.raw_body = raw_body


def set_runtime_vlm_overrides(**kwargs: Any) -> None:
    """Persist user-selected guardrail overrides across all subsequent `VLMConfig()` calls."""
    with _INTERACTIVE_LOCK:
        _RUNTIME_CFG_OVERRIDES.update(kwargs)


def clear_runtime_vlm_overrides() -> None:
    with _INTERACTIVE_LOCK:
        _RUNTIME_CFG_OVERRIDES.clear()


def _parse_providers_env(env_name: str) -> list[str] | None:
    raw = os.environ.get(env_name, "").strip()
    if not raw:
        return None
    providers = [p.strip() for p in raw.split(",") if p.strip()]
    return providers or None


def _default_providers_for_model(model: str) -> list[str] | None:
    """Infer default OpenRouter provider routing by model family."""
    low = (model or "").lower()
    if "qwen" in low:
        return ["deepinfra"]
    if "deepseek" in low:
        return ["cloudflare"]
    return None


@dataclass
class EndpointConfig:
    """Endpoint, auth, and provider-routing settings for a single model role."""

    model: str
    base_url: str = DEFAULT_OPENROUTER_BASE_URL
    api_key: str = ""
    provider_only: list[str] | None = None
    allow_fallbacks: bool = False
    require_parameters: bool = False
    data_collection: str = "deny"
    enable_reasoning: bool = False
    reasoning_effort: str | None = None
    logprobs: bool = False
    top_logprobs: int = 5
    extra_headers: dict[str, str] = field(default_factory=dict)


@dataclass
class VLMConfig:
    # Shared fallback base_url / api_key (used unless role-specific overrides are set)
    base_url: str = field(
        default_factory=lambda: os.environ.get("OPENAI_BASE_URL", DEFAULT_OPENROUTER_BASE_URL)
    )
    api_key: str = OPENROUTER_API_KEY
    # Primary extraction model settings (default: Qwen via DeepInfra)
    model: str = field(
        default_factory=lambda: os.environ.get("OCR_VLM_MODEL", DEFAULT_MODEL)
    )
    provider_only: list[str] | None = field(
        default_factory=lambda: _parse_providers_env("OCR_VLM_PROVIDERS")
    )
    allow_fallbacks: bool = False
    require_parameters: bool = False
    data_collection: str = "deny"
    enable_reasoning: bool = field(
        default_factory=lambda: os.environ.get("OCR_ENABLE_REASONING", "0").lower() in ("1", "true", "yes")
    )
    reasoning_effort: str | None = None
    logprobs: bool = field(
        default_factory=lambda: os.environ.get("OCR_LOGPROBS", "0").lower() in ("1", "true", "yes")
    )
    top_logprobs: int = 5
    extra_headers: dict[str, str] = field(default_factory=dict)

    # Verifier model settings (default: DeepSeek via Cloudflare)
    verifier_base_url: str | None = field(
        default_factory=lambda: os.environ.get("OCR_VERIFIER_BASE_URL")
    )
    verifier_api_key: str | None = OPENROUTER_API_KEY

    verifier_model: str = field(
        default_factory=lambda: os.environ.get("OCR_VERIFIER_MODEL", DEFAULT_VERIFIER_MODEL)
    )
    verifier_provider_only: list[str] | None = field(
        default_factory=lambda: _parse_providers_env("OCR_VERIFIER_PROVIDERS")
    )
    verifier_allow_fallbacks: bool = False
    verifier_require_parameters: bool = False
    verifier_data_collection: str = "deny"
    verifier_enable_reasoning: bool = False
    verifier_reasoning_effort: str | None = None
    verifier_logprobs: bool = False
    verifier_top_logprobs: int = 5
    verifier_extra_headers: dict[str, str] = field(default_factory=dict)

    # Optional explicit EndpointConfig objects (take precedence if supplied)
    primary: EndpointConfig | None = None
    verifier: EndpointConfig | None = None

    # Shared generation & image encoding parameters
    temperature: float = 0.0
    frequency_penalty: float = field(
        default_factory=lambda: float(os.environ.get("OCR_FREQUENCY_PENALTY", "0.0"))
    )
    max_tokens: int = field(
        default_factory=lambda: int(os.environ.get("OCR_MAX_TOKENS", "512"))
    )
    timeout: float = 60.0
    image_ext: str = field(default_factory=lambda: os.environ.get("OCR_IMAGE_EXT", ".webp"))
    image_quality: int = field(
        default_factory=lambda: int(os.environ.get("OCR_IMAGE_QUALITY", "85"))
    )

    def __post_init__(self) -> None:
        with _INTERACTIVE_LOCK:
            overrides = dict(_RUNTIME_CFG_OVERRIDES)

        for k, v in overrides.items():
            if hasattr(self, k):
                setattr(self, k, v)

        # Build or normalize primary endpoint (Qwen -> deepinfra by default)
        if self.primary is None:
            resolved_primary_providers = (
                list(self.provider_only)
                if self.provider_only is not None
                else _default_providers_for_model(self.model)
            )
            self.provider_only = resolved_primary_providers
            self.primary = EndpointConfig(
                model=self.model,
                base_url=self.base_url,
                api_key=self.api_key,
                provider_only=resolved_primary_providers,
                allow_fallbacks=self.allow_fallbacks,
                require_parameters=self.require_parameters,
                data_collection=self.data_collection,
                enable_reasoning=self.enable_reasoning,
                reasoning_effort=self.reasoning_effort,
                logprobs=self.logprobs,
                top_logprobs=self.top_logprobs,
                extra_headers=dict(self.extra_headers),
            )
        else:
            self.model = self.primary.model
            self.base_url = self.primary.base_url
            self.api_key = self.primary.api_key
            self.provider_only = self.primary.provider_only
            self.allow_fallbacks = self.primary.allow_fallbacks
            self.require_parameters = self.primary.require_parameters
            self.data_collection = self.primary.data_collection
            self.enable_reasoning = self.primary.enable_reasoning
            self.reasoning_effort = self.primary.reasoning_effort
            self.logprobs = self.primary.logprobs
            self.top_logprobs = self.primary.top_logprobs
            self.extra_headers = dict(self.primary.extra_headers)

        # Build or normalize verifier endpoint (DeepSeek -> cloudflare by default)
        if self.verifier is None:
            resolved_verifier_providers = (
                list(self.verifier_provider_only)
                if self.verifier_provider_only is not None
                else _default_providers_for_model(self.verifier_model)
            )
            self.verifier_provider_only = resolved_verifier_providers
            v_base_url = (self.verifier_base_url or "").strip() or self.base_url
            v_api_key = (
                self.verifier_api_key
                if self.verifier_api_key is not None and self.verifier_api_key.strip()
                else self.api_key
            )
            self.verifier = EndpointConfig(
                model=self.verifier_model,
                base_url=v_base_url,
                api_key=v_api_key,
                provider_only=resolved_verifier_providers,
                allow_fallbacks=self.verifier_allow_fallbacks,
                require_parameters=self.verifier_require_parameters,
                data_collection=self.verifier_data_collection,
                enable_reasoning=self.verifier_enable_reasoning,
                reasoning_effort=self.verifier_reasoning_effort,
                logprobs=self.verifier_logprobs,
                top_logprobs=self.verifier_top_logprobs,
                extra_headers=dict(self.verifier_extra_headers or self.extra_headers),
            )
        else:
            self.verifier_model = self.verifier.model
            self.verifier_base_url = self.verifier.base_url
            self.verifier_api_key = self.verifier.api_key
            self.verifier_provider_only = self.verifier.provider_only
            self.verifier_allow_fallbacks = self.verifier.allow_fallbacks
            self.verifier_require_parameters = self.verifier.require_parameters
            self.verifier_data_collection = self.verifier.data_collection
            self.verifier_enable_reasoning = self.verifier.enable_reasoning
            self.verifier_reasoning_effort = self.verifier.reasoning_effort
            self.verifier_logprobs = self.verifier.logprobs
            self.verifier_top_logprobs = self.verifier.top_logprobs
            self.verifier_extra_headers = dict(self.verifier.extra_headers)

    def endpoint_for(self, role: EndpointRole = "primary") -> EndpointConfig:
        assert self.primary is not None and self.verifier is not None
        return self.verifier if role == "verifier" else self.primary


def _is_openrouter(base_url: str) -> bool:
    return "openrouter.ai" in (base_url or "").lower()


def _is_missing_api_key(endpoint: EndpointConfig) -> bool:
    key = (endpoint.api_key or "").strip()
    if _is_openrouter(endpoint.base_url):
        return (not key) or key in ("not-needed", "<OPENROUTER_API_KEY>")
    return key in ("<OPENROUTER_API_KEY>", "<API_KEY>")


def _classify_http_error(
    status_code: int,
    resp_text: str,
    *,
    role: EndpointRole,
    base_url: str,
    model: str,
    requested_providers: list[str] | None,
) -> VLMConfigurationError | None:
    """Return a `VLMConfigurationError` if the HTTP failure is a fatal auth, credit,
    model, parameter, or provider-routing issue; return `None` for transient errors."""
    err_msg = resp_text
    meta: dict[str, Any] = {}
    try:
        parsed = json.loads(resp_text)
        err_obj = parsed.get("error") if isinstance(parsed, dict) else None
        if isinstance(err_obj, dict):
            err_msg = str(err_obj.get("message") or resp_text)
            if isinstance(err_obj.get("metadata"), dict):
                meta = err_obj["metadata"]
    except Exception:
        pass

    avail = [str(p) for p in (meta.get("available_providers") or [])]
    req = [str(p) for p in (meta.get("requested_providers") or requested_providers or [])]
    failed_step = str(meta.get("failed_routing_step") or "")
    low = err_msg.lower()
    target_label = "OpenRouter" if _is_openrouter(base_url) else f"Endpoint ({base_url})"

    if status_code in (401, 403) or "missing authentication" in low or "invalid api key" in low:
        return VLMConfigurationError(
            f"[{role}] {target_label} authentication error ({status_code}): {err_msg}",
            status_code=status_code,
            error_kind="auth_error",
            role=role,
            base_url=base_url,
            model=model,
            requested_providers=req,
            available_providers=avail,
            failed_routing_step=failed_step or None,
            raw_body=resp_text,
        )

    if status_code == 402 or "insufficient credits" in low or "quota" in low:
        return VLMConfigurationError(
            f"[{role}] {target_label} credits/quota error ({status_code}): {err_msg}",
            status_code=status_code,
            error_kind="credits_error",
            role=role,
            base_url=base_url,
            model=model,
            requested_providers=req,
            available_providers=avail,
            failed_routing_step=failed_step or None,
            raw_body=resp_text,
        )

    if (
        failed_step == "Filter by Allowed Providers"
        or "no allowed providers" in low
        or (status_code == 404 and avail)
    ):
        return VLMConfigurationError(
            f"[{role}] {target_label} provider routing error ({status_code}) for model '{model}': {err_msg}",
            status_code=status_code,
            error_kind="provider_routing_error",
            role=role,
            base_url=base_url,
            model=model,
            requested_providers=req,
            available_providers=avail,
            failed_routing_step=failed_step or "Filter by Allowed Providers",
            raw_body=resp_text,
        )

    if status_code == 404 or "not a valid model" in low or "no endpoints found" in low:
        return VLMConfigurationError(
            f"[{role}] {target_label} model/endpoint error ({status_code}) for '{model}': {err_msg}",
            status_code=status_code,
            error_kind="model_not_found",
            role=role,
            base_url=base_url,
            model=model,
            requested_providers=req,
            available_providers=avail,
            failed_routing_step=failed_step or None,
            raw_body=resp_text,
        )

    if status_code == 400 and any(
        kw in low for kw in ("unsupported", "not supported", "logprobs", "reasoning", "response_format", "provider")
    ):
        return VLMConfigurationError(
            f"[{role}] {target_label} parameter/provider compatibility error (400) for '{model}': {err_msg}",
            status_code=400,
            error_kind="parameter_error",
            role=role,
            base_url=base_url,
            model=model,
            requested_providers=req,
            available_providers=avail,
            failed_routing_step=failed_step or None,
            raw_body=resp_text,
        )

    return None


def _get_session(endpoint: EndpointConfig) -> requests.Session:
    """Return a pooled `requests.Session` keyed by `(endpoint.base_url, endpoint.api_key)`."""
    key = (endpoint.base_url.rstrip("/"), endpoint.api_key)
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


def _build_headers(endpoint: EndpointConfig) -> dict[str, str]:
    headers: dict[str, str] = {"Content-Type": "application/json"}
    if endpoint.api_key and endpoint.api_key.strip() != "not-needed":
        headers["Authorization"] = f"Bearer {endpoint.api_key.strip()}"
    if _is_openrouter(endpoint.base_url):
        headers["HTTP-Referer"] = "https://produce.gob.pe/oaipcs-ocr"
        headers["X-Title"] = "PRODUCE OAIPCS Attendance OCR"
    headers.update(endpoint.extra_headers)
    return headers


def _encode_image(img: np.ndarray, ext: str = ".png", quality: int = 92) -> tuple[str, str]:
    ext_norm = ext.lower() if ext.startswith(".") else f".{ext.lower()}"
    quality = max(1, min(100, int(quality)))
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
    """Map token logprobs from OpenRouter/OpenAI `choices[0].logprobs.content`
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
    messages: list[dict[str, Any]],
    schema: Type[T],
    endpoint: EndpointConfig,
    cfg: VLMConfig,
    enable_reasoning: bool | None = None,
    logprobs: bool | None = None,
    provider_only: list[str] | None = None,
    allow_fallbacks: bool | None = None,
) -> dict[str, Any]:
    use_reasoning = endpoint.enable_reasoning if enable_reasoning is None else enable_reasoning
    use_logprobs = endpoint.logprobs if logprobs is None else logprobs
    only_list = endpoint.provider_only if provider_only is None else provider_only
    fallbacks = endpoint.allow_fallbacks if allow_fallbacks is None else allow_fallbacks

    payload: dict[str, Any] = {
        "model": endpoint.model,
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
        payload["top_logprobs"] = endpoint.top_logprobs

    if _is_openrouter(endpoint.base_url):
        reasoning_cfg: dict[str, Any] = {"enabled": use_reasoning}
        if use_reasoning and endpoint.reasoning_effort:
            reasoning_cfg["effort"] = endpoint.reasoning_effort
        payload["reasoning"] = reasoning_cfg

        provider_cfg: dict[str, Any] = {}
        if only_list:
            provider_cfg["only"] = only_list
        if not fallbacks:
            provider_cfg["allow_fallbacks"] = False
        if endpoint.require_parameters:
            provider_cfg["require_parameters"] = True
        if endpoint.data_collection:
            provider_cfg["data_collection"] = endpoint.data_collection
        if provider_cfg:
            payload["provider"] = provider_cfg

    return payload


def _post_chat_completion(
    payload: dict[str, Any],
    schema: Type[T],
    endpoint: EndpointConfig,
    cfg: VLMConfig,
    *,
    role: EndpointRole = "primary",
) -> tuple[T | None, dict[str, Any]]:
    if _is_missing_api_key(endpoint):
        raise VLMConfigurationError(
            f"[{role}] API key is missing or unset for endpoint {endpoint.base_url}.",
            status_code=401,
            error_kind="auth_error",
            role=role,
            base_url=endpoint.base_url,
            model=payload.get("model", endpoint.model),
            requested_providers=endpoint.provider_only,
        )

    session = _get_session(endpoint)
    url = f"{endpoint.base_url.rstrip('/')}/chat/completions"
    resp = session.post(
        url,
        headers=_build_headers(endpoint),
        data=json.dumps(payload),
        timeout=cfg.timeout,
    )
    if not resp.ok:
        cfg_err = _classify_http_error(
            resp.status_code,
            resp.text,
            role=role,
            base_url=endpoint.base_url,
            model=payload.get("model", endpoint.model),
            requested_providers=endpoint.provider_only,
        )
        if cfg_err is not None:
            raise cfg_err
        raise RuntimeError(f"[{role}] VLM API error {resp.status_code} ({url}): {resp.text}")

    body = resp.json()
    choice = body["choices"][0]
    message = choice.get("message") or {}
    raw_text = message.get("content") or ""
    cleaned = _strip_json_fences(raw_text)
    lp_obj = choice.get("logprobs")
    min_dni_prob, name_geomean = compute_field_confidence_priors(cleaned, lp_obj)

    assistant_turn: dict[str, Any] = {
        "role": "assistant",
        "content": raw_text,
    }
    if "reasoning_details" in message and message["reasoning_details"] is not None:
        assistant_turn["reasoning_details"] = message["reasoning_details"]

    meta: dict[str, Any] = {
        "role": role,
        "endpoint_base_url": endpoint.base_url,
        "requested_providers": endpoint.provider_only,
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
    """Primary structured VLM extraction using `cfg.primary` (default: Qwen on DeepInfra)."""
    cfg = cfg or VLMConfig()
    endpoint = cfg.endpoint_for("primary")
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
        messages=messages,
        schema=schema,
        endpoint=endpoint,
        cfg=cfg,
    )
    obj, meta = _post_chat_completion(payload, schema, endpoint, cfg, role="primary")
    meta["messages"] = messages + [meta["assistant_message"]]
    if obj is None and meta.get("parse_error") and not endpoint.enable_reasoning:
        # Rare malformed JSON: retry once with reasoning enabled and a larger budget.
        retry_payload = _build_payload(
            messages=messages,
            schema=schema,
            endpoint=endpoint,
            cfg=cfg,
            enable_reasoning=True,
        )
        retry_payload["max_tokens"] = max(cfg.max_tokens, 1024)
        retry_obj, retry_meta = _post_chat_completion(retry_payload, schema, endpoint, cfg, role="primary")
        retry_meta["retry_reason"] = "parse_error_with_reasoning"
        retry_meta["messages"] = messages + [retry_meta["assistant_message"]]
        if retry_obj is not None:
            return retry_obj, retry_meta
        return obj, meta
    return obj, meta


# ---------------------------------------------------------------------------
# Interactive Guardrails (Preflight + Mid-Run Recovery)
# ---------------------------------------------------------------------------

class _PreflightProbeSchema(BaseModel):
    ok: bool = Field(description="Return true")


def _probe_vlm_endpoint(
    endpoint: EndpointConfig,
    cfg: VLMConfig,
    *,
    role: EndpointRole = "primary",
) -> None:
    """Send a minimal 16x16 white image probe (`max_tokens=32`) to verify auth,
    model ID, provider routing, and schema/parameter support for a specific endpoint."""
    tiny = np.full((16, 16, 3), 255, dtype=np.uint8)
    b64, mime = _encode_image(tiny, ext=".png")
    probe_cfg = VLMConfig(
        base_url=endpoint.base_url,
        api_key=endpoint.api_key,
        model=endpoint.model,
        provider_only=endpoint.provider_only,
        allow_fallbacks=endpoint.allow_fallbacks,
        require_parameters=endpoint.require_parameters,
        data_collection=endpoint.data_collection,
        enable_reasoning=endpoint.enable_reasoning,
        reasoning_effort=endpoint.reasoning_effort,
        logprobs=endpoint.logprobs,
        top_logprobs=endpoint.top_logprobs,
        extra_headers=dict(endpoint.extra_headers),
        temperature=0.0,
        max_tokens=32,
        timeout=min(cfg.timeout, 25.0),
    )
    probe_ep = probe_cfg.endpoint_for("primary")
    messages = [
        {
            "role": "user",
            "content": [
                {"type": "text", "text": 'Respond with JSON: {"ok": true}'},
                {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}},
            ],
        }
    ]
    payload = _build_payload(
        messages=messages,
        schema=_PreflightProbeSchema,
        endpoint=probe_ep,
        cfg=probe_cfg,
    )
    _post_chat_completion(payload, _PreflightProbeSchema, probe_ep, probe_cfg, role=role)


def resolve_vlm_config_interactively(
    err: VLMConfigurationError,
    cfg: VLMConfig | None = None,
    *,
    interactive: bool = True,
) -> VLMConfig:
    """Prompt the user to resolve an auth, provider-routing, model, or parameter
    error for the failing role (`primary` or `verifier`), persist the chosen
    overrides, and return an updated `VLMConfig`."""
    if not interactive:
        raise err

    with _INTERACTIVE_LOCK:
        cur = cfg or VLMConfig()
        role: EndpointRole = err.role
        ep = cur.endpoint_for(role)
        prefix = "verifier_" if role == "verifier" else ""

        print("\n" + "=" * 72, file=sys.stderr)
        print(f"[VLM GUARDRAIL] {role.upper()} endpoint configuration requires your input", file=sys.stderr)
        print("=" * 72, file=sys.stderr)
        print(f"  Role           : {role}", file=sys.stderr)
        print(f"  Error type     : {err.error_kind} (HTTP {err.status_code or 'N/A'})", file=sys.stderr)
        print(f"  Base URL       : {err.base_url or ep.base_url}", file=sys.stderr)
        print(f"  Model          : {err.model or ep.model}", file=sys.stderr)
        print(f"  provider.only  : {ep.provider_only} (allow_fallbacks={ep.allow_fallbacks})", file=sys.stderr)
        if err.available_providers:
            print(f"  Available providers for this model: {err.available_providers}", file=sys.stderr)
        print(f"  Detail         : {err}", file=sys.stderr)
        print("-" * 72, file=sys.stderr)

        if err.error_kind == "auth_error":
            env_key_name = "OCR_VERIFIER_API_KEY" if role == "verifier" else "OPENROUTER_API_KEY"
            print(f"  [1] Enter API key for {role} ({env_key_name}) now", file=sys.stderr)
            print("  [2] Abort run", file=sys.stderr)
            choice = input("Select option [1-2] (default=1): ").strip() or "1"
            if choice != "1":
                raise err
            new_key = getpass.getpass(f"Paste {env_key_name} (hidden): ").strip()
            if not new_key:
                raise err
            os.environ[env_key_name] = new_key
            _RUNTIME_CFG_OVERRIDES[f"{prefix}api_key"] = new_key
            return VLMConfig()

        if err.error_kind == "provider_routing_error":
            avail = err.available_providers
            opt_idx = 1
            options: dict[str, str] = {}
            if avail:
                print(
                    f"  [{opt_idx}] Switch {role} provider.only to available providers {avail} (allow_fallbacks=True)",
                    file=sys.stderr,
                )
                options[str(opt_idx)] = "use_available"
                opt_idx += 1

            print(
                f"  [{opt_idx}] Remove {role} provider restriction (provider.only=None, allow_fallbacks=True)",
                file=sys.stderr,
            )
            options[str(opt_idx)] = "clear_provider"
            opt_idx += 1

            print(
                f"  [{opt_idx}] Change {role} model ID",
                file=sys.stderr,
            )
            options[str(opt_idx)] = "change_model"
            opt_idx += 1

            print(
                f"  [{opt_idx}] Enter custom comma-separated {role} provider.only list",
                file=sys.stderr,
            )
            options[str(opt_idx)] = "custom_providers"
            opt_idx += 1

            print(f"  [{opt_idx}] Abort run", file=sys.stderr)
            options[str(opt_idx)] = "abort"

            choice = input(f"Select option [1-{opt_idx}] (default=1): ").strip() or "1"
            action = options.get(choice, "abort")

            if action == "use_available":
                _RUNTIME_CFG_OVERRIDES[f"{prefix}provider_only"] = list(avail)
                _RUNTIME_CFG_OVERRIDES[f"{prefix}allow_fallbacks"] = True
            elif action == "clear_provider":
                _RUNTIME_CFG_OVERRIDES[f"{prefix}provider_only"] = None
                _RUNTIME_CFG_OVERRIDES[f"{prefix}allow_fallbacks"] = True
            elif action == "change_model":
                new_model = input(f"Enter {role} model ID: ").strip()
                if not new_model:
                    raise err
                env_model_name = "OCR_VERIFIER_MODEL" if role == "verifier" else "OCR_VLM_MODEL"
                os.environ[env_model_name] = new_model
                _RUNTIME_CFG_OVERRIDES[f"{prefix}model"] = new_model
            elif action == "custom_providers":
                raw_p = input("Enter provider slugs (comma-separated, e.g. deepinfra,cloudflare): ").strip()
                provs = [p.strip() for p in raw_p.split(",") if p.strip()]
                if not provs:
                    raise err
                fb = input("Allow fallbacks if busy? [Y/n]: ").strip().lower() not in ("n", "no")
                _RUNTIME_CFG_OVERRIDES[f"{prefix}provider_only"] = provs
                _RUNTIME_CFG_OVERRIDES[f"{prefix}allow_fallbacks"] = fb
            else:
                raise err

            return VLMConfig()

        # Generic interactive recovery for model_not_found, parameter_error, or credits_error
        print(
            f"  [1] Disable strict optional params on {role} (logprobs=False, enable_reasoning=False, require_parameters=False)",
            file=sys.stderr,
        )
        print(
            f"  [2] Clear {role} provider restriction (provider.only=None, allow_fallbacks=True)",
            file=sys.stderr,
        )
        print(f"  [3] Change {role} model ID", file=sys.stderr)
        print("  [4] Retry as-is (e.g. after topping up credits)", file=sys.stderr)
        print("  [5] Abort run", file=sys.stderr)
        choice = input("Select option [1-5] (default=1): ").strip() or "1"
        if choice == "1":
            _RUNTIME_CFG_OVERRIDES[f"{prefix}logprobs"] = False
            _RUNTIME_CFG_OVERRIDES[f"{prefix}enable_reasoning"] = False
            _RUNTIME_CFG_OVERRIDES[f"{prefix}require_parameters"] = False
        elif choice == "2":
            _RUNTIME_CFG_OVERRIDES[f"{prefix}provider_only"] = None
            _RUNTIME_CFG_OVERRIDES[f"{prefix}allow_fallbacks"] = True
        elif choice == "3":
            new_model = input(f"Enter {role} model ID: ").strip()
            if not new_model:
                raise err
            env_model_name = "OCR_VERIFIER_MODEL" if role == "verifier" else "OCR_VLM_MODEL"
            os.environ[env_model_name] = new_model
            _RUNTIME_CFG_OVERRIDES[f"{prefix}model"] = new_model
        elif choice == "4":
            pass
        else:
            raise err

        return VLMConfig()


def preflight_check_vlm(
    interactive: bool = True,
    max_attempts: int = 4,
    check_verifier: bool = False,
) -> VLMConfig:
    """Validate API keys + model/provider routing for the primary endpoint before starting batch OCR."""
    cfg = VLMConfig()
    roles_to_check: list[EndpointRole] = ["primary"]
    if check_verifier:
        roles_to_check.append("verifier")

    for role in roles_to_check:
        for _ in range(max_attempts):
            ep = cfg.endpoint_for(role)
            try:
                if _is_missing_api_key(ep):
                    raise VLMConfigurationError(
                        f"[{role}] API key is missing or unset for {ep.base_url}.",
                        status_code=401,
                        error_kind="auth_error",
                        role=role,
                        base_url=ep.base_url,
                        model=ep.model,
                        requested_providers=ep.provider_only,
                    )
                _probe_vlm_endpoint(ep, cfg, role=role)
                break
            except VLMConfigurationError as err:
                cfg = resolve_vlm_config_interactively(err, cfg, interactive=interactive)
    return cfg
