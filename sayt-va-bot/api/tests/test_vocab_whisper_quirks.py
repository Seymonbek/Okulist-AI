"""Whisper'ning o'lchovda topilgan odatlari (306 TTS namunasi): "harfi" -> "ха эр", "буклыша",
rus rejimida o'zbekcha "Ko'rinmayapti" -> "ка ры ка". Sayt (letterMatcher.ts) bilan bir xil qoidalar."""

import pytest

from app.services.vocab import match_letter_command, match_vocab


@pytest.mark.parametrize(
    "text,expected",
    [
        ("зэ ха эр", "Z"), ("тэ ха э", "T"), ("тэ ха эр тэ", "T"), ("ка х эр", "K"),
        ("дэ ха эр дэ", "D"), ("уха эр", "U"), ("А ха эр", "A"), ("эр", "R"), ("эр ха эр", "R"),
        ("ка эр", None),  # noaniq — qayta aytilsin, noto'g'ri harf emas
    ],
)
def test_cyrillic_harfi_is_stripped(text, expected):
    assert match_vocab(text, "letters").label == expected


@pytest.mark.parametrize("text", ["буклыша", "бук воша", "Буква ша"])
def test_glued_bukva_variants(text):
    assert match_vocab(text, "sivtsev").label == "Ш"


@pytest.mark.parametrize("text", ["ка ры ка", "ка ра бэ", "ка р б"])
def test_korinmayapti_distortions_are_cannot_see_not_k(text):
    assert match_letter_command(text, "sivtsev") == ("control", "CANNOT_SEE")


def test_plain_ka_is_still_k_and_ka_r_is_ambiguous():
    assert match_letter_command("ка", "sivtsev") == ("letter", "К")
    assert match_letter_command("ка р", "sivtsev") is None
