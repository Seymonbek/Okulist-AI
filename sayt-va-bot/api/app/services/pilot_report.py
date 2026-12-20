"""Pilot hisoboti: bazadagi haqiqiy yozuvlardan skrining -> QR -> PDF -> shifokor zanjiri raqamlari.

Hech qanday taxmin yoki qo'shimcha raqam yo'q: faqat berilgan davrdagi yozuvlar sanaladi.
Ishlatish: ``scripts/pilot_report.py`` (Markdown hisobot) yoki testlarda ``build_pilot_report``.
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone
from statistics import median

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import KioskClaimToken, KioskDevice, Referral, Session, VoiceTrial

OVERALL_LABELS = {
    "green": "Yaxshi (yashil)",
    "yellow": "Kuzatuv (sariq)",
    "red": "Shifokorga (qizil)",
    "emergency": "Shoshilinch",
    "incomplete": "Yakunlanmagan",
    "invalid": "Yaroqsiz",
}


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _pct(part: int, whole: int) -> float | None:
    return round(100 * part / whole, 1) if whole else None


@dataclass
class PilotReport:
    start: datetime
    end: datetime
    device_codes: list[str]
    kiosk_started: int = 0
    kiosk_completed: int = 0
    overall: Counter = field(default_factory=Counter)
    qr_issued: int = 0
    qr_claimed: int = 0
    pdf_delivered: int = 0
    claim_minutes_median: float | None = None
    web_completed: int = 0
    referrals_created: int = 0
    referrals_attended: int = 0
    referral_days_median: float | None = None
    voice_trials: int = 0
    voice_understood: int = 0
    voice_matched: int = 0
    voice_engines: Counter = field(default_factory=Counter)
    voice_latency_median_ms: int | None = None

    @property
    def needs_doctor(self) -> int:
        return self.overall.get("red", 0) + self.overall.get("emergency", 0)


async def build_pilot_report(
    db: AsyncSession,
    start: datetime,
    end: datetime,
    device_code: str | None = None,
) -> PilotReport:
    start, end = _aware(start), _aware(end)
    devices = (await db.execute(select(KioskDevice))).scalars().all()
    if device_code:
        devices = [d for d in devices if d.device_code == device_code]
    device_ids = {d.id for d in devices}
    report = PilotReport(start=start, end=end, device_codes=sorted(d.device_code for d in devices))

    def in_range(dt: datetime | None) -> bool:
        dt = _aware(dt)
        return dt is not None and start <= dt < end

    sessions = (await db.execute(select(Session))).scalars().all()
    kiosk_sessions = [s for s in sessions if s.kiosk_device_id in device_ids and in_range(s.started_at)]
    report.kiosk_started = len(kiosk_sessions)
    kiosk_done = [s for s in kiosk_sessions if s.finished_at is not None]
    report.kiosk_completed = len(kiosk_done)
    report.overall = Counter(s.overall or "incomplete" for s in kiosk_done)
    report.web_completed = sum(
        1 for s in sessions if s.kiosk_device_id is None and s.finished_at is not None and in_range(s.finished_at)
    )

    session_ids = {s.id for s in sessions if in_range(s.started_at)}
    kiosk_ids = {s.id for s in kiosk_sessions}

    claims = (await db.execute(select(KioskClaimToken))).scalars().all()
    claims = [c for c in claims if c.session_id in kiosk_ids]
    report.qr_issued = len(claims)
    claimed = [c for c in claims if c.claimed_at is not None]
    report.qr_claimed = len(claimed)
    report.pdf_delivered = sum(1 for c in claims if c.pdf_sent_at is not None)
    waits = [(_aware(c.claimed_at) - _aware(c.created_at)).total_seconds() / 60 for c in claimed]
    report.claim_minutes_median = round(median(waits), 1) if waits else None

    referrals = (await db.execute(select(Referral))).scalars().all()
    # Qurilma tanlangan bo'lsa, faqat o'sha qurilmadagi skrininglardan chiqqan yo'llanmalar sanaladi
    referral_scope = kiosk_ids if device_code else session_ids
    referrals = [r for r in referrals if r.session_id in referral_scope]
    report.referrals_created = len(referrals)
    attended = [r for r in referrals if r.attended_at is not None or r.status == "attended"]
    report.referrals_attended = len(attended)
    days = [
        (_aware(r.attended_at) - _aware(r.created_at)).total_seconds() / 86400
        for r in attended
        if r.attended_at is not None
    ]
    report.referral_days_median = round(median(days), 1) if days else None

    trials = (await db.execute(select(VoiceTrial))).scalars().all()
    trials = [t for t in trials if t.session_id in kiosk_ids]
    report.voice_trials = len(trials)
    report.voice_understood = sum(1 for t in trials if t.recognized)
    report.voice_matched = sum(
        1 for t in trials if t.recognized and t.expected and t.recognized.upper() == t.expected.upper()
    )
    report.voice_engines = Counter(t.engine or "?" for t in trials)
    latencies = [t.latency_ms for t in trials if t.latency_ms is not None]
    report.voice_latency_median_ms = int(median(latencies)) if latencies else None
    return report


def _fmt_pct(value: float | None) -> str:
    return "—" if value is None else f"{value}%"


def render_markdown(r: PilotReport) -> str:
    """Hakam yoki hamkorga ko'rsatish uchun hisobot. Raqamlar bazadan, izohlar halol."""
    period = f"{r.start:%d.%m.%Y} – {r.end:%d.%m.%Y}"
    lines = [
        "# Okulist AI — pilot hisoboti",
        "",
        f"**Davr:** {period}  ",
        f"**Qurilmalar:** {', '.join(r.device_codes) or '—'}  ",
        f"**Yaratilgan:** {datetime.now(timezone.utc):%d.%m.%Y %H:%M} UTC (bazadagi yozuvlardan avtomatik)",
        "",
        "## 1. Skrining → natija → shifokor zanjiri",
        "",
        "| Bosqich | Soni | Oldingi bosqichdan |",
        "| --- | ---: | ---: |",
        f"| Qurilmada skrining boshlandi | {r.kiosk_started} | — |",
        f"| Skrining yakunlandi | {r.kiosk_completed} | {_fmt_pct(_pct(r.kiosk_completed, r.kiosk_started))} |",
        f"| QR kod berildi | {r.qr_issued} | {_fmt_pct(_pct(r.qr_issued, r.kiosk_completed))} |",
        f"| Natija Telegram orqali olindi | {r.qr_claimed} | {_fmt_pct(_pct(r.qr_claimed, r.qr_issued))} |",
        f"| PDF hisobot yetkazildi | {r.pdf_delivered} | {_fmt_pct(_pct(r.pdf_delivered, r.qr_claimed))} |",
        "",
        f"QR berilgandan natija olingangacha (mediana): **{r.claim_minutes_median if r.claim_minutes_median is not None else '—'} daqiqa**.",
        "",
        "## 2. Natijalar taqsimoti (yakunlangan skrininglar)",
        "",
        "| Natija | Soni | Ulushi |",
        "| --- | ---: | ---: |",
    ]
    for key in ("green", "yellow", "red", "emergency", "incomplete", "invalid"):
        if r.overall.get(key):
            lines.append(f"| {OVERALL_LABELS[key]} | {r.overall[key]} | {_fmt_pct(_pct(r.overall[key], r.kiosk_completed))} |")
    lines += [
        "",
        f"Shifokorga yuborish tavsiya etilgan (qizil + shoshilinch): **{r.needs_doctor}** "
        f"({_fmt_pct(_pct(r.needs_doctor, r.kiosk_completed))}).",
        "",
        "## 3. Yo'naltirish va tasdiqlangan tashrif",
        "",
        f"- Yo'llanma yaratildi: **{r.referrals_created}**",
        f"- Tashrif tasdiqlandi (klinika «Keldi» bosgan): **{r.referrals_attended}** "
        f"({_fmt_pct(_pct(r.referrals_attended, r.referrals_created))})",
        f"- Yo'llanmadan tashrifgacha (mediana): **{r.referral_days_median if r.referral_days_median is not None else '—'} kun**",
        "",
        "## 4. Ovozli javob (qurilma, server STT)",
        "",
        f"- Ovozli urinishlar: **{r.voice_trials}**",
        f"- Javob tanildi (harf yoki «ko'rinmayapti»): **{r.voice_understood}** ({_fmt_pct(_pct(r.voice_understood, r.voice_trials))})",
        f"- Tanilgan harf ekrandagi harfga mos: **{r.voice_matched}** ({_fmt_pct(_pct(r.voice_matched, r.voice_understood))})",
        f"- Javob vaqti (mediana): **{r.voice_latency_median_ms if r.voice_latency_median_ms is not None else '—'} ms**",
        f"- Dvigatellar: {', '.join(f'{k}: {v}' for k, v in r.voice_engines.most_common()) or '—'}",
        "",
        "> Izoh: «mos kelish» ko'rish va ovoz tanishning birgalikdagi natijasi. Bemor kichik harfni ko'rmasa, "
        "noto'g'ri harf aytishi tabiiy; bu ovoz tanish xatosi emas. Brauzerning o'zi tanigan javoblar bu yerda sanalmaydi.",
        "",
        "## 5. Sayt va Mini App",
        "",
        f"- Shu davrda yakunlangan onlayn skrininglar: **{r.web_completed}**",
        "",
        "---",
        "_Hisobot faqat bazadagi yozuvlardan tuziladi; shaxsiy ma'lumot (ism, telefon) kiritilmaydi._",
    ]
    return "\n".join(lines) + "\n"
