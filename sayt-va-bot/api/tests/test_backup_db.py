"""Zaxira skripti: nusxa to'g'ri, tekshirilgan va eskilari o'chiriladi."""

import gzip
import importlib.util
from pathlib import Path
import sqlite3

_spec = importlib.util.spec_from_file_location(
    "backup_db", Path(__file__).resolve().parents[1] / "scripts" / "backup_db.py"
)
backup_db = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(backup_db)


def test_backup_creates_valid_copy_and_rotates(tmp_path):
    db = tmp_path / "kozim_prod.db"
    con = sqlite3.connect(db)
    con.execute("CREATE TABLE t (x INTEGER)")
    con.executemany("INSERT INTO t VALUES (?)", [(i,) for i in range(100)])
    con.commit()
    con.close()

    dest = tmp_path / "backups"
    for i in range(3):
        (dest).mkdir(exist_ok=True)
        (dest / f"kozim_prod-2020010{i}-000000.db.gz").write_bytes(b"old")

    packed = backup_db.backup(db, dest, keep=2)
    assert packed.exists()
    remaining = sorted(p.name for p in dest.glob("*.db.gz"))
    assert len(remaining) == 2 and packed.name in remaining

    restored = tmp_path / "restored.db"
    restored.write_bytes(gzip.decompress(packed.read_bytes()))
    con = sqlite3.connect(restored)
    assert con.execute("SELECT COUNT(*) FROM t").fetchone()[0] == 100
    con.close()
