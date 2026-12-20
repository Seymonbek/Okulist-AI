"""Tests for default 'Tekshiruvchi' reviewer seeding, staff login, and Super Admin overview."""

import os
from pathlib import Path
import secrets
import tempfile

import httpx
import pytest
import pytest_asyncio

_tmp_db = Path(tempfile.gettempdir()) / "kozim_staff_admin_test.db"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_tmp_db.as_posix()}"
os.environ["ALLOW_DEV_AUTH"] = "true"
os.environ["JWT_SECRET"] = "test-jwt-secret-key-32bytes-minimum"
os.environ["STAFF_LOGIN_PASSWORD"] = "test-staff-password-only"

from app.config import get_settings  # noqa: E402
from app.db import AsyncSessionLocal, init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.catalog import ensure_seed_default_reviewer, ensure_seed_locations  # noqa: E402


@pytest_asyncio.fixture(scope="module", autouse=True)
async def _setup_db():
    if _tmp_db.exists():
        _tmp_db.unlink()
    await init_db()
    async with AsyncSessionLocal() as db:
        await ensure_seed_locations(db)
        await ensure_seed_default_reviewer(db)
    yield
    if _tmp_db.exists():
        try:
            _tmp_db.unlink()
        except PermissionError:
            pass


@pytest.mark.asyncio
async def test_staff_login_tekshiruvchi_and_admin_overview(monkeypatch):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "staff_login_password", "test-staff-password-only")
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Default Tekshiruvchi appears in /api/doctors/available even with region_id filter
        avail = await client.get("/api/doctors/available", params={"region_id": "toshkent-city"})
        assert avail.status_code == 200
        docs = avail.json()
        assert any(d["full_name"] == "Tekshiruvchi" for d in docs)

        # 2. Invalid credentials rejected cleanly
        bad = await client.post(
            "/api/auth/staff-login",
            json={"username": cfg.staff_login_username, "password": "wrong-password-123"},
        )
        assert bad.status_code == 401

        # 3. Valid credentials return platform_admin JWT
        ok = await client.post(
            "/api/auth/staff-login",
            json={"username": cfg.staff_login_username, "password": cfg.staff_login_password},
        )
        assert ok.status_code == 200
        auth_data = ok.json()
        assert auth_data["user"]["role"] == "platform_admin"
        staff_headers = {"Authorization": f"Bearer {auth_data['access_token']}"}

        # 4. Super Admin overview & Tekshiruvchi doctor portal both accessible
        doc_me = await client.get("/api/doctor/me", headers=staff_headers)
        assert doc_me.status_code == 200
        assert doc_me.json()["full_name"] == "Tekshiruvchi"

        overview = await client.get("/api/admin/overview", headers=staff_headers)
        assert overview.status_code == 200
        ov_data = overview.json()
        baseline_users = ov_data["total_users"]
        baseline_gender = ov_data["gender"].copy()
        assert baseline_users >= 0
        assert "breakdown" in ov_data
        assert "kiosk_devices" in ov_data
        assert sum(ov_data["gender"].values()) == ov_data["total_profiles"]
        assert len(ov_data["daily"]) == 30
        assert ov_data["period_sessions"] == sum(item["screenings"] for item in ov_data["daily"])

        assistant = await client.post(
            "/api/admin/assistant", headers=staff_headers, json={"topic": "demographics", "days": 30}
        )
        assert assistant.status_code == 200
        assert assistant.json()["source"] == "local_aggregate"

        # 5. Normal patient cannot read /api/admin/overview
        patient_telegram_id = secrets.randbelow(1_000_000_000_000) + 1_000_000_000_000
        patient_auth = await client.post(
            "/api/auth/telegram",
            json={"init_data": "", "dev_telegram_id": patient_telegram_id, "client_key": f"patient-check-{patient_telegram_id}"},
        )
        assert patient_auth.status_code == 200
        p_data = patient_auth.json()
        p_headers = {"Authorization": f"Bearer {p_data['access_token']}"}
        denied = await client.get("/api/admin/overview", headers=p_headers)
        assert denied.status_code == 403
        denied_ai = await client.post("/api/admin/assistant", headers=p_headers, json={"topic": "overview", "days": 30})
        assert denied_ai.status_code == 403

        updated = await client.patch(
            f"/api/profiles/{p_data['default_profile_id']}", headers=p_headers, json={"gender": "female"}
        )
        assert updated.status_code == 200
        updated_overview = await client.get("/api/admin/overview", headers=staff_headers)
        assert updated_overview.status_code == 200
        assert updated_overview.json()["gender"]["female"] == baseline_gender["female"] + 1
        assert updated_overview.json()["total_users"] == baseline_users + 1

        # 6. Patient connects to Tekshiruvchi -> Tekshiruvchi sees patient in doctor portal
        tek_id = next(d["id"] for d in docs if d["full_name"] == "Tekshiruvchi")
        req = await client.post(
            "/api/care/request",
            headers=p_headers,
            json={"profile_id": p_data["default_profile_id"], "doctor_id": tek_id, "source": "patient_request"},
        )
        assert req.status_code == 201
        patients = await client.get("/api/doctor/patients", headers=staff_headers)
        assert patients.status_code == 200
        assert any(pt["profile_id"] == p_data["default_profile_id"] for pt in patients.json())
