"""Modular FastAPI routes for Faza 1, 3, 5, 6, 7, 8 (Locations, Consents, AI Chat, Doctor Portal, Care Chat)."""

from datetime import datetime, timedelta, timezone
import hmac
import html
import json
import os
from typing import Any

import httpx

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import create_access_token, get_current_user
from app.config import get_settings
from app.db import get_db
from app.models import (
    AccessAudit,
    AiConversation,
    AiMessage,
    CareMessage,
    CareRelationship,
    CareThread,
    ClinicalReview,
    Consent,
    DoctorAccount,
    DoctorArea,
    ExerciseCatalog,
    EyeExerciseLog,
    KioskDevice,
    Location,
    Profile,
    Session,
    TestResult,
    User,
)
from app.schemas import (
    AccessAuditOut,
    AiChatCreateRequest,
    AiChatMessageRequest,
    AiConversationOut,
    AiMessageOut,
    AuthTelegramResponse,
    CareMessageCreateRequest,
    CareMessageOut,
    CareRelationshipOut,
    CareRequestCreate,
    CareThreadCreateRequest,
    CareThreadOut,
    ClinicalReviewOut,
    ClinicalReviewUpsertRequest,
    ConsentGrantRequest,
    ConsentOut,
    DoctorAreaAssignRequest,
    DoctorPatientDetailOut,
    DoctorPatientListItem,
    DoctorSummaryOut,
    DoctorVerifyRequest,
    ExerciseCatalogOut,
    HistorySessionItem,
    LocationOut,
    ProfileOut,
    UserOut,
)
from app.security import (
    assert_doctor_can_access_profile,
    check_rate_limit,
    get_verified_doctor_for_user,
    has_active_consent,
    record_access_audit,
    require_user_role,
)
from app.services.ai_advisor import build_doctor_evidence_draft, reply_patient_ai_chat
from app.services.ai_providers import product_help
from app.services.catalog import (
    ensure_seed_default_reviewer,
    ensure_seed_exercises,
    ensure_seed_locations,
)
from app.services.emailer import send_clinical_review_email

router = APIRouter()


async def _owned_profile(profile_id: str, user: User, db: AsyncSession) -> Profile:
    prof = (
        await db.execute(
            select(Profile).where(Profile.id == profile_id, Profile.user_id == user.id)
        )
    ).scalar_one_or_none()
    if not prof:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profil topilmadi")
    return prof


async def _location_label(prof: Profile, db: AsyncSession) -> str | None:
    ids = [x for x in (prof.region_id, prof.district_id, prof.mahalla_id) if x]
    if not ids:
        return None
    locs = {
        l.id: l.name_uz
        for l in (await db.execute(select(Location).where(Location.id.in_(ids)))).scalars().all()
    }
    parts = [locs.get(i) for i in (prof.region_id, prof.district_id, prof.mahalla_id) if locs.get(i)]
    return " → ".join(parts) if parts else None


async def _build_completed_session_context(profile_id: str, db: AsyncSession) -> list[dict[str, Any]]:
    sessions = (
        await db.execute(
            select(Session)
            .where(Session.profile_id == profile_id, Session.status == "completed", Session.finished_at.is_not(None))
            .order_by(Session.finished_at.desc())
            .limit(10)
        )
    ).scalars().all()
    if not sessions:
        return []

    sess_ids = [s.id for s in sessions]
    res_rows = (
        await db.execute(select(TestResult).where(TestResult.session_id.in_(sess_ids)))
    ).scalars().all()
    by_sess: dict[str, list[TestResult]] = {}
    for r in res_rows:
        by_sess.setdefault(r.session_id, []).append(r)

    out = []
    for s in sessions:
        eye_metrics = {}
        color_summary = None
        for r in by_sess.get(s.id, []):
            if r.test_code in ("va", "va_letters") and r.eye in ("OD", "OS"):
                eye_metrics[r.eye] = r.score or {}
            elif r.test_code == "color":
                color_summary = r.payload or r.score or {}
        dt = s.finished_at or s.started_at
        out.append({
            "session_id": s.id,
            "date": dt.strftime("%Y-%m-%d %H:%M"),
            "session_kind": s.session_kind,
            "status": s.status,
            "calibration_method": s.calibration_method,
            "overall": s.overall,
            "eye_metrics": eye_metrics,
            "color_summary": color_summary,
        })
    return out


# --- Faza 1: Structured Uzbekistan Locations, Granular Consents, Data Export ---

