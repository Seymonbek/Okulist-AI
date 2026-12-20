"""Harf lug'ati: server va qurilma bir xil fayl va bir xil qoidalardan foydalanishini tekshiradi."""

import json
from pathlib import Path

import pytest

from app.services.vocab import LETTER_VOCAB_PATH, match_key, match_letter_command, match_vocab

QURILMA_LIB = Path(__file__).resolve().parents[3] / "qurilma" / "src" / "lib"
WEB_LIB = Path(__file__).resolve().parents[2] / "web" / "src" / "lib"


def _describe(raw: str, alphabet: str) -> str | None:
    res = match_letter_command(raw, alphabet)
    if res is None:
        return None
    kind, value = res
    return value if kind == "letter" else f"control:{value}"


def _cases() -> list[tuple[str, str, str | None]]:
    path = QURILMA_LIB / "letterCases.json"
    if not path.exists():
        return []
    return [tuple(c) for c in json.loads(path.read_text(encoding="utf-8"))["cases"]]


@pytest.mark.skipif(not QURILMA_LIB.exists(), reason="qurilma papkasi yo'q (serverdagi nusxa)")
def test_vocab_file_identical_to_kiosk_copy():
    assert json.loads(LETTER_VOCAB_PATH.read_text(encoding="utf-8")) == json.loads(
        (QURILMA_LIB / "letterVocab.json").read_text(encoding="utf-8")
    ), "qurilma/src/lib/letterVocab.json ni api/app/data/letter_vocab.json bilan bir xil qiling"


@pytest.mark.skipif(not WEB_LIB.exists(), reason="web papkasi yo'q")
def test_website_uses_same_vocab_and_cases():
    server = json.loads(LETTER_VOCAB_PATH.read_text(encoding="utf-8"))
    assert json.loads((WEB_LIB / "letterVocab.json").read_text(encoding="utf-8")) == server
    if QURILMA_LIB.exists():
        assert (WEB_LIB / "letterCases.json").read_text(encoding="utf-8") == (
            QURILMA_LIB / "letterCases.json"
        ).read_text(encoding="utf-8")


@pytest.mark.parametrize("raw,alphabet,expected", _cases())
def test_shared_cases_match_kiosk(raw, alphabet, expected):
    assert _describe(raw, alphabet) == expected


@pytest.mark.parametrize("alphabet", ["latin", "sivtsev"])
def test_no_alias_belongs_to_two_letters(alphabet):
    data = json.loads(LETTER_VOCAB_PATH.read_text(encoding="utf-8"))
    owner: dict[str, str] = {}
    for label, aliases in data[alphabet].items():
        for alias in aliases:
            key = match_key(alias)
            assert owner.get(key, label) == label, f"{key}: {owner.get(key)} va {label}"
            owner[key] = label
            assert _describe(alias, alphabet) == label, alias


def test_server_labels_for_stt_response():
    assert match_vocab("Ka.", "letters").label == "K"
    assert match_vocab("Не вижу", "letters").label == "unknown"
    assert match_vocab("qaytaring", "letters").label is None  # qurilma xom matndan aniqlaydi
    assert match_vocab("Ша", "sivtsev").label == "Ш"
    assert match_vocab("o'ngga", "directions").label == "right"
    assert match_vocab("to'rt", "digits").label == "4"
