"""Okulist AI Telegram Bot (aiogram 3) — Screening, PDF Reports, Reminders & M2 Partner Portal."""

import asyncio
from datetime import datetime, timedelta, timezone
from html import escape
import hashlib
import hmac
import logging
import os
from pathlib import Path
import secrets
import sys

from aiogram import Bot, Dispatcher, F
from aiogram.filters import Command
from aiogram.exceptions import TelegramForbiddenError
from aiogram.types import ErrorEvent
from aiogram.types import (
    BufferedInputFile,
    CallbackQuery,
    FSInputFile,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    InputProfilePhotoStatic,
    MenuButtonWebApp,
    Message,
    WebAppInfo,
)
from sqlalchemy import func, select, update

# Allow importing shared pdf_report & rules from api/app cleanly without shadowing bot/app
import app as _bot_app_pkg

_API_APP = Path(__file__).resolve().parents[2] / "api" / "app"
if _API_APP.exists() and str(_API_APP) not in _bot_app_pkg.__path__:
    _bot_app_pkg.__path__.append(str(_API_APP))

from app.config import get_bot_settings, prod_bot_conflict
from app.usage import record_usage
from app.db import (
    AsyncSessionLocal,
    EyeExerciseLog,
    Followup,
    KioskClaimToken,
    KioskDevice,
    Partner,
    Profile,
    Referral,
    Session,
    TestResult,
    User,
    init_bot_db,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("okulist_ai.bot")

dp = Dispatcher()
_pending_kiosk_claims: dict[int, tuple[str, datetime]] = {}

MINIAPP_BUTTON_TEXT = "📱 Okulist AI ilovasi"
# Foydalanuvchilar O'zbekistonda: bazadagi UTC vaqt Toshkent vaqtida (UTC+5, yozgi vaqt yo'q) ko'rsatiladi.
TASHKENT_TZ = timezone(timedelta(hours=5), name="Asia/Tashkent")
SUPPORTED_LANGS = {"uz-latn", "uz-cyrl", "ru"}
FOLLOWUP_LABELS = {
    "urgent_1d": "Shoshilinch — 1 kun ichida okulistga",
    "urgent_1w": "1 hafta ichida okulist ko‘rigi",
    "recheck_1m": "Qayta tekshiruv",
    "annual": "Yillik tekshiruv",
}


# API dagi schedule_followup_for_session bilan bir xil qoidalar (natija -> qachon eslatish)
FOLLOWUP_RULES = {
    "emergency": (timedelta(days=1), "urgent_1d"),
    "red": (timedelta(days=7), "urgent_1w"),
    "yellow": (timedelta(days=45), "recheck_1m"),
}
FOLLOWUP_DEFAULT = (timedelta(days=365), "annual")


def _followup_for(overall: str | None, now: datetime) -> tuple[datetime, str] | None:
    """Yakunlanmagan/yaroqsiz natijaga eslatma rejalashtirilmaydi."""
    if overall in (None, "incomplete", "invalid"):
        return None
    delta, kind = FOLLOWUP_RULES.get(overall, FOLLOWUP_DEFAULT)
    return now + delta, kind


def _local_time(value: datetime | None, fmt: str = "%d.%m.%Y %H:%M") -> str:
    if value is None:
        return "-"
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(TASHKENT_TZ).strftime(fmt)


def _derive_claim_pin(token: str, device_key_hash: str) -> str:
    digest = hmac.new(device_key_hash.encode("ascii"), token.encode("ascii"), hashlib.sha256).digest()
    return f"{int.from_bytes(digest[:8], 'big') % 1_000_000:06d}"


def _kiosk_confirm_keyboard(short_code: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="✅ Natija meniki — davom etish", callback_data=f"kiosk_ok:{short_code}")],
        [InlineKeyboardButton(text="Bekor qilish", callback_data=f"kiosk_no:{short_code}")],
    ])


def _main_keyboard(webapp_url: str) -> InlineKeyboardMarkup | None:
    """One clear entry point into the Telegram Mini App."""
    if not webapp_url.startswith("https://"):
        return None
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text=MINIAPP_BUTTON_TEXT, web_app=WebAppInfo(url=webapp_url)),
    ]])


def _telegram_display_name(first_name: str | None, last_name: str | None) -> str:
    """Use only public Telegram name fields; never ask for email to create a bot profile."""
    return " ".join(part.strip() for part in (first_name, last_name) if part and part.strip())[:64] or "Foydalanuvchi"


def _link_code_message(code: str, webapp_url: str) -> tuple[str, InlineKeyboardMarkup | None]:
    text = (
        "🔗 <b>Bot va saytni ulash</b>\n\n"
        f"<code>{code}</code>\n\n"
        "1. Saytda <b>Kirish → Telegram</b> yoki profilingizdagi <b>Telegram bilan ulash</b> bo‘limini oching.\n"
        "2. Shu 6 raqamni kiriting.\n\n"
        "Kod 15 daqiqa amal qiladi va bir marta ishlatiladi. Gmail tasdiqlovi kerak emas."
    )
    return text, _main_keyboard(webapp_url)


async def ensure_user_and_profile(
    telegram_id: int,
    first_name: str | None,
    username: str | None = None,
) -> tuple[User, Profile]:
    async with AsyncSessionLocal() as db:
        user = (
            await db.execute(select(User).where(User.telegram_id == telegram_id))
        ).scalar_one_or_none()
        if not user:
            user = User(telegram_id=telegram_id, telegram_username=username, lang="uz-latn")
            db.add(user)
            await db.flush()
        elif username and user.telegram_username != username:
            user.telegram_username = username

        profile = (
            await db.execute(
                select(Profile).where(Profile.user_id == user.id).order_by(Profile.created_at.asc())
            )
        ).scalars().first()
        if not profile:
            profile = Profile(
                user_id=user.id,
                display_name=first_name or "Foydalanuvchi",
                is_minor=False,
            )
            db.add(profile)
            await db.flush()

        await db.commit()
        await db.refresh(user)
        await db.refresh(profile)
        return user, profile


async def generate_link_code_for_user(
    telegram_id: int, first_name: str | None, username: str | None = None
) -> str:
    await ensure_user_and_profile(telegram_id, first_name, username)
    expires = datetime.now(timezone.utc) + timedelta(minutes=15)
    async with AsyncSessionLocal() as db:
        user = (
            await db.execute(select(User).where(User.telegram_id == telegram_id))
        ).scalar_one()
        for _ in range(10):
            code = f"{secrets.randbelow(900000) + 100000}"
            duplicate = (
                await db.execute(
                    select(User.id).where(
                        User.link_code == code,
                        User.id != user.id,
                    )
                )
            ).scalar_one_or_none()
            if duplicate is None:
                break
        else:
            raise RuntimeError("A unique bot link code could not be generated")
        user.link_code = code
        user.link_code_expires_at = expires
        await db.commit()
    return code


