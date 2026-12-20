import pytest

from app.services.rules import (
    classify_va_eye,
    evaluate_session,
    logmar_to_decimal,
    logmar_to_snellen,
)


def test_acuity_conversions():
    assert logmar_to_decimal(0.0) == 1.0
    assert logmar_to_decimal(0.3) == 0.5
    assert logmar_to_decimal(1.0) == 0.1
    assert logmar_to_snellen(0.0) == "6/6"
    assert logmar_to_snellen(0.3) == "6/12"
    assert logmar_to_snellen(1.0) == "6/60"


def test_single_eye_thresholds():
    assert classify_va_eye(0.0) == "green"
    assert classify_va_eye(0.1) == "green"
    assert classify_va_eye(0.2) == "yellow"
    assert classify_va_eye(0.3) == "yellow"
    assert classify_va_eye(0.4) == "red"


@pytest.mark.parametrize("lang", ["uz-latn", "uz-cyrl", "ru"])
def test_evaluate_green_session(lang):
    out = evaluate_session(
        results=[
            {"test_code": "va", "eye": "OD", "score": {"logmar": 0.0}},
            {"test_code": "va", "eye": "OS", "score": {"logmar": 0.1}},
        ],
        lang=lang,
        age_years=25,
    )
    assert out.overall == "green"
    assert len(out.cards) == 1
    assert out.cards[0]["id"] == "va_green"
    assert out.disclaimer


def test_evaluate_asymmetry_triggers_red():
    out = evaluate_session(
        results=[
            {"test_code": "va", "eye": "OD", "score": {"logmar": 0.0}},
            {"test_code": "va", "eye": "OS", "score": {"logmar": 0.2}},
        ],
        lang="uz-latn",
    )
    assert out.overall == "red"
    card_ids = [c["id"] for c in out.cards]
    assert "va_asymmetry" in card_ids


def test_evaluate_under_6_notice():
    out = evaluate_session(
        results=[
            {"test_code": "va", "eye": "OD", "score": {"logmar": 0.0}},
            {"test_code": "va", "eye": "OS", "score": {"logmar": 0.0}},
        ],
        lang="uz-latn",
        age_years=4,
    )
    assert out.overall == "yellow"
    assert any(c["id"] == "va_under_6_notice" for c in out.cards)


def test_evaluate_emergency_overrides_everything():
    out = evaluate_session(
        results=[
            {"test_code": "va", "eye": "OD", "score": {"logmar": 0.0}},
        ],
        lang="uz-latn",
        emergency_flags=["sudden_loss"],
    )
    assert out.overall == "emergency"
    assert len(out.cards) == 1
    assert out.cards[0]["id"] == "emergency_red_flag"


def test_color_threshold_and_control_plate_notice():
    out = evaluate_session(
        results=[
            {"test_code": "va_letters", "eye": "OD", "score": {"logmar": 0.0}},
            {"test_code": "va_letters", "eye": "OS", "score": {"logmar": 0.0}},
            {"test_code": "color", "eye": "OU", "payload": {"errors": 2, "controlPassed": True}, "score": {"errors": 2}},
        ],
        lang="uz-latn",
    )
    assert out.overall == "yellow"
    assert any(c["id"] == "color_notice" for c in out.cards)

