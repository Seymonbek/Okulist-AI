"""Qurilmadagi ko'z rasmi tahlili natijasi: xulosa qoidasi va PDF."""

from app.services.pdf_report import generate_session_pdf
from app.services.rules import evaluate_session, eye_photo_card

VA = [
    {"test_code": "va_letters", "eye": "OD", "payload": {}, "score": {"logmar": 0.0, "decimal": 1.0}},
    {"test_code": "va_letters", "eye": "OS", "payload": {}, "score": {"logmar": 0.0, "decimal": 1.0}},
]


def _eye(findings, urgency=None):
    return {"test_code": "eye_photo", "eye": "OU", "payload": {"findings": findings, "ai_urgency": urgency}, "score": {}}


def test_attention_makes_yellow_with_card():
    ev = evaluate_session(VA + [_eye([{"id": "ptosis", "level": "attention"}])], lang="uz-latn")
    assert ev.overall == "yellow"
    card = next(c for c in ev.cards if c["id"] == "eye_photo_attention")
    assert "ptoz" in card["what_detected"]
    assert "tashxis emas" in card["what_it_could_mean"]


def test_borderline_only_does_not_change_result():
    ev = evaluate_session(VA + [_eye([{"id": "redness", "level": "borderline"}])], lang="uz-latn")
    assert ev.overall == "green"
    assert not any(c["id"] == "eye_photo_attention" for c in ev.cards)


def test_ai_urgent_card_is_today_but_not_red():
    card = eye_photo_card({"findings": [], "ai_urgency": "urgent"}, "ru")
    assert card["severity"] == "yellow"
    assert card["timeframe"] == "Сегодня"


def test_pdf_lists_eye_photo_readably():
    results = VA + [_eye([{"id": "alignment", "level": "attention"}, {"id": "redness", "level": "ok"}])]
    ev = evaluate_session(results, lang="uz-latn")
    pdf = generate_session_pdf(
        session_id="s1",
        profile_name="Test",
        birth_year=None,
        uses_glasses=None,
        distance_mm=1500,
        input_mode="kiosk",
        evaluation={"overall": ev.overall, "cards": ev.cards, "eye_metrics": ev.eye_metrics},
        results_list=results,
    )
    assert pdf[:4] == b"%PDF" and len(pdf) > 1000
