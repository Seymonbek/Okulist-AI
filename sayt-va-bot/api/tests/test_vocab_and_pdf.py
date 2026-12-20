import io
import wave
import numpy as np

from app.db import normalize_database_url
from app.services.pdf_report import generate_session_pdf
from app.services.stt import decode_audio_to_16k_mono, transcribe_command, trim_silence_rms
from app.services.vocab import match_vocab, normalize_text


def test_postgres_url_normalization():
    assert (
        normalize_database_url("postgresql://user:pass@host:5432/kozim")
        == "postgresql+asyncpg://user:pass@host:5432/kozim"
    )
    assert (
        normalize_database_url("postgres://user:pass@host:5432/kozim")
        == "postgresql+asyncpg://user:pass@host:5432/kozim"
    )


def test_normalize_and_match_letters():
    assert normalize_text("O‘ngga!") == "o'ngga"
    assert match_vocab("ka", "letters").label == "K"
    assert match_vocab("kay", "letters").label == "K"
    assert match_vocab("эл", "letters").label == "L"
    assert match_vocab("zet", "letters").label == "Z"
    assert match_vocab("tea", "letters").label == "T"
    assert match_vocab("air", "letters").label == "R"
    assert match_vocab("day", "letters").label == "D"
    assert match_vocab("bilmayman", "letters").label == "unknown"
    assert match_vocab("ko'rinmayapti", "letters").label == "unknown"
    assert match_vocab("Ko‘rinmayapti!", "letters").label == "unknown"
    assert match_vocab("te", "letters").label == "T"
    assert match_vocab("de", "letters").label == "D"
    assert match_vocab("da", "letters").label == "D"
    assert match_vocab("ша", "sivtsev").label == "Ш"
    assert match_vocab("бэ", "sivtsev").label == "Б"
    assert match_vocab("эм", "sivtsev").label == "М"
    assert match_vocab("эн", "sivtsev").label == "Н"
    assert match_vocab("ка", "sivtsev").label == "К"
    assert match_vocab("ы", "sivtsev").label == "Ы"
    # Whisper silence hallucinations must be rejected
    assert match_vocab("Thank you.", "letters").label is None
    assert match_vocab("Thanks for watching!", "letters").label is None


def test_silent_audio_rejected():
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        wf.writeframes(np.zeros(4000, dtype=np.int16).tobytes())
    res = transcribe_command(buf.getvalue(), "letters")
    assert res.label is None


def test_match_directions_and_digits():
    assert match_vocab("тепага", "directions").label == "up"
    assert match_vocab("o‘ngga", "directions").label == "right"
    assert match_vocab("to‘qqiz", "digits").label == "9"
    assert match_vocab("besh", "digits").label == "5"


def test_decode_wav_and_trim_silence():
    buf = io.BytesIO()
    sr = 16000
    samples = np.concatenate([
        np.zeros(1600, dtype=np.int16),
        (np.sin(np.linspace(0, 50, 3200)) * 12000).astype(np.int16),
        np.zeros(1600, dtype=np.int16),
    ])
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(samples.tobytes())

    pcm = decode_audio_to_16k_mono(buf.getvalue())
    assert pcm.dtype == np.float32
    assert len(pcm) == 6400
    trimmed = trim_silence_rms(pcm)
    assert len(trimmed) < len(pcm)


def test_generate_unicode_pdf():
    pdf_bytes = generate_session_pdf(
        session_id="12345678-aaaa-bbbb-cccc-1234567890ab",
        profile_name="O'tkirbek",
        birth_year=1994,
        uses_glasses=False,
        distance_mm=1000,
        input_mode="voice",
        evaluation={
            "overall": "green",
            "disclaimer": "Bu tibbiy tashxis emas, dastlabki skrining.",
            "summary_text": "Ko'rsatkichlar yaxshi.",
            "eye_metrics": {
                "OD": {"decimal": 1.0, "logmar": 0.0, "snellen": "6/6"},
                "OS": {"decimal": 1.0, "logmar": 0.0, "snellen": "6/6"},
            },
            "cards": [],
        },
        results_list=[],
    )
    assert pdf_bytes.startswith(b"%PDF")
    assert len(pdf_bytes) > 1000

