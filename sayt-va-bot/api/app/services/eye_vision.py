"""Ko'z rasmi bo'yicha AI ikkinchi fikri (vision LLM).

Sayt ikki ko'zning kesilgan kichik rasmini (JPEG) va telefonda o'lchangan
ko'rsatkichlarni yuboradi. Model faqat KO'RINADIGAN tashqi belgilarni qat'iy JSON
shaklida qaytaradi — tashxis qo'ymaydi. Natija sayt tomonida telefon o'lchovlari
bilan solishtiriladi; zid bo'lsa "noaniq" deb ko'rsatiladi.

Rasm saqlanmaydi va logga yozilmaydi.
"""

from __future__ import annotations

import base64
import json
import logging
import threading
import time
from typing import Any

import httpx

from app.services.ai_providers import retry_after

log = logging.getLogger("okulist.eye_vision")

SIGN_CODES = (
    "redness",  # kon'yunktiva qizarishi
    "subconjunctival_hemorrhage",  # ko'z oqiga qon quyilishi
    "ptosis",  # yuqori qovoq tushishi
    "eyelid_swelling",  # qovoq shishi
    "eyelid_lesion",  # arpacha, xalazion, o'sma
    "discharge",  # yiring / ajralma
    "pterygium",  # ko'z oqidan shox pardaga o'sgan to'qima
    "pupil_opacity",  # qorachiq oqarishi / kulranglanishi
    "yellow_sclera",  # ko'z oqi sarg'ayishi
)
SIGN_VALUES = ("absent", "possible", "present", "unclear")
URGENCY = ("none", "routine", "soon", "urgent")
QUALITY_ISSUES = ("blurry", "dark", "glare", "eyes_closed", "glasses", "partial", "not_an_eye")

_SIGN_SCHEMA = {"type": "STRING", "enum": list(SIGN_VALUES)}
RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "image_usable": {"type": "BOOLEAN"},
        "quality_issues": {"type": "ARRAY", "items": {"type": "STRING", "enum": list(QUALITY_ISSUES)}},
        "OD": {"type": "OBJECT", "properties": {c: _SIGN_SCHEMA for c in SIGN_CODES}, "required": list(SIGN_CODES)},
        "OS": {"type": "OBJECT", "properties": {c: _SIGN_SCHEMA for c in SIGN_CODES}, "required": list(SIGN_CODES)},
        "misalignment": _SIGN_SCHEMA,
        "urgency": {"type": "STRING", "enum": list(URGENCY)},
        "summary_uz": {"type": "STRING"},
        "summary_ru": {"type": "STRING"},
    },
    "required": ["image_usable", "quality_issues", "OD", "OS", "misalignment", "urgency", "summary_uz", "summary_ru"],
}

PROMPT = """You are assisting a vision SCREENING app (not a diagnostic device).
You receive two close-up photos taken with a phone front camera:
IMAGE 1 = the person's RIGHT eye (OD), IMAGE 2 = the person's LEFT eye (OS).
Each crop is centred on one eye; the crops come from the same face photo.

Report only EXTERNAL signs you can actually SEE in the pixels:
- redness: diffuse red/pink vessels on the white of the eye (conjunctival hyperemia)
- subconjunctival_hemorrhage: a flat bright-red patch on the white of the eye
- ptosis: upper eyelid margin covering the upper pupil or clearly lower than the other eye
- eyelid_swelling: puffy/swollen lid
- eyelid_lesion: lump, stye, chalazion or growth on the lid margin
- discharge: mucus/pus at lid margins or corners
- pterygium: wedge of fleshy tissue growing from the white of the eye onto the cornea (usually nasal side)
- pupil_opacity: pupil looks white/grey/milky instead of black (ignore small specular light reflections)
- yellow_sclera: white of the eye is yellow (beware warm indoor light: only "present" if clearly yellow vs skin)
- misalignment (both eyes): one eye clearly turned in/out/up/down relative to the other

Values: "absent" = clearly not visible; "possible" = subtle or uncertain; "present" = clearly visible;
"unclear" = the photo does not allow judging (blur, glare, closed eye, crop).
Be conservative: lighting, makeup, reflections and normal anatomy are NOT disease.
Do not name diseases as certain and never state a diagnosis.

urgency: "none" if nothing notable; "routine" = mention at a routine eye check;
"soon" = see an ophthalmologist within days; "urgent" = same day (e.g. large haemorrhage with pain is not
visible in a photo, so use "urgent" only for something striking such as a white pupil or a badly swollen eye).

summary_uz: 1-2 short sentences in Uzbek (Latin script), plain language for a patient, no diagnosis.
summary_ru: the same in Russian.

Phone measurements for context (may be imprecise): {metrics}
"""

# ───────────────────────── circuit breaker ─────────────────────────

_lock = threading.Lock()
_fail_times: list[float] = []
_open_until = 0.0
_BREAK_AFTER = 3
_BREAK_FOR_S = 300.0
# Kvota tugasa (HTTP 429) u bir necha daqiqada tiklanmaydi: darhol uzoqroq o'chiramiz va zaxira modelini
# (o'sha kalit, o'sha kvota) sinab o'tirmaymiz. 15-dekabr prod logi: 429 dan keyin ham har skaner
# 2 ta model bilan qayta urinardi, bir marta foydalanuvchi 20 s kutdi.
_QUOTA_BREAK_S = 1800.0
# Birinchi model shuncha soniyadan sekin xato bersa (timeout), zaxira modelini kutmaymiz.
_FALLBACK_MAX_ELAPSED_S = 5.0


class QuotaExceeded(RuntimeError):
    def __init__(self, delay: float):
        super().__init__("HTTP 429")
        self.delay = delay


