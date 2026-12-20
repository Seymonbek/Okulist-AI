"""Aniqlik foizlari: hisob to'g'riligi va /api/validation endpointlari."""

import os
from pathlib import Path
import tempfile

import httpx
import pytest
import pytest_asyncio

_tmp_db = Path(tempfile.gettempdir()) / "kozim_test_validation.db"
os.environ.setdefault("DATABASE_URL", f"sqlite+aiosqlite:///{_tmp_db.as_posix()}")
os.environ.setdefault("ALLOW_DEV_AUTH", "true")
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key-32bytes-minimum")

from app.db import init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.live_validation import build_stats, cover_stats, scan_stats, voice_stats  # noqa: E402


def test_voice_stats_counts_and_confusions():
    s = voice_stats(
        [
            {"shown": "Ш", "heard": "Ш"},
            {"shown": "Ш", "heard": "Ш"},
            {"shown": "Н", "heard": "М"},
            {"shown": "Б", "heard": None},
        ]
    )
    assert s["overall"]["correct"] == 2 and s["overall"]["n"] == 4 and s["overall"]["pct"] == 50.0
    lo, hi = s["overall"]["ci95"]
    assert lo < 50 < hi
    assert s["no_answer"] == 1
    assert s["per_letter"]["Ш"]["pct"] == 100.0
    assert {"pair": "Н→М", "count": 1} in s["top_confusions"]


def test_cover_stats_matrix_and_false_cover():
    rows = (
        [{"instructed": "left", "detected": "left"}] * 9
        + [{"instructed": "left", "detected": "right"}]
        + [{"instructed": "none", "detected": "none"}] * 4
        + [{"instructed": "none", "detected": "left"}]
    )
    s = cover_stats(rows)
    assert s["overall"]["correct"] == 13 and s["overall"]["n"] == 15
    assert s["per_state"]["left"]["pct"] == 90.0
    assert s["false_cover"]["correct"] == 1 and s["false_cover"]["n"] == 5
    assert s["wrong_side"]["correct"] == 1


def test_scan_stats_sensitivity_specificity():
    rows = [
        {"phone": {"ptosis": "attention"}, "ai": {"ptosis": "present"}, "truth": {"ptosis": True}},
        {"phone": {"ptosis": "ok"}, "ai": {"ptosis": "possible"}, "truth": {"ptosis": True}},
        {"phone": {"ptosis": "ok"}, "ai": {"ptosis": "absent"}, "truth": {"ptosis": False}},
        {"phone": {"ptosis": "borderline"}, "ai": None, "truth": {"ptosis": False}},
        {"phone": {"ptosis": "unknown"}, "truth": {"ptosis": True}},  # aniqlanmagan — hisobga kirmaydi
    ]
    s = scan_stats(rows)
    ph = s["signs"]["ptosis"]["phone"]
    assert (ph["tp"], ph["fn"], ph["tn"], ph["fp"]) == (1, 1, 1, 1)
    assert ph["sensitivity"]["pct"] == 50.0
    ai = s["signs"]["ptosis"]["ai"]
    assert (ai["tp"], ai["fn"], ai["tn"], ai["fp"]) == (2, 0, 1, 0)


def test_empty_stats_have_no_percent():
    s = build_stats([])
    assert s["voice_letter"]["overall"]["pct"] is None
    assert s["eye_cover"]["overall"]["ci95"] is None


@pytest_asyncio.fixture(scope="module", autouse=True)
async def _db():
    await init_db()
    yield


@pytest.mark.asyncio
async def test_endpoints_require_auth_and_filter_payload():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        body = {"participant": "P01", "items": [{"kind": "voice_letter", "payload": {"shown": "Ш", "heard": "Ш"}}]}
        assert (await c.post("/api/validation/records", json=body)).status_code == 401

        auth = await c.post("/api/auth/telegram", json={"init_data": "", "lang": "uz-latn", "dev_telegram_id": 770001})
        h = {"Authorization": f"Bearer {auth.json()['access_token']}"}
        bad = {**body, "participant": "Ali Valiyev"}
        assert (await c.post("/api/validation/records", json=bad, headers=h)).status_code == 422

        body["items"].append({"kind": "eye_cover", "payload": {"instructed": "left", "detected": "left", "photo": "x"}})
        r = await c.post("/api/validation/records", json=body, headers=h)
        assert r.status_code == 201 and r.json()["saved"] == 2

        st = (await c.get("/api/validation/stats")).json()
        assert st["voice_letter"]["participants"] >= 1
        assert st["eye_cover"]["overall"]["n"] >= 1

        d = await c.delete("/api/validation/participant/p01", headers=h)
        assert d.json()["deleted"] == 2
