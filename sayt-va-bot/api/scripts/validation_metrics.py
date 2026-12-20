"""Qurilma va shifokor natijalarini solishtirish (CSV -> Markdown hisobot).

    .venv/Scripts/python scripts/validation_metrics.py ../docs/final/validatsiya_natijalar.csv --out validatsiya.md

CSV shabloni: ../docs/final/validatsiya_shablon.csv (Excel/Google Sheets'da to'ldirib, CSV qilib saqlang).
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.validation_metrics import evaluate_csv, render_markdown  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("csv_path")
    parser.add_argument("--threshold", type=float, default=0.8, help="shifokor o'tkirlik chegarasi (standart 0.8)")
    parser.add_argument("--out")
    args = parser.parse_args()
    text = Path(args.csv_path).read_text(encoding="utf-8-sig")
    report = render_markdown(evaluate_csv(text, args.threshold), args.threshold)
    if args.out:
        Path(args.out).write_text(report, encoding="utf-8")
        print(f"Hisobot yozildi: {args.out}")
    else:
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8")
        print(report)


if __name__ == "__main__":
    main()
