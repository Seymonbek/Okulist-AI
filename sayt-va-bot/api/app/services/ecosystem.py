"""Ecosystem services for M1-M8: Partners, Referrals, Org Analytics, Followups, Demo Seed."""

from datetime import datetime, timedelta, timezone
import random
import string
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Followup,
    Organization,
    OrgMember,
    Partner,
    Profile,
    Referral,
    Session,
    TestResult,
    User,
    VoiceTrial,
)
from app.services.rules import evaluate_session


DEFAULT_PARTNERS = [
    {
        "name": "Tuman oilaviy poliklinikasi №4 (Davlat)",
        "kind": "public_policlinic",
        "region": "Toshkent",
        "address": "Yunusobod tumani, 4-mavze",
        "phone": "+998 71 200-04-04",
        "working_hours": "08:00 - 17:00",
        "price_tier": "Bepul (yo'llanma bilan)",
        "is_paid_partner": False,
    },
    {
        "name": "Respublika ko'z mikroxirurgiyasi markazi (Davlat)",
        "kind": "public_policlinic",
        "region": "Toshkent",
        "address": "Uchtepa tumani, Kichik halqa yo'li 14",
        "phone": "+998 71 217-32-11",
        "working_hours": "08:30 - 16:30",
        "price_tier": "Davlat tarifi",
        "is_paid_partner": False,
    },
    {
        "name": "Nur Ko'z Klinikasi (Namunaviy hamkor)",
        "kind": "clinic",
        "region": "Toshkent",
        "address": "Chilonzor tumani, Bunyodkor 12",
        "phone": "+998 71 255-12-34",
        "working_hours": "09:00 - 19:00",
        "price_tier": "O'rtacha",
        "is_paid_partner": True,
    },
    {
        "name": "Optika Ravshan (Namunaviy hamkor)",
        "kind": "optika",
        "region": "Toshkent",
        "address": "Mirzo Ulug'bek tumani, Buyuk Ipak Yo'li 45",
        "phone": "+998 90 123-45-67",
        "working_hours": "09:30 - 20:00",
        "price_tier": "Hamyonbop",
        "is_paid_partner": True,
    },
]


async def ensure_seed_partners(db: AsyncSession) -> None:
    """Seed initial neutral + sample partner list once if partners table is empty."""
    count = (await db.execute(select(func.count()).select_from(Partner))).scalar_one()
    if count > 0:
        return
    for item in DEFAULT_PARTNERS:
        db.add(Partner(**item))
    await db.commit()


def generate_code(prefix: str = "KZM", length: int = 4) -> str:
    digits = "".join(random.choices(string.digits, k=length))
    return f"{prefix}-{digits}"


async def schedule_followup_for_session(
    db: AsyncSession,
    profile_id: str,
    overall: str,
) -> None:
    """Create a follow-up reminder record per M5 rules."""
    now = datetime.now(timezone.utc)
    if overall == "emergency":
        due_at = now + timedelta(days=1)
        kind = "urgent_1d"
    elif overall == "red":
        due_at = now + timedelta(days=7)
        kind = "urgent_1w"
    elif overall == "yellow":
        due_at = now + timedelta(days=45)
        kind = "recheck_1m"
    else:
        due_at = now + timedelta(days=365)
        kind = "annual"

    db.add(Followup(profile_id=profile_id, due_at=due_at, kind=kind))


