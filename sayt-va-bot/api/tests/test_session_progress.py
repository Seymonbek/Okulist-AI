"""Bosqichlarni o'lchash (chiqib ketish nuqtasi) va yarim qolgan sessiyalarni avtomatik yopish."""

import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
import tempfile

import httpx
import pytest
import pytest_asyncio

_tmp_db = Path(tempfile.gettempdir()) / "kozim_test_progress.db"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_tmp_db.as_posix()}"
os.environ["ALLOW_DEV_AUTH"] = "true"
os.environ["JWT_SECRET"] = "test-jwt-secret-key-32bytes-minimum"

from sqlalchemy import select  # noqa: E402

from app.db import AsyncSessionLocal, init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Session, User  # noqa: E402
from app.services.session_cleanup import expire_stale_sessions  # noqa: E402


@pytest_asyncio.fixture(scope="module", autouse=True)
async def _setup_db():
    if _tmp_db.exists():
        _tmp_db.unlink()
    await init_db()
    yield


async def _login(client: httpx.AsyncClient, tg_id: int) -> tuple[dict, str]:
    r = await client.post("/api/auth/telegram", json={"init_data": "", "lang": "uz-latn", "dev_telegram_id": tg_id})
    assert r.status_code == 200
    data = r.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["default_profile_id"]


@pytest.mark.asyncio
async def test_progress_is_recorded_only_by_owner_and_shown_in_funnel():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        headers, profile = await _login(client, 770001)
        sess = await client.post("/api/sessions", headers=headers, json={"profile_id": profile, "distance_mm": 600, "px_per_mm": 4.2})
        sid = sess.json()["id"]

        r = await client.post(f"/api/sessions/{sid}/progress", headers=headers, json={"step": "cover_left"})
        assert r.status_code == 204
        # noma'lum bosqich rad etiladi
        assert (await client.post(f"/api/sessions/{sid}/progress", headers=headers, json={"step": "hack"})).status_code == 422
        # boshqa foydalanuvchi yozolmaydi
        other_headers, _ = await _login(client, 770002)
        assert (await client.post(f"/api/sessions/{sid}/progress", headers=other_headers, json={"step": "results"})).status_code in (403, 404)

        async with AsyncSessionLocal() as db:
            row = (await db.execute(select(Session).where(Session.id == sid))).scalar_one()
            assert row.last_step == "cover_left"
            me = (await db.execute(select(User).where(User.telegram_id == 770001))).scalar_one()
            me.role = "clinic_admin"
            await db.commit()

        funnel = await client.get("/api/analytics/funnel", headers=headers)
        assert funnel.status_code == 200
        assert funnel.json()["drop_off_by_step"].get("cover_left", 0) >= 1


@pytest.mark.asyncio
async def test_stale_in_progress_sessions_become_incomplete():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        headers, profile = await _login(client, 770003)
        old = (await client.post("/api/sessions", headers=headers, json={"profile_id": profile, "distance_mm": 600, "px_per_mm": 4.2})).json()["id"]
        fresh = (await client.post("/api/sessions", headers=headers, json={"profile_id": profile, "distance_mm": 600, "px_per_mm": 4.2})).json()["id"]

    async with AsyncSessionLocal() as db:
        row = (await db.execute(select(Session).where(Session.id == old))).scalar_one()
        row.started_at = datetime.now(timezone.utc) - timedelta(hours=25)
        await db.commit()
        assert await expire_stale_sessions(db) >= 1
        statuses = {
            s.id: s.status
            for s in (await db.execute(select(Session).where(Session.id.in_([old, fresh])))).scalars()
        }
    assert statuses[old] == "incomplete"
    assert statuses[fresh] == "in_progress"  # yangi sessiyaga tegilmaydi
