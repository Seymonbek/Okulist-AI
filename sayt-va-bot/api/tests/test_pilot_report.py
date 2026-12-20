"""Pilot hisoboti faqat haqiqiy yozuvlarni to'g'ri sanashini tekshiradi."""

import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
import tempfile
import uuid

import pytest

os.environ.setdefault("DATABASE_URL", f"sqlite+aiosqlite:///{(Path(tempfile.gettempdir()) / 'kozim_pilot_test.db').as_posix()}")
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key-32bytes-minimum")

from app.db import AsyncSessionLocal, init_db  # noqa: E402
from app.models import (  # noqa: E402
    KioskClaimToken,
    KioskDevice,
    Partner,
    Profile,
    Referral,
    Session,
    User,
    VoiceTrial,
)
from app.services.pilot_report import build_pilot_report, render_markdown  # noqa: E402

NOW = datetime(2026, 12, 10, 9, 0, tzinfo=timezone.utc)


@pytest.mark.asyncio
async def test_pilot_funnel_counts_only_real_rows_in_range():
    await init_db()
    run = uuid.uuid4().hex[:8]  # baza testlar orasida qolishi mumkin: kodlar har safar noyob
    async with AsyncSessionLocal() as db:
        device = KioskDevice(device_code=f"pilot-{run}-01", api_key_hash="x", admin_pin_hash="x", clinic_name="Test klinika")
        other = KioskDevice(device_code=f"pilot-{run}-02", api_key_hash="x", admin_pin_hash="x")
        user = User()
        db.add_all([device, other, user])
        await db.flush()
        profile = Profile(user_id=user.id, display_name="Zuhra Testova")
        partner = Partner(name="Optika", kind="optics", region="Toshkent", address="-")
        db.add_all([profile, partner])
        await db.flush()

        def kiosk_session(overall: str | None, finished: bool, dev=device, when=NOW) -> Session:
            return Session(
                profile_id=profile.id,
                kiosk_device_id=dev.id,
                started_at=when,
                finished_at=when + timedelta(minutes=3) if finished else None,
                overall=overall,
            )

        s_green = kiosk_session("green", True)
        s_red = kiosk_session("red", True)
        s_unfinished = kiosk_session(None, False)
        s_other_device = kiosk_session("green", True, dev=other)
        s_old = kiosk_session("green", True, when=NOW - timedelta(days=60))
        db.add_all([s_green, s_red, s_unfinished, s_other_device, s_old])
        await db.flush()

        db.add_all([
            KioskClaimToken(
                token=f"tok-{run}-1", short_code=f"P{run}1", session_id=s_green.id, kiosk_device_id=device.id,
                expires_at=NOW + timedelta(hours=1), created_at=NOW, claimed_at=NOW + timedelta(minutes=4),
                pdf_sent_at=NOW + timedelta(minutes=4),
            ),
            KioskClaimToken(
                token=f"tok-{run}-2", short_code=f"P{run}2", session_id=s_red.id, kiosk_device_id=device.id,
                expires_at=NOW + timedelta(hours=1), created_at=NOW,
            ),
            Referral(
                session_id=s_red.id, partner_id=partner.id, confirm_code=f"PILOT-{run}", status="attended",
                created_at=NOW, attended_at=NOW + timedelta(days=3),
            ),
            VoiceTrial(session_id=s_green.id, expected="K", recognized="K", engine="whisper-base", latency_ms=900),
            VoiceTrial(session_id=s_green.id, expected="L", recognized="T", engine="whisper-base", latency_ms=1100),
            VoiceTrial(session_id=s_green.id, expected="N", recognized=None, engine="whisper-base", latency_ms=1300),
        ])
        await db.commit()

        report = await build_pilot_report(db, NOW - timedelta(days=1), NOW + timedelta(days=1), device_code=f"pilot-{run}-01")

    assert report.kiosk_started == 3
    assert report.kiosk_completed == 2
    assert report.overall == {"green": 1, "red": 1}
    assert report.needs_doctor == 1
    assert report.qr_issued == 2
    assert report.qr_claimed == 1
    assert report.pdf_delivered == 1
    assert report.claim_minutes_median == 4.0
    assert report.referrals_created == 1
    assert report.referrals_attended == 1
    assert report.referral_days_median == 3.0
    assert report.voice_trials == 3
    assert report.voice_understood == 2
    assert report.voice_matched == 1
    assert report.voice_latency_median_ms == 1100

    text = render_markdown(report)
    assert "| Skrining yakunlandi | 2 | 66.7% |" in text
    assert "Zuhra" not in text  # shaxsiy ma'lumot hisobotga kirmaydi
