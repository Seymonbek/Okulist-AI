"""Gemini ishlamasa, harf tanish har safar 2,6 s kutmasligi: ketma-ket xatolardan keyin vaqtincha o'chadi."""

import logging
from types import SimpleNamespace

import httpx

from app.services import stt

SETTINGS = SimpleNamespace(ai_api_key="SECRET-KEY-123", environment="production", ai_model="gemini-2.5-flash")


def _reset():
    stt._gemini_state.update({"fails": 0, "skip_until": 0.0})


def test_repeated_failures_disable_gemini_temporarily(monkeypatch, caplog):
    _reset()
    calls = {"n": 0}

    def fake_post(*args, **kwargs):
        calls["n"] += 1
        raise httpx.ReadTimeout("timed out")

    monkeypatch.setattr(stt.httpx, "post", fake_post)
    with caplog.at_level(logging.WARNING, logger="okulist.stt"):
        for _ in range(stt.GEMINI_MAX_FAILS):
            assert stt._gemini_classify_letter(b"wav", "letters", SETTINGS) == (None, "")
    assert calls["n"] == stt.GEMINI_MAX_FAILS
    assert not stt.gemini_available()
    assert "ReadTimeout" in caplog.text
    assert "SECRET-KEY-123" not in caplog.text  # kalit logga tushmaydi
    _reset()


def test_http_error_is_logged_without_key(monkeypatch, caplog):
    _reset()
    monkeypatch.setattr(
        stt.httpx, "post",
        lambda *a, **k: SimpleNamespace(status_code=400, text='{"error": "API key not valid"}'),
    )
    with caplog.at_level(logging.WARNING, logger="okulist.stt"):
        assert stt._gemini_classify_letter(b"wav", "sivtsev", SETTINGS) == (None, "")
    assert "HTTP 400" in caplog.text and "SECRET-KEY-123" not in caplog.text
    assert stt.gemini_available()  # bitta xato hali o'chirmaydi
    _reset()


def test_success_resets_failure_counter(monkeypatch):
    _reset()
    stt._gemini_state["fails"] = stt.GEMINI_MAX_FAILS - 1
    ok = SimpleNamespace(
        status_code=200,
        text="",
        json=lambda: {"candidates": [{"content": {"parts": [{"text": "К"}]}}]},
    )
    monkeypatch.setattr(stt.httpx, "post", lambda *a, **k: ok)
    assert stt._gemini_classify_letter(b"wav", "sivtsev", SETTINGS)[0] == "К"
    assert stt._gemini_state["fails"] == 0
    _reset()


# --- Gemini va Whisper parallel ishlashi -------------------------------------------------
import time as _time

import numpy as _np


def _tone_wav() -> bytes:
    pcm = (_np.sin(_np.arange(16000 * 0.5) * 2 * _np.pi * 220 / 16000) * 0.4).astype(_np.float32)
    return stt._pcm_to_wav_bytes(pcm)


def _setup(monkeypatch, gemini_delay: float, gemini_label, whisper_text: str):
    _reset()
    cfg = SimpleNamespace(ai_api_key="k", environment="production", stt_gemini_model="m", stt_gemini_timeout_s=2.0)
    monkeypatch.setattr(stt, "get_settings", lambda: cfg)
    monkeypatch.setattr(stt, "_get_whisper_model", lambda: object())
    monkeypatch.setattr(stt, "_run_whisper_pass", lambda *a, **k: whisper_text)

    def fake_gemini(*a, **k):
        _time.sleep(gemini_delay)
        return gemini_label, str(gemini_label)

    monkeypatch.setattr(stt, "_gemini_classify_letter", fake_gemini)


def test_whisper_hit_returns_immediately_without_waiting_for_gemini(monkeypatch):
    _setup(monkeypatch, gemini_delay=1.5, gemini_label="К", whisper_text="ка")
    t = _time.perf_counter()
    res = stt.transcribe_command(_tone_wav(), "sivtsev")
    assert res.engine == "whisper-base" and res.label == "К"
    assert _time.perf_counter() - t < 1.0  # Gemini 1,5 s ni kutmadi


def test_gemini_rescues_when_whisper_misses(monkeypatch):
    _setup(monkeypatch, gemini_delay=0.3, gemini_label="Ы", whisper_text="")
    res = stt.transcribe_command(_tone_wav(), "sivtsev")
    assert res.engine == "gemini-audio" and res.label == "Ы"


def test_gemini_already_done_is_preferred(monkeypatch):
    _setup(monkeypatch, gemini_delay=0.0, gemini_label="Ш", whisper_text="ка")
    monkeypatch.setattr(stt, "_run_whisper_pass", lambda *a, **k: (_time.sleep(0.2), "ка")[1])
    res = stt.transcribe_command(_tone_wav(), "sivtsev")
    assert res.engine == "gemini-audio" and res.label == "Ш"


def test_slow_gemini_does_not_exceed_budget(monkeypatch):
    _setup(monkeypatch, gemini_delay=5.0, gemini_label="Ш", whisper_text="")
    t = _time.perf_counter()
    res = stt.transcribe_command(_tone_wav(), "sivtsev")
    assert res.engine == "whisper-base" and res.label is None
    assert _time.perf_counter() - t < 2.8  # 2,0 s muddat + 0,3 s
