"""Harf tanish aniqligini o'lchash: edge-tts ovozlari bilan namunalar yasab, transcribe_command orqali o'tkazadi.

Ishlatish (sayt-va-bot/api papkasidan):
    .venv/Scripts/python scripts/eval_letter_stt.py            # namunalar keshlanadi
    .venv/Scripts/python scripts/eval_letter_stt.py --noise 10 # 10 dB SNR shovqin qo'shib
    .venv/Scripts/python scripts/eval_letter_stt.py --verbose  # har bir xatoni ko'rsatish

Gemini o'chiq holda ishlaydi (faqat Whisper + lug'at), shuning uchun tashqi AI kalitisiz natija beradi.
Namunalar: scripts/.stt_samples/ (Gitga tushmaydi).
"""

from __future__ import annotations

import argparse
import asyncio
import io
import os
import sys
from collections import defaultdict
from pathlib import Path

os.environ["OKULIST_NO_ENV_FILE"] = "1"
os.environ.setdefault("ENVIRONMENT", "development")
os.environ["AI_API_KEY"] = ""

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import numpy as np  # noqa: E402

from app.services.stt import _pcm_to_wav_bytes, decode_audio_to_16k_mono, transcribe_command  # noqa: E402

SAMPLES_DIR = Path(__file__).resolve().parent / ".stt_samples"

UZ_VOICES = ["uz-UZ-MadinaNeural", "uz-UZ-SardorNeural"]
RU_VOICES = ["ru-RU-SvetlanaNeural", "ru-RU-DmitryNeural"]

# (vocab, kutilgan belgi, ovozlar, aytiladigan matnlar)
CASES: list[tuple[str, str, list[str], list[str]]] = [
    ("letters", "A", UZ_VOICES, ["A.", "A harfi."]),
    ("letters", "O", UZ_VOICES, ["O.", "O harfi."]),
    ("letters", "U", UZ_VOICES, ["U.", "U harfi."]),
    ("letters", "K", UZ_VOICES, ["Ka.", "Ka harfi."]),
    ("letters", "L", UZ_VOICES, ["El.", "El harfi."]),
    ("letters", "T", UZ_VOICES, ["Te.", "Te harfi."]),
    ("letters", "Z", UZ_VOICES, ["Ze.", "Ze harfi."]),
    ("letters", "R", UZ_VOICES, ["Er.", "Er harfi."]),
    ("letters", "N", UZ_VOICES, ["En.", "En harfi."]),
    ("letters", "D", UZ_VOICES, ["De.", "De harfi."]),
    ("letters", "A", RU_VOICES, ["А."]),
    ("letters", "O", RU_VOICES, ["О."]),
    ("letters", "U", RU_VOICES, ["У."]),
    ("letters", "K", RU_VOICES, ["Ка."]),
    ("letters", "L", RU_VOICES, ["Эль."]),
    ("letters", "T", RU_VOICES, ["Тэ."]),
    ("letters", "Z", RU_VOICES, ["Зэ."]),
    ("letters", "R", RU_VOICES, ["Эр."]),
    ("letters", "N", RU_VOICES, ["Эн."]),
    ("letters", "D", RU_VOICES, ["Дэ."]),
    ("letters", "unknown", UZ_VOICES, ["Ko'rinmayapti.", "Bilmayman."]),
    ("letters", "unknown", RU_VOICES, ["Не вижу."]),
    ("sivtsev", "Ш", RU_VOICES, ["Ша.", "Буква ша."]),
    ("sivtsev", "Б", RU_VOICES, ["Бэ.", "Буква бэ."]),
    ("sivtsev", "М", RU_VOICES, ["Эм.", "Буква эм."]),
    ("sivtsev", "Н", RU_VOICES, ["Эн.", "Буква эн."]),
    ("sivtsev", "К", RU_VOICES, ["Ка.", "Буква ка."]),
    ("sivtsev", "Ы", RU_VOICES, ["Ы.", "Буква ы."]),
    ("sivtsev", "Ш", UZ_VOICES, ["Sha."]),
    ("sivtsev", "Б", UZ_VOICES, ["Be."]),
    ("sivtsev", "М", UZ_VOICES, ["Em."]),
    ("sivtsev", "Н", UZ_VOICES, ["En."]),
    ("sivtsev", "К", UZ_VOICES, ["Ka."]),
    ("sivtsev", "unknown", UZ_VOICES, ["Ko'rinmayapti."]),
]

RATES = ["+0%", "+25%", "-20%"]


def _sample_path(voice: str, text: str, rate: str) -> Path:
    safe = "".join(ch if ch.isalnum() else "_" for ch in text)[:40]
    return SAMPLES_DIR / f"{voice}__{rate.replace('%', 'p')}__{safe}.mp3"


