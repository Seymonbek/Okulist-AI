"""Offline integration tests for provider routing. Never read production credentials."""
import logging
import time
from types import SimpleNamespace

import httpx
import numpy as np
import pytest

from app.config import Settings
from app.services import ai_advisor, ai_providers, eye_vision, stt


@pytest.fixture
def cfg(monkeypatch):
    settings = Settings(
        environment="development", ai_provider="gemini", ai_api_key="fake-gemini",
        eye_vision_api_key="test-photo", groq_stt_api_key="fake-audio", groq_api_key="fake-help",
        ai_api_url="",
    )
    monkeypatch.setattr(stt, "get_settings", lambda: settings)
    monkeypatch.setattr(ai_advisor, "get_settings", lambda: settings)
    monkeypatch.setattr(stt, "_get_whisper_model", lambda: object())
    monkeypatch.setattr(stt, "_run_whisper_pass", lambda *a, **k: "")
    monkeypatch.setattr(stt, "_gemini_state", {"skip_until": 0.0, "fails": 0})
    for target in ("groq_help", "gemini_help", "groq_audio"):
        monkeypatch.setattr(ai_providers, target, ai_providers.Cooldown())
    eye_vision.reset_breaker()
    yield settings
    eye_vision.reset_breaker()


def tone():
    return stt._pcm_to_wav_bytes(np.sin(np.arange(8000) * 0.1) * 0.3)


def test_secret_settings_do_not_appear_in_dump(cfg):
    assert cfg.groq_stt_api_key == "fake-audio"
    for secret in ("fake-gemini", "test-photo", "fake-audio", "fake-help"):
        assert secret not in repr(cfg)
        assert secret not in cfg.model_dump_json()


def test_fast_voice_request_supports_current_flash_config(cfg, monkeypatch):
    payloads = []

    def post(url, **kw):
        payloads.append(kw["json"])
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [
            {"thought": True, "text": "T"}, {"text": "R"}
        ]}}]})

    cfg.stt_gemini_model = "gemini-3.6-flash"
    monkeypatch.setattr(httpx, "post", post)
    assert stt._gemini_classify_letter(b"wav", "letters", cfg)[0] == "R"
    assert payloads[0]["generationConfig"]["thinkingConfig"] == {"thinkingLevel": "MINIMAL"}


def test_audio_fallback_after_quota_has_separate_key(cfg, monkeypatch, caplog):
    calls = []

    def post(url, **kw):
        calls.append((url, kw))
        if "googleapis.com" in url:
            return httpx.Response(429, headers={"Retry-After": "42"}, text="fake-gemini user data")
        return httpx.Response(200, json={"text": "ка"})

    monkeypatch.setattr(httpx, "post", post)
    with caplog.at_level(logging.INFO):
        result = stt.transcribe_command(tone(), "sivtsev", allow_cloud_voice=True)
    assert result.engine == "groq-whisper" and result.label == "К"
    assert len(calls) == 2
    assert calls[0][1]["headers"]["x-goog-api-key"] == "fake-gemini"
    assert calls[1][0] == "https://api.groq.com/openai/v1/audio/transcriptions"
    assert calls[1][1]["headers"] == {"Authorization": "Bearer fake-audio"}
    assert calls[1][1]["files"]["file"][1].startswith(b"RIFF")
    now = time.monotonic()
    assert now + 35 < stt._gemini_state["skip_until"] <= now + 42
    assert all("fake-" not in url for url, _ in calls)
    assert "fake-" not in caplog.text and "user data" not in caplog.text


def test_voice_without_permission_stays_local(cfg, monkeypatch):
    monkeypatch.setattr(httpx, "post", lambda *a, **k: pytest.fail("external request"))
    result = stt.transcribe_command(tone(), "sivtsev", allow_cloud_voice=False)
    assert result.engine == "whisper-base"


def test_local_hit_avoids_extra_provider(cfg, monkeypatch):
    cfg.ai_api_key = ""
    monkeypatch.setattr(stt, "_run_whisper_pass", lambda *a, **k: "ка")
    monkeypatch.setattr(httpx, "post", lambda *a, **k: pytest.fail("extra request"))
    assert stt.transcribe_command(tone(), "sivtsev", allow_cloud_voice=True).label == "К"


def test_no_unapproved_audio_provider_for_legacy_clients(cfg, monkeypatch):
    cfg.ai_api_key = ""
    monkeypatch.setattr(httpx, "post", lambda *a, **k: pytest.fail("extra request"))
    assert stt.transcribe_command(tone(), "letters").engine == "whisper-base"


def test_scan_retry_after_and_no_cross_provider_upload(cfg, monkeypatch):
    urls = []

    def post(url, **kw):
        urls.append(url)
        return httpx.Response(429, headers={"Retry-After": "60"})

    monkeypatch.setattr(httpx, "post", post)
    assert eye_vision.analyze_eyes(b"right", b"left", {}, cfg) is None
    assert eye_vision.analyze_eyes(b"right", b"left", {}, cfg) is None
    assert len(urls) == 1 and urls[0].startswith("https://generativelanguage.googleapis.com/")
    now = time.monotonic()
    assert now + 55 < eye_vision._open_until <= now + 60


