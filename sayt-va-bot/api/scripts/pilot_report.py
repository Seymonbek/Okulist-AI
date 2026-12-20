"""Pilot hisobotini bazadan chiqarish (Markdown).

Serverda (faqat o'qiydi, bazaga yozmaydi):
    cd /opt/okulist/api && /opt/okulist/venv/bin/python scripts/pilot_report.py --from 2026-12-01 --out pilot.md

Lokalda:
    .venv/Scripts/python scripts/pilot_report.py --from 2026-12-01 --to 2026-12-31 --device kiosk-01
"""

from __future__ import annotations

import argparse
import asyncio
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db import AsyncSessionLocal  # noqa: E402
from app.services.pilot_report import build_pilot_report, render_markdown  # noqa: E402

TASHKENT = timezone(timedelta(hours=5))


def _day(value: str) -> datetime:
    return datetime.strptime(value, "%Y-%m-%d").replace(tzinfo=TASHKENT)


async def _run(args: argparse.Namespace) -> str:
    start = _day(args.date_from)
    end = _day(args.date_to) + timedelta(days=1) if args.date_to else datetime.now(timezone.utc)
    async with AsyncSessionLocal() as db:
        report = await build_pilot_report(db, start, end, device_code=args.device)
    return render_markdown(report)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--from", dest="date_from", required=True, help="boshlanish sanasi, YYYY-MM-DD (Toshkent)")
    parser.add_argument("--to", dest="date_to", help="tugash sanasi (shu kun ham kiradi); berilmasa — hozirgacha")
    parser.add_argument("--device", help="faqat shu qurilma kodi (masalan kiosk-01)")
    parser.add_argument("--out", help="Markdown faylga yozish")
    args = parser.parse_args()
    text = asyncio.run(_run(args))
    if args.out:
        Path(args.out).write_text(text, encoding="utf-8")
        print(f"Hisobot yozildi: {args.out}")
    else:
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8")
        print(text)


if __name__ == "__main__":
    main()
