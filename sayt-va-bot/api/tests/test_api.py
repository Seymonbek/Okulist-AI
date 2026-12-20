import os
from pathlib import Path
import tempfile

import httpx
import pytest
import pytest_asyncio

# Configure isolated SQLite DB before importing app modules
_tmp_db = Path(tempfile.gettempdir()) / "kozim_test_suite.db"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_tmp_db.as_posix()}"
os.environ["ALLOW_DEV_AUTH"] = "true"
os.environ["JWT_SECRET"] = "test-jwt-secret-key-32bytes-minimum"

from app.db import init_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest_asyncio.fixture(scope="module", autouse=True)
async def _setup_db():
    if _tmp_db.exists():
        _tmp_db.unlink()
    await init_db()
    yield
    if _tmp_db.exists():
        try:
            _tmp_db.unlink()
        except PermissionError:
            pass


@pytest.mark.asyncio
async def test_full_mvp_flow_and_isolation():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Health & Integrations status
        r = await client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

        ist = await client.get("/api/integrations/status")
        assert ist.status_code == 200
        assert "ai_api" in ist.json()

        # 2. Auth User A
        auth_a = await client.post(
            "/api/auth/telegram",
            json={"init_data": "", "lang": "uz-latn", "dev_telegram_id": 111001},
        )
        assert auth_a.status_code == 200
        data_a = auth_a.json()
        headers_a = {"Authorization": f"Bearer {data_a['access_token']}"}
        profile_a = data_a["default_profile_id"]

        # 3. Accept consent + update font + update profile name
        me_res = await client.patch(
            "/api/me",
            headers=headers_a,
            json={"consent_accepted": True, "large_font": True},
        )
        assert me_res.status_code == 200
        assert me_res.json()["consent_at"] is not None
        assert me_res.json()["large_font"] is True

        prof_res = await client.patch(
            f"/api/profiles/{profile_a}",
            headers=headers_a,
            json={"display_name": "Ali Valiyev", "birth_year": 1998, "uses_glasses": True},
        )
        assert prof_res.status_code == 200
        assert prof_res.json()["display_name"] == "Ali Valiyev"

        # 4. Create session
        sess_res = await client.post(
            "/api/sessions",
            headers=headers_a,
            json={"profile_id": profile_a, "distance_mm": 1000, "px_per_mm": 4.2},
        )
        assert sess_res.status_code == 201
        session_id = sess_res.json()["id"]

        # 5. Save OD and OS results
        od_res = await client.post(
            f"/api/sessions/{session_id}/results",
            headers=headers_a,
            json={"test_code": "va", "eye": "OD", "payload": {"rows": []}, "score": {"logmar": 0.1}},
        )
        assert od_res.status_code == 200
        assert od_res.json()["score"]["decimal"] == 0.79
        assert od_res.json()["severity"] == "green"

        os_res = await client.post(
            f"/api/sessions/{session_id}/results",
            headers=headers_a,
            json={"test_code": "va", "eye": "OS", "payload": {"rows": []}, "score": {"logmar": 0.4}},
        )
        assert os_res.status_code == 200
        assert os_res.json()["severity"] == "red"

        # 6. Finish session -> evaluates to red + asymmetry
        fin_res = await client.post(
            f"/api/sessions/{session_id}/finish",
            headers=headers_a,
            json={"emergency_flags": []},
        )
        assert fin_res.status_code == 200
        eval_body = fin_res.json()
        assert eval_body["overall"] == "red"
        assert "tashxis emas" in eval_body["disclaimer"].lower()
        assert any(c["id"] == "va_asymmetry" for c in eval_body["cards"])

        # 7. History contains finished session
        hist_res = await client.get(f"/api/history/{profile_a}", headers=headers_a)
        assert hist_res.status_code == 200
        assert len(hist_res.json()) == 1

        # 7b. PDF report endpoint returns valid PDF bytes
        pdf_res = await client.get(f"/api/report/{session_id}", headers=headers_a)
        assert pdf_res.status_code == 200
        assert pdf_res.headers["content-type"] == "application/pdf"
        assert pdf_res.content.startswith(b"%PDF")

        # 8. User B cannot access User A's session or profile
        auth_b = await client.post(
            "/api/auth/telegram",
            json={"init_data": "", "lang": "ru", "dev_telegram_id": 222002},
        )
        headers_b = {"Authorization": f"Bearer {auth_b.json()['access_token']}"}
        leak_res = await client.get(f"/api/history/{profile_a}", headers=headers_b)
        assert leak_res.status_code == 404

        # 9. Delete User A
        del_res = await client.delete("/api/me", headers=headers_a)
        assert del_res.status_code == 204