@pytest.mark.parametrize("status", [401, 403])
def test_scan_bad_key_stops_retry(cfg, monkeypatch, status):
    calls = []

    def post(url, **kw):
        calls.append(url)
        return httpx.Response(status)

    monkeypatch.setattr(httpx, "post", post)
    assert eye_vision.analyze_eyes(b"right", b"left", {}, cfg) is None
    assert not eye_vision.vision_available(cfg)
    assert len(calls) == 1


def test_incomplete_scan_never_fabricates_findings(cfg, monkeypatch):
    monkeypatch.setattr(eye_vision, "_call_gemini", lambda *args: {})
    assert eye_vision.analyze_eyes(b"right", b"left", {}, cfg) is None


@pytest.mark.asyncio
async def test_support_fallback_sends_only_generic_instructions(cfg, monkeypatch):
    calls = []

    async def post(self, url, **kw):
        calls.append((url, kw))
        if "googleapis.com" in url:
            return httpx.Response(429)
        return httpx.Response(200, json={"choices": [{"message": {"content": "Yordam beraman."}}]})

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    response = await ai_advisor.reply_patient_ai_chat(
        "Yordam", [{"session_id": "private_id", "date": "2026-01-01", "overall": "green"}],
        allow_external_ai=True, history=[{"role": "user", "body": "private_message"}],
    )
    assert response[2].startswith("external_groq:")
    assert len(calls) == 2 and "private_" not in str(calls)
    assert "?" not in calls[0][0] and calls[0][1]["headers"]["x-goog-api-key"] == "fake-gemini"
    assert calls[1][1]["headers"] == {"Authorization": "Bearer fake-help"}


@pytest.mark.asyncio
async def test_groq_never_receives_patient_history_or_unconsented_chat(cfg, monkeypatch):
    cfg.ai_api_key = ""

    async def reject(*args, **kwargs):
        pytest.fail("unapproved request")

    monkeypatch.setattr(httpx.AsyncClient, "post", reject)
    await ai_advisor.reply_patient_ai_chat("salom", [], allow_external_ai=False)
    await ai_advisor.reply_patient_ai_chat("Mening natijam qanday?", [], allow_external_ai=True)
    _, source = await ai_advisor.generate_ai_screening_summary("Private", 40, "green", {}, [], {}, allow_external_ai=True)
    assert source == "rule_interpreter"


def test_groq_quota_does_not_repeat_or_affect_gemini(cfg, monkeypatch):
    calls = []
    cfg.ai_api_key = ""

    def post(url, **kw):
        calls.append(url)
        return httpx.Response(429, headers={"retry-after": "10"})

    monkeypatch.setattr(httpx, "post", post)
    for _ in range(2):
        assert stt.transcribe_command(tone(), "letters", allow_cloud_voice=True).label is None
    assert len(calls) == 1 and stt.gemini_available() and ai_providers.groq_help.ready()


@pytest.mark.parametrize("value", ["NaN", "yesterday", "-98", "", "inf"])
def test_invalid_wait_uses_default(value):
    assert ai_providers.retry_after(httpx.Response(429, headers={"Retry-After": value}), 42) == 42


@pytest.mark.asyncio
@pytest.mark.parametrize("state,consent,cloud", [
    ("in_progress", True, True), ("in_progress", False, False), ("completed", True, False),
])
async def test_stt_route_only_allows_active_session_with_opt_in(monkeypatch, state, consent, cloud):
    from app import main
    from unittest.mock import AsyncMock, Mock

    async def owned(*args):
        return SimpleNamespace(id="demo-session", status=state), None

    seen = []

    def transcribe(audio, vocab, *, allow_cloud_voice):
        seen.append(allow_cloud_voice)
        return stt.SttResult(None, 0, "", "whisper-base", 5)

    monkeypatch.setattr(main, "_get_owned_session", owned)
    monkeypatch.setattr(main, "transcribe_command", transcribe)
    db = SimpleNamespace(add=Mock(), commit=AsyncMock(), rollback=AsyncMock())
    await main.stt_command(
        audio=SimpleNamespace(read=AsyncMock(return_value=tone())), vocab="letters",
        session_id="demo-session", expected="K", allow_cloud_voice=consent,
        user=SimpleNamespace(id="test-cloud-user"), db=db,
    )
    assert seen == [cloud]


@pytest.mark.asyncio
async def test_gemini_no_query_string_or_second_provider_on_private_result(cfg, monkeypatch):
    calls = []

    async def post(self, url, **kw):
        calls.append((url, kw))
        return httpx.Response(503, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    _, source = await ai_advisor.generate_ai_screening_summary("NotShared", 40, "green", {}, [], {}, allow_external_ai=True)
    assert source == "rule_interpreter"
    assert len(calls) == 1 and "?" not in calls[0][0]
    assert "NotShared" not in str(calls)
    assert calls[0][1]["headers"]["x-goog-api-key"] == "fake-gemini"
