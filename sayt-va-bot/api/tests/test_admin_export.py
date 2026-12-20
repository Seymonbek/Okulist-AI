"""Admin paneli: testlarni Excel'ga yuklab olish (faqat platforma admini, anonim)."""

import io
import zipfile
from datetime import datetime, timezone
from types import SimpleNamespace

# Diqqat: bu yerda faqat bazaga bog'liq bo'lmagan modullar tekshiriladi. Fayl alifbo bo'yicha birinchi
# yuklanadi: app.db yoki app.main ni ochish boshqa testlarning sozlamasi va bazasini buzardi.


def _session(**kw):
    base = dict(
        id="abcdef1234567890", profile_id="p-1", kiosk_device_id=None, client_source="miniapp",
        session_kind="combined", overall="yellow",
        started_at=datetime(2026, 12, 19, 9, 5, tzinfo=timezone.utc),
        finished_at=datetime(2026, 12, 19, 9, 12, tzinfo=timezone.utc),
    )
    base.update(kw)
    return SimpleNamespace(**base)


def _result(code, eye="OU", score=None, payload=None):
    return SimpleNamespace(test_code=code, eye=eye, score=score or {}, payload=payload or {})


def test_row_has_tashkent_date_time_and_results():
    from app.services.admin_export_rows import HEADER, session_rows

    s = _session()
    rows = session_rows([s], {s.id: [
        _result("va_letters", "OD", {"decimal": 1.0}),
        _result("va_letters", "OS", {"logmar": 0.3}),
        _result("color", score={"errors": 3}, payload={"controlPassed": True}),
        _result("eye_photo", payload={"findings": [{"id": "ptosis", "level": "attention"}]}),
    ]})
    row = dict(zip(HEADER, rows[0]))
    assert row["Sana"] == "19.12.2026"
    assert row["Boshlangan vaqt"] == "14:05"  # UTC+5
    assert row["Tugagan vaqt"] == "14:12"
    assert row["Manba"] == "Telegram Mini App"
    assert row["O'ng ko'z (OD)"] == "1,00"
    assert row["Chap ko'z (OS)"] == "0,50"
    assert row["Rang testi"] == "3 ta xato"
    assert row["Ko'z tahlili"] == "Belgi bor (1)"
    assert row["Natija"] == "Sariq — kuzatish"
    assert row["Holat"] == "Yakunlangan"


def test_export_is_anonymous_but_links_repeat_tests():
    from app.services.admin_export_rows import participant_code

    a = participant_code("profile-uuid-1")
    assert a.startswith("P-") and len(a) == 8
    assert a == participant_code("profile-uuid-1")
    assert "profile-uuid-1" not in a


def test_unfinished_kiosk_session():
    from app.services.admin_export_rows import HEADER, session_rows

    s = _session(kiosk_device_id="k1", finished_at=None, overall=None)
    row = dict(zip(HEADER, session_rows([s], {})[0]))
    assert row["Manba"] == "Qurilma"
    assert row["Holat"] == "Tugallanmagan"
    assert row["Tugagan vaqt"] == ""


def test_xlsx_is_valid_zip_with_sheet():
    from app.services.xlsx_export import build_xlsx

    data = build_xlsx("Testlar", ["A", "B"], [["matn & <belgi>", 5], [None, 2.5]], [10, 8])
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        names = set(zf.namelist())
        assert {"[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/styles.xml"} <= names
        sheet = zf.read("xl/worksheets/sheet1.xml").decode()
        assert "matn &amp; &lt;belgi&gt;" in sheet
        assert 'state="frozen"' in sheet
