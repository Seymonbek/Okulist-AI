"""SQLite bazaning xavfsiz zaxira nusxasi (API ishlab turganda ham).

SQLite'ning onlayn backup API'si ishlatiladi: oddiy nusxa ko'chirishdan farqli o'laroq, yozish paytida ham
buzilmagan nusxa olinadi. Nusxa tekshiriladi (PRAGMA integrity_check), siqiladi va eskilari o'chiriladi.

Serverda:
    /opt/okulist/venv/bin/python /opt/okulist/api/scripts/backup_db.py
    /opt/okulist/venv/bin/python /opt/okulist/api/scripts/backup_db.py --keep 30 --dest /opt/okulist/backups

Tiklash (API to'xtatilgan holda):
    gunzip -c /opt/okulist/backups/kozim_prod-YYYYmmdd-HHMMSS.db.gz > /opt/okulist/api/kozim_prod.db
"""

from __future__ import annotations

import argparse
from datetime import datetime
import gzip
from pathlib import Path
import shutil
import sqlite3
import sys


def backup(db_path: Path, dest_dir: Path, keep: int) -> Path:
    if not db_path.exists():
        raise SystemExit(f"Baza topilmadi: {db_path}")
    dest_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    raw = dest_dir / f"{db_path.stem}-{stamp}.db"

    src = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    dst = sqlite3.connect(raw)
    try:
        src.backup(dst)
    finally:
        src.close()
        dst.close()

    check = sqlite3.connect(raw)
    try:
        result = check.execute("PRAGMA integrity_check").fetchone()[0]
    finally:
        check.close()
    if result != "ok":
        raw.unlink(missing_ok=True)
        raise SystemExit(f"Zaxira nusxa buzilgan chiqdi: {result}")

    packed = raw.with_suffix(".db.gz")
    with raw.open("rb") as fin, gzip.open(packed, "wb", compresslevel=6) as fout:
        shutil.copyfileobj(fin, fout)
    raw.unlink()

    old = sorted(dest_dir.glob(f"{db_path.stem}-*.db.gz"))
    for stale in old[:-keep] if keep > 0 else []:
        stale.unlink()
    return packed


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--db", default="/opt/okulist/api/kozim_prod.db")
    parser.add_argument("--dest", default="/opt/okulist/backups")
    parser.add_argument("--keep", type=int, default=14, help="nechta oxirgi nusxa saqlanadi")
    args = parser.parse_args()
    packed = backup(Path(args.db), Path(args.dest), args.keep)
    size_kb = packed.stat().st_size // 1024
    print(f"Zaxira tayyor: {packed} ({size_kb} KB)")


if __name__ == "__main__":
    sys.exit(main())