@pytest.mark.asyncio
async def test_personal_web_login_link_code_and_exercises():
    from datetime import datetime, timedelta, timezone
    from sqlalchemy import select
    from app.db import AsyncSessionLocal
    from app.models import User

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Per-browser isolated accounts do not collide
        b1 = await client.post("/api/auth/telegram", json={"init_data": "", "client_key": "browser-user-1"})
        b2 = await client.post("/api/auth/telegram", json={"init_data": "", "client_key": "browser-user-2"})
        assert b1.status_code == 200 and b2.status_code == 200
        assert b1.json()["user"]["id"] != b2.json()["user"]["id"]
        assert b1.json()["user"]["telegram_id"] is None

        # 2. Passwordless unverified web-login MUST be rejected (Faza 0)
        wl_blocked = await client.post(
            "/api/auth/web-login",
            json={"full_name": "Dilnoza Karimova", "phone": "+998 90 555 44 33", "lang": "uz-latn"},
        )
        assert wl_blocked.status_code == 403

        # 2b. Verified Phone OTP login succeeds and verifies phone
        otp_req = await client.post("/api/auth/otp/request", json={"phone": "+998 90 555 44 33"})
        assert otp_req.status_code == 200
        preview_code = otp_req.json()["dev_preview_code"]
        assert preview_code and len(preview_code) == 6

        # Wrong OTP fails
        bad_otp = await client.post(
            "/api/auth/otp/verify",
            json={"phone": "+998 90 555 44 33", "code": "000000", "full_name": "Dilnoza Karimova"},
        )
        assert bad_otp.status_code == 401

        wl = await client.post(
            "/api/auth/otp/verify",
            json={
                "phone": "+998 90 555 44 33",
                "code": preview_code,
                "full_name": "Dilnoza Karimova",
                "lang": "uz-latn",
            },
        )
        assert wl.status_code == 200
        w_data = wl.json()
        assert w_data["user"]["phone_verified"] is True
        w_headers = {"Authorization": f"Bearer {w_data['access_token']}"}
        w_prof = w_data["default_profile_id"]

        ex_res = await client.post(
            "/api/exercises/complete",
            headers=w_headers,
            json={"profile_id": w_prof, "exercise_code": "palming", "duration_seconds": 30, "cycles_completed": 3},
        )
        assert ex_res.status_code == 201
        assert ex_res.json()["today_count"] == 1
        assert ex_res.json()["streak_days"] >= 1

        # Klaviatura mashqi ham yangi mashq turi sifatida qabul qilinadi
        typing_res = await client.post(
            "/api/exercises/complete",
            headers=w_headers,
            json={"profile_id": w_prof, "exercise_code": "typing", "duration_seconds": 60, "cycles_completed": 14},
        )
        assert typing_res.status_code == 201
        assert typing_res.json()["today_count"] == 2
        bad = await client.post(
            "/api/exercises/complete",
            headers=w_headers,
            json={"profile_id": w_prof, "exercise_code": "unknown_game", "duration_seconds": 60},
        )
        assert bad.status_code == 422

        # 3. Create real Telegram user with /code and merge web account via /api/auth/link-code
        tg = await client.post(
            "/api/auth/telegram",
            json={"init_data": "", "lang": "uz-latn", "dev_telegram_id": 777888999},
        )
        assert tg.status_code == 200
        tg_uid = tg.json()["user"]["id"]

        async with AsyncSessionLocal() as db:
            u = (await db.execute(select(User).where(User.id == tg_uid))).scalar_one()
            u.link_code = "654321"
            u.link_code_expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
            await db.commit()

        link_res = await client.post(
            "/api/auth/link-code",
            headers=w_headers,
            json={"code": "654321", "lang": "uz-latn", "merge_current": True},
        )
        assert link_res.status_code == 200
        linked = link_res.json()
        assert linked["user"]["id"] == tg_uid
        assert linked["user"]["telegram_linked"] is True

        # Merged exercise history should now appear under Telegram user's overview
        ov = await client.get(
            "/api/me/overview",
            headers={"Authorization": f"Bearer {linked['access_token']}"},
        )
        assert ov.status_code == 200
        assert ov.json()["exercises_total"] >= 1

