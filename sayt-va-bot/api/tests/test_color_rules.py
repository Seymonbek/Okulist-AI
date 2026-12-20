"""Rang testi qoidalari: 2+ xato yoki ko'k-sariq (tritan) plastina xato — sariq; nazorat o'tmasa — yaroqsiz."""

import json
from pathlib import Path

from app.services.kiosk import normalize_result_score_and_severity
from app.services.rules import color_needs_attention, color_tritan_errors, evaluate_session

GOOD_VA = [
    {"test_code": "va_letters", "eye": "OD", "score": {"logmar": 0.0}, "payload": {}},
    {"test_code": "va_letters", "eye": "OS", "score": {"logmar": 0.0}, "payload": {}},
]


def _color(errors: int, control: bool = True, tritan: int = 0) -> dict:
    return {
        "test_code": "color",
        "eye": "OU",
        "score": {"errors": errors},
        "payload": {"errors": errors, "controlPassed": control, "tritanErrors": tritan},
    }


def test_six_of_eight_wrong_is_not_green():
    out = evaluate_session([*GOOD_VA, _color(6, tritan=1)])
    assert out.overall == "yellow"
    assert any(c["id"] == "color_notice" for c in out.cards)


def test_single_tritan_error_needs_attention():
    out = evaluate_session([*GOOD_VA, _color(1, tritan=1)])
    assert out.overall == "yellow"


def test_single_red_green_error_stays_green():
    out = evaluate_session([*GOOD_VA, _color(1, tritan=0)])
    assert out.overall == "green"


def test_failed_control_plate_is_invalid():
    out = evaluate_session([*GOOD_VA, _color(6, control=False)])
    assert out.overall == "invalid"


def test_kiosk_plates_tritan_detected():
    plates = [
        {"axis": "control", "correct": True},
        *[{"axis": "protan_deutan", "correct": True} for _ in range(6)],
        {"axis": "tritan", "correct": False},
    ]
    payload = {"controlPassed": True, "errors": 1, "plates": plates}
    assert color_tritan_errors(payload) == 1
    assert color_needs_attention(payload, {"errors": 1})
    _, severity = normalize_result_score_and_severity("color", payload, {"errors": 1})
    assert severity == "yellow"


def test_web_advice_copy_matches_server():
    """Demo/oflayn baholash saytdagi nusxadan o'qiydi — matnlar server bilan bir xil bo'lishi shart."""
    root = Path(__file__).resolve().parents[2]
    server = json.loads((root / "api" / "app" / "data" / "advice.json").read_text(encoding="utf-8"))
    web = json.loads((root / "web" / "src" / "lib" / "advice.json").read_text(encoding="utf-8"))
    assert web == server


def test_site_session_accepts_eye_photo_and_scores_it():
    """To'liq test: sayt ko'z tahlilini sessiyaga yozadi, qoidalar uni sariq kartaga aylantiradi."""
    from app.schemas import TestResultCreateRequest as TestResultIn

    body = TestResultIn(test_code="eye_photo", eye="OU", payload={"findings": [{"id": "ptosis", "level": "attention"}], "ai_urgency": None})
    assert body.test_code == "eye_photo"
    out = evaluate_session([*GOOD_VA, {"test_code": "eye_photo", "eye": "OU", "score": {}, "payload": body.payload}])
    assert out.overall == "yellow"
    assert any(c["id"] == "eye_photo_attention" for c in out.cards)