async def _ensure_samples() -> None:
    import edge_tts

    SAMPLES_DIR.mkdir(exist_ok=True)
    jobs = []
    for _vocab, _label, voices, texts in CASES:
        for voice in voices:
            for text in texts:
                for rate in RATES:
                    path = _sample_path(voice, text, rate)
                    if not path.exists() or path.stat().st_size < 500:
                        jobs.append((voice, text, rate, path))
    for idx, (voice, text, rate, path) in enumerate(jobs, 1):
        await edge_tts.Communicate(text, voice, rate=rate).save(str(path))
        if idx % 50 == 0 or idx == len(jobs):
            print(f"  namuna {idx}/{len(jobs)}", flush=True)


def _add_noise(pcm: np.ndarray, snr_db: float, rng: np.random.Generator) -> np.ndarray:
    signal_power = float(np.mean(pcm**2)) or 1e-8
    noise_power = signal_power / (10 ** (snr_db / 10))
    # Pushti shovqinga yaqin: oq shovqinni yumshatish (kutish zali g'uvillashi)
    white = rng.normal(0, 1, len(pcm)).astype(np.float32)
    pink = np.convolve(white, np.ones(8) / 8, mode="same")
    pink *= np.sqrt(noise_power / (float(np.mean(pink**2)) or 1e-8))
    return np.clip(pcm + pink, -1, 1).astype(np.float32)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--noise", type=float, default=None, help="SNR dB (masalan 10)")
    parser.add_argument("--verbose", action="store_true")
    parser.add_argument("--no-hotwords", action="store_true", help="Whisper hotwords ni o'chirib solishtirish")
    parser.add_argument("--max-tokens", type=int, default=None)
    parser.add_argument("--beam", type=int, default=None, help="Whisper beam_size (1 = greedy)")
    parser.add_argument("--langs", help="lotin harflari uchun Whisper tillari, masalan 'auto,en' yoki 'ru,auto'")
    parser.add_argument("--vocab-module", help="solishtirish uchun boshqa vocab.py (masalan eski versiya)")
    args = parser.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    import app.services.stt as stt_cfg

    if args.no_hotwords:
        stt_cfg.TUNING.use_hotwords = False
    if args.max_tokens is not None:
        stt_cfg.TUNING.max_new_tokens = args.max_tokens
    if args.beam is not None:
        stt_cfg.TUNING.beam_size = args.beam
    print(f"Sozlama: {stt_cfg.TUNING}")
    if args.langs:
        import app.services.stt as stt_mod

        override = [None if x == "auto" else x for x in args.langs.split(",")]
        base_fn = stt_mod.whisper_pass_languages
        stt_mod.PASS_LANGUAGES_FN = lambda v, h: override if v == "letters" else base_fn(v, h)
        print(f"Lotin harflari uchun Whisper tillari: {override}")
    if args.vocab_module:
        import importlib.util

        import app.services.stt as stt_module

        spec = importlib.util.spec_from_file_location("alt_vocab", args.vocab_module)
        alt = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(alt)
        stt_module.match_vocab = alt.match_vocab
        print(f"Lug'at: {args.vocab_module}")

    asyncio.run(_ensure_samples())
    rng = np.random.default_rng(7)

    per_label: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0])
    total = correct = wrong_letter = 0
    latencies: list[int] = []
    for vocab, label, voices, texts in CASES:
        for voice in voices:
            for text in texts:
                for rate in RATES:
                    pcm = decode_audio_to_16k_mono(_sample_path(voice, text, rate).read_bytes())
                    if args.noise is not None:
                        pcm = _add_noise(pcm, args.noise, rng)
                    res = transcribe_command(_pcm_to_wav_bytes(pcm), vocab, None)
                    latencies.append(res.latency_ms)
                    ok = res.label == label
                    total += 1
                    correct += ok
                    if not ok and res.label not in (None, "unknown") and label != "unknown":
                        wrong_letter += 1
                    per_label[(vocab, label)][0] += ok
                    per_label[(vocab, label)][1] += 1
                    if args.verbose and not ok:
                        print(f"  XATO {vocab:8} kutilgan={label:7} -> {res.label!s:7} | {voice} {rate} {text!r} => {res.raw_transcript!r}")

    print(f"\nJami: {correct}/{total} = {100 * correct / total:.1f}%   noto'g'ri harf: {wrong_letter}   "
          f"o'rtacha kechikish: {int(np.mean(latencies))} ms" + (f"   shovqin SNR {args.noise} dB" if args.noise is not None else ""))
    for (vocab, label), (ok, n) in sorted(per_label.items()):
        bar = "#" * int(20 * ok / n)
        print(f"  {vocab:8} {label:8} {ok:3}/{n:<3} {bar}")


if __name__ == "__main__":
    main()
