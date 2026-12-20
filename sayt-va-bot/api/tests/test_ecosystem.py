import os
from pathlib import Path
import tempfile

import httpx
import pytest
import pytest_asyncio

_tmp_db = Path(tempfile.gettempdir()) / "kozim_eco_test.db"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_tmp_db.as_posix()}"
os.environ["ALLOW_DEV_AUTH"] = "true"
os.environ["JWT_SECRET"] = "test-jwt-secret-key-32bytes-minimum"

from app.db import init_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest_asyncio.fixture(scope="module", autouse=True)
async def _setup_eco_db():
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
async def test_referral_loop_org_privacy_and_judge_demo():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        auth = await client.post(
            "/api/auth/telegram",
            json={"init_data": "", "lang": "uz-latn", "dev_telegram_id": 777001},
        )
        assert auth.status_code == 200
        headers = {"Authorization": f"Bearer {auth.json()['access_token']}"}
        profile_id = auth.json()["default_profile_id"]

        # 1. Partners list has both public and paid partner clinics
        partners_res = await client.get("/api/partners")
        assert partners_res.status_code == 200
        partners = partners_res.json()
        assert len(partners) >= 3
        assert any(not p["is_paid_partner"] for p in partners)
        assert any(p["is_paid_partner"] for p in partners)

        # 2. Create organization -> privacy lock active (< 10 tests)
        org_res = await client.post(
            "/api/orgs",
            headers=headers,
            json={"name": "5-maktab", "type": "school", "region": "Toshkent"},
        )
        assert org_res.status_code == 201
        org_id = org_res.json()["id"]

        org_stats = await client.get(f"/api/orgs/{org_id}/analytics", headers=headers)
        assert org_stats.status_code == 200
        assert org_stats.json()["privacy_locked"] is True

        # 3. Create session -> save VA -> finish -> referral requires consent_share=True
        sess = (
            await client.post(
                "/api/sessions",
                headers=headers,
                json={"profile_id": profile_id, "distance_mm": 1000, "px_per_mm": 3.8},
            )
        ).json()

        await client.post(
            f"/api/sessions/{sess['id']}/results",
            headers=headers,
            json={"test_code": "va_letters", "eye": "OD", "payload": {}, "score": {"logmar": 0.4}},
        )
        fin = await client.post(
            f"/api/sessions/{sess['id']}/finish",
            headers=headers,
            json={"emergency_flags": []},
        )
        assert fin.status_code == 200

        bad_ref = await client.post(
            "/api/referrals",
            headers=headers,
            json={
                "session_id": sess["id"],
                "partner_id": partners[0]["id"],
                "consent_share": False,
            },
        )
        assert bad_ref.status_code == 400

        good_ref = await client.post(
            "/api/referrals",
            headers=headers,
            json={
                "session_id": sess["id"],
                "partner_id": partners[0]["id"],
                "consent_share": True,
                "patient_name": "Dilshod",
                "contact_phone": "+998901112233",
            },
        )
        assert good_ref.status_code == 201
        code = good_ref.json()["confirm_code"]
        assert code.startswith("KZM-")

        # 4. Negative authorization: patient CANNOT access partner referrals or confirm codes (Faza 0)
        leak_partner = await client.get("/api/partner/referrals", headers=headers)
        assert leak_partner.status_code == 403
        bad_conf = await client.post(
            "/api/referrals/confirm",
            headers=headers,
            json={"confirm_code": code, "status": "attended"},
        )
        assert bad_conf.status_code == 403

        # 4b. Promote a partner_operator scoped strictly to partners[0]
        from sqlalchemy import select
        from app.db import AsyncSessionLocal
        from app.models import User

        op_auth = await client.post(
            "/api/auth/telegram",
            json={"init_data": "", "lang": "uz-latn", "dev_telegram_id": 777002},
        )
        op_uid = op_auth.json()["user"]["id"]
        op_headers = {"Authorization": f"Bearer {op_auth.json()['access_token']}"}
        async with AsyncSessionLocal() as db:
            u = (await db.execute(select(User).where(User.id == op_uid))).scalar_one()
            u.role = "partner_operator"
            u.partner_id = partners[0]["id"]
            await db.commit()

        conf = await client.post(
            "/api/referrals/confirm",
            headers=op_headers,
            json={"confirm_code": code, "status": "attended"},
        )
        assert conf.status_code == 200
        assert conf.json()["status"] == "attended"
        assert conf.json()["attended_at"] is not None

        # 5. Judge demo seed creates >= 10 org screenings (unlocked) + referral
        demo = await client.post("/api/demo/seed", headers=headers)
        assert demo.status_code == 200
        demo_org_id = demo.json()["org_id"]

        demo_stats = await client.get(f"/api/orgs/{demo_org_id}/analytics", headers=headers)
        assert demo_stats.status_code == 200
        assert demo_stats.json()["privacy_locked"] is False
        assert demo_stats.json()["total_tests"] >= 10

        csv_res = await client.get(f"/api/orgs/{demo_org_id}/export.csv", headers=headers)
        assert csv_res.status_code == 200
        assert "attendance_rate_pct" in csv_res.text

        # 6. Patient cannot read global funnel; clinic_admin can
        assert (await client.get("/api/analytics/funnel", headers=headers)).status_code == 403
        async with AsyncSessionLocal() as db:
            u = (await db.execute(select(User).where(User.id == op_uid))).scalar_one()
            u.role = "clinic_admin"
            await db.commit()
        funnel = await client.get("/api/analytics/funnel", headers=op_headers)
        assert funnel.status_code == 200
        assert funnel.json()["referrals_attended"] >= 1

