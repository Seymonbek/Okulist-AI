"""Transport for non-clinical help and opt-in speech. Never log provider bodies or keys."""

import math
import threading
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

import httpx

GROQ_BASE = "https://api.groq.com/openai/v1"


def fast_generation(model: str) -> dict:
    """Only specify a thinking mode for Flash models known to support it."""
    if model in {"gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"}:
        return {"thinkingConfig": {"thinkingLevel": "MINIMAL"}}
    if model == "gemini-2.5-flash-lite":
        return {"thinkingConfig": {"thinkingBudget": 0}}
    return {}


def retry_after(response, default: float) -> float:
    """Honor the provider's delay. Older APIs sometimes omit the header."""
    value = getattr(response, "headers", {}).get("retry-after", "")
    try:
        delay = float(value)
    except (TypeError, ValueError):
        try:
            delay = (parsedate_to_datetime(value) - datetime.now(timezone.utc)).total_seconds()
        except (ValueError, TypeError, OverflowError):
            return default
    return max(1.0, delay) if math.isfinite(delay) and delay >= 0 else default


class Cooldown:
    def __init__(self):
        self._until = 0.0
        self._lock = threading.Lock()

    def ready(self):
        with self._lock:
            return time.monotonic() >= self._until

    def check(self, response: httpx.Response) -> bool:
        status = response.status_code
        if status == 429:
            delay = retry_after(response, 60.0)
        elif status in (401, 403):
            delay = 300.0
        else:
            return status == 200
        with self._lock:
            self._until = max(self._until, time.monotonic() + delay)
        return False


groq_audio = Cooldown()
groq_help = Cooldown()
gemini_help = Cooldown()


def groq_transcript(wav: bytes, settings, timeout: float) -> str:
    """A short speech clip only, never a test answer, name, photo or profile ID."""
    key = getattr(settings, "groq_stt_api_key", "").strip()
    if not key or not groq_audio.ready() or timeout <= 0:
        return ""
    try:
        response = httpx.post(
            f"{GROQ_BASE}/audio/transcriptions",
            headers={"Authorization": f"Bearer {key}"},
            files={"file": ("command.wav", wav, "audio/wav")},
            data={"model": settings.groq_stt_model, "temperature": "0", "response_format": "json"},
            timeout=timeout,
        )
        if groq_audio.check(response):
            text = response.json().get("text")
            if isinstance(text, str) and len(text) <= 100:
                return text.strip()
    except (httpx.HTTPError, ValueError, AttributeError, TypeError):
        pass
    return ""


def gemini_text(data: dict) -> str:
    candidates = data.get("candidates") or []
    if not candidates:
        return ""
    parts = candidates[0].get("content", {}).get("parts", [])
    return "\n".join(
        p["text"] for p in parts if isinstance(p, dict) and isinstance(p.get("text"), str) and not p.get("thought")
    ).strip()


async def product_help(settings, prompt: str) -> tuple[str, str]:
    """Only server-authored product instructions or anonymous admin aggregates."""
    primary = settings.ai_provider.strip().lower()
    key = settings.ai_api_key.strip()
    backup = settings.groq_api_key.strip()
    async with httpx.AsyncClient(timeout=4.0) as client:
        if primary == "gemini" and key and gemini_help.ready():
            try:
                model = settings.ai_model
                url = settings.ai_api_url or f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
                response = await client.post(
                    url, headers={"x-goog-api-key": key},
                    json={"contents": [{"parts": [{"text": prompt}]}],
                          "generationConfig": {"temperature": 0.1, "maxOutputTokens": 768, **fast_generation(model)}},
                )
                if gemini_help.check(response):
                    text = gemini_text(response.json())
                    if text:
                        return text, f"external_gemini:{model}"
            except (httpx.HTTPError, AttributeError, ValueError, TypeError, IndexError):
                pass
        if backup and groq_help.ready():
            try:
                model = settings.groq_model
                payload = {
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.1, "max_completion_tokens": 768,
                }
                if model.startswith("openai/gpt-oss-"):
                    payload["reasoning_effort"] = "low"
                response = await client.post(
                    f"{GROQ_BASE}/chat/completions",
                    headers={"Authorization": f"Bearer {backup}"}, json=payload,
                )
                if groq_help.check(response):
                    text = response.json()["choices"][0]["message"]["content"]
                    if isinstance(text, str) and text.strip():
                        return text.strip(), f"external_groq:{model}"
            except (httpx.HTTPError, KeyError, IndexError, ValueError, TypeError):
                pass
    return "", ""
