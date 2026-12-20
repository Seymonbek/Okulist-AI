"""Ko'z rasmi AI ikkinchi fikri: shakl, rozilik, limitlar, zaxira model va kalit maxfiyligi."""

import base64
import json
import logging
from types import SimpleNamespace

import httpx
import pytest

from app.config import Settings, get_settings
from app.main import app
from app.security import _RATE_BUCKETS
from app.services import eye_vision

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 200
B64 = base64.b64encode(JPEG).decode()


def _settings(**kw) -> Settings:
    base = dict(
        eye_vision_provider="gemini",
        eye_vision_api_key="EYE-SECRET-KEY",
        eye_vision_model="m-primary",
        eye_vision_fallback_model="m-fallback",
        eye_vision_daily_limit=500,
    )
    base.update(kw)
    return Settings(**base)


def _gemini_ok(payload: dict):
    body = {"candidates": [{"content": {"parts": [{"text": json.dumps(payload)}]}}]}
    return SimpleNamespace(status_code=200, json=lambda: body)


GOOD = {
    "image_usable": True,
    "quality_issues": [],
    "OD": {c: "absent" for c in eye_vision.SIGN_CODES} | {"redness": "present"},
    "OS": {c: "absent" for c in eye_vision.SIGN_CODES},
    "misalignment": "absent",
    "urgency": "soon",
    "summary_uz": "O'ng ko'z oqi qizargan.",
    "summary_ru": "Правый глаз покраснел.",
}


@pytest.fixture(autouse=True)
def _clean():
    eye_vision.reset_breaker()
    _RATE_BUCKETS.clear()
    from app import routers_eye

    routers_eye._daily.update({"day": "", "count": 0})
    yield
    app.dependency_overrides.clear()
    eye_vision.reset_breaker()


def test_normalize_clamps_unknown_values():
    out = eye_vision.normalize(
        {"OD": {"redness": "very red"}, "urgency": "panic", "quality_issues": ["blurry", "x"], "misalignment": None}
    )
    assert out["OD"]["redness"] == "unclear"
    assert out["OS"]["pterygium"] == "unclear"
    assert out["urgency"] == "routine"
    assert out["quality_issues"] == ["blurry"]
    assert out["misalignment"] == "unclear"


def test_not_an_eye_is_unusable_and_not_urgent():
    out = eye_vision.normalize({**GOOD, "quality_issues": ["not_an_eye"], "urgency": "urgent"})
    assert out["image_usable"] is False
    assert out["urgency"] == "none"


def test_fallback_model_used_and_key_not_logged(monkeypatch, caplog):
    calls = []

    def fake_post(url, json=None, headers=None, timeout=None):
        calls.append(url)
        assert headers["x-goog-api-key"] == "EYE-SECRET-KEY"
        assert "EYE-SECRET-KEY" not in url
        if "m-primary" in url:
            raise httpx.ReadTimeout("timed out")
        return _gemini_ok(GOOD)

    monkeypatch.setattr(eye_vision.httpx, "post", fake_post)
    with caplog.at_level(logging.INFO, logger="okulist.eye_vision"):
        out = eye_vision.analyze_eyes(JPEG, JPEG, {}, _settings())
    assert out["model"] == "m-fallback"
    assert out["OD"]["redness"] == "present"
    assert len(calls) == 2
    assert "EYE-SECRET-KEY" not in caplog.text


def test_breaker_opens_after_repeated_failures(monkeypatch):
    monkeypatch.setattr(eye_vision.httpx, "post", lambda *a, **k: SimpleNamespace(status_code=429, json=lambda: {}))
    s = _settings()
    for _ in range(eye_vision._BREAK_AFTER):
        assert eye_vision.analyze_eyes(JPEG, JPEG, {}, s) is None
    assert not eye_vision.vision_available(s)


def test_unavailable_without_key():
    assert not eye_vision.vision_available(_settings(eye_vision_api_key=""))
    assert not eye_vision.vision_available(_settings(eye_vision_provider="openai"))


async def _post(body, settings):
    app.dependency_overrides[get_settings] = lambda: settings
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        return await c.post("/api/eye-scan/ai", json=body)


@pytest.mark.asyncio
async def test_endpoint_requires_consent_and_jpeg(monkeypatch):
    monkeypatch.setattr(eye_vision.httpx, "post", lambda *a, **k: _gemini_ok(GOOD))
    s = _settings()
    r = await _post({"od_image": B64, "os_image": B64}, s)
    assert r.status_code == 400
    png = base64.b64encode(b"\x89PNG" + b"0" * 50).decode()
    r = await _post({"od_image": png, "os_image": B64, "consent": True}, s)
    assert r.status_code == 422
    r = await _post({"od_image": B64, "os_image": B64, "consent": True, "metrics": {"mrd1_od": 4.1, "evil": "x"}}, s)
    assert r.status_code == 200
    data = r.json()
    assert data["urgency"] == "soon"
    assert "EYE-SECRET-KEY" not in r.text


@pytest.mark.asyncio
async def test_endpoint_rate_limit_and_status(monkeypatch):
    monkeypatch.setattr(eye_vision.httpx, "post", lambda *a, **k: _gemini_ok(GOOD))
    s = _settings()
    body = {"od_image": B64, "os_image": B64, "consent": True}
    codes = [(await _post(body, s)).status_code for _ in range(7)]
    assert codes[:6] == [200] * 6 and codes[6] == 429

    app.dependency_overrides[get_settings] = lambda: _settings(eye_vision_api_key="")
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        st = await c.get("/api/eye-scan/status")
    assert st.json() == {"ai_available": False}


@pytest.mark.asyncio
async def test_daily_limit(monkeypatch):
    monkeypatch.setattr(eye_vision.httpx, "post", lambda *a, **k: _gemini_ok(GOOD))
    s = _settings(eye_vision_daily_limit=1)
    body = {"od_image": B64, "os_image": B64, "consent": True}
    assert (await _post(body, s)).status_code == 200
    assert (await _post(body, s)).status_code == 429


@pytest.mark.asyncio
async def test_kiosk_endpoint_requires_device_key(monkeypatch):
    monkeypatch.setattr(eye_vision.httpx, "post", lambda *a, **k: _gemini_ok(GOOD))
    app.dependency_overrides[get_settings] = lambda: _settings()
    body = {"od_image": B64, "os_image": B64, "consent": True}
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        r = await c.post("/api/eye-scan/kiosk-ai", json=body)
    assert r.status_code == 401

    from app.services.kiosk import get_current_kiosk

    app.dependency_overrides[get_current_kiosk] = lambda: SimpleNamespace(id="dev-1")
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        codes = [(await c.post("/api/eye-scan/kiosk-ai", json=body)).status_code for _ in range(8)]
    # Qurilma limiti saytnikidan katta: 8 ta ketma-ket so'rov o'tadi
    assert codes == [200] * 8
