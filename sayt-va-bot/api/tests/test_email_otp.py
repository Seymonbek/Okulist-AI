"""Tests for Gmail SMTP OTP login, Telegram merge transfer, screening PDF email, and review emails."""

import os
from pathlib import Path
import tempfile

import httpx
import pytest
import pytest_asyncio

_tmp_db = Path(tempfile.gettempdir()) / "kozim_email_otp_test.db"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_tmp_db.as_posix()}"
os.environ["ALLOW_DEV_AUTH"] = "true"
os.environ["JWT_SECRET"] = "test-jwt-secret-key-32bytes-minimum"
os.environ["STAFF_LOGIN_PASSWORD"] = "test-staff-password-only"

from app.db import AsyncSessionLocal, init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import LinkToken, User  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.security import hash_one_time_code  # noqa: E402
from app.services.catalog import ensure_seed_default_reviewer  # noqa: E402
from app.services import emailer  # noqa: E402


@pytest_asyncio.fixture(scope="module", autouse=True)
async def _setup_db():
    if _tmp_db.exists():
        _tmp_db.unlink()
    await init_db()
    async with AsyncSessionLocal() as db:
        await ensure_seed_default_reviewer(db)
    yield
    if _tmp_db.exists():
        try:
            _tmp_db.unlink()
        except PermissionError:
            pass


