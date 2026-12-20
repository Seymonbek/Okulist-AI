"""FastAPI endpoints for the standalone iPad Hospital Kiosk (Okulist AI Qurilma)."""

from datetime import datetime, timezone
import hashlib
from pathlib import Path
import secrets

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Response, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_db
from app.models import KioskClaimToken, KioskDevice, Session, TestResult, VoiceTrial
from app.schemas import SttCommandResponse
from app.schemas_kiosk import (
    KioskAdminVerifyResponse,
    KioskBootstrapResponse,
    KioskCalibrationUpdateRequest,
    KioskClaimInfo,
    KioskClaimStatusResponse,
    KioskDeviceRegisterRequest,
    KioskDeviceRegisterResponse,
    KioskFinishRequest,
    KioskFinishResponse,
    KioskSessionCreateRequest,
    KioskSessionCreateResponse,
    KioskTestResultOut,
    KioskTestResultSaveRequest,
)
from app.services.kiosk import (
    count_kiosk_sessions,
    derive_claim_pin,
    get_current_kiosk,
    get_kiosk_staging_profile,
    hash_kiosk_secret,
    issue_unique_claim_token,
    upsert_session_test_result,
    verify_kiosk_secret,
)
from app.services.ai_advisor import generate_ai_screening_summary
from app.services.rules import evaluate_session
from app.services.stt import transcribe_command
from app.security import check_rate_limit

router = APIRouter(prefix="/api/kiosk", tags=["kiosk"])


def _build_qr_url(bot_username: str, token: str) -> str:
    clean_bot = bot_username.lstrip("@").strip() or "okulistAI_bot"
    return f"https://t.me/{clean_bot}?start=claim_{token}"