async def compute_org_analytics(db: AsyncSession, org: Organization) -> dict[str, Any]:
    """Compute anonymized org metrics while enforcing the >= 10 privacy threshold (M3)."""
    sess_res = await db.execute(
        select(Session).where(Session.org_id == org.id, Session.finished_at.is_not(None))
    )
    sessions = sess_res.scalars().all()
    total = len(sessions)

    if total < 10:
        return {
            "org_id": org.id,
            "org_name": org.name,
            "total_tests": total,
            "privacy_locked": True,
            "privacy_min_group": 10,
            "green_count": 0,
            "yellow_count": 0,
            "red_count": 0,
            "emergency_count": 0,
            "referred_count": 0,
            "attended_count": 0,
            "attendance_rate": 0.0,
        }

    counts = {"green": 0, "yellow": 0, "red": 0, "emergency": 0}
    sess_ids = []
    for s in sessions:
        sess_ids.append(s.id)
        if s.overall in counts:
            counts[s.overall] += 1

    ref_res = await db.execute(select(Referral).where(Referral.session_id.in_(sess_ids)))
    refs = ref_res.scalars().all()
    referred_count = len(refs)
    attended_count = sum(1 for r in refs if r.status == "attended")
    rate = round((attended_count / referred_count) * 100, 1) if referred_count > 0 else 0.0

    return {
        "org_id": org.id,
        "org_name": org.name,
        "total_tests": total,
        "privacy_locked": False,
        "privacy_min_group": 10,
        "green_count": counts["green"],
        "yellow_count": counts["yellow"],
        "red_count": counts["red"],
        "emergency_count": counts["emergency"],
        "referred_count": referred_count,
        "attended_count": attended_count,
        "attendance_rate": rate,
    }


async def compute_funnel_analytics(db: AsyncSession) -> dict[str, Any]:
    """Compute anonymous product funnel metrics (M6)."""
    total_sessions = (await db.execute(select(func.count()).select_from(Session))).scalar_one()
    completed_sessions = (
        await db.execute(
            select(func.count()).select_from(Session).where(Session.finished_at.is_not(None))
        )
    ).scalar_one()
    voice_trials_count = (
        await db.execute(select(func.count()).select_from(VoiceTrial))
    ).scalar_one()
    voice_fallbacks = (
        await db.execute(
            select(func.count()).select_from(VoiceTrial).where(VoiceTrial.fallback_used.is_(True))
        )
    ).scalar_one()
    referrals_sent = (await db.execute(select(func.count()).select_from(Referral))).scalar_one()
    referrals_attended = (
        await db.execute(
            select(func.count()).select_from(Referral).where(Referral.status == "attended")
        )
    ).scalar_one()

    drop_rows = (
        await db.execute(
            select(func.coalesce(Session.last_step, "unknown"), func.count())
            .where(Session.status.in_(("in_progress", "incomplete")))
            .group_by(func.coalesce(Session.last_step, "unknown"))
        )
    ).all()

    return {
        "drop_off_by_step": {step: count for step, count in drop_rows},
        "total_sessions": total_sessions,
        "completed_sessions": completed_sessions,
        "completion_rate": round((completed_sessions / total_sessions) * 100, 1)
        if total_sessions
        else 0.0,
        "voice_trials_count": voice_trials_count,
        "voice_fallback_rate": round((voice_fallbacks / voice_trials_count) * 100, 1)
        if voice_trials_count
        else 0.0,
        "referrals_sent": referrals_sent,
        "referrals_attended": referrals_attended,
        "referral_attendance_rate": round((referrals_attended / referrals_sent) * 100, 1)
        if referrals_sent
        else 0.0,
    }