@pytest.mark.asyncio
async def test_email_otp_telegram_link_pdf_and_review_emails(monkeypatch):
    monkeypatch.setattr(get_settings(), "staff_login_password", "test-staff-password-only")
    sent_emails: list[dict] = []

    def fake_send_sync(to_email, subject, html_body, text_body, attachments=None):
        sent_emails.append(
            {
                "to": to_email,
                "subject": subject,
                "html": html_body,
                "text": text_body,
                "attachments": attachments or [],
            }
        )
        return True

    monkeypatch.setattr(emailer, "send_email_sync", fake_send_sync)

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Request Gmail OTP
        req = await client.post(
            "/api/auth/email-otp/request",
            json={"email": "patient.vision@gmail.com", "lang": "uz-latn"},
        )
        assert req.status_code == 200
        assert req.json()["delivery_channel"] == "gmail_smtp"
        assert len(sent_emails) == 1
        # Extract 6-digit OTP code from sent email text
        otp_code = [tok for tok in sent_emails[-1]["text"].split() if tok.isdigit() and len(tok) == 6][0]

        # 2. Wrong code rejected
        bad = await client.post(
            "/api/auth/email-otp/verify",
            json={"email": "patient.vision@gmail.com", "code": "000000", "lang": "uz-latn"},
        )
        assert bad.status_code == 401

        # 3. Valid code signs in with verified email
        ok = await client.post(
            "/api/auth/email-otp/verify",
            json={
                "email": "patient.vision@gmail.com",
                "code": otp_code,
                "full_name": "Dilshod Alimov",
                "lang": "uz-latn",
            },
        )
        assert ok.status_code == 200
        email_auth = ok.json()
        assert email_auth["user"]["email"] == "patient.vision@gmail.com"
        assert email_auth["user"]["email_verified"] is True
        email_headers = {"Authorization": f"Bearer {email_auth['access_token']}"}

        # 4. Link Telegram account afterwards -> email transfers & link confirmation email sent
        tg_auth = await client.post(
            "/api/auth/telegram",
            json={"init_data": "", "dev_telegram_id": 99112233},
        )
        assert tg_auth.status_code == 200
        tg_uid = tg_auth.json()["user"]["id"]
        cfg = get_settings()
        from datetime import datetime, timedelta, timezone

        async with AsyncSessionLocal() as db:
            db.add(
                LinkToken(
                    user_id=tg_uid,
                    code_hash=hash_one_time_code("654321", cfg),
                    expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
                )
            )
            await db.commit()

        linked = await client.post(
            "/api/auth/link-code",
            headers=email_headers,
            json={"code": "654321", "lang": "uz-latn", "merge_current": True},
        )
        assert linked.status_code == 200
        merged_user = linked.json()["user"]
        assert merged_user["email"] == "patient.vision@gmail.com"
        assert merged_user["telegram_linked"] is True
        assert any("ulandi" in e["subject"].lower() for e in sent_emails)

        merged_headers = {"Authorization": f"Bearer {linked.json()['access_token']}"}
        merged_prof = linked.json()["default_profile_id"]

        # 5. Finish screening session -> PDF attachment emailed to Gmail
        sess = await client.post(
            "/api/sessions",
            headers=merged_headers,
            json={"profile_id": merged_prof, "session_kind": "combined", "input_mode": "buttons", "px_per_mm": 5.2, "distance_mm": 1000},
        )
        assert sess.status_code == 201
        sid = sess.json()["id"]
        r1 = await client.post(
            f"/api/sessions/{sid}/results",
            headers=merged_headers,
            json={"test_code": "va_letters", "eye": "OD", "payload": {"steps": []}, "score": {"logmar": 0.0}},
        )
        assert r1.status_code == 200
        r2 = await client.post(
            f"/api/sessions/{sid}/results",
            headers=merged_headers,
            json={"test_code": "va_letters", "eye": "OS", "payload": {"steps": []}, "score": {"logmar": 0.0}},
        )
        assert r2.status_code == 200
        r3 = await client.post(
            f"/api/sessions/{sid}/results",
            headers=merged_headers,
            json={"test_code": "color", "eye": "OU", "payload": {"controlPassed": True, "errors": 0, "plates": []}, "score": {"correct": 5, "total": 5, "errors": 0}},
        )
        assert r3.status_code == 200
        fin = await client.post(
            f"/api/sessions/{sid}/finish",
            headers=merged_headers,
            json={"lang": "uz-latn", "emergency_flags": []},
        )
        assert fin.status_code == 200
        pdf_emails = [e for e in sent_emails if e["attachments"]]
        assert len(pdf_emails) >= 1
        assert pdf_emails[-1]["attachments"][0][1].startswith(b"%PDF")

        # 6. Connect Tekshiruvchi & submit clinical review -> diagnosis/conclusion emailed to Gmail
        avail = await client.get("/api/doctors/available")
        tek_id = next(d["id"] for d in avail.json() if d["full_name"] == "Tekshiruvchi")
        care_req = await client.post(
            "/api/care/request",
            headers=merged_headers,
            json={"profile_id": merged_prof, "doctor_id": tek_id, "source": "patient_request"},
        )
        assert care_req.status_code == 201

        staff = await client.post(
            "/api/auth/staff-login",
            json={"username": cfg.staff_login_username, "password": cfg.staff_login_password},
        )
        assert staff.status_code == 200
        staff_headers = {"Authorization": f"Bearer {staff.json()['access_token']}"}
        rev = await client.post(
            f"/api/doctor/sessions/{sid}/review",
            headers=staff_headers,
            json={
                "review_status": "reviewed",
                "clinical_note": "Ko'z ko'rsatkichlari yaxshi, 6 oydan keyin qayta tekshiring.",
                "approved_for_patient": True,
            },
        )
        assert rev.status_code == 200
        assert any("Tekshiruvchi xulosasi" in e["subject"] for e in sent_emails)

        # 7. Set password, log in with password, change password, and reset via Gmail OTP
        ch1 = await client.post(
            "/api/auth/password/change",
            headers=merged_headers,
            json={"new_password": "VisionPass123"},
        )
        assert ch1.status_code == 200
        assert ch1.json()["has_password"] is True

        pw_bad = await client.post(
            "/api/auth/password-login",
            json={"identifier": "patient.vision@gmail.com", "password": "WrongPassword"},
        )
        assert pw_bad.status_code == 401

        pw_ok = await client.post(
            "/api/auth/password-login",
            json={"identifier": "patient.vision@gmail.com", "password": "VisionPass123"},
        )
        assert pw_ok.status_code == 200
        assert pw_ok.json()["user"]["has_password"] is True

        ch_bad_cur = await client.post(
            "/api/auth/password/change",
            headers=merged_headers,
            json={"current_password": "wrong", "new_password": "NewPass456"},
        )
        assert ch_bad_cur.status_code == 401

        ch2 = await client.post(
            "/api/auth/password/change",
            headers=merged_headers,
            json={"current_password": "VisionPass123", "new_password": "NewPass456"},
        )
        assert ch2.status_code == 200
        assert any("Parol yangilandi" in e["subject"] for e in sent_emails)

        # Reset password via new Gmail OTP
        req2 = await client.post(
            "/api/auth/email-otp/request",
            json={"email": "patient.vision@gmail.com", "lang": "uz-latn"},
        )
        assert req2.status_code == 200
        reset_code = [tok for tok in sent_emails[-1]["text"].split() if tok.isdigit() and len(tok) == 6][0]
        rst = await client.post(
            "/api/auth/password/reset",
            json={"email": "patient.vision@gmail.com", "code": reset_code, "new_password": "ResetPass789"},
        )
        assert rst.status_code == 200

        pw_new = await client.post(
            "/api/auth/password-login",
            json={"identifier": "patient.vision@gmail.com", "password": "ResetPass789"},
        )
        assert pw_new.status_code == 200