@router.post("/devices/register", response_model=KioskDeviceRegisterResponse, status_code=status.HTTP_201_CREATED)
async def register_kiosk_device(
    body: KioskDeviceRegisterRequest,
    x_kiosk_bootstrap_secret: str | None = Header(default=None, alias="X-Kiosk-Bootstrap-Secret"),
    db: AsyncSession = Depends(get_db),
) -> KioskDeviceRegisterResponse:
    """Provision a new clinic iPad kiosk device (requires KIOSK_BOOTSTRAP_SECRET in production)."""
    cfg = get_settings()
    if cfg.environment == "production":
        if not cfg.kiosk_bootstrap_secret or x_kiosk_bootstrap_secret != cfg.kiosk_bootstrap_secret:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid kiosk bootstrap secret")
    elif cfg.kiosk_bootstrap_secret and x_kiosk_bootstrap_secret != cfg.kiosk_bootstrap_secret:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid kiosk bootstrap secret")

    existing = (
        await db.execute(select(KioskDevice).where(KioskDevice.device_code == body.device_code.strip()))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Device code already registered")

    raw_api_key = body.api_key.strip() if body.api_key else f"okl_{secrets.token_urlsafe(24)}"
    device = KioskDevice(
        device_code=body.device_code.strip(),
        api_key_hash=hash_kiosk_secret(raw_api_key),
        admin_pin_hash=hash_kiosk_secret(body.admin_pin.strip()),
        clinic_name=body.clinic_name.strip(),
        default_lang=body.default_lang,
        px_per_mm=body.px_per_mm,
        distance_mm=body.distance_mm,
        is_active=True,
    )
    db.add(device)
    await db.commit()
    await db.refresh(device)
    return KioskDeviceRegisterResponse(
        id=device.id,
        device_code=device.device_code,
        clinic_name=device.clinic_name,
        api_key=raw_api_key,
        px_per_mm=float(device.px_per_mm),
        distance_mm=device.distance_mm,
        default_lang=device.default_lang,
    )


@router.post("/bootstrap", response_model=KioskBootstrapResponse)
async def bootstrap_kiosk(
    device: KioskDevice = Depends(get_current_kiosk),
    db: AsyncSession = Depends(get_db),
) -> KioskBootstrapResponse:
    """Return calibrated hardware settings, clinic metadata, and daily count for the iPad kiosk."""
    cfg = get_settings()
    device.last_seen_at = datetime.now(timezone.utc)
    await db.commit()
    today_count, _ = await count_kiosk_sessions(db, device.id)
    return KioskBootstrapResponse(
        device_id=device.id,
        device_code=device.device_code,
        clinic_name=device.clinic_name,
        px_per_mm=float(device.px_per_mm),
        distance_mm=device.distance_mm,
        default_lang=device.default_lang,  # type: ignore[arg-type]
        today_count=today_count,
        bot_username=cfg.telegram_bot_username.lstrip("@"),
        api_version=cfg.app_version,
    )


@router.post("/admin/verify", response_model=KioskAdminVerifyResponse)
async def verify_kiosk_admin(
    x_kiosk_admin_pin: str | None = Header(default=None, alias="X-Kiosk-Admin-Pin"),
    device: KioskDevice = Depends(get_current_kiosk),
    db: AsyncSession = Depends(get_db),
) -> KioskAdminVerifyResponse:
    """Verify clinic technician PIN for hidden iPad kiosk calibration panel."""
    if not x_kiosk_admin_pin or not verify_kiosk_secret(x_kiosk_admin_pin.strip(), device.admin_pin_hash):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Noto'g'ri klinika PIN kodi")
    today_count, total_count = await count_kiosk_sessions(db, device.id)
    return KioskAdminVerifyResponse(
        ok=True,
        device_code=device.device_code,
        clinic_name=device.clinic_name,
        today_count=today_count,
        total_count=total_count,
    )


@router.patch("/calibration", response_model=KioskBootstrapResponse)
async def update_kiosk_calibration(
    body: KioskCalibrationUpdateRequest,
    x_kiosk_admin_pin: str | None = Header(default=None, alias="X-Kiosk-Admin-Pin"),
    device: KioskDevice = Depends(get_current_kiosk),
    db: AsyncSession = Depends(get_db),
) -> KioskBootstrapResponse:
    """Update persistent iPad screen calibration and clinic settings from the hidden Admin panel."""
    if not x_kiosk_admin_pin or not verify_kiosk_secret(x_kiosk_admin_pin.strip(), device.admin_pin_hash):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Noto'g'ri klinika PIN kodi")

    if body.px_per_mm is not None:
        device.px_per_mm = body.px_per_mm
    if body.distance_mm is not None:
        device.distance_mm = body.distance_mm
    if body.clinic_name is not None:
        device.clinic_name = body.clinic_name.strip()
    if body.default_lang is not None:
        device.default_lang = body.default_lang
    device.last_seen_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(device)

    cfg = get_settings()
    today_count, _ = await count_kiosk_sessions(db, device.id)
    return KioskBootstrapResponse(
        device_id=device.id,
        device_code=device.device_code,
        clinic_name=device.clinic_name,
        px_per_mm=float(device.px_per_mm),
        distance_mm=device.distance_mm,
        default_lang=device.default_lang,  # type: ignore[arg-type]
        today_count=today_count,
        bot_username=cfg.telegram_bot_username.lstrip("@"),
        api_version=cfg.app_version,
    )


async def _get_kiosk_owned_session(session_id: str, device: KioskDevice, db: AsyncSession) -> Session:
    sess = (
        await db.execute(
            select(Session).where(
                Session.id == session_id,
                Session.kiosk_device_id == device.id,
            )
        )
    ).scalar_one_or_none()
    if not sess:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kiosk session not found")
    return sess


@router.post("/sessions", response_model=KioskSessionCreateResponse, status_code=status.HTTP_201_CREATED)
async def create_kiosk_session(
    body: KioskSessionCreateRequest,
    device: KioskDevice = Depends(get_current_kiosk),
    db: AsyncSession = Depends(get_db),
) -> KioskSessionCreateResponse:
    """Start an anonymous or optionally named patient screening session on the clinic iPad."""
    # Bitta qurilmada real oqim: ~2-3 daqiqada bitta bemor. Bu chegara faqat suiiste'molni to'xtatadi.
    check_rate_limit(f"kiosk_sessions:{device.id}", max_requests=40, window_seconds=600)
    staging_profile = await get_kiosk_staging_profile(db, device)
    eff_distance = body.distance_mm or device.distance_mm
    eff_px_per_mm = body.px_per_mm or float(device.px_per_mm)

    sess = Session(
        profile_id=staging_profile.id,
        org_id=device.org_id,
        kiosk_device_id=device.id,
        session_kind=body.session_kind,
        status="in_progress",
        calibration_method=body.calibration_method,
        lighting_ok=body.lighting_ok,
        distance_mm=eff_distance,
        px_per_mm=eff_px_per_mm,
        input_mode=body.input_mode,
        app_version=body.app_version or "kiosk-1.0.0",
    )
    db.add(sess)
    await db.flush()

    # Record lightweight patient metadata inside survey test result so staging profile never leaks across patients
    meta_payload = {
        "source": "kiosk_intake",
        "patient_name": body.patient_name.strip()[:80] if body.patient_name else None,
        "uses_glasses": body.uses_glasses,
        "lang": body.lang,
    }
    db.add(
        TestResult(
            session_id=sess.id,
            test_code="kiosk_meta",
            eye="OU",
            distance_mm=eff_distance,
            payload=meta_payload,
            score=None,
            severity=None,
        )
    )

    device.last_seen_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(sess)

    return KioskSessionCreateResponse(
        session_id=sess.id,
        device_code=device.device_code,
        clinic_name=device.clinic_name,
        distance_mm=eff_distance,
        px_per_mm=eff_px_per_mm,
        started_at=sess.started_at,
    )


@router.post("/sessions/{session_id}/results", response_model=KioskTestResultOut)
async def save_kiosk_test_result(
    session_id: str,
    body: KioskTestResultSaveRequest,
    device: KioskDevice = Depends(get_current_kiosk),
    db: AsyncSession = Depends(get_db),
) -> KioskTestResultOut:
    """Save normalized acuity, color, or survey results for an active kiosk session."""
    sess = await _get_kiosk_owned_session(session_id, device, db)
    record = await upsert_session_test_result(
        db=db,
        sess=sess,
        test_code=body.test_code,
        eye=body.eye,
        distance_mm=body.distance_mm,
        payload=body.payload,
        raw_score=body.score,
    )
    return KioskTestResultOut(
        id=record.id,
        session_id=record.session_id,
        test_code=record.test_code,
        eye=record.eye,
        distance_mm=record.distance_mm,
        payload=record.payload,
        score=record.score,
        severity=record.severity,
        created_at=record.created_at,
    )


@router.post("/sessions/{session_id}/finish", response_model=KioskFinishResponse)
async def finish_kiosk_session(
    session_id: str,
    body: KioskFinishRequest,
    device: KioskDevice = Depends(get_current_kiosk),
    db: AsyncSession = Depends(get_db),
) -> KioskFinishResponse:
    """Finalize kiosk screening, run clinical rules engine, and mint single-use Telegram QR claim token."""
    sess = await _get_kiosk_owned_session(session_id, device, db)
    res_rows = (await db.execute(select(TestResult).where(TestResult.session_id == sess.id))).scalars().all()

    meta_row = next((r for r in res_rows if r.test_code == "kiosk_meta"), None)
    patient_label = (meta_row.payload or {}).get("patient_name") if meta_row else None
    uses_glasses = (meta_row.payload or {}).get("uses_glasses") if meta_row else None

    results_list = [
        {
            "test_code": r.test_code,
            "eye": r.eye,
            "payload": r.payload,
            "score": r.score,
            "severity": r.severity,
        }
        for r in res_rows
        if r.test_code not in ("kiosk_meta", "kiosk_ai")
    ]

    saved_eyes = {
        r["eye"] for r in results_list
        if r["test_code"] in ("va", "va_letters") and (r.get("score") or {}).get("logmar") is not None
    }
    letters_incomplete = body.letters_incomplete or not {"OD", "OS"}.issubset(saved_eyes)

    evaluation = evaluate_session(
        results=results_list,
        lang=body.lang,
        age_years=None,
        emergency_flags=body.emergency_flags,
        session_kind=sess.session_kind,
        calibration_method=sess.calibration_method,
        force_incomplete=letters_incomplete,
    )

    if meta_row:
        meta_row.payload = {
            **(meta_row.payload or {}),
            "emergency_flags": body.emergency_flags,
            "finish_lang": body.lang,
            "letters_incomplete": letters_incomplete,
        }
        await db.flush()

    if not sess.finished_at or sess.status not in ("completed", "incomplete", "invalid"):
        sess.overall = evaluation.overall
        sess.status = evaluation.status
        sess.rule_version = evaluation.rule_version
        sess.clinical_review_status = evaluation.clinical_review_status
        sess.finished_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(sess)

    existing_ai = next((r for r in res_rows if r.test_code == "kiosk_ai"), None)
    if existing_ai and existing_ai.payload:
        ai_explanation = str(existing_ai.payload.get("ai_explanation") or "")
        ai_source = str(existing_ai.payload.get("ai_source") or "local")
    else:
        extra_tests = [r for r in results_list if r["test_code"] not in ("va", "va_letters", "survey")]
        ai_explanation, ai_source = await generate_ai_screening_summary(
            patient_name=patient_label or "",
            age_years=None,
            overall=evaluation.overall,
            eye_metrics=evaluation.eye_metrics,
            extra_tests=extra_tests,
            survey={"uses_glasses": uses_glasses} if uses_glasses is not None else {},
            lang=body.lang,
            allow_external_ai=True,
        )
        db.add(
            TestResult(
                session_id=sess.id,
                test_code="kiosk_ai",
                eye="OU",
                distance_mm=sess.distance_mm,
                payload={"ai_explanation": ai_explanation, "ai_source": ai_source},
                score=None,
                severity=None,
            )
        )
        await db.commit()

    claim = await issue_unique_claim_token(
        db=db,
        sess=sess,
        device=device,
        patient_label=patient_label,
        uses_glasses=uses_glasses,
    )

    cfg = get_settings()
    bot_username = cfg.telegram_bot_username.lstrip("@") or "okulistAI_bot"
    return KioskFinishResponse(
        session_id=sess.id,
        clinic_name=device.clinic_name,
        overall=evaluation.overall,
        status=evaluation.status,
        disclaimer=evaluation.disclaimer,
        summary_text=evaluation.summary_text,
        ai_explanation=ai_explanation,
        ai_source=ai_source,
        doctor_review_required=evaluation.doctor_review_required,
        eye_metrics=evaluation.eye_metrics,
        cards=evaluation.cards,
        finished_at=sess.finished_at or datetime.now(timezone.utc),
        claim=KioskClaimInfo(
            token=claim.token,
            short_code=claim.short_code,
            pin=derive_claim_pin(claim.token, device.api_key_hash),
            qr_url=_build_qr_url(bot_username, claim.token),
            bot_username=bot_username,
            expires_at=claim.expires_at,
        ),
    )


@router.get("/claim-status/{token}", response_model=KioskClaimStatusResponse)
async def get_kiosk_claim_status(
    token: str,
    device: KioskDevice = Depends(get_current_kiosk),
    db: AsyncSession = Depends(get_db),
) -> KioskClaimStatusResponse:
    """Poll whether the patient has scanned the QR code in Telegram and claimed their PDF."""
    claim = (
        await db.execute(
            select(KioskClaimToken).where(
                KioskClaimToken.token == token.strip(),
                KioskClaimToken.kiosk_device_id == device.id,
            )
        )
    ).scalar_one_or_none()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim token not found")

    return KioskClaimStatusResponse(
        token=claim.token,
        short_code=claim.short_code,
        claimed=claim.claimed_at is not None,
        delivered=claim.pdf_sent_at is not None,
        claimed_at=claim.claimed_at,
        expires_at=claim.expires_at,
    )


@router.post("/stt/command", response_model=SttCommandResponse)
async def kiosk_stt_command(
    audio: UploadFile = File(...),
    vocab: str = Form("letters"),
    lang: str | None = Form(None),
    session_id: str | None = Form(None),
    expected: str | None = Form(None),
    device: KioskDevice = Depends(get_current_kiosk),
    db: AsyncSession = Depends(get_db),
) -> SttCommandResponse:
    """Kiosk-authenticated voice recognition wrapper forwarding audio chunks to local Whisper STT."""
    # Bir harfga bitta so'rov: daqiqasiga 150 tadan ko'pi real foydalanish emas (Whisper/Gemini resursini himoya)
    check_rate_limit(f"kiosk_stt:{device.id}", max_requests=150, window_seconds=60)
    if vocab not in ("directions", "digits", "letters", "sivtsev"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported vocab")

    audio_bytes = await audio.read()
    if len(audio_bytes) > 512_000:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Audio chunk exceeds 500 KB limit",
        )

    stt_res = await run_in_threadpool(transcribe_command, audio_bytes, vocab, lang)

    if session_id:
        try:
            sess = await _get_kiosk_owned_session(session_id, device, db)
            db.add(
                VoiceTrial(
                    session_id=sess.id,
                    expected=expected,
                    recognized=stt_res.label,
                    confidence=stt_res.confidence,
                    engine=stt_res.engine,
                    latency_ms=stt_res.latency_ms,
                    fallback_used=stt_res.label is None,
                )
            )
            await db.commit()
        except Exception:
            await db.rollback()

    return SttCommandResponse(
        label=stt_res.label,
        confidence=stt_res.confidence,
        raw_transcript=stt_res.raw_transcript,
        engine=stt_res.engine,
        latency_ms=stt_res.latency_ms,
    )


_TTS_CACHE_DIR = Path(__file__).resolve().parent / "data" / "tts_cache"


@router.get("/tts")
async def kiosk_tts_speech(
    text: str,
    lang: str = "uz-latn",
) -> Response:
    """Synthesize clear Uzbek/Russian neural speech via edge-tts with local disk caching."""
    clean_text = text.strip()[:360]
    if not clean_text:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty text")

    voice = "ru-RU-DmitryNeural" if lang == "ru" else "uz-UZ-MadinaNeural"
    cache_key = hashlib.sha256(f"{voice}:{clean_text}".encode("utf-8")).hexdigest()[:24]
    _TTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = _TTS_CACHE_DIR / f"{cache_key}.mp3"

    if not cache_file.exists():
        # Endpoint audio teg orqali chaqiriladi (kalit yuborib bo'lmaydi): yangi sintezni global cheklaymiz,
        # keshdagi javoblar cheklanmaydi. Yo'riqnomalar oldindan yozilgan mp3, bu faqat dinamik matn uchun.
        check_rate_limit("kiosk_tts_synth", max_requests=120, window_seconds=3600)

    if cache_file.exists():
        return Response(
            content=cache_file.read_bytes(),
            media_type="audio/mpeg",
            headers={"Cache-Control": "public, max-age=604800"},
        )

    try:
        import edge_tts

        buf = bytearray()
        comm = edge_tts.Communicate(text=clean_text, voice=voice, rate="-5%")
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                buf.extend(chunk["data"])
        audio_bytes = bytes(buf)
        if not audio_bytes:
            raise RuntimeError("Empty TTS stream")
        cache_file.write_bytes(audio_bytes)
        return Response(
            content=audio_bytes,
            media_type="audio/mpeg",
            headers={"Cache-Control": "public, max-age=604800"},
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"TTS unavailable: {exc}",
        ) from exc