async def fetch_profile_text(
    telegram_id: int, first_name: str | None, username: str | None = None
) -> tuple[str, InlineKeyboardMarkup | None]:
    user, profile = await ensure_user_and_profile(telegram_id, first_name, username)
    async with AsyncSessionLocal() as db:
        prof_ids = [
            row[0] for row in (await db.execute(select(Profile.id).where(Profile.user_id == user.id))).all()
        ]
        sess_count = (
            await db.execute(
                select(func.count())
                .select_from(Session)
                .where(Session.profile_id.in_(prof_ids), Session.finished_at.is_not(None))
            )
        ).scalar_one()
        last_sess = (
            await db.execute(
                select(Session)
                .where(Session.profile_id.in_(prof_ids), Session.finished_at.is_not(None))
                .order_by(Session.finished_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        last_va = "-"
        if last_sess:
            va_rows = (
                await db.execute(
                    select(TestResult).where(
                        TestResult.session_id == last_sess.id,
                        TestResult.test_code.in_(["va", "va_letters"]),
                    )
                )
            ).scalars().all()
            eyes = {r.eye: (r.score or {}).get("decimal", "-") for r in va_rows}
            last_va = f"OD: {eyes.get('OD', '-')} | OS: {eyes.get('OS', '-')} ({(last_sess.overall or '-').upper()})"

        ex_logs = (
            await db.execute(
                select(EyeExerciseLog).where(EyeExerciseLog.profile_id.in_(prof_ids))
            )
        ).scalars().all()
        today_d = datetime.now(timezone.utc).date()
        ex_today = sum(
            1
            for l in ex_logs
            if (l.completed_at.replace(tzinfo=timezone.utc) if l.completed_at.tzinfo is None else l.completed_at).date() == today_d
        )

    glasses_str = (
        "Ha" if profile.uses_glasses is True else ("Yo'q" if profile.uses_glasses is False else "Kiritilmagan")
    )
    tg_tag = f"@{escape(user.telegram_username)}" if user.telegram_username else f"ID: {user.telegram_id}"
    text = (
        "👤 <b>Profilim</b>\n\n"
        f"<b>{escape(profile.display_name or 'Foydalanuvchi')}</b>\n"
        f"Telegram: {tg_tag}\n\n"
        f"Skrininglar: <b>{sess_count}</b>\n"
        f"Oxirgi ko‘rsatkich: {escape(last_va)}\n"
        f"Ko‘z mashqlari: bugun <b>{ex_today}</b>, jami <b>{len(ex_logs)}</b>\n\n"
        f"Tug‘ilgan yil: {profile.birth_year or 'Kiritilmagan'}  ·  Ko‘zoynak: {glasses_str}\n"
        "Barcha imkoniyatlar Okulist AI ilovasida."
    )
    return text, _main_keyboard(get_bot_settings().webapp_url)


async def fetch_history_text(telegram_id: int) -> str:
    async with AsyncSessionLocal() as db:
        user = (
            await db.execute(select(User).where(User.telegram_id == telegram_id))
        ).scalar_one_or_none()
        if not user:
            return "Hali skrining natijalari yo'q. /start orqali testni boshlang."

        profile_ids = [
            row[0] for row in (await db.execute(select(Profile.id).where(Profile.user_id == user.id))).all()
        ]
        if not profile_ids:
            return "Hali skrining natijalari yo'q."

        sessions = (
            await db.execute(
                select(Session)
                .where(Session.profile_id.in_(profile_ids), Session.finished_at.is_not(None))
                .order_by(Session.finished_at.desc())
                .limit(5)
            )
        ).scalars().all()
        if not sessions:
            return "Hali yakunlangan skrininglar topilmadi."

        lines = ["📊 Oxirgi skrining natijalaringiz:\n"]
        for s in sessions:
            res_q = await db.execute(
                select(TestResult).where(
                    TestResult.session_id == s.id,
                    TestResult.test_code.in_(["va", "va_letters"]),
                )
            )
            eyes = {r.eye: r.score or {} for r in res_q.scalars().all()}
            od = eyes.get("OD", {}).get("decimal", "-")
            os = eyes.get("OS", {}).get("decimal", "-")
            date_str = _local_time(s.finished_at)
            lines.append(
                f"• {date_str} | Holat: {(s.overall or '-').upper()} | OD: {od} | OS: {os}"
            )
        lines.append("\n📄 Oxirgi PDF hisobotni olish uchun /report buyrug'ini yuboring.")
        lines.append("⚠️ Eslatma: bu tibbiy tashxis emas, dastlabki skrining.")
        return "\n".join(lines)


async def build_latest_pdf(telegram_id: int) -> tuple[bytes, str] | None:
    """Build Unicode PDF bytes for the user's most recent completed screening."""
    from app.services.pdf_report import generate_session_pdf
    from app.services.rules import evaluate_session

    async with AsyncSessionLocal() as db:
        user = (
            await db.execute(select(User).where(User.telegram_id == telegram_id))
        ).scalar_one_or_none()
        if not user:
            return None

        profiles = (
            await db.execute(select(Profile).where(Profile.user_id == user.id))
        ).scalars().all()
        if not profiles:
            return None

        prof_map = {p.id: p for p in profiles}
        latest_sess = (
            await db.execute(
                select(Session)
                .where(
                    Session.profile_id.in_(list(prof_map.keys())),
                    Session.finished_at.is_not(None),
                    Session.status == "completed",
                )
                .order_by(Session.finished_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if not latest_sess:
            return None

        profile = prof_map[latest_sess.profile_id]
        results = (
            await db.execute(select(TestResult).where(TestResult.session_id == latest_sess.id))
        ).scalars().all()
        results_list = [
            {
                "test_code": r.test_code,
                "eye": r.eye,
                "payload": r.payload,
                "score": r.score,
                "severity": r.severity,
            }
            for r in results
        ]

        age_years = (
            datetime.now(timezone.utc).year - profile.birth_year
            if profile.birth_year is not None
            else None
        )
        eval_out = evaluate_session(results=results_list, lang=user.lang, age_years=age_years)
        # PDF CPU ishi alohida oqimda: aks holda shu vaqt bot boshqa foydalanuvchilarga javob bermaydi
        pdf_bytes = await asyncio.to_thread(
            generate_session_pdf,
            session_id=latest_sess.id,
            profile_name=profile.display_name or "Foydalanuvchi",
            birth_year=profile.birth_year,
            uses_glasses=profile.uses_glasses,
            distance_mm=latest_sess.distance_mm,
            input_mode=latest_sess.input_mode,
            evaluation={
                "overall": eval_out.overall,
                "disclaimer": eval_out.disclaimer,
                "summary_text": eval_out.summary_text,
                "eye_metrics": eval_out.eye_metrics,
                "cards": eval_out.cards,
            },
            results_list=results_list,
        )
        return pdf_bytes, f"okulist_ai_hisobot_{latest_sess.id[:8]}.pdf"


def _normalize_claim_input(raw_code: str) -> tuple[str, str]:
    """Normalize either a raw URL token or short code (e.g. K-482910 or 482910)."""
    cleaned = raw_code.strip()
    upper = cleaned.upper()
    if upper.isdigit() and len(upper) == 6:
        return cleaned, f"K-{upper}"
    return cleaned, upper


async def preview_kiosk_claim(
    raw_code: str,
    telegram_id: int,
    first_name: str | None,
    username: str | None = None,
) -> tuple[bool, str, str | None]:
    """Validate kiosk claim token before binding and return prompt text + short_code."""
    user, _ = await ensure_user_and_profile(telegram_id, first_name, username)
    token_candidate, short_candidate = _normalize_claim_input(raw_code)
    now = datetime.now(timezone.utc)

    async with AsyncSessionLocal() as db:
        claim = (
            await db.execute(
                select(KioskClaimToken).where(
                    (KioskClaimToken.token == token_candidate)
                    | (KioskClaimToken.short_code == short_candidate)
                )
            )
        ).scalar_one_or_none()
        if not claim:
            return False, "Kod topilmadi yoki noto'g'ri.", None

        exp = claim.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if claim.claimed_at is None and exp < now:
            return False, "Bu QR muddati tugadi. Iltimos, qurilmada qayta skrining o'ting.", None

        if claim.claimed_by_user_id and claim.claimed_by_user_id != user.id:
            return False, "Bu natija allaqachon boshqa Telegram hisobiga olingan.", None

        device = (
            await db.execute(select(KioskDevice).where(KioskDevice.id == claim.kiosk_device_id))
        ).scalar_one_or_none()
        clinic = escape(device.clinic_name if device else "Okulist AI Qurilma")

        if claim.claimed_by_user_id == user.id:
            return (
                True,
                f"🏥 <b>{clinic}</b>\n\n✅ Ushbu natija allaqachon profilingizga saqlangan. PDFni qayta yuklab olishingiz mumkin.",
                claim.short_code,
            )

        return (
            True,
            f"📋 <b>Okulist AI Qurilma</b> ({clinic})\n\n<b>Natijani profilingizga saqlaysizmi?</b>",
            claim.short_code,
        )


async def claim_kiosk_session_and_build_pdf(
    raw_code: str,
    telegram_id: int,
    first_name: str | None,
    username: str | None = None,
    pin: str | None = None,
) -> tuple[bool, str, bytes | None, str | None]:
    """Atomically claim a hospital kiosk session for this Telegram user and generate its PDF report."""
    from app.services.pdf_report import generate_session_pdf
    from app.services.rules import evaluate_session

    user, profile = await ensure_user_and_profile(telegram_id, first_name, username)
    token_candidate, short_candidate = _normalize_claim_input(raw_code)
    now = datetime.now(timezone.utc)

    async with AsyncSessionLocal() as db:
        claim = (
            await db.execute(
                select(KioskClaimToken).where(
                    (KioskClaimToken.token == token_candidate)
                    | (KioskClaimToken.short_code == short_candidate)
                )
            )
        ).scalar_one_or_none()
        if not claim:
            return False, "Kiosk QR kodi topilmadi yoki noto'g'ri.", None, None

        exp = claim.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if claim.claimed_at is None and exp < now:
            return False, "Ushbu QR kod muddati tugagan. Iltimos, qurilmada qayta skrining o'ting.", None, None

        if claim.claimed_by_user_id and claim.claimed_by_user_id != user.id:
            return False, "Bu QR kod allaqachon boshqa Telegram hisobiga biriktirilgan.", None, None

        sess = (
            await db.execute(select(Session).where(Session.id == claim.session_id))
        ).scalar_one_or_none()
        if not sess:
            return False, "Skrining sessiyasi topilmadi.", None, None

        device = (
            await db.execute(select(KioskDevice).where(KioskDevice.id == claim.kiosk_device_id))
        ).scalar_one_or_none()
        if not device:
            return False, "Qurilma topilmadi.", None, None
        db_profile = (await db.execute(select(Profile).where(Profile.id == profile.id))).scalar_one()
        newly_claimed = False

        if claim.claimed_at is None:
            if claim.pin_attempts >= 5:
                return False, "PIN urinishlari tugadi. Klinikaga murojaat qiling.", None, None
            if not pin or not hmac.compare_digest(pin, _derive_claim_pin(claim.token, device.api_key_hash)):
                await db.execute(
                    update(KioskClaimToken)
                    .where(KioskClaimToken.id == claim.id, KioskClaimToken.pin_attempts < 5)
                    .values(pin_attempts=KioskClaimToken.pin_attempts + 1)
                    .execution_options(synchronize_session=False)
                )
                await db.commit()
                return False, "Tasdiqlash PINi noto‘g‘ri. Qurilma ekranidagi 6 raqamni kiriting.", None, None
            claimed = await db.execute(
                update(KioskClaimToken)
                .where(
                    KioskClaimToken.id == claim.id,
                    KioskClaimToken.claimed_at.is_(None),
                    KioskClaimToken.expires_at > now,
                    KioskClaimToken.pin_attempts < 5,
                )
                .values(claimed_by_user_id=user.id, claimed_profile_id=db_profile.id, claimed_at=now)
                .returning(KioskClaimToken.id)
                .execution_options(synchronize_session=False)
            )
            if claimed.scalar_one_or_none() is None:
                await db.rollback()
                return False, "Bu QR allaqachon olingan yoki muddati tugagan.", None, None
            sess.profile_id = db_profile.id
            newly_claimed = True
            if claim.patient_label and (not db_profile.display_name or db_profile.display_name == "Foydalanuvchi"):
                db_profile.display_name = claim.patient_label
            if claim.uses_glasses is not None and db_profile.uses_glasses is None:
                db_profile.uses_glasses = claim.uses_glasses
            await db.commit()

        results = (
            await db.execute(select(TestResult).where(TestResult.session_id == sess.id))
        ).scalars().all()
        results_list = [
            {
                "test_code": r.test_code,
                "eye": r.eye,
                "payload": r.payload,
                "score": r.score,
                "severity": r.severity,
            }
            for r in results
            if r.test_code not in ("kiosk_meta", "kiosk_ai")
        ]

        kiosk_meta = next((r.payload or {} for r in results if r.test_code == "kiosk_meta"), {})
        kiosk_ai = next((r.payload or {} for r in results if r.test_code == "kiosk_ai"), {})
        ai_explanation = str(kiosk_ai.get("ai_explanation") or "")
        eval_out = evaluate_session(
            results=results_list,
            lang=kiosk_meta.get("finish_lang") or kiosk_meta.get("lang") or "uz-latn",
            age_years=None,
            emergency_flags=kiosk_meta.get("emergency_flags") or [],
            session_kind=sess.session_kind,
            calibration_method=sess.calibration_method,
            force_incomplete=bool(kiosk_meta.get("letters_incomplete")),
        )
        if newly_claimed:
            # Qurilmada tekshirilganlar ham qayta tekshiruv eslatmasini olsin
            planned = _followup_for(eval_out.overall, now)
            if planned:
                db.add(Followup(profile_id=db_profile.id, due_at=planned[0], kind=planned[1]))
                await db.commit()
        patient_name = claim.patient_label or db_profile.display_name or first_name or "Foydalanuvchi"
        # PDF CPU ishi alohida oqimda: aks holda shu vaqt bot boshqa foydalanuvchilarga javob bermaydi
        pdf_bytes = await asyncio.to_thread(
            generate_session_pdf,
            session_id=sess.id,
            profile_name=patient_name,
            birth_year=db_profile.birth_year,
            uses_glasses=claim.uses_glasses if claim.uses_glasses is not None else db_profile.uses_glasses,
            distance_mm=sess.distance_mm,
            input_mode=sess.input_mode,
            evaluation={
                "overall": eval_out.overall,
                "disclaimer": eval_out.disclaimer,
                "summary_text": eval_out.summary_text,
                "ai_explanation": ai_explanation,
                "eye_metrics": eval_out.eye_metrics,
                "cards": eval_out.cards,
            },
            results_list=results_list,
        )

        clinic_label = escape(device.clinic_name)
        eyes_va = {r["eye"]: r.get("score") or {} for r in results_list if r["test_code"] in ("va", "va_letters")}
        od_dec = eyes_va.get("OD", {}).get("decimal", "-")
        os_dec = eyes_va.get("OS", {}).get("decimal", "-")
        color_row = next((r for r in results_list if r["test_code"] == "color"), None)
        color_label = (
            "Me'yorda"
            if color_row and color_row.get("severity") == "green"
            else ("Kuzatuv tavsiya etiladi" if color_row else "-")
        )
        caption = (
            f"🏥 <b>{clinic_label} — Okulist AI Qurilma hisoboti</b>\n"
            f"👤 Bemor: <b>{escape(patient_name)}</b>\n"
            f"👁 O'ng ko'z (OD): <b>{od_dec}</b> | Chap ko'z (OS): <b>{os_dec}</b>\n"
            f"🎨 Rang testi: <b>{color_label}</b>\n\n"
            f"📄 To'liq PDF hisobot ilova qilindi va profilingizga saqlandi.\n"
            f"<i>Muhim: Bu tibbiy tashxis emas, dastlabki skrining ko'rigidir.</i>"
        )
        pdf_name = f"okulist_ai_qurilma_{sess.id[:8]}.pdf"
        if user.email:
            try:
                from app.services.emailer import send_screening_result_email

                await send_screening_result_email(
                    to_email=user.email,
                    patient_name=patient_name,
                    overall=eval_out.overall,
                    summary_text=eval_out.summary_text,
                    pdf_bytes=pdf_bytes,
                    pdf_filename=pdf_name,
                    source_label=clinic_label,
                    lang=user.lang,
                )
            except Exception as exc:
                logger.warning("Failed sending kiosk PDF email: %s", exc)

        return True, caption, pdf_bytes, pdf_name


async def mark_kiosk_pdf_sent(raw_code: str, telegram_id: int) -> None:
    """Mark delivery only after Telegram accepts the PDF document message."""
    token_candidate, short_candidate = _normalize_claim_input(raw_code)
    async with AsyncSessionLocal() as db:
        user = (await db.execute(select(User).where(User.telegram_id == telegram_id))).scalar_one_or_none()
        if not user:
            return
        await db.execute(
            update(KioskClaimToken)
            .where(
                (KioskClaimToken.token == token_candidate) | (KioskClaimToken.short_code == short_candidate),
                KioskClaimToken.claimed_by_user_id == user.id,
                KioskClaimToken.pdf_sent_at.is_(None),
            )
            .values(pdf_sent_at=datetime.now(timezone.utc))
        )
        await db.commit()


async def fetch_reminders_text(telegram_id: int) -> str:
    async with AsyncSessionLocal() as db:
        user = (
            await db.execute(select(User).where(User.telegram_id == telegram_id))
        ).scalar_one_or_none()
        if not user:
            return "Hali rejalashtirilgan eslatmalar yo'q."
        profile_ids = [
            row[0] for row in (await db.execute(select(Profile.id).where(Profile.user_id == user.id))).all()
        ]
        if not profile_ids:
            return "Hali rejalashtirilgan eslatmalar yo'q."

        fups = (
            await db.execute(
                select(Followup)
                .where(Followup.profile_id.in_(profile_ids))
                .order_by(Followup.due_at.asc())
                .limit(5)
            )
        ).scalars().all()
        if not fups:
            return "Hali rejalashtirilgan eslatmalar yo'q."

        lines = ["⏰ Qayta tekshiruv eslatmalari:\n"]
        for f in fups:
            lines.append(f"• {_local_time(f.due_at, '%d.%m.%Y')} — {FOLLOWUP_LABELS.get(f.kind, f.kind)}")
        return "\n".join(lines)


async def _resolve_partner_scope(telegram_id: int) -> tuple[bool, str | None, bool]:
    """Verify Faza 0 role/partner scoping for bot referral actions.

    Returns (allowed, partner_id_filter, is_platform_admin).
    """
    async with AsyncSessionLocal() as db:
        user = (
            await db.execute(select(User).where(User.telegram_id == telegram_id))
        ).scalar_one_or_none()
        if user and user.role == "platform_admin":
            return True, None, True
        if user and user.role in ("partner_operator", "clinic_admin") and user.partner_id:
            return True, user.partner_id, False
        partner = (
            await db.execute(select(Partner).where(Partner.telegram_chat_id == telegram_id))
        ).scalar_one_or_none()
        if partner:
            return True, partner.id, False
    return False, None, False


async def send_partner_portal(target_msg: Message, actor_tg_id: int) -> None:
    allowed, partner_id, is_admin = await _resolve_partner_scope(actor_tg_id)
    if not allowed:
        await target_msg.answer(
            "⛔ Ushbu bo'lim faqat tasdiqlangan hamkor klinika operatorlari uchun."
        )
        return

    async with AsyncSessionLocal() as db:
        q = (
            select(Referral, Partner)
            .join(Partner, Referral.partner_id == Partner.id)
            .order_by(Referral.created_at.desc())
            .limit(5)
        )
        if not is_admin and partner_id:
            q = q.where(Referral.partner_id == partner_id)
        rows = (await db.execute(q)).all()

    if not rows:
        await target_msg.answer("🏥 Hozircha kiruvchi yo'naltirish so'rovlari yo'q.")
        return

    for ref, partner in rows:
        status_label = {
            "sent": "⏳ Kutilmoqda",
            "seen": "👁 Ko'rildi",
            "attended": "✅ Keldi",
            "no_show": "❌ Kelmadi",
        }.get(ref.status, ref.status)
        text = (
            f"🏥 <b>{escape(partner.name or '-')}</b>\n"
            f"Kod: <code>{escape(ref.confirm_code or '-')}</code> | Holat: {escape(status_label)}\n"
            f"Bemor: {escape(ref.patient_name or 'Anonim')} ({escape(ref.contact_phone or '-')})"
        )
        kb = InlineKeyboardMarkup(
            inline_keyboard=[[
                InlineKeyboardButton(text="✅ Keldi", callback_data=f"ref_ok:{ref.id}"),
                InlineKeyboardButton(text="❌ Kelmadi", callback_data=f"ref_no:{ref.id}"),
            ]]
        )
        await target_msg.answer(text, parse_mode="HTML", reply_markup=kb)


@dp.message(Command("start"))
async def cmd_start(message: Message) -> None:
    if not message.from_user:
        return
    settings = get_bot_settings()
    parts = (message.text or "").split(maxsplit=1)
    start_arg = parts[1].strip() if len(parts) > 1 else ""

    display_name = _telegram_display_name(message.from_user.first_name, message.from_user.last_name)
    user, profile = await ensure_user_and_profile(
        message.from_user.id, display_name, message.from_user.username,
    )

    is_claim = start_arg.startswith(("claim_", "kiosk_")) and len(start_arg) > 6
    # Telegram may redeliver the same message. Never log the private start argument.
    try:
        key = hashlib.sha256(f"{message.chat.id}:{message.message_id}".encode()).hexdigest()
        async with AsyncSessionLocal() as db:
            await record_usage(
                db, event_id=key, source="bot", kind="claim" if is_claim else "start",
                user_id=user.id, at=message.date.astimezone(timezone.utc),
            )
            await db.commit()
    except Exception:
        logger.warning("Could not record /start activity")

    if is_claim:
        raw_token = start_arg.split("_", 1)[1].strip()
        try:
            ok, msg_text, short_code = await preview_kiosk_claim(
                raw_token,
                message.from_user.id,
                message.from_user.first_name,
                message.from_user.username,
            )
        except Exception as exc:
            logger.exception("Kiosk QR claim failed on /start: %s", exc)
            await message.answer(
                "⚠️ Qurilma natijasini yuklashda vaqtinchalik xatolik yuz berdi. "
                "Qayta QR skanerlang yoki <code>/claim K-XXXXXX</code> kodini yuboring.",
                parse_mode="HTML",
                reply_markup=_main_keyboard(settings.webapp_url),
            )
            return

        if ok and short_code:
            await message.answer(msg_text, parse_mode="HTML", reply_markup=_kiosk_confirm_keyboard(short_code))
            return

        await message.answer(
            f"⚠️ {msg_text}\n\nAgar sizda qisqa kod bo'lsa, masalan <code>/claim K-482910</code> ko'rinishida yuboring.",
            parse_mode="HTML",
            reply_markup=_main_keyboard(settings.webapp_url),
        )
        return

    # Telegram ID identifies the profile. Existing custom profile names are never replaced.
    text = (
        f"👁 <b>Okulist AI</b>\n\n"
        f"Salom, <b>{escape(profile.display_name or display_name)}</b>. "
        "Telegram ma’lumotlaringiz asosida bot profilingiz tayyor.\n\n"
        "Ko‘rish skriningi, profil va natijalar uchun <b>Okulist AI ilovasi</b> tugmasini bosing.\n"
        "Klinika qurilmasidagi QR natijasi va PDF shu chatga keladi.\n\n"
        "<i>Skrining shifokor tashxisini almashtirmaydi.</i>"
    )
    await message.answer(text, parse_mode="HTML", reply_markup=_main_keyboard(settings.webapp_url))


@dp.message(Command("claim"))
async def cmd_claim(message: Message) -> None:
    """Fallback command allowing patients to claim clinic kiosk results via /claim K-123456."""
    if not message.from_user:
        return
    parts = (message.text or "").split(maxsplit=1)
    if len(parts) < 2 or len(parts[1].strip()) < 4:
        await message.answer(
            "Qurilma ekranidagi qisqa kodni kiriting:\n<code>/claim K-482910</code>",
            parse_mode="HTML",
        )
        return
    ok, prompt_text, short_code = await preview_kiosk_claim(
        parts[1].strip(),
        message.from_user.id,
        message.from_user.first_name,
        message.from_user.username,
    )
    if ok and short_code:
        await message.answer(prompt_text, parse_mode="HTML", reply_markup=_kiosk_confirm_keyboard(short_code))
    else:
        await message.answer(f"⚠️ {prompt_text}", parse_mode="HTML")


@dp.callback_query(F.data.startswith("kiosk_ok:"))
async def cb_kiosk_ok(call: CallbackQuery) -> None:
    if not call.from_user or not call.message or not call.data:
        return
    short_code = call.data.split(":", 1)[1].strip()
    _pending_kiosk_claims[call.from_user.id] = (short_code, datetime.now(timezone.utc) + timedelta(minutes=5))
    await call.message.edit_text(
        "🔐 <b>Tasdiqlash PINi</b>\nQurilma ekranidagi 6 raqamni shu chatga yozing. PIN QR kod ichida yo‘q.",
        parse_mode="HTML",
    )
    await call.answer()


@dp.callback_query(F.data.startswith("kiosk_no:"))
async def cb_kiosk_no(call: CallbackQuery) -> None:
    if call.from_user:
        _pending_kiosk_claims.pop(call.from_user.id, None)
    if call.message:
        await call.message.edit_text(
            "Natija hali profilingizga saqlanmadi. Istasangiz QR kodni qayta skanerlab saqlashingiz mumkin."
        )
    await call.answer("Bekor qilindi")


@dp.message(F.text.regexp(r"^[0-9]{6}$"))
async def pending_kiosk_pin(message: Message) -> None:
    """Accept a PIN only after the user explicitly confirmed a QR or short-code claim."""
    if not message.from_user:
        return
    pending = _pending_kiosk_claims.get(message.from_user.id)
    if not pending:
        return
    short_code, pending_until = pending
    if datetime.now(timezone.utc) > pending_until:
        _pending_kiosk_claims.pop(message.from_user.id, None)
        await message.answer("Tasdiqlash vaqti tugadi. QRni qayta skanerlang.")
        return
    pin = (message.text or "").strip()
    if not (len(pin) == 6 and pin.isascii() and pin.isdigit()):
        await message.answer("Qurilma ekranidagi 6 raqamli PINni kiriting.")
        return
    ok, caption, pdf_bytes, filename = await claim_kiosk_session_and_build_pdf(
        short_code,
        message.from_user.id,
        message.from_user.first_name,
        message.from_user.username,
        pin=pin,
    )
    if not ok or not pdf_bytes or not filename:
        await message.answer(f"⚠️ {caption}")
        return
    _pending_kiosk_claims.pop(message.from_user.id, None)
    await message.answer_document(
        BufferedInputFile(pdf_bytes, filename=filename),
        caption=caption,
        parse_mode="HTML",
        reply_markup=_main_keyboard(get_bot_settings().webapp_url),
    )
    await mark_kiosk_pdf_sent(short_code, message.from_user.id)


@dp.message(Command("profile"))
async def cmd_profile(message: Message) -> None:
    if not message.from_user:
        return
    text, kb = await fetch_profile_text(
        message.from_user.id, message.from_user.first_name, message.from_user.username
    )
    await message.answer(text, parse_mode="HTML", reply_markup=kb)


@dp.callback_query(F.data == "cmd_profile")
async def cb_profile(call: CallbackQuery) -> None:
    if call.from_user and call.message:
        text, kb = await fetch_profile_text(
            call.from_user.id, call.from_user.first_name, call.from_user.username
        )
        await call.message.answer(text, parse_mode="HTML", reply_markup=kb)
    await call.answer()


@dp.message(Command("code"))
async def cmd_code(message: Message) -> None:
    if not message.from_user:
        return
    code = await generate_link_code_for_user(
        message.from_user.id, message.from_user.first_name, message.from_user.username
    )
    text, keyboard = _link_code_message(code, get_bot_settings().webapp_url)
    await message.answer(text, parse_mode="HTML", reply_markup=keyboard)


@dp.callback_query(F.data == "cmd_code")
async def cb_code(call: CallbackQuery) -> None:
    if call.from_user and call.message:
        code = await generate_link_code_for_user(
            call.from_user.id, call.from_user.first_name, call.from_user.username
        )
        text, keyboard = _link_code_message(code, get_bot_settings().webapp_url)
        await call.message.answer(text, parse_mode="HTML", reply_markup=keyboard)
    await call.answer("Yangi kod tayyor")


@dp.message(Command("setname"))
async def cmd_setname(message: Message) -> None:
    if not message.from_user:
        return
    parts = (message.text or "").split(maxsplit=1)
    if len(parts) < 2 or len(parts[1].strip()) < 2:
        await message.answer("Foydalanish: <code>/setname Ali Valiyev</code>", parse_mode="HTML")
        return
    new_name = parts[1].strip()[:64]
    _, profile = await ensure_user_and_profile(
        message.from_user.id, message.from_user.first_name, message.from_user.username
    )
    async with AsyncSessionLocal() as db:
        p = (await db.execute(select(Profile).where(Profile.id == profile.id))).scalar_one()
        p.display_name = new_name
        await db.commit()
    await message.answer(f"✅ Ismingiz saqlandi: <b>{escape(new_name)}</b>", parse_mode="HTML")


@dp.message(Command("exercises"))
async def cmd_exercises(message: Message) -> None:
    await message.answer(
        "🧘 Ko‘z mashqlari Okulist AI ilovasida: pastdagi tugmani bosing.",
        parse_mode="HTML",
        reply_markup=_main_keyboard(get_bot_settings().webapp_url),
    )


@dp.callback_query(F.data == "cmd_exercises")
async def cb_exercises(call: CallbackQuery) -> None:
    if call.message:
        await call.message.answer(
            "🧘 Ko‘z mashqlari Okulist AI ilovasida: pastdagi tugmani bosing.",
            parse_mode="HTML",
            reply_markup=_main_keyboard(get_bot_settings().webapp_url),
        )
    await call.answer()


@dp.callback_query(F.data.startswith("ex_show:"))
async def cb_exercise_show(call: CallbackQuery) -> None:
    if not call.message:
        await call.answer()
        return
    await call.message.answer(
        "🧘 Ko‘z mashqlari Okulist AI ilovasida: pastdagi tugmani bosing.",
        parse_mode="HTML",
        reply_markup=_main_keyboard(get_bot_settings().webapp_url),
    )
    await call.answer()


@dp.callback_query(F.data.startswith("ex_done:"))
async def cb_exercise_done(call: CallbackQuery) -> None:
    if not call.from_user or not call.message:
        await call.answer()
        return
    try:
        _, ex_code, sec_s = call.data.split(":", 2)
        seconds = int(sec_s)
    except ValueError:
        await call.answer("Noto‘g‘ri so‘rov", show_alert=True)
        return
    if not (1 <= seconds <= 3600) or not ex_code.replace("_", "").isalnum() or len(ex_code) > 40:
        await call.answer("Noto‘g‘ri so‘rov", show_alert=True)
        return
    _, profile = await ensure_user_and_profile(
        call.from_user.id, call.from_user.first_name, call.from_user.username
    )
    async with AsyncSessionLocal() as db:
        db.add(EyeExerciseLog(
            profile_id=profile.id,
            exercise_code=ex_code,
            duration_seconds=seconds,
            cycles_completed=1,
        ))
        await db.commit()
    await call.answer("Mashq saqlandi ✓")
    await call.message.answer("👏 Barakalla! Ko'z mashqi profilingizga saqlandi. /profile orqali statistikani ko'ring.")


@dp.message(Command("history"))
async def cmd_history(message: Message) -> None:
    if message.from_user:
        await message.answer(await fetch_history_text(message.from_user.id))


@dp.callback_query(F.data == "cmd_history")
async def cb_history(call: CallbackQuery) -> None:
    if call.from_user and call.message:
        await call.message.answer(await fetch_history_text(call.from_user.id))
    await call.answer()


@dp.message(Command("report"))
async def cmd_report(message: Message) -> None:
    if not message.from_user:
        return
    res = await build_latest_pdf(message.from_user.id)
    if not res:
        await message.answer("📄 Hali tugallangan skrining hisoboti topilmadi.")
        return
    pdf_bytes, filename = res
    await message.answer_document(
        BufferedInputFile(pdf_bytes, filename=filename),
        caption="📄 Okulist AI skrining hisoboti. Eslatma: bu tibbiy tashxis emas.",
    )


@dp.callback_query(F.data == "cmd_report")
async def cb_report(call: CallbackQuery) -> None:
    if call.from_user and call.message:
        res = await build_latest_pdf(call.from_user.id)
        if not res:
            await call.message.answer("📄 Hali tugallangan skrining hisoboti topilmadi.")
        else:
            pdf_bytes, filename = res
            await call.message.answer_document(
                BufferedInputFile(pdf_bytes, filename=filename),
                caption="📄 Okulist AI skrining hisoboti. Eslatma: bu tibbiy tashxis emas.",
            )
    await call.answer()


@dp.message(Command("remind"))
async def cmd_remind(message: Message) -> None:
    if message.from_user:
        await message.answer(await fetch_reminders_text(message.from_user.id))


@dp.callback_query(F.data == "cmd_remind")
async def cb_remind(call: CallbackQuery) -> None:
    if call.from_user and call.message:
        await call.message.answer(await fetch_reminders_text(call.from_user.id))
    await call.answer()


@dp.message(Command("partner"))
async def cmd_partner(message: Message) -> None:
    if message.from_user:
        await send_partner_portal(message, message.from_user.id)


@dp.callback_query(F.data == "cmd_partner")
async def cb_partner(call: CallbackQuery) -> None:
    if call.message and call.from_user:
        await send_partner_portal(call.message, call.from_user.id)
    await call.answer()


@dp.callback_query(F.data.startswith("lang_"))
async def cb_lang(call: CallbackQuery) -> None:
    lang_code = call.data.replace("lang_", "", 1)
    if lang_code not in SUPPORTED_LANGS:
        await call.answer("Bu til qo‘llab-quvvatlanmaydi", show_alert=True)
        return
    if call.from_user:
        async with AsyncSessionLocal() as db:
            user = (
                await db.execute(select(User).where(User.telegram_id == call.from_user.id))
            ).scalar_one_or_none()
            if user:
                user.lang = lang_code
                await db.commit()
    await call.answer("Til saqlandi ✓")
    if call.message:
        await call.message.answer(
            "Язык переключён на русский." if lang_code == "ru" else "Til o'zbek tiliga o'zgartirildi."
        )


@dp.callback_query(F.data.startswith("ref_ok:") | F.data.startswith("ref_no:"))
async def cb_referral_action(call: CallbackQuery) -> None:
    if not call.from_user:
        await call.answer()
        return
    allowed, partner_id, is_admin = await _resolve_partner_scope(call.from_user.id)
    if not allowed:
        await call.answer("⛔ Ruxsat yo'q", show_alert=True)
        return
    action, ref_id = call.data.split(":", 1)
    new_status = "attended" if action == "ref_ok" else "no_show"
    async with AsyncSessionLocal() as db:
        ref = (await db.execute(select(Referral).where(Referral.id == ref_id))).scalar_one_or_none()
        if not ref:
            await call.answer("So'rov topilmadi", show_alert=True)
            return
        if not is_admin and ref.partner_id != partner_id:
            await call.answer("⛔ Boshqa klinika so'rovi", show_alert=True)
            return
        ref.status = new_status
        if new_status == "attended" and ref.attended_at is None:
            ref.attended_at = datetime.now(timezone.utc)
        await db.commit()
    await call.answer("Yangilandi ✓")
    if call.message:
        await call.message.answer(
            f"Kod {ref.confirm_code} holati yangilandi: {'✅ Keldi' if new_status == 'attended' else '❌ Kelmadi'}"
        )


@dp.message(Command("confirm"))
async def cmd_confirm(message: Message) -> None:
    if not message.from_user:
        return
    allowed, partner_id, is_admin = await _resolve_partner_scope(message.from_user.id)
    if not allowed:
        await message.answer("⛔ Faqat tasdiqlangan hamkor klinika operatorlari tasdiqlashi mumkin.")
        return
    parts = (message.text or "").split()
    if len(parts) < 2:
        await message.answer("Foydalanish: /confirm KZM-1234")
        return
    code = parts[1].strip().upper()
    async with AsyncSessionLocal() as db:
        ref = (
            await db.execute(select(Referral).where(Referral.confirm_code == code))
        ).scalar_one_or_none()
        if not ref:
            await message.answer(f"Kod topilmadi: {code}")
            return
        if not is_admin and ref.partner_id != partner_id:
            await message.answer("⛔ Boshqa klinikaning yo'llanmasini tasdiqlay olmaysiz.")
            return
        ref.status = "attended"
        if ref.attended_at is None:
            ref.attended_at = datetime.now(timezone.utc)
        await db.commit()
    await message.answer(f"✅ Tashrif tasdiqlandi: {code}")


@dp.message(Command("help"))
async def cmd_help(message: Message) -> None:
    await message.answer(
        "❔ <b>Qanday foydalaniladi?</b>\n\n"
        "Profil, testlar va natijalar uchun <b>Okulist AI ilovasi</b> tugmasini bosing.\n"
        "Qurilma natijasi uchun QRni skanerlang; tasdiqlashdan so‘ng PDF shu chatga keladi.\n\n"
        "<i>Bu dastlabki skrining; aniq tashxis uchun okulistga murojaat qiling.</i>",
        parse_mode="HTML",
        reply_markup=_main_keyboard(get_bot_settings().webapp_url),
    )


@dp.callback_query(F.data == "cmd_help")
async def cb_help(call: CallbackQuery) -> None:
    if call.message:
        await call.message.answer(
            "❔ <b>Yordam</b>\n\n"
            "Profil, testlar va natijalar uchun <b>Okulist AI ilovasi</b> tugmasini bosing.\n"
            "Qurilma natijasi: QRni skanerlang, natijani tasdiqlang va ekrandagi PINni kiriting. PDF botga keladi.\n\n"
            "<i>Skrining tashxis emas.</i>",
            parse_mode="HTML",
            reply_markup=_main_keyboard(get_bot_settings().webapp_url),
        )
    await call.answer()


@dp.message(Command("delete"))
async def cmd_delete(message: Message) -> None:
    """Hamma ma'lumotni o'chirishdan oldin aniq tasdiq so'raladi (qaytarib bo'lmaydi)."""
    if not message.from_user:
        return
    kb = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="🗑 Ha, hammasini o‘chirish", callback_data="delete_yes")],
        [InlineKeyboardButton(text="Bekor qilish", callback_data="delete_no")],
    ])
    await message.answer(
        "⚠️ <b>Profilingiz va barcha skrining natijalari butunlay o‘chiriladi.</b>\n"
        "Bu amalni qaytarib bo‘lmaydi. Davom etasizmi?",
        parse_mode="HTML",
        reply_markup=kb,
    )


@dp.callback_query(F.data == "delete_yes")
async def cb_delete_yes(call: CallbackQuery) -> None:
    if not call.from_user:
        await call.answer()
        return
    async with AsyncSessionLocal() as db:
        user = (
            await db.execute(select(User).where(User.telegram_id == call.from_user.id))
        ).scalar_one_or_none()
        if user:
            await db.delete(user)
            await db.commit()
    _pending_kiosk_claims.pop(call.from_user.id, None)
    if call.message:
        await call.message.edit_text("🗑 Barcha profil va skrining natijalaringiz bazadan o‘chirildi.")
    await call.answer("O‘chirildi")


@dp.callback_query(F.data == "delete_no")
async def cb_delete_no(call: CallbackQuery) -> None:
    if call.message:
        await call.message.edit_text("Bekor qilindi. Ma’lumotlaringiz saqlanib qoldi.")
    await call.answer()


@dp.errors()
async def on_error(event: ErrorEvent) -> bool:
    """Kutilmagan xatoda foydalanuvchi javobsiz qolmasin."""
    logger.exception("Bot handler failed: %s", event.exception)
    update_obj = event.update
    try:
        if update_obj.callback_query:
            await update_obj.callback_query.answer("Vaqtinchalik xatolik. Qayta urinib ko‘ring.", show_alert=True)
        elif update_obj.message:
            await update_obj.message.answer("⚠️ Vaqtinchalik xatolik yuz berdi. Birozdan so‘ng qayta urinib ko‘ring.")
    except Exception:  # noqa: BLE001 - javob yuborib bo'lmasa, faqat log
        pass
    return True


FOLLOWUP_MESSAGES = {
    "urgent_1d": (
        "⚠️ <b>Eslatma: okulist ko‘rigi</b>\n\n"
        "Kecha o‘tgan skrining natijangiz shifokorga zudlik bilan murojaat qilishni tavsiya qilgan edi. "
        "Agar hali bormagan bo‘lsangiz, bugun okulistga uchrashing."
    ),
    "urgent_1w": (
        "👁 <b>Eslatma: okulist ko‘rigi</b>\n\n"
        "Bir hafta oldingi skrining natijangiz okulist ko‘rigini tavsiya qilgan edi. Ko‘rikdan o‘tdingizmi?"
    ),
    "recheck_1m": (
        "👁 <b>Qayta tekshiruv vaqti keldi</b>\n\n"
        "Oldingi skriningda kuzatuv tavsiya etilgan edi. 2 daqiqalik qayta tekshiruvdan o‘ting — natijani solishtiramiz."
    ),
    "annual": (
        "👁 <b>Yillik ko‘rish tekshiruvi</b>\n\n"
        "Oxirgi skriningingizga bir yil bo‘ldi. Ko‘rishingizni qayta tekshirib qo‘ying."
    ),
}
# Eslatmalar Toshkent vaqti bilan shu soatlar oralig'ida yuboriladi (tunda bezovta qilmaslik uchun)
FOLLOWUP_SEND_HOURS = range(9, 20)
FOLLOWUP_CHECK_SECONDS = 30 * 60


async def send_due_followups(bot: Bot, now: datetime | None = None, limit: int = 50) -> int:
    """Muddati kelgan qayta tekshiruv eslatmalarini yuboradi. Yuborilganlar sonini qaytaradi.

    - Foydalanuvchi eslatmadan keyin qayta skrining o'tgan bo'lsa, eslatma yuborilmaydi (eskirgan).
    - Botni bloklagan foydalanuvchiga qayta urinilmaydi.
    - Tunda (Toshkent vaqti 20:00–09:00) yubormaydi.
    """
    now = now or datetime.now(timezone.utc)
    if now.astimezone(TASHKENT_TZ).hour not in FOLLOWUP_SEND_HOURS:
        return 0
    settings = get_bot_settings()
    sent = 0
    async with AsyncSessionLocal() as db:
        rows = (
            await db.execute(
                select(Followup, Profile, User)
                .join(Profile, Followup.profile_id == Profile.id)
                .join(User, Profile.user_id == User.id)
                .where(Followup.sent_at.is_(None), Followup.due_at <= now)
                .order_by(Followup.due_at.asc())
                .limit(limit)
            )
        ).all()
        for followup, profile, user in rows:
            newer = (
                await db.execute(
                    select(func.count())
                    .select_from(Session)
                    .where(
                        Session.profile_id == profile.id,
                        Session.finished_at.is_not(None),
                        Session.finished_at > followup.created_at,
                    )
                )
            ).scalar_one()
            if newer or not user.telegram_id:
                followup.sent_at = now  # eskirgan yoki Telegram yo'q: qayta ko'rib chiqilmaydi
                continue
            text = FOLLOWUP_MESSAGES.get(followup.kind, FOLLOWUP_MESSAGES["annual"])
            try:
                await bot.send_message(
                    user.telegram_id,
                    text + "\n\n<i>Skrining tashxis emas; aniq xulosani okulist beradi.</i>",
                    parse_mode="HTML",
                    reply_markup=_main_keyboard(settings.webapp_url),
                )
                sent += 1
            except TelegramForbiddenError:
                logger.info("Followup skipped: user %s blocked the bot", user.telegram_id)
            except Exception as exc:  # noqa: BLE001 - keyingi tekshiruvda qayta urinamiz
                logger.warning("Followup send failed for %s: %s", user.telegram_id, exc)
                continue
            followup.sent_at = now
            await asyncio.sleep(0.05)  # Telegram cheklovlariga hurmat
        await db.commit()
    return sent


async def followup_loop(bot: Bot) -> None:
    while True:
        try:
            count = await send_due_followups(bot)
            if count:
                logger.info("Sent %s follow-up reminders", count)
        except Exception:  # noqa: BLE001
            logger.exception("Follow-up reminder loop failed")
        await asyncio.sleep(FOLLOWUP_CHECK_SECONDS)


async def configure_bot_commands(bot: Bot, webapp_url: str) -> None:
    """Present only the Mini App; keep QR claim commands available as hidden fallbacks."""
    await bot.set_my_commands([])
    await bot.set_my_short_description(
        short_description="Ko‘rish skriningi, natijalar va klinika qurilmasidan PDF hisobot."
    )
    await bot.set_my_description(
        description=(
            "Okulist AI ilovasi orqali ko‘rish skriningi, profil va natijalarni ko‘ring. "
            "Klinika qurilmasidagi natijani QR orqali PDF shaklida shu chatda olishingiz mumkin. "
            "Bu dastlabki skrining, tibbiy tashxis emas."
        )
    )
    if webapp_url.startswith("https://"):
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(
                text="Okulist AI",
                web_app=WebAppInfo(url=webapp_url),
            )
        )
    avatar_path = Path(__file__).resolve().parent / "bot_avatar.jpg"
    if avatar_path.exists():
        try:
            await bot.set_my_profile_photo(
                photo=InputProfilePhotoStatic(photo=FSInputFile(avatar_path))
            )
        except Exception as exc:
            logger.debug("Skipping set_my_profile_photo: %s", exc)


async def main() -> None:
    settings = get_bot_settings()
    conflict = prod_bot_conflict(settings.webapp_url, __file__, os.environ.get("OKULIST_ALLOW_PROD_BOT"))
    if conflict:
        logger.error(conflict)
        return
    await init_bot_db()
    if not settings.telegram_bot_token:
        logger.warning("TELEGRAM_BOT_TOKEN is empty; bot exiting cleanly until configured.")
        return

    bot = Bot(token=settings.telegram_bot_token)
    me = await bot.get_me()
    await configure_bot_commands(bot, settings.webapp_url)
    logger.info("Connected to @%s (id=%s). Starting polling...", me.username, me.id)
    reminders = asyncio.create_task(followup_loop(bot))
    try:
        await dp.start_polling(bot)
    finally:
        reminders.cancel()


if __name__ == "__main__":
    asyncio.run(main())
