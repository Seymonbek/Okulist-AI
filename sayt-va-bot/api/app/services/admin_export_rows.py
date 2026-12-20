"""Admin Excel eksporti uchun qatorlar (baza va FastAPI'ga bog'liq emas — alohida test qilinadi).

Admin panelidagi kabi anonim: ism va telefon yo'q. Bir odamning qayta testlarini ko'rish uchun
profil o'rniga qaytarib bo'lmaydigan qisqa kod (masalan, P-3f2a9c) yoziladi.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from typing import Any

TASHKENT = timezone(timedelta(hours=5))

KIND_NAMES = {
    "letters": "Harf testi",
    "e_chart": "Halqa testi",
    "color": "Rang testi",
    "combined": "Ko'rish + rang",
    "full": "To'liq kompleks",
}
OVERALL_NAMES = {
    "green": "Yashil — yaxshi",
    "yellow": "Sariq — kuzatish",
    "red": "Qizil — okulistga",
    "emergency": "Shoshilinch",
    "invalid": "Yaroqsiz",
    "incomplete": "Tugallanmagan",
}

HEADER = [
    "№",
    "Sana",
    "Boshlangan vaqt",
    "Tugagan vaqt",
    "Manba",
    "Test turi",
    "O'ng ko'z (OD)",
    "Chap ko'z (OS)",
    "Rang testi",
    "Ko'z tahlili",
    "Natija",
    "Holat",
    "Ishtirokchi kodi",
    "Sessiya",
]
WIDTHS = [6, 12, 10, 10, 18, 16, 14, 14, 20, 18, 20, 15, 16, 12]


def _local(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(TASHKENT)


def participant_code(profile_id: str | None) -> str:
    """Bir odamning testlarini bog'lash uchun anonim kod (profil ID'sini ochib bermaydi)."""
    if not profile_id:
        return ""
    return "P-" + hashlib.sha256(f"okulist:{profile_id}".encode()).hexdigest()[:6]


def source_name(session: Any) -> str:
    if session.kiosk_device_id:
        return "Qurilma"
    if session.client_source == "miniapp":
        return "Telegram Mini App"
    if session.client_source == "web":
        return "Sayt"
    return "Sayt / Mini App"


def acuity_text(result: Any) -> str:
    if result is None:
        return ""
    score = result.score or {}
    decimal = score.get("decimal")
    if decimal is None and score.get("logmar") is not None:
        try:
            decimal = round(10 ** (-float(score["logmar"])), 2)
        except (TypeError, ValueError):
            decimal = None
    return "" if decimal is None else f"{float(decimal):.2f}".replace(".", ",")


def color_text(result: Any) -> str:
    if result is None:
        return ""
    payload = result.payload or {}
    if payload.get("controlPassed") is False:
        return "Yaroqsiz (nazorat plastinasi)"
    score = result.score or {}
    errors = score.get("errors", payload.get("errors"))
    return "" if errors is None else f"{int(errors)} ta xato"


def eye_photo_text(result: Any) -> str:
    if result is None:
        return ""
    findings = (result.payload or {}).get("findings") or []
    attention = [f for f in findings if isinstance(f, dict) and f.get("level") == "attention"]
    return f"Belgi bor ({len(attention)})" if attention else "Belgi topilmadi"


def session_rows(sessions: list[Any], results: dict[str, list[Any]]) -> list[list[Any]]:
    rows: list[list[Any]] = []
    for i, s in enumerate(sessions, start=1):
        res = results.get(s.id, [])
        va = {r.eye: r for r in res if r.test_code in ("va", "va_letters") and r.eye in ("OD", "OS")}
        color = next((r for r in res if r.test_code == "color"), None)
        photo = next((r for r in res if r.test_code == "eye_photo"), None)
        started = _local(s.started_at)
        finished = _local(s.finished_at)
        rows.append([
            i,
            started.strftime("%d.%m.%Y") if started else "",
            started.strftime("%H:%M") if started else "",
            finished.strftime("%H:%M") if finished else "",
            source_name(s),
            KIND_NAMES.get(s.session_kind, s.session_kind or ""),
            acuity_text(va.get("OD")),
            acuity_text(va.get("OS")),
            color_text(color),
            eye_photo_text(photo),
            OVERALL_NAMES.get(s.overall or "", "Yakunlanmagan"),
            "Yakunlangan" if s.finished_at else "Tugallanmagan",
            participant_code(s.profile_id),
            (s.id or "")[:8],
        ])
    return rows
