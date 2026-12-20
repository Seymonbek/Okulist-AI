"""Whisper'ga xos tozalash va qayta tekshirish qoidalari (15-dekabr sozlashi).

Barcha misollar scripts/eval_letter_stt.py namunalarida Whisper haqiqatan yozgan matnlar.
"""
import pytest

from app.services.stt import fallback_transcript_ok, recheck_letter, whisper_pass_languages
from app.services.vocab import match_letter_command, match_vocab, whisper_fixups


@pytest.mark.parametrize(
    ("raw", "vocab", "label"),
    [
        ("бухваша", "sivtsev", "Ш"),  # "Буква ша"
        ("бухлыша", "sivtsev", "Ш"),
        ("ke'alfe", "letters", "K"),  # "Ka harfi"
        ("Irhalfe", "letters", "R"),  # "Er harfi"
        ("ir hârfe", "letters", "R"),
        ("ear harfe", "letters", "R"),
        ("a ho'r f'r", "letters", "A"),  # "A harfi"
        ("эр ха эр ха", "letters", "R"),
        ("ах эр", "letters", "A"),
        ("Кахальфы", "letters", "K"),
        ("kakarunmayapti", "letters", "unknown"),  # "Ko'rinmayapti"
        ("kata meapti", "letters", "unknown"),
    ],
)
def test_whisper_garbles_are_recovered(raw, vocab, label):
    assert match_vocab(raw, vocab).label == label


@pytest.mark.parametrize(
    ("raw", "vocab"),
    [
        ("ка эль", "letters"),  # ikki harf — noaniq, qayta so'raladi
        ("a o u", "letters"),  # hotwords ro'yxatining nusxasi
        ("ка бэ", "sivtsev"),
        ("Слышь а", "letters"),
    ],
)
def test_ambiguous_stays_unrecognized(raw, vocab):
    label = match_vocab(raw, vocab).label
    if raw == "Слышь а":
        # Asosiy o'tishda "а" sifatida tanilishi mumkin, lekin zaxira o'tishi buni qabul qilmaydi
        assert not fallback_transcript_ok(raw)
    else:
        assert label is None


def test_fixups_do_not_change_qurilma_rules():
    # Umumiy qoidalar o'zgarmagan: tozalash faqat match_vocab (server STT) ichida
    assert match_letter_command("бухваша", "sivtsev") is None
    assert whisper_fixups("бухваша", "sivtsev") == "bukvasha"


def test_pass_order():
    assert whisper_pass_languages("sivtsev", None) == ["en", "ru", "uz"]
    assert whisper_pass_languages("letters", None) == ["ru", "uz", "en"]


def test_recheck_o_u_and_d_t():
    outs = {"uz": "u", "en": "t"}
    assert recheck_letter("O", "ru", lambda lang: outs[lang]) == "U"
    assert recheck_letter("D", "ru", lambda lang: outs[lang]) == "T"
    # O'zbek o'tishi ham "o" desa — O qoladi
    assert recheck_letter("O", "ru", lambda lang: "o") == "O"
    assert recheck_letter("D", "ru", lambda lang: "d") == "D"
    # Boshqa o'tishdan kelgan natija qayta tekshirilmaydi
    assert recheck_letter("O", "uz", lambda lang: "u") == "O"
    assert recheck_letter("K", "ru", lambda lang: "u") == "K"


@pytest.mark.parametrize(("raw", "ok"), [("А", True), ("Кахальфы", True), ("Да", False), ("Слышь а", False), ("", False)])
def test_fallback_filter(raw, ok):
    assert fallback_transcript_ok(raw) is ok
