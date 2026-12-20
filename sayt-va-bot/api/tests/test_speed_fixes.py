"""Sekinlik tuzatishlari (15-dekabr): Gemini kvotasi, ko'z skaneri kutishi, PDF logotipi."""
from types import SimpleNamespace

import httpx
import pytest

from app.services import eye_vision, pdf_report, stt

JPEG = b"\xff\xd8\xff\xe0fake-jpeg"


def _settings(**kw):
    base = dict(
        eye_vision_provider="gemini",
        eye_vision_api_key="EYE-SECRET-KEY",
        eye_vision_model="m-primary",
        eye_vision_fallback_model="m-fallback",
        eye_vision_timeout_s=12.0,
    )
    base.update(kw)
    return SimpleNamespace(**base)


@pytest.fixture(autouse=True)
def _reset():
    eye_vision.reset_breaker()
    stt._gemini_state.update({"fails": 0, "skip_until": 0.0})
    yield
    eye_vision.reset_breaker()
    stt._gemini_state.update({"fails": 0, "skip_until": 0.0})


def test_eye_quota_429_stops_fallback_and_opens_breaker_for_long(monkeypatch):
    calls = []

    def fake_post(url, **kw):
        calls.append(url)
        return SimpleNamespace(status_code=429, json=lambda: {})

    monkeypatch.setattr(eye_vision.httpx, "post", fake_post)
    s = _settings()
    assert eye_vision.analyze_eyes(JPEG, JPEG, {}, s) is None
    assert len(calls) == 1  # zaxira modeli (o'sha kvota) sinalmadi
    assert not eye_vision.vision_available(s)
    # Kvota uchun o'chirish oddiy xatodan uzoqroq
    assert eye_vision._open_until - eye_vision.time.monotonic() > eye_vision._BREAK_FOR_S


def test_eye_slow_failure_does_not_wait_for_fallback(monkeypatch):
    calls = []
    clock = {"t": 1000.0}

    def fake_post(url, **kw):
        calls.append(url)
        clock["t"] += 12.5  # birinchi model timeout bilan tugadi
        raise httpx.ReadTimeout("timed out")

    monkeypatch.setattr(eye_vision.time, "monotonic", lambda: clock["t"])
    monkeypatch.setattr(eye_vision.httpx, "post", fake_post)
    assert eye_vision.analyze_eyes(JPEG, JPEG, {}, _settings()) is None
    assert len(calls) == 1


def test_eye_default_timeout_is_short():
    from app.config import Settings

    assert Settings.model_fields["eye_vision_timeout_s"].default <= 12.0


def test_stt_gemini_quota_skips_for_30_minutes(monkeypatch):
    monkeypatch.setattr(
        stt.httpx,
        "post",
        lambda *a, **k: SimpleNamespace(status_code=429, text='{"error": {"code": 429, "message": "quota"}}'),
    )
    s = SimpleNamespace(ai_api_key="K", environment="production", stt_gemini_model="m", stt_gemini_timeout_s=4.5)
    label, _raw = stt._gemini_classify_letter(b"RIFF....WAVE", "letters", s)
    assert label is None
    assert not stt.gemini_available()  # birinchi 429 dayoq
    assert stt._gemini_state["skip_until"] - stt.time.monotonic() > stt.GEMINI_COOLDOWN_S


def test_pdf_logo_is_downscaled_and_cached():
    pdf_report._logo_png_bytes.cache_clear()
    first = pdf_report._logo_png_bytes()
    assert first is not None
    assert len(first) < 60_000  # asl logo.png ~278 KB edi
    assert pdf_report._logo_png_bytes() is first  # ikkinchi chaqiruv keshdan
    from PIL import Image
    import io

    with Image.open(io.BytesIO(first)) as im:
        assert max(im.size) <= pdf_report.LOGO_PX
        assert im.mode == "RGB"
