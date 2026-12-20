"""Burilish (T021) gipotezasi: qurilma ko'rishi past odamlarni okulistga to'g'ri yo'naltiradimi.

Shart (sinov rejasi): 10 ishtirokchi — 5 ko'zoynakli, 5 ko'zoynaksiz.
Tasdiqlanadi, agar: ko'zoynaklilarning kamida 4/5 tasi yo'llanma oladi va ko'zoynaksizlarning
ko'pi bilan 1/5 tasi.

"Yo'llanma" = qurilma xulosasi sariq yoki qizil (bir ko'z o'nlik 0.8 dan past — rules.classify_va_eye).
"Ko'zoynakli" = qurilmadagi "Ko'zoynak taqasizmi?" javobi (kiosk_meta.uses_glasses).

Faqat o'qiydi (mode=ro). Ism va telefon chiqarilmaydi — har sessiyaga P01, P02 … beriladi.

Ishlatish (serverda):
  python3 burilish_report.py /opt/okulist/api/kozim_prod.db 2026-12-15T05:30 2026-12-15T07:30
  (vaqt UTC: 10:30–12:30 Toshkent = 05:30–07:30 UTC)
"""

from __future__ import annotations

import json
import sqlite3
import sys

REFERRAL = {"yellow", "red"}


def load(db_path: str, start_utc: str, end_utc: str) -> list[dict]:
    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    rows = con.execute(
        """
        select s.id, s.started_at, s.status, s.overall, s.px_per_mm
        from sessions s
        where s.kiosk_device_id is not null
          and s.started_at >= ? and s.started_at < ?
        order by s.started_at
        """,
        (start_utc.replace("T", " "), end_utc.replace("T", " ")),
    ).fetchall()
    out = []
    for sid, started, status, overall, px in rows:
        meta = con.execute(
            "select payload from test_results where session_id=? and test_code='kiosk_meta'", (sid,)
        ).fetchone()
        payload = json.loads(meta[0]) if meta and isinstance(meta[0], str) else (meta[0] if meta else {}) or {}
        va = {}
        for code, eye, score in con.execute(
            "select test_code, eye, score from test_results where session_id=? and test_code in ('va','va_letters')",
            (sid,),
        ):
            sc = json.loads(score) if isinstance(score, str) else (score or {})
            if isinstance(sc, dict):
                va[eye] = sc.get("decimal")
        out.append(
            {
                "started_utc": str(started)[:16],
                "status": status,
                "overall": overall,
                "glasses": payload.get("uses_glasses"),
                "OD": va.get("OD"),
                "OS": va.get("OS"),
                "px_per_mm": px,
            }
        )
    return out


def evaluate(rows: list[dict]) -> dict:
    """Faqat yakunlangan (completed) sessiyalar hisobga olinadi; qolganlari alohida ko'rsatiladi."""
    done = [r for r in rows if r["status"] == "completed" and r["glasses"] is not None]
    g = [r for r in done if r["glasses"]]
    ng = [r for r in done if not r["glasses"]]
    g_ref = sum(1 for r in g if r["overall"] in REFERRAL)
    ng_ref = sum(1 for r in ng if r["overall"] in REFERRAL)
    confirmed = len(g) >= 5 and len(ng) >= 5 and g_ref >= 4 and ng_ref <= 1
    return {
        "glasses": {"n": len(g), "referred": g_ref},
        "no_glasses": {"n": len(ng), "referred": ng_ref},
        "not_counted": len(rows) - len(done),
        "confirmed": confirmed,
        "enough_participants": len(g) >= 5 and len(ng) >= 5,
    }


if __name__ == "__main__":
    db, start, end = sys.argv[1], sys.argv[2], sys.argv[3]
    rows = load(db, start, end)
    for i, r in enumerate(rows, 1):
        print(
            f"P{i:02d}  {r['started_utc']}  {r['status']:<10} xulosa={r['overall'] or '-':<10} "
            f"ko'zoynak={'ha' if r['glasses'] else 'yo‘q' if r['glasses'] is not None else '?':<4} "
            f"OD={r['OD']} OS={r['OS']} px/mm={r['px_per_mm']}"
        )
    print(json.dumps(evaluate(rows), ensure_ascii=False, indent=2))