@router.get("/api/locations", response_model=list[LocationOut])
async def list_locations(
    level: str | None = None,
    parent_id: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> list[LocationOut]:
    await ensure_seed_locations(db)
    q = select(Location).where(Location.is_active.is_(True))
    if level:
        q = q.where(Location.level == level)
    if parent_id:
        q = q.where(Location.parent_id == parent_id)
    q = q.order_by(Location.name_uz.asc())
    rows = (await db.execute(q)).scalars().all()
    return [
        LocationOut(
            id=r.id,
            parent_id=r.parent_id,
            level=r.level,
            code=r.code,
            name_uz=r.name_uz,
            name_ru=r.name_ru,
            is_active=r.is_active,
        )
        for r in rows
    ]


@router.get("/api/consents/{profile_id}", response_model=list[ConsentOut])
async def list_consents(
    profile_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ConsentOut]:
    await _owned_profile(profile_id, user, db)
    rows = (
        await db.execute(
            select(Consent)
            .where(Consent.profile_id == profile_id)
            .order_by(Consent.granted_at.desc())
        )
    ).scalars().all()
    return [
        ConsentOut(
            id=c.id,
            profile_id=c.profile_id,
            consent_type=c.consent_type,
            version=c.version,
            scope=c.scope,
            granted_at=c.granted_at,
            revoked_at=c.revoked_at,
        )
        for c in rows
    ]


@router.post("/api/consents/{profile_id}", response_model=ConsentOut, status_code=status.HTTP_201_CREATED)
async def grant_consent(
    profile_id: str,
    body: ConsentGrantRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ConsentOut:
    await _owned_profile(profile_id, user, db)
    existing = (
        await db.execute(
            select(Consent).where(
                Consent.profile_id == profile_id,
                Consent.consent_type == body.consent_type,
                Consent.revoked_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if existing:
        return ConsentOut(
            id=existing.id,
            profile_id=existing.profile_id,
            consent_type=existing.consent_type,
            version=existing.version,
            scope=existing.scope,
            granted_at=existing.granted_at,
            revoked_at=existing.revoked_at,
        )
    c = Consent(
        profile_id=profile_id,
        granted_by_user_id=user.id,
        consent_type=body.consent_type,
        version=body.version,
        scope=body.scope,
    )
    db.add(c)
    await db.commit()
    await db.refresh(c)
    return ConsentOut(
        id=c.id,
        profile_id=c.profile_id,
        consent_type=c.consent_type,
        version=c.version,
        scope=c.scope,
        granted_at=c.granted_at,
        revoked_at=c.revoked_at,
    )


@router.delete("/api/consents/{profile_id}/{consent_type}", response_model=dict)
async def revoke_consent(
    profile_id: str,
    consent_type: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    await _owned_profile(profile_id, user, db)
    now = datetime.now(timezone.utc)
    rows = (
        await db.execute(
            select(Consent).where(
                Consent.profile_id == profile_id,
                Consent.consent_type == consent_type,
                Consent.revoked_at.is_(None),
            )
        )
    ).scalars().all()
    for c in rows:
        c.revoked_at = now

    # Immediate cascade stop for doctor_access revocation (Faza 1 & Faza 6)
    if consent_type == "doctor_access":
        rels = (
            await db.execute(
                select(CareRelationship).where(
                    CareRelationship.profile_id == profile_id,
                    CareRelationship.status == "active",
                )
            )
        ).scalars().all()
        for r in rels:
            r.status = "revoked"
            r.revoked_at = now

    await record_access_audit(
        db, user.id, user.role, profile_id, "revoke_consent", consent_type, "allowed"
    )
    await db.commit()
    return {"status": "revoked", "consent_type": consent_type}


@router.get("/api/me/export")
async def export_my_data(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Export all personal data belonging strictly to the authenticated user (LexUZ data portability)."""
    profiles = (
        await db.execute(select(Profile).where(Profile.user_id == user.id))
    ).scalars().all()
    prof_ids = [p.id for p in profiles]
    sessions = []
    exercises = []
    consents = []
    if prof_ids:
        sessions = (
            await db.execute(select(Session).where(Session.profile_id.in_(prof_ids)))
        ).scalars().all()
        exercises = (
            await db.execute(select(EyeExerciseLog).where(EyeExerciseLog.profile_id.in_(prof_ids)))
        ).scalars().all()
        consents = (
            await db.execute(select(Consent).where(Consent.profile_id.in_(prof_ids)))
        ).scalars().all()

    return {
        "user": {
            "id": user.id,
            "telegram_id": user.telegram_id,
            "phone": user.phone,
            "lang": user.lang,
            "role": user.role,
            "created_at": user.created_at.isoformat(),
        },
        "profiles": [
            {
                "id": p.id,
                "display_name": p.display_name,
                "birth_year": p.birth_year,
                "uses_glasses": p.uses_glasses,
                "is_minor": p.is_minor,
                "guardian_name": p.guardian_name,
            }
            for p in profiles
        ],
        "consents": [
            {
                "consent_type": c.consent_type,
                "version": c.version,
                "granted_at": c.granted_at.isoformat(),
                "revoked_at": c.revoked_at.isoformat() if c.revoked_at else None,
            }
            for c in consents
        ],
        "sessions": [
            {
                "id": s.id,
                "session_kind": s.session_kind,
                "status": s.status,
                "overall": s.overall,
                "started_at": s.started_at.isoformat(),
                "finished_at": s.finished_at.isoformat() if s.finished_at else None,
            }
            for s in sessions
        ],
        "eye_exercise_logs": [
            {
                "exercise_code": e.exercise_code,
                "duration_seconds": e.duration_seconds,
                "completed_at": e.completed_at.isoformat(),
            }
            for e in exercises
        ],
    }


# --- Faza 3: Versioned Exercise Catalog ---

@router.get("/api/exercises/catalog", response_model=list[ExerciseCatalogOut])
async def get_exercise_catalog(db: AsyncSession = Depends(get_db)) -> list[ExerciseCatalogOut]:
    await ensure_seed_exercises(db)
    rows = (await db.execute(select(ExerciseCatalog))).scalars().all()
    return [
        ExerciseCatalogOut(
            code=r.code,
            version=r.version,
            clinical_status=r.clinical_status,
            title_uz=r.title_uz,
            title_ru=r.title_ru,
            benefit_uz=r.benefit_uz,
            benefit_ru=r.benefit_ru,
            duration_seconds=r.duration_seconds,
            steps_uz=r.steps_uz,
            steps_ru=r.steps_ru,
        )
        for r in rows
    ]


# --- Faza 5: Evidence-Grounded Patient AI Chat ---

@router.get("/api/me/ai-chat", response_model=list[AiConversationOut])
async def list_ai_conversations(
    profile_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AiConversationOut]:
    await _owned_profile(profile_id, user, db)
    rows = (
        await db.execute(
            select(AiConversation)
            .where(AiConversation.profile_id == profile_id)
            .order_by(AiConversation.created_at.desc())
        )
    ).scalars().all()
    return [
        AiConversationOut(
            id=c.id, profile_id=c.profile_id, purpose=c.purpose, created_at=c.created_at
        )
        for c in rows
    ]


@router.post("/api/me/ai-chat", response_model=AiConversationOut, status_code=status.HTTP_201_CREATED)
async def create_ai_conversation(
    body: AiChatCreateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AiConversationOut:
    await _owned_profile(body.profile_id, user, db)
    conv = AiConversation(profile_id=body.profile_id, purpose="patient_qa")
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return AiConversationOut(
        id=conv.id, profile_id=conv.profile_id, purpose=conv.purpose, created_at=conv.created_at
    )


@router.get("/api/me/ai-chat/{conv_id}/messages", response_model=list[AiMessageOut])
async def get_ai_chat_messages(
    conv_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AiMessageOut]:
    conv = (
        await db.execute(
            select(AiConversation)
            .join(Profile, AiConversation.profile_id == Profile.id)
            .where(AiConversation.id == conv_id, Profile.user_id == user.id)
        )
    ).scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Suhbat topilmadi")

    msgs = (
        await db.execute(
            select(AiMessage)
            .where(AiMessage.conversation_id == conv.id)
            .order_by(AiMessage.created_at.asc())
        )
    ).scalars().all()
    return [
        AiMessageOut(
            id=m.id,
            conversation_id=m.conversation_id,
            role=m.role,
            body=m.body,
            source_session_ids=m.source_session_ids,
            model_version=m.model_version,
            safety_status=m.safety_status,
            created_at=m.created_at,
        )
        for m in msgs
    ]


@router.post("/api/me/ai-chat/{conv_id}/messages", response_model=AiMessageOut)
async def send_ai_chat_message(
    conv_id: str,
    body: AiChatMessageRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AiMessageOut:
    check_rate_limit(f"ai_chat:{user.id}", max_requests=20, window_seconds=60)

    conv = (
        await db.execute(
            select(AiConversation)
            .join(Profile, AiConversation.profile_id == Profile.id)
            .where(AiConversation.id == conv_id, Profile.user_id == user.id)
        )
    ).scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Suhbat topilmadi")

    prev_rows = (
        await db.execute(
            select(AiMessage)
            .where(AiMessage.conversation_id == conv.id)
            .order_by(AiMessage.created_at.desc())
            .limit(6)
        )
    ).scalars().all()
    history = [{"role": m.role, "body": m.body} for m in reversed(prev_rows)]

    clean_user_msg = html.escape(body.message.strip(), quote=False)
    db.add(
        AiMessage(
            conversation_id=conv.id,
            role="user",
            body=clean_user_msg,
            source_session_ids=[],
            model_version="user_input",
            safety_status="safe",
        )
    )
    await db.flush()

    sessions_ctx = await _build_completed_session_context(conv.profile_id, db)
    allow_external = await has_active_consent(db, conv.profile_id, "external_ai")
    reply_text, src_ids, model_ver, safety_status = await reply_patient_ai_chat(
        user_message=clean_user_msg,
        completed_sessions_context=sessions_ctx,
        lang=user.lang,
        allow_external_ai=allow_external,
        history=history,
    )

    ai_msg = AiMessage(
        conversation_id=conv.id,
        role="assistant",
        body=reply_text,
        source_session_ids=src_ids,
        model_version=model_ver,
        safety_status=safety_status,
    )
    db.add(ai_msg)
    await record_access_audit(
        db, user.id, user.role, conv.profile_id, "ai_chat_reply", f"safety:{safety_status}", "allowed"
    )
    await db.commit()
    await db.refresh(ai_msg)
    return AiMessageOut(
        id=ai_msg.id,
        conversation_id=ai_msg.conversation_id,
        role=ai_msg.role,
        body=ai_msg.body,
        source_session_ids=ai_msg.source_session_ids,
        model_version=ai_msg.model_version,
        safety_status=ai_msg.safety_status,
        created_at=ai_msg.created_at,
    )


@router.delete("/api/me/ai-chat/{conv_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_ai_conversation(
    conv_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    conv = (
        await db.execute(
            select(AiConversation)
            .join(Profile, AiConversation.profile_id == Profile.id)
            .where(AiConversation.id == conv_id, Profile.user_id == user.id)
        )
    ).scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Suhbat topilmadi")
    await db.delete(conv)
    await db.commit()


# --- Faza 6: Admin Doctor Verification, Area Assignment, & Patient Care Bonding ---

@router.post("/api/admin/doctors/verify", response_model=DoctorSummaryOut)
async def admin_verify_doctor(
    body: DoctorVerifyRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DoctorSummaryOut:
    require_user_role(user, ["platform_admin", "clinic_admin"])
    target_user = (await db.execute(select(User).where(User.id == body.user_id))).scalar_one_or_none()
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Foydalanuvchi topilmadi")

    if body.verification_status == "verified":
        target_user.role = "doctor"
    elif target_user.role == "doctor" and body.verification_status == "suspended":
        target_user.role = "patient"

    doc = (
        await db.execute(select(DoctorAccount).where(DoctorAccount.user_id == target_user.id))
    ).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if not doc:
        doc = DoctorAccount(
            user_id=target_user.id,
            full_name=body.full_name,
            specialty=body.specialty,
            license_reference=body.license_reference,
            verification_status=body.verification_status,
            organization_id=body.organization_id,
            verified_at=now if body.verification_status == "verified" else None,
        )
        db.add(doc)
    else:
        doc.full_name = body.full_name
        doc.specialty = body.specialty
        doc.license_reference = body.license_reference
        doc.verification_status = body.verification_status
        doc.organization_id = body.organization_id
        if body.verification_status == "verified":
            doc.verified_at = now

    await record_access_audit(
        db, user.id, user.role, None, "verify_doctor", f"target={target_user.id}:{body.verification_status}", "allowed"
    )
    await db.commit()
    await db.refresh(doc)
    return DoctorSummaryOut(
        id=doc.id,
        user_id=doc.user_id,
        full_name=doc.full_name,
        specialty=doc.specialty,
        verification_status=doc.verification_status,
        areas=[],
    )


@router.post("/api/admin/doctors/{doctor_id}/areas", response_model=dict)
async def admin_assign_doctor_area(
    doctor_id: str,
    body: DoctorAreaAssignRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    require_user_role(user, ["platform_admin", "clinic_admin"])
    doc = (await db.execute(select(DoctorAccount).where(DoctorAccount.id == doctor_id))).scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shifokor topilmadi")

    reg = (await db.execute(select(Location).where(Location.id == body.region_id, Location.level == "region"))).scalar_one_or_none()
    if not reg:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Noto'g'ri region_id")
    if body.district_id:
        dist = (
            await db.execute(
                select(Location).where(
                    Location.id == body.district_id, Location.level == "district", Location.parent_id == body.region_id
                )
            )
        ).scalar_one_or_none()
        if not dist:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Tuman viloyatga mos emas")
    if body.mahalla_id:
        mah = (
            await db.execute(
                select(Location).where(
                    Location.id == body.mahalla_id, Location.level == "mahalla", Location.parent_id == body.district_id
                )
            )
        ).scalar_one_or_none()
        if not mah:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Mahalla tumanga mos emas")

    area = DoctorArea(
        doctor_id=doc.id,
        region_id=body.region_id,
        district_id=body.district_id,
        mahalla_id=body.mahalla_id,
    )
    db.add(area)
    await db.commit()
    return {"status": "assigned", "area_id": area.id}


@router.get("/api/doctors/available", response_model=list[DoctorSummaryOut])
async def list_available_doctors(
    region_id: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> list[DoctorSummaryOut]:
    docs = (
        await db.execute(
            select(DoctorAccount).where(DoctorAccount.verification_status == "verified")
        )
    ).scalars().all()
    out: list[DoctorSummaryOut] = []
    for d in docs:
        areas = (
            await db.execute(select(DoctorArea).where(DoctorArea.doctor_id == d.id))
        ).scalars().all()
        is_global_reviewer = d.license_reference == "OKL-TEKSHIRUVCHI-01"
        if region_id and not is_global_reviewer and not any(a.region_id == region_id for a in areas):
            continue
        loc_ids = [x for a in areas for x in (a.region_id, a.district_id, a.mahalla_id) if x]
        loc_map = {}
        if loc_ids:
            loc_map = {
                l.id: l.name_uz
                for l in (await db.execute(select(Location).where(Location.id.in_(loc_ids)))).scalars().all()
            }
        area_labels = [
            " → ".join(
                filter(None, [loc_map.get(a.region_id), loc_map.get(a.district_id or ""), loc_map.get(a.mahalla_id or "")])
            )
            for a in areas
        ]
        if is_global_reviewer and not area_labels:
            area_labels = ["Barcha hududlar"]
        out.append(
            DoctorSummaryOut(
                id=d.id,
                user_id=d.user_id,
                full_name=d.full_name,
                specialty=d.specialty,
                verification_status=d.verification_status,
                areas=area_labels,
            )
        )
    return out


@router.post("/api/care/request", response_model=CareRelationshipOut, status_code=status.HTTP_201_CREATED)
async def request_doctor_care(
    body: CareRequestCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CareRelationshipOut:
    """Patient explicitly grants access to a verified doctor and activates a CareRelationship."""
    await _owned_profile(body.profile_id, user, db)
    doc = (
        await db.execute(
            select(DoctorAccount).where(
                DoctorAccount.id == body.doctor_id,
                DoctorAccount.verification_status == "verified",
            )
        )
    ).scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tasdiqlangan shifokor topilmadi")

    # Ensure active doctor_access consent exists
    if not await has_active_consent(db, body.profile_id, "doctor_access"):
        db.add(
            Consent(
                profile_id=body.profile_id,
                granted_by_user_id=user.id,
                consent_type="doctor_access",
                version="1.0",
                scope=f"doctor:{doc.id}",
            )
        )
        await db.flush()

    existing = (
        await db.execute(
            select(CareRelationship).where(
                CareRelationship.doctor_id == doc.id,
                CareRelationship.profile_id == body.profile_id,
                CareRelationship.status == "active",
            )
        )
    ).scalar_one_or_none()
    if existing:
        rel = existing
    else:
        rel = CareRelationship(
            doctor_id=doc.id,
            profile_id=body.profile_id,
            status="active",
            source=body.source,
        )
        db.add(rel)
        await db.flush()

    # Auto-ensure open CareThread
    thread = (
        await db.execute(
            select(CareThread).where(
                CareThread.profile_id == body.profile_id,
                CareThread.doctor_id == doc.id,
                CareThread.status != "closed",
            )
        )
    ).scalar_one_or_none()
    if not thread:
        db.add(
            CareThread(
                profile_id=body.profile_id,
                doctor_id=doc.id,
                relationship_id=rel.id,
                status="open",
            )
        )

    await record_access_audit(
        db, user.id, user.role, body.profile_id, "grant_doctor_access", f"doctor={doc.id}", "allowed"
    )
    await db.commit()
    await db.refresh(rel)
    return CareRelationshipOut(
        id=rel.id,
        doctor_id=doc.id,
        doctor_name=doc.full_name,
        doctor_specialty=doc.specialty,
        profile_id=rel.profile_id,
        status=rel.status,
        source=rel.source,
        created_at=rel.created_at,
        revoked_at=rel.revoked_at,
    )


@router.get("/api/care/relationships/{profile_id}", response_model=list[CareRelationshipOut])
async def list_patient_care_relationships(
    profile_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[CareRelationshipOut]:
    await _owned_profile(profile_id, user, db)
    rows = (
        await db.execute(
            select(CareRelationship, DoctorAccount)
            .join(DoctorAccount, CareRelationship.doctor_id == DoctorAccount.id)
            .where(CareRelationship.profile_id == profile_id)
            .order_by(CareRelationship.created_at.desc())
        )
    ).all()
    return [
        CareRelationshipOut(
            id=r.id,
            doctor_id=d.id,
            doctor_name=d.full_name,
            doctor_specialty=d.specialty,
            profile_id=r.profile_id,
            status=r.status,
            source=r.source,
            created_at=r.created_at,
            revoked_at=r.revoked_at,
        )
        for r, d in rows
    ]


@router.delete("/api/care/relationships/{relationship_id}", response_model=dict)
async def revoke_care_relationship(
    relationship_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    row = (
        await db.execute(
            select(CareRelationship, Profile)
            .join(Profile, CareRelationship.profile_id == Profile.id)
            .where(CareRelationship.id == relationship_id, Profile.user_id == user.id)
        )
    ).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Biriktirish topilmadi")
    rel, _ = row
    rel.status = "revoked"
    rel.revoked_at = datetime.now(timezone.utc)
    await record_access_audit(
        db, user.id, user.role, rel.profile_id, "revoke_care_relationship", f"doctor={rel.doctor_id}", "allowed"
    )
    await db.commit()
    return {"status": "revoked"}


@router.get("/api/me/access-audit/{profile_id}", response_model=list[AccessAuditOut])
async def list_patient_access_audit(
    profile_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AccessAuditOut]:
    await _owned_profile(profile_id, user, db)
    rows = (
        await db.execute(
            select(AccessAudit)
            .where(AccessAudit.profile_id == profile_id)
            .order_by(AccessAudit.created_at.desc())
            .limit(40)
        )
    ).scalars().all()
    return [
        AccessAuditOut(
            id=a.id,
            actor_user_id=a.actor_user_id,
            actor_role=a.actor_role,
            action=a.action,
            reason=a.reason,
            outcome=a.outcome,
            created_at=a.created_at,
        )
        for a in rows
    ]


# --- Faza 7: Verified Doctor Portal, Aggregated Territory Stats, Trends & Reviews ---

@router.get("/api/doctor/me", response_model=DoctorSummaryOut)
async def get_doctor_me(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DoctorSummaryOut:
    doc = await get_verified_doctor_for_user(db, user)
    areas = (await db.execute(select(DoctorArea).where(DoctorArea.doctor_id == doc.id))).scalars().all()
    loc_ids = [x for a in areas for x in (a.region_id, a.district_id, a.mahalla_id) if x]
    loc_map = {}
    if loc_ids:
        loc_map = {
            l.id: l.name_uz
            for l in (await db.execute(select(Location).where(Location.id.in_(loc_ids)))).scalars().all()
        }
    return DoctorSummaryOut(
        id=doc.id,
        user_id=doc.user_id,
        full_name=doc.full_name,
        specialty=doc.specialty,
        verification_status=doc.verification_status,
        areas=[
            " → ".join(
                filter(None, [loc_map.get(a.region_id), loc_map.get(a.district_id or ""), loc_map.get(a.mahalla_id or "")])
            )
            for a in areas
        ],
    )


@router.get("/api/doctor/area-stats")
async def get_doctor_area_stats(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """K-anonymized aggregate stats for doctor's assigned region/mahalla (< 10 suppressed)."""
    doc = await get_verified_doctor_for_user(db, user)
    areas = (await db.execute(select(DoctorArea).where(DoctorArea.doctor_id == doc.id))).scalars().all()
    region_ids = [a.region_id for a in areas]
    if not region_ids:
        return {"total_screenings": 0, "privacy_locked": True, "min_group": 10}

    prof_ids = [
        row[0]
        for row in (await db.execute(select(Profile.id).where(Profile.region_id.in_(region_ids)))).all()
    ]
    if not prof_ids:
        return {"total_screenings": 0, "privacy_locked": True, "min_group": 10}

    sess_rows = (
        await db.execute(
            select(Session).where(Session.profile_id.in_(prof_ids), Session.status == "completed")
        )
    ).scalars().all()
    total = len(sess_rows)
    if total < 10:
        return {"total_screenings": total, "privacy_locked": True, "min_group": 10}

    counts = {"green": 0, "yellow": 0, "red": 0, "emergency": 0}
    for s in sess_rows:
        if s.overall in counts:
            counts[s.overall] += 1
    return {
        "total_screenings": total,
        "privacy_locked": False,
        "min_group": 10,
        **counts,
    }


@router.get("/api/doctor/patients", response_model=list[DoctorPatientListItem])
async def list_doctor_patients(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[DoctorPatientListItem]:
    """List ONLY patients with an active CareRelationship AND active doctor_access Consent."""
    doc = await get_verified_doctor_for_user(db, user)
    rels = (
        await db.execute(
            select(CareRelationship, Profile)
            .join(Profile, CareRelationship.profile_id == Profile.id)
            .where(
                CareRelationship.doctor_id == doc.id,
                CareRelationship.status == "active",
                CareRelationship.revoked_at.is_(None),
            )
            .order_by(CareRelationship.created_at.desc())
        )
    ).all()

    items: list[DoctorPatientListItem] = []
    for _, prof in rels:
        if not await has_active_consent(db, prof.id, "doctor_access"):
            continue
        sess_rows = (
            await db.execute(
                select(Session)
                .where(Session.profile_id == prof.id, Session.finished_at.is_not(None))
                .order_by(Session.finished_at.desc())
            )
        ).scalars().all()
        latest = sess_rows[0] if sess_rows else None
        rev_status = None
        if latest:
            rev = (
                await db.execute(
                    select(ClinicalReview)
                    .where(ClinicalReview.session_id == latest.id, ClinicalReview.doctor_id == doc.id)
                    .limit(1)
                )
            ).scalar_one_or_none()
            rev_status = rev.review_status if rev else None

        items.append(
            DoctorPatientListItem(
                profile_id=prof.id,
                display_name=prof.display_name or "Bemor",
                location_label=await _location_label(prof, db),
                latest_session_id=latest.id if latest else None,
                latest_overall=latest.overall if latest else None,
                latest_finished_at=latest.finished_at if latest else None,
                review_status=rev_status,
                tests_count=len(sess_rows),
            )
        )
    return items


@router.get("/api/doctor/patients/{profile_id}", response_model=DoctorPatientDetailOut)
async def get_doctor_patient_detail(
    profile_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DoctorPatientDetailOut:
    doc = await get_verified_doctor_for_user(db, user)
    prof = await assert_doctor_can_access_profile(db, doc, profile_id, "view_patient_chart", "doctor_panel")

    sessions = (
        await db.execute(
            select(Session)
            .where(Session.profile_id == prof.id, Session.finished_at.is_not(None))
            .order_by(Session.finished_at.desc())
            .limit(20)
        )
    ).scalars().all()

    sess_ids = [s.id for s in sessions]
    res_map: dict[str, list[TestResult]] = {}
    rev_map: dict[str, ClinicalReview] = {}
    if sess_ids:
        for r in (await db.execute(select(TestResult).where(TestResult.session_id.in_(sess_ids)))).scalars().all():
            res_map.setdefault(r.session_id, []).append(r)
        for rv in (await db.execute(select(ClinicalReview).where(ClinicalReview.session_id.in_(sess_ids)))).scalars().all():
            rev_map[rv.session_id] = rv

    hist: list[HistorySessionItem] = []
    for s in sessions:
        eye_metrics = {}
        color_summary = None
        for r in res_map.get(s.id, []):
            if r.test_code in ("va", "va_letters") and r.eye in ("OD", "OS"):
                eye_metrics[r.eye] = r.score or {}
            elif r.test_code == "color":
                color_summary = r.payload or r.score or {}
        rv = rev_map.get(s.id)
        hist.append(
            HistorySessionItem(
                id=s.id,
                session_kind=s.session_kind,
                status=s.status,
                rule_version=s.rule_version,
                calibration_method=s.calibration_method,
                started_at=s.started_at,
                finished_at=s.finished_at,
                overall=s.overall,
                input_mode=s.input_mode,
                eye_metrics=eye_metrics,
                color_summary=color_summary,
                clinical_review={
                    "review_status": rv.review_status,
                    "clinical_note": rv.clinical_note,
                    "approved_for_patient": rv.approved_for_patient,
                    "updated_at": rv.updated_at.isoformat(),
                }
                if rv
                else None,
            )
        )

    completed_ctx = await _build_completed_session_context(prof.id, db)
    ai_draft = build_doctor_evidence_draft(completed_ctx)
    await db.commit()

    return DoctorPatientDetailOut(
        profile=ProfileOut(
            id=prof.id,
            display_name=prof.display_name,
            birth_year=prof.birth_year,
            uses_glasses=prof.uses_glasses,
            region_id=prof.region_id,
            district_id=prof.district_id,
            mahalla_id=prof.mahalla_id,
            location_label=await _location_label(prof, db),
            is_minor=prof.is_minor,
            guardian_name=prof.guardian_name,
            created_at=prof.created_at,
        ),
        sessions=hist,
        ai_draft_summary=ai_draft,
    )


@router.post("/api/doctor/sessions/{session_id}/review", response_model=ClinicalReviewOut)
async def upsert_clinical_review(
    session_id: str,
    body: ClinicalReviewUpsertRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ClinicalReviewOut:
    doc = await get_verified_doctor_for_user(db, user)
    sess = (await db.execute(select(Session).where(Session.id == session_id))).scalar_one_or_none()
    if not sess:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Seans topilmadi")

    await assert_doctor_can_access_profile(db, doc, sess.profile_id, "write_clinical_review", f"session:{session_id}")
    completed_ctx = await _build_completed_session_context(sess.profile_id, db)
    draft = build_doctor_evidence_draft(completed_ctx)

    rv = (
        await db.execute(
            select(ClinicalReview).where(
                ClinicalReview.session_id == sess.id, ClinicalReview.doctor_id == doc.id
            )
        )
    ).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    clean_note = html.escape(body.clinical_note.strip(), quote=False)
    if not rv:
        rv = ClinicalReview(
            session_id=sess.id,
            doctor_id=doc.id,
            review_status=body.review_status,
            clinical_note=clean_note,
            ai_draft_summary=draft,
            approved_for_patient=body.approved_for_patient,
            updated_at=now,
        )
        db.add(rv)
    else:
        rv.review_status = body.review_status
        rv.clinical_note = clean_note
        rv.approved_for_patient = body.approved_for_patient
        rv.updated_at = now

    await db.commit()
    await db.refresh(rv)

    if body.approved_for_patient:
        try:
            owner_row = (
                await db.execute(
                    select(User, Profile)
                    .join(Profile, Profile.user_id == User.id)
                    .where(Profile.id == sess.profile_id)
                )
            ).first()
            if owner_row:
                owner_user, owner_prof = owner_row
                if owner_user.email:
                    await send_clinical_review_email(
                        to_email=owner_user.email,
                        patient_name=owner_prof.display_name or "Foydalanuvchi",
                        reviewer_name=doc.full_name,
                        review_status=rv.review_status,
                        clinical_note=body.clinical_note.strip(),
                        lang=owner_user.lang,
                    )
        except Exception:
            pass

    return ClinicalReviewOut(
        id=rv.id,
        session_id=rv.session_id,
        doctor_id=rv.doctor_id,
        doctor_name=doc.full_name,
        review_status=rv.review_status,
        clinical_note=rv.clinical_note,
        ai_draft_summary=rv.ai_draft_summary,
        approved_for_patient=rv.approved_for_patient,
        updated_at=rv.updated_at,
    )


# --- Faza 8: Patient <-> Doctor Two-Way Care Chat ---

async def _authorize_thread_actor(
    thread_id: str,
    user: User,
    db: AsyncSession,
) -> tuple[CareThread, str, DoctorAccount]:
    """Ensure caller is either the patient owner or the assigned verified doctor AND care bond + consent are active."""
    row = (
        await db.execute(
            select(CareThread, Profile, DoctorAccount, CareRelationship)
            .join(Profile, CareThread.profile_id == Profile.id)
            .join(DoctorAccount, CareThread.doctor_id == DoctorAccount.id)
            .join(CareRelationship, CareThread.relationship_id == CareRelationship.id)
            .where(CareThread.id == thread_id)
        )
    ).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat topilmadi")
    thread, prof, doc, rel = row

    if rel.status != "active" or rel.revoked_at is not None or not await has_active_consent(db, prof.id, "doctor_access"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Shifokor bilan bog'lanish ruxsati bekor qilingan",
        )

    if prof.user_id == user.id:
        return thread, "patient", doc
    if doc.user_id == user.id and doc.verification_status == "verified" and user.role == "doctor":
        return thread, "doctor", doc

    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Ushbu chatga kirish taqiqlangan")


@router.get("/api/care/threads", response_model=list[CareThreadOut])
async def list_care_threads(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[CareThreadOut]:
    if user.role == "doctor":
        doc = await get_verified_doctor_for_user(db, user)
        rows = (
            await db.execute(
                select(CareThread, Profile, DoctorAccount, CareRelationship)
                .join(Profile, CareThread.profile_id == Profile.id)
                .join(DoctorAccount, CareThread.doctor_id == DoctorAccount.id)
                .join(CareRelationship, CareThread.relationship_id == CareRelationship.id)
                .where(CareThread.doctor_id == doc.id, CareRelationship.status == "active")
                .order_by(CareThread.updated_at.desc())
            )
        ).all()
    else:
        rows = (
            await db.execute(
                select(CareThread, Profile, DoctorAccount, CareRelationship)
                .join(Profile, CareThread.profile_id == Profile.id)
                .join(DoctorAccount, CareThread.doctor_id == DoctorAccount.id)
                .join(CareRelationship, CareThread.relationship_id == CareRelationship.id)
                .where(Profile.user_id == user.id, CareRelationship.status == "active")
                .order_by(CareThread.updated_at.desc())
            )
        ).all()

    out: list[CareThreadOut] = []
    for t, prof, doc, _ in rows:
        if not await has_active_consent(db, prof.id, "doctor_access"):
            continue
        out.append(
            CareThreadOut(
                id=t.id,
                profile_id=t.profile_id,
                patient_name=prof.display_name,
                doctor_id=doc.id,
                doctor_name=doc.full_name,
                relationship_id=t.relationship_id,
                status=t.status,
                updated_at=t.updated_at,
            )
        )
    return out


@router.get("/api/care/threads/{thread_id}/messages", response_model=list[CareMessageOut])
async def list_care_messages(
    thread_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[CareMessageOut]:
    thread, actor_role, _ = await _authorize_thread_actor(thread_id, user, db)
    msgs = (
        await db.execute(
            select(CareMessage)
            .where(CareMessage.thread_id == thread.id)
            .order_by(CareMessage.created_at.asc())
        )
    ).scalars().all()
    now = datetime.now(timezone.utc)
    for m in msgs:
        if m.sender_role != actor_role and m.read_at is None:
            m.read_at = now
    await record_access_audit(
        db, user.id, actor_role, thread.profile_id, "read_care_chat", f"thread:{thread.id}", "allowed"
    )
    await db.commit()
    return [
        CareMessageOut(
            id=m.id,
            thread_id=m.thread_id,
            sender_user_id=m.sender_user_id,
            sender_role=m.sender_role,
            body=m.body,
            ai_assisted=m.ai_assisted,
            read_at=m.read_at,
            created_at=m.created_at,
        )
        for m in msgs
    ]


@router.post("/api/care/threads/{thread_id}/messages", response_model=CareMessageOut)
async def send_care_message(
    thread_id: str,
    body: CareMessageCreateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CareMessageOut:
    check_rate_limit(f"care_chat:{user.id}", max_requests=30, window_seconds=60)
    thread, actor_role, _ = await _authorize_thread_actor(thread_id, user, db)
    if thread.status == "closed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Ushbu chat yopilgan")

    clean_body = html.escape(body.body.strip(), quote=False)
    msg = CareMessage(
        thread_id=thread.id,
        sender_user_id=user.id,
        sender_role=actor_role,
        body=clean_body,
        ai_assisted=(body.ai_assisted and actor_role == "doctor"),
    )
    db.add(msg)
    thread.status = "waiting_doctor" if actor_role == "patient" else "waiting_patient"
    thread.updated_at = datetime.now(timezone.utc)
    await record_access_audit(
        db, user.id, actor_role, thread.profile_id, "send_care_chat", f"thread:{thread.id}", "allowed"
    )
    await db.commit()
    await db.refresh(msg)
    return CareMessageOut(
        id=msg.id,
        thread_id=msg.thread_id,
        sender_user_id=msg.sender_user_id,
        sender_role=msg.sender_role,
        body=msg.body,
        ai_assisted=msg.ai_assisted,
        read_at=msg.read_at,
        created_at=msg.created_at,
    )


@router.patch("/api/care/threads/{thread_id}/status", response_model=dict)
async def update_care_thread_status(
    thread_id: str,
    new_status: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    if new_status not in ("open", "waiting_doctor", "waiting_patient", "closed"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Noto'g'ri status")
    thread, _, _ = await _authorize_thread_actor(thread_id, user, db)
    thread.status = new_status
    thread.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return {"status": thread.status}


class StaffLoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)


@router.post("/api/auth/staff-login", response_model=AuthTelegramResponse)
async def staff_login(
    body: StaffLoginRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthTelegramResponse:
    """Authenticate Tekshiruvchi / Super Admin using configured login & password."""
    cfg = get_settings()
    uname = body.username.strip().lower()
    check_rate_limit(f"staff_login:{uname}", max_requests=12, window_seconds=300)

    expected_user = cfg.staff_login_username.strip().lower()
    expected_pass = cfg.staff_login_password
    if (
        not expected_pass
        or not hmac.compare_digest(uname.encode("utf-8"), expected_user.encode("utf-8"))
        or not hmac.compare_digest(body.password.encode("utf-8"), expected_pass.encode("utf-8"))
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Login yoki parol noto'g'ri",
        )

    user, profile, _ = await ensure_seed_default_reviewer(db)
    token = create_access_token(user.id, user.telegram_id, cfg)
    return AuthTelegramResponse(
        access_token=token,
        user=UserOut(
            id=user.id,
            telegram_id=user.telegram_id,
            telegram_username=user.telegram_username,
            phone=user.phone,
            phone_verified=user.phone_verified_at is not None,
            email=user.email,
            email_verified=user.email_verified_at is not None,
            has_password=True,
            telegram_linked=bool(user.telegram_id and user.telegram_id > 0 and user.telegram_id != 999000111),
            role=user.role,
            partner_id=user.partner_id,
            lang=user.lang,
            consent_at=user.consent_at,
            voice_train_consent=user.voice_train_consent,
            large_font=user.large_font,
        ),
        default_profile_id=profile.id,
    )


_ADMIN_TZ = timezone(timedelta(hours=5), "Asia/Tashkent")


def _local_day(value: datetime) -> str:
    aware = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    return aware.astimezone(_ADMIN_TZ).date().isoformat()


async def _admin_overview_data(db: AsyncSession, days: int) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    today = now.astimezone(_ADMIN_TZ).date()
    first_day = today - timedelta(days=days - 1)
    period_start = datetime.combine(first_day, datetime.min.time(), _ADMIN_TZ).astimezone(timezone.utc)
    today_start = datetime.combine(today, datetime.min.time(), _ADMIN_TZ).astimezone(timezone.utc)

    total_users = int((await db.scalar(select(func.count(User.id)).where(User.role == "patient"))) or 0)
    total_profiles = int((await db.scalar(select(func.count(Profile.id)))) or 0)
    total_completed = int((await db.scalar(select(func.count(Session.id)).where(Session.finished_at.is_not(None)))) or 0)
    kiosk_sessions = int((await db.scalar(select(func.count(Session.id)).where(Session.finished_at.is_not(None), Session.kiosk_device_id.is_not(None)))) or 0)
    today_sessions = int((await db.scalar(select(func.count(Session.id)).where(Session.finished_at >= today_start))) or 0)
    awaiting_review = int((await db.scalar(select(func.count(Session.id)).where(Session.finished_at.is_not(None), Session.clinical_review_status == "clinical_review_required"))) or 0)
    started_period = int((await db.scalar(select(func.count(Session.id)).where(Session.started_at >= period_start))) or 0)
    completed_started_period = int((await db.scalar(select(func.count(Session.id)).where(Session.started_at >= period_start, Session.finished_at.is_not(None)))) or 0)

    registrations = (await db.execute(select(User.created_at).where(User.role == "patient", User.created_at >= period_start))).scalars().all()
    period_sessions = (await db.execute(select(Session.profile_id, Session.finished_at, Session.overall, Session.kiosk_device_id).where(Session.finished_at >= period_start))).all()
    daily = { (first_day + timedelta(days=i)).isoformat(): {"date": (first_day + timedelta(days=i)).isoformat(), "users": 0, "screenings": 0} for i in range(days) }
    for created_at in registrations:
        day = _local_day(created_at)
        if day in daily:
            daily[day]["users"] += 1
    severity = {"green": 0, "yellow": 0, "red": 0, "emergency": 0, "unknown": 0}
    sources = {"kiosk": 0, "web_miniapp": 0}
    screened_profiles: set[str] = set()
    for profile_id, finished_at, overall, kiosk_device_id in period_sessions:
        day = _local_day(finished_at)
        if day in daily:
            daily[day]["screenings"] += 1
        severity[overall if overall in severity else "unknown"] += 1
        sources["kiosk" if kiosk_device_id else "web_miniapp"] += 1
        screened_profiles.add(profile_id)

    gender = {"female": 0, "male": 0, "undisclosed": 0}
    age = {"under_18": 0, "18_39": 0, "40_59": 0, "60_plus": 0, "unknown": 0}
    demographics = (await db.execute(select(Profile.gender, Profile.birth_year))).all()
    for gender_value, birth_year in demographics:
        gender[gender_value if gender_value in ("female", "male") else "undisclosed"] += 1
        years = today.year - birth_year if birth_year and 1900 <= birth_year <= today.year else None
        bucket = "unknown" if years is None else "under_18" if years < 18 else "18_39" if years < 40 else "40_59" if years < 60 else "60_plus"
        age[bucket] += 1

    devices = (await db.execute(select(KioskDevice).order_by(KioskDevice.last_seen_at.desc().nullslast(), KioskDevice.created_at.desc()))).scalars().all()
    recent_slice = (await db.execute(select(Session).where(Session.finished_at.is_not(None)).order_by(Session.finished_at.desc()).limit(12))).scalars().all()
    recent_rows = [{
        "session_id": s.id,
        "display_name": "Anonim skrining",
        "source": "kiosk" if s.kiosk_device_id else "web_miniapp",
        "overall": s.overall,
        "finished_at": s.finished_at.isoformat() if s.finished_at else None,
    } for s in recent_slice]

    return {
        "period_days": days, "timezone": "Asia/Tashkent", "generated_at": now.isoformat(),
        "total_users": total_users, "total_profiles": total_profiles,
        "total_completed_sessions": total_completed, "kiosk_sessions": kiosk_sessions,
        "today_sessions": today_sessions, "awaiting_review": awaiting_review,
        "period_sessions": len(period_sessions), "new_users_period": len(registrations),
        "screened_profiles_period": len(screened_profiles), "started_sessions_period": started_period,
        "completion_rate": round(completed_started_period / started_period * 100, 1) if started_period else 0,
        "breakdown": severity, "sources": sources, "gender": gender, "age": age,
        "daily": list(daily.values()),
        "kiosk_devices": [{
            "id": d.id, "device_code": d.device_code, "display_name": d.clinic_name,
            "location_label": f"{d.distance_mm} mm", "status": "active" if d.is_active else "inactive",
            "last_seen_at": d.last_seen_at.isoformat() if d.last_seen_at else None, "app_version": None,
        } for d in devices],
        "recent_sessions": recent_rows,
    }


@router.get("/api/admin/overview", response_model=dict)
async def get_admin_overview(
    days: int = 30,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    require_user_role(user, ("platform_admin",))
    if days not in (7, 30, 90):
        raise HTTPException(status_code=422, detail="days 7, 30 yoki 90 bo‘lishi kerak")
    data = await _admin_overview_data(db, days)
    await record_access_audit(db, user.id, user.role, None, "view_admin_overview", f"days={days}")
    await db.commit()
    return data


class AdminAssistantRequest(BaseModel):
    topic: str = Field(pattern="^(overview|trend|risk|demographics|devices)$")
    days: int = Field(default=30, ge=7, le=90)


@router.post("/api/admin/assistant", response_model=dict)
async def admin_assistant(
    body: AdminAssistantRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    require_user_role(user, ("platform_admin",))
    if body.days not in (7, 30, 90):
        raise HTTPException(status_code=422, detail="days 7, 30 yoki 90 bo‘lishi kerak")
    data = await _admin_overview_data(db, body.days)
    await record_access_audit(db, user.id, user.role, None, "admin_aggregate_assistant", f"topic={body.topic}:days={body.days}")
    await db.commit()
    topic = body.topic
    totals = {
        "period_days": body.days, "registered_patients": data["total_users"],
        "profiles": data["total_profiles"], "new_patients": data["new_users_period"],
        "screenings": data["period_sessions"], "screened_profiles": data["screened_profiles_period"],
        "severity": data["breakdown"], "sources": data["sources"],
        "gender": data["gender"], "age": data["age"],
        "review_queue": data["awaiting_review"],
        "daily": data["daily"],
        "devices": len(data["kiosk_devices"]),
    }
    fallback = {
        "overview": f"So‘nggi {body.days} kunda {data['new_users_period']} yangi foydalanuvchi va {data['period_sessions']} yakunlangan skrining bor. {data['screened_profiles_period']} profil tekshiruvdan o‘tgan. Bu tibbiy tashxis emas.",
        "trend": f"So‘nggi {body.days} kunlik jadvalda jami {data['period_sessions']} skrining bor. Kunlik o‘zgarishni diagrammada ko‘ring; kam ma’lumotdan trend xulosasi chiqarmang.",
        "risk": f"Davrda sariq {data['breakdown']['yellow']}, qizil {data['breakdown']['red']}, shoshilinch {data['breakdown']['emergency']} skrining qayd etilgan. Bu skrining darajalari, klinik tashxis emas; tekshiruvchi navbatini ko‘ring.",
        "demographics": f"Profil bo‘yicha ayol {data['gender']['female']}, erkak {data['gender']['male']}, jinsini ko‘rsatmagan {data['gender']['undisclosed']}. Bu ma’lumot faqat profil egasi kiritgan qiymatlarga asoslangan.",
        "devices": f"Davrda qurilmadan {data['sources']['kiosk']}, sayt/MiniAppdan {data['sources']['web_miniapp']} skrining yakunlangan. Jami {len(data['kiosk_devices'])} qurilma ro‘yxatda.",
    }[topic]
    cfg = get_settings()
    if (os.getenv("ADMIN_AI_EXTERNAL_ENABLED", "").lower() != "true"
            or not (cfg.ai_api_key or cfg.groq_api_key)
            or data["total_profiles"] < 10 or data["period_sessions"] < 10):
        return {"answer": fallback, "source": "local_aggregate"}
    # No names, identifiers, messages, or individual medical results leave the server.
    def private_count(value: int) -> int | str:
        return value if value >= 10 else "under_10"

    safe = {k: private_count(v) for k, v in totals.items() if isinstance(v, int) and k != "period_days"}
    safe["period_days"] = body.days
    for category in ("severity", "sources", "gender", "age"):
        safe[category] = {key: private_count(value) for key, value in totals[category].items()}
    prompt = (
        "You are a health screening operations analyst. Answer in concise Uzbek Latin. "
        "Use only the supplied aggregate counts; do not infer diagnoses, gender, or individual facts. "
        "State the time period and one operational next step. If data is sparse, say so. "
        "Never claim this is a medical diagnosis. Topic: " + topic + ". Data: " + json.dumps(safe)
    )
    try:
        if cfg.ai_provider == "openai" and cfg.ai_api_key:
            async with httpx.AsyncClient(timeout=12.0) as client:
                response = await client.post(cfg.ai_api_url or "https://api.openai.com/v1/chat/completions", headers={"Authorization": f"Bearer {cfg.ai_api_key}"}, json={"model": cfg.ai_model, "messages": [{"role": "system", "content": prompt}], "temperature": 0.1, "max_tokens": 250})
                response.raise_for_status()
                answer = response.json()["choices"][0]["message"]["content"].strip()
        else:
            answer, _ = await product_help(cfg, prompt)
        if answer:
            return {"answer": answer[:1600], "source": "ai_aggregate"}
    except (httpx.HTTPError, KeyError, IndexError, ValueError):
        pass
    return {"answer": fallback, "source": "local_aggregate"}