async def seed_judge_demo(db: AsyncSession, user: User) -> dict[str, Any]:
    """Seed one realistic demo session + org (14 anonymized tests) + referral for M8."""
    await ensure_seed_partners(db)

    prof_res = await db.execute(
        select(Profile).where(Profile.user_id == user.id).order_by(Profile.created_at.asc())
    )
    profile = prof_res.scalars().first()
    if not profile:
        profile = Profile(user_id=user.id, display_name="Demo foydalanuvchi", birth_year=1999)
        db.add(profile)
        await db.flush()

    # Demo Organization (clear >= 10 privacy gate)
    org_res = await db.execute(
        select(Organization).where(
            Organization.created_by == user.id,
            Organization.name == "24-maktab (Namunaviy Demo)",
        ).limit(1)
    )
    org = org_res.scalar_one_or_none()
    if not org:
        org = Organization(
            name="24-maktab (Namunaviy Demo)",
            type="school",
            region="Toshkent",
            invite_code=generate_code("ORG", 4),
            created_by=user.id,
        )
        db.add(org)
        await db.flush()
        db.add(OrgMember(org_id=org.id, user_id=user.id, role="admin"))

        partner_demo = (
            await db.execute(select(Partner).where(Partner.is_paid_partner.is_(True)).limit(1))
        ).scalar_one()

        now = datetime.now(timezone.utc)
        sample_overalls = [
            "green", "green", "green", "green", "green", "green", "green", "green", "green",
            "yellow", "yellow", "yellow",
            "red", "red",
        ]
        for idx, ov in enumerate(sample_overalls):
            ds = Session(
                profile_id=profile.id,
                org_id=org.id,
                started_at=now - timedelta(hours=idx + 1),
                finished_at=now - timedelta(hours=idx),
                distance_mm=1000,
                px_per_mm=3.78,
                input_mode="voice",
                overall=ov,
                app_version="0.3.0-demo",
            )
            db.add(ds)
            await db.flush()
            if ov in ("yellow", "red"):
                db.add(
                    Referral(
                        session_id=ds.id,
                        partner_id=partner_demo.id,
                        status="attended" if idx % 2 == 0 else "sent",
                        consent_share=True,
                        patient_name=f"Demo Ishtirokchi #{idx + 1}",
                        confirm_code=generate_code("KZM", 5),
                        attended_at=now if idx % 2 == 0 else None,
                    )
                )

    # Create primary demo session with OD=0.8 (0.1) and OS=0.4 (0.4) -> Red asymmetry
    main_sess = Session(
        profile_id=profile.id,
        org_id=org.id,
        distance_mm=1000,
        px_per_mm=3.78,
        input_mode="voice",
        app_version="0.3.0-demo",
    )
    db.add(main_sess)
    await db.flush()

    results_data = [
        {
            "test_code": "va_letters",
            "eye": "OD",
            "distance_mm": 1000,
            "payload": {"mode": "letters", "best_logmar": 0.1},
            "score": {"logmar": 0.1, "decimal": 0.79, "snellen": "6/8"},
            "severity": "green",
        },
        {
            "test_code": "va_letters",
            "eye": "OS",
            "distance_mm": 1000,
            "payload": {"mode": "letters", "best_logmar": 0.4},
            "score": {"logmar": 0.4, "decimal": 0.4, "snellen": "6/15"},
            "severity": "red",
        },
    ]
    for rd in results_data:
        db.add(TestResult(session_id=main_sess.id, **rd))

    eval_out = evaluate_session(results=results_data, lang=user.lang, age_years=26)
    main_sess.overall = eval_out.overall
    main_sess.finished_at = datetime.now(timezone.utc)

    partner = (
        await db.execute(select(Partner).where(Partner.is_paid_partner.is_(True)).limit(1))
    ).scalar_one()
    code = generate_code("KZM", 4)
    db.add(
        Referral(
            session_id=main_sess.id,
            partner_id=partner.id,
            status="sent",
            consent_share=True,
            patient_name="Demo Foydalanuvchi",
            contact_phone="+998 90 000-00-00",
            confirm_code=code,
        )
    )

    await db.commit()
    return {
        "session_id": main_sess.id,
        "org_id": org.id,
        "confirm_code": code,
        "evaluation": {
            "session_id": main_sess.id,
            "overall": eval_out.overall,
            "disclaimer": eval_out.disclaimer,
            "summary_text": eval_out.summary_text,
            "ai_explanation": (
                "Demo foydalanuvchi, o'ng ko'z ko'rish o'tkirligi 0.79 (6/8), chap ko'zda esa 0.4 (6/15) qayd etildi. "
                "Ikki ko'z orasidagi farq ≥ 0.2 logMAR bo'lgani uchun mutaxassis ko'rigidan o'tish tavsiya etiladi."
            ),
            "ai_source": "rule_interpreter",
            "doctor_review_required": eval_out.doctor_review_required,
            "eye_metrics": eval_out.eye_metrics,
            "cards": eval_out.cards,
            "finished_at": main_sess.finished_at,
        },
    }