class VisionAuthError(RuntimeError):
    """Both Gemini models use the same credential."""


def _trip(seconds: float, reason: str) -> None:
    global _open_until
    with _lock:
        _open_until = max(_open_until, time.monotonic() + seconds)
    log.warning("eye_vision: %s — %ds o'chirildi", reason, int(seconds))


def _record(ok: bool) -> None:
    global _open_until
    with _lock:
        now = time.monotonic()
        if ok:
            _fail_times.clear()
            return
        _fail_times.append(now)
        del _fail_times[:-_BREAK_AFTER]
        if len(_fail_times) >= _BREAK_AFTER and now - _fail_times[0] < 120:
            _open_until = now + _BREAK_FOR_S
            log.warning("eye_vision: %d xato ketma-ket — %ds o'chirildi", _BREAK_AFTER, int(_BREAK_FOR_S))


def vision_available(settings) -> bool:
    key = (getattr(settings, "eye_vision_api_key", "") or "").strip()
    provider = (getattr(settings, "eye_vision_provider", "") or "").strip().lower()
    with _lock:
        closed = time.monotonic() >= _open_until
    return bool(key) and provider == "gemini" and closed


def reset_breaker() -> None:
    global _open_until
    with _lock:
        _fail_times.clear()
        _open_until = 0.0


# ───────────────────────── normalizatsiya ─────────────────────────


def _norm_sign(v: Any) -> str:
    return v if v in SIGN_VALUES else "unclear"


def normalize(raw: dict[str, Any]) -> dict[str, Any]:
    """Model javobini qat'iy shaklga keltiradi (noma'lum qiymatlar → 'unclear')."""
    eyes = {}
    for side in ("OD", "OS"):
        src = raw.get(side) if isinstance(raw.get(side), dict) else {}
        eyes[side] = {c: _norm_sign(src.get(c)) for c in SIGN_CODES}
    issues = [q for q in (raw.get("quality_issues") or []) if q in QUALITY_ISSUES]
    usable = bool(raw.get("image_usable", True)) and "not_an_eye" not in issues
    urgency = raw.get("urgency") if raw.get("urgency") in URGENCY else "routine"
    if not usable:
        urgency = "none"
    return {
        "image_usable": usable,
        "quality_issues": sorted(set(issues)),
        "OD": eyes["OD"],
        "OS": eyes["OS"],
        "misalignment": _norm_sign(raw.get("misalignment")),
        "urgency": urgency,
        "summary_uz": str(raw.get("summary_uz") or "")[:400],
        "summary_ru": str(raw.get("summary_ru") or "")[:400],
    }


# ───────────────────────── chaqiruv ─────────────────────────


def _call_gemini(model: str, od: bytes, os_: bytes, metrics: dict, settings) -> dict[str, Any]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": PROMPT.replace("{metrics}", json.dumps(metrics, ensure_ascii=False))},
                    {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(od).decode()}},
                    {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(os_).decode()}},
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0,
            "responseMimeType": "application/json",
            "responseSchema": RESPONSE_SCHEMA,
        },
    }
    resp = httpx.post(
        url,
        json=payload,
        headers={"x-goog-api-key": settings.eye_vision_api_key.strip()},
        timeout=float(getattr(settings, "eye_vision_timeout_s", 12.0)),
    )
    if resp.status_code == 429:
        raise QuotaExceeded(retry_after(resp, _QUOTA_BREAK_S))
    if resp.status_code in (401, 403):
        raise VisionAuthError()
    if resp.status_code != 200:
        raise RuntimeError(f"HTTP {resp.status_code}")
    data = resp.json()
    parts = data["candidates"][0]["content"]["parts"]
    text = "".join(p.get("text", "") for p in parts if not p.get("thought"))
    return json.loads(text)


def analyze_eyes(od_jpeg: bytes, os_jpeg: bytes, metrics: dict, settings) -> dict[str, Any] | None:
    """Ikki ko'z rasmini modelga yuboradi. Ishlamasa None (sayt faqat telefon tahlilini ko'rsatadi)."""
    if not vision_available(settings):
        return None
    models = dict.fromkeys(m for m in (settings.eye_vision_model, settings.eye_vision_fallback_model) if m)
    for model in models:
        t0 = time.monotonic()
        try:
            raw = _call_gemini(model, od_jpeg, os_jpeg, metrics, settings)
            # Malformed provider output must not turn into a usable scan.
            if not isinstance(raw, dict) or not isinstance(raw.get("image_usable"), bool):
                raise ValueError("invalid scan")
            if not isinstance(raw.get("quality_issues"), list) or raw.get("urgency") not in URGENCY:
                raise ValueError("invalid scan quality")
            if raw["image_usable"] and any(
                not isinstance(raw.get(side), dict)
                or any(raw[side].get(code) not in SIGN_VALUES for code in SIGN_CODES)
                for side in ("OD", "OS")
            ):
                raise ValueError("incomplete scan")
            out = normalize(raw)
            _record(True)
            log.info("eye_vision ok model=%s %.1fs", model, time.monotonic() - t0)
            return {**out, "model": model}
        except QuotaExceeded as exc:
            _trip(exc.delay, "Gemini kvotasi tugagan (429)")
            return None
        except VisionAuthError:
            _trip(_BREAK_FOR_S, "Gemini ruxsatni rad etdi")
            return None
        except Exception as exc:  # tarmoq, server xatosi, noto'g'ri JSON
            elapsed = time.monotonic() - t0
            log.warning("eye_vision xato model=%s %.1fs: %s", model, elapsed, type(exc).__name__)
            if elapsed > _FALLBACK_MAX_ELAPSED_S:
                break  # sekin xato (timeout): foydalanuvchi zaxira modelini ham kutib qolmasin
    _record(False)
    return None
