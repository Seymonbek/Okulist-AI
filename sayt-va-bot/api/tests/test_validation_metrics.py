"""Klinik validatsiya hisob-kitoblari (sun'iy test ma'lumoti — faqat formulalarni tekshirish uchun)."""

from app.services.validation_metrics import evaluate_csv, parse_acuity, render_markdown, wilson

HEADER = "id,sana,yosh,kozoynak,qurilma_od,qurilma_os,qurilma_xulosa,shifokor_od,shifokor_os,shifokor_yonaltirdi,izoh\n"


def test_parse_acuity_formats():
    assert parse_acuity("0.8") == 0.8
    assert parse_acuity("0,8") == 0.8
    assert parse_acuity("6/12") == 0.5
    assert parse_acuity("20/40") == 0.5
    assert parse_acuity("") is None
    assert parse_acuity("abc") is None
    assert parse_acuity("9") is None


def test_wilson_interval_known_value():
    # 8/10 uchun Wilson 95%: ~49.0%–94.3%
    assert wilson(8, 10) == (49.0, 94.3)
    assert wilson(0, 0) is None


def test_confusion_matrix_and_agreement():
    rows = [
        "1,,,,0.5,0.6,red,0.5,0.5,ha,",       # TP
        "2,,,,0.6,1.0,yellow,1.0,1.0,yo'q,",   # FP
        "3,,,,1.0,1.0,green,1.0,0.9,,",        # TN (shifokor o'tkirligi >= 0.8)
        "4,,,,1.0,0.9,green,0.6,1.0,,",        # FN (OS emas, OD 0.6 < 0.8)
        "5,,,,1.0,1.0,green,,,,",              # shifokor natijasi yo'q -> tashlanadi
        "6,,,,0.8,0.8,???,0.8,0.8,,",          # qurilma xulosasi noma'lum -> tashlanadi
    ]
    res = evaluate_csv(HEADER + "\n".join(rows) + "\n")
    assert (res.tp, res.fp, res.tn, res.fn) == (1, 1, 1, 1)
    assert res.rows_total == 6 and res.rows_used == 4
    assert len(res.skipped) == 2
    assert res.sensitivity.pct == 50.0 and res.specificity.pct == 50.0
    assert res.eyes_compared == 8
    assert res.within_2_lines is not None and res.within_2_lines.den == 8

    text = render_markdown(res)
    assert "Sezgirlik" in text and "Namuna kichik" in text
    assert "| Qurilma: shifokorga | 1 | 1 |" in text
