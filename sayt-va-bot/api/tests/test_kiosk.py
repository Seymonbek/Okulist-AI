"""End-to-end tests for iPad Hospital Kiosk API, QR token lifecycle, and Telegram Bot PDF claim."""

import os
from pathlib import Path
import sys
import tempfile

import httpx
import pytest
import pytest_asyncio

_tmp_db = Path(tempfile.gettempdir()) / "kozim_kiosk_test.db"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_tmp_db.as_posix()}"
os.environ["ALLOW_DEV_AUTH"] = "true"
os.environ["JWT_SECRET"] = "test-jwt-secret-key-32bytes-minimum"

from app.db import db_url, init_db, AsyncSessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.services.kiosk import ensure_seed_kiosk  # noqa: E402

_BOT_ROOT = Path(__file__).resolve().parents[2] / "bot"


@pytest_asyncio.fixture(scope="module", autouse=True)
async def _setup_db():
    if _tmp_db.exists():
        _tmp_db.unlink()
    await init_db()
    async with AsyncSessionLocal() as db:
        await ensure_seed_kiosk(db)
    yield
    if _tmp_db.exists():
        try:
            _tmp_db.unlink()
        except PermissionError:
            pass


@pytest.mark.asyncio
async def test_kiosk_bootstrap_calibration_session_and_qr_claim():
    transport = httpx.ASGITransport(app=app)
    headers = {
        "X-Kiosk-Id": "kiosk-01",
        "X-Kiosk-Key": "okl-kiosk-dev-key-2026",
    }

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Missing headers rejected
        unauth = await client.post("/api/kiosk/bootstrap")
        assert unauth.status_code == 401

        # 2. Bootstrap succeeds with calibrated iPad A16 1.5m default
        boot = await client.post("/api/kiosk/bootstrap", headers=headers)
        assert boot.status_code == 200
        boot_data = boot.json()
        assert boot_data["device_code"] == "kiosk-01"
        assert boot_data["distance_mm"] == 1500

        # 3. Admin PIN check & calibration update
        bad_pin = await client.post(
            "/api/kiosk/admin/verify",
            headers={**headers, "X-Kiosk-Admin-Pin": "0000"},
        )
        assert bad_pin.status_code == 403

        ok_pin = await client.post(
            "/api/kiosk/admin/verify",
            headers={**headers, "X-Kiosk-Admin-Pin": "2026"},
        )
        assert ok_pin.status_code == 200
        assert ok_pin.json()["ok"] is True

        cal = await client.patch(
            "/api/kiosk/calibration",
            headers={**headers, "X-Kiosk-Admin-Pin": "2026"},
            json={"px_per_mm": 5.20, "distance_mm": 1500, "clinic_name": "Toshkent Oftalmologiya"},
        )
        assert cal.status_code == 200
        assert cal.json()["px_per_mm"] == 5.20
        assert cal.json()["clinic_name"] == "Toshkent Oftalmologiya"

        # 4. Create Kiosk patient session
        sess = await client.post(
            "/api/kiosk/sessions",
            headers=headers,
            json={
                "patient_name": "Malika Karimova",
                "uses_glasses": True,
                "lang": "uz-latn",
                "calibration_method": "card_manual",
                "lighting_ok": True,
            },
        )
        assert sess.status_code == 201
        session_id = sess.json()["session_id"]

        # 5. Save OD/OS VA and Color plate results
        od_res = await client.post(
            f"/api/kiosk/sessions/{session_id}/results",
            headers=headers,
            json={"test_code": "va_letters", "eye": "OD", "payload": {"steps": []}, "score": {"logmar": 0.0}},
        )
        assert od_res.status_code == 200
        assert od_res.json()["score"]["decimal"] == 1.0

        os_res = await client.post(
            f"/api/kiosk/sessions/{session_id}/results",
            headers=headers,
            json={"test_code": "va_letters", "eye": "OS", "payload": {"steps": []}, "score": {"logmar": 0.2}},
        )
        assert os_res.status_code == 200
        assert os_res.json()["severity"] == "yellow"

        col_res = await client.post(
            f"/api/kiosk/sessions/{session_id}/results",
            headers=headers,
            json={
                "test_code": "color",
                "eye": "OU",
                "payload": {"controlPassed": True, "errors": 0, "plates": []},
                "score": {"correct": 5, "total": 5, "errors": 0},
            },
        )
        assert col_res.status_code == 200
        assert col_res.json()["severity"] == "green"

        # 6. Finish kiosk session & mint QR claim token
        # OD=0.0 vs OS=0.2 has >=0.2 logMAR inter-eye difference -> clinically "red"
        fin = await client.post(
            f"/api/kiosk/sessions/{session_id}/finish",
            headers=headers,
            json={"lang": "uz-latn", "emergency_flags": []},
        )
        assert fin.status_code == 200
        fin_data = fin.json()
        assert fin_data["overall"] == "red"
        assert fin_data["status"] == "completed"
        claim = fin_data["claim"]
        assert claim["short_code"].startswith("K-")
        assert f"start=claim_{claim['token']}" in claim["qr_url"]
        assert len(claim["pin"]) == 6 and claim["pin"].isdigit()
        assert claim["pin"] not in claim["qr_url"]

        # 7. Claim status before scanning is False
        st1 = await client.get(f"/api/kiosk/claim-status/{claim['token']}", headers=headers)
        assert st1.status_code == 200
        assert st1.json()["claimed"] is False
        assert st1.json()["delivered"] is False

        # 8. Register a second clinic device and test idempotent finish/bootstrap count
        reg = await client.post(
            "/api/kiosk/devices/register",
            json={"device_code": "kiosk-02", "clinic_name": "Samarqand Klinikasi"},
        )
        assert reg.status_code == 201
        assert reg.json()["device_code"] == "kiosk-02"
        assert reg.json()["api_key"].startswith("okl_")

        boot2 = await client.post("/api/kiosk/bootstrap", headers=headers)
        assert boot2.status_code == 200
        assert boot2.json()["today_count"] >= 1

        # 9. Simulate Bot QR claim by a brand-new Telegram user in isolated bot process (exercises bot/app/db Profile.is_minor fix + PDF)
        import subprocess
        _bot_py = _BOT_ROOT / ".venv" / "Scripts" / "python.exe"
        py_bin = str(_bot_py) if _bot_py.exists() else sys.executable
        bot_script = (
            "import asyncio, sys; "
            f"sys.path.insert(0, {str(_BOT_ROOT)!r}); "
            "from app import main as bot_main; "
            "preview = asyncio.run(bot_main.preview_kiosk_claim("
            f"{claim['token']!r}, 888777666, 'Test Bemori', 'test_bemor')); "
            "assert preview[0] is True; "
            "bad = asyncio.run(bot_main.claim_kiosk_session_and_build_pdf("
            f"{claim['token']!r}, 888777666, 'Test Bemori', 'test_bemor', pin='000000' if {claim['pin']!r} != '000000' else '111111')); "
            "assert bad[0] is False; "
            "ok, cap, pdf, fn = asyncio.run(bot_main.claim_kiosk_session_and_build_pdf("
            f"{claim['token']!r}, 888777666, 'Test Bemori', 'test_bemor', pin={claim['pin']!r})); "
            "assert ok is True, cap; "
            "assert pdf and pdf.startswith(b'%PDF'); "
            "assert fn and fn.endswith('.pdf'); "
            f"asyncio.run(bot_main.mark_kiosk_pdf_sent({claim['short_code']!r}, 888777666))"
        )
        bot_env = {k: v for k, v in os.environ.items() if k != "PYTHONPATH"}
        bot_env["DATABASE_URL"] = db_url
        res = subprocess.run(
            [py_bin, "-c", bot_script],
            check=True,
            cwd=str(_BOT_ROOT),
            env=bot_env,
        )
        assert res.returncode == 0

        # Claim status is now True
        st2 = await client.get(f"/api/kiosk/claim-status/{claim['token']}", headers=headers)
        assert st2.status_code == 200
        assert st2.json()["claimed"] is True
        assert st2.json()["delivered"] is True

        # A color result alone must never make an unfinished letter check look normal.
        partial = await client.post(
            "/api/kiosk/sessions",
            headers=headers,
            json={"lang": "uz-latn", "uses_glasses": False},
        )
        assert partial.status_code == 201
        partial_id = partial.json()["session_id"]
        saved = await client.post(
            f"/api/kiosk/sessions/{partial_id}/results",
            headers=headers,
            json={
                "test_code": "color",
                "eye": "OU",
                "payload": {"controlPassed": True, "errors": 0},
                "score": {"correct": 5, "total": 5, "errors": 0},
            },
        )
        assert saved.status_code == 200
        partial_finish = await client.post(
            f"/api/kiosk/sessions/{partial_id}/finish",
            headers=headers,
            json={"lang": "uz-latn", "emergency_flags": []},
        )
        assert partial_finish.status_code == 200
        assert partial_finish.json()["overall"] == "incomplete"
        assert partial_finish.json()["status"] == "incomplete"
