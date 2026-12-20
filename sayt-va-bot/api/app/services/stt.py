"""Audio decoding, VAD trimming, and faster-whisper closed-vocab STT."""

import base64
import io
import time
import wave
from dataclasses import dataclass

import logging
from concurrent.futures import Future, ThreadPoolExecutor

import av
import httpx
import numpy as np

from app.config import get_settings
from app.services import ai_providers
from app.services.vocab import match_vocab

_whisper_model = None
# Gemini so'rovlari uchun (tarmoq kutadi, CPU emas) — Whisper bilan parallel
_GEMINI_POOL = ThreadPoolExecutor(max_workers=4, thread_name_prefix="gemini-stt")
logger = logging.getLogger("okulist.stt")

# Gemini ishlamasa (kalit, kvota, model nomi), har so'rovda 2,6 s behuda kutilmasin:
# ketma-ket GEMINI_MAX_FAILS xatodan keyin GEMINI_COOLDOWN_S davomida Gemini chetlab o'tiladi.
GEMINI_MAX_FAILS = 3
GEMINI_COOLDOWN_S = 600.0
# Kvota tugasa (HTTP 429 "exceeded your current quota") u tez tiklanmaydi: birinchi 429 dayoq 30 daqiqa
# chetlab o'tamiz. 15-dekabr prod logi: har 10 daqiqada yana 3 ta so'rov 429 olib, behuda kutilardi.
GEMINI_QUOTA_COOLDOWN_S = 1800.0
_gemini_state = {"fails": 0, "skip_until": 0.0}


def gemini_available(now: float | None = None) -> bool:
    return (now if now is not None else time.monotonic()) >= _gemini_state["skip_until"]


def _gemini_record(ok: bool, reason: str = "", cooldown: float | None = None) -> None:
    if ok:
        _gemini_state["fails"] = 0
        return
    if cooldown is not None:
        _gemini_state["fails"] = 0
        _gemini_state["skip_until"] = max(_gemini_state["skip_until"], time.monotonic() + cooldown)
        logger.warning("Gemini audio %s: %d s tanaffus", reason, int(cooldown))
        return
    _gemini_state["fails"] += 1
    logger.warning("Gemini harf tanish xatosi (%s/%s): %s", _gemini_state["fails"], GEMINI_MAX_FAILS, reason)
    if _gemini_state["fails"] >= GEMINI_MAX_FAILS:
        _gemini_state["skip_until"] = time.monotonic() + GEMINI_COOLDOWN_S
        _gemini_state["fails"] = 0
        logger.warning("Gemini audio: %d s tanaffus", int(GEMINI_COOLDOWN_S))


def preload_whisper_model() -> None:
    """Warm up WhisperModel at API startup so the first voice trial is fast."""
    _get_whisper_model()


def _get_whisper_model():
    global _whisper_model
    if _whisper_model is None:
        from faster_whisper import WhisperModel

        settings = get_settings()
        model_size = getattr(settings, "whisper_model_size", "base")
        _whisper_model = WhisperModel(model_size, device="cpu", compute_type="int8")
    return _whisper_model


def decode_audio_to_16k_mono(audio_bytes: bytes) -> np.ndarray:
    """Decode WAV/WebM/MP4/OGG audio bytes to 16 kHz mono float32 numpy array."""
    if len(audio_bytes) >= 12 and audio_bytes[:4] == b"RIFF" and audio_bytes[8:12] == b"WAVE":
        with wave.open(io.BytesIO(audio_bytes), "rb") as wf:
            sr = wf.getframerate()
            channels = wf.getnchannels()
            sampwidth = wf.getsampwidth()
            frames = wf.readframes(wf.getnframes())
            if sampwidth == 2:
                pcm = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
            else:
                pcm = np.frombuffer(frames, dtype=np.uint8).astype(np.float32) / 128.0 - 1.0
            if channels > 1:
                pcm = pcm.reshape(-1, channels).mean(axis=1)
            if sr != 16000 and len(pcm) > 0:
                new_len = int(len(pcm) * 16000 / sr)
                pcm = np.interp(
                    np.linspace(0, len(pcm) - 1, new_len),
                    np.arange(len(pcm)),
                    pcm,
                ).astype(np.float32)
            return pcm

    container = av.open(io.BytesIO(audio_bytes))
    resampler = av.audio.resampler.AudioResampler(format="flt", layout="mono", rate=16000)
    chunks: list[np.ndarray] = []
    for frame in container.decode(audio=0):
        for resampled in resampler.resample(frame):
            arr = resampled.to_ndarray()
            chunks.append(arr.reshape(-1))
    if not chunks:
        return np.zeros(0, dtype=np.float32)
    return np.concatenate(chunks).astype(np.float32)


def trim_silence_rms(pcm: np.ndarray, threshold: float = 0.012, sr: int = 16000) -> np.ndarray:
    """Trim leading and trailing silence using frame RMS energy."""
    if len(pcm) < int(0.1 * sr):
        return pcm
    hop = int(0.02 * sr)
    energies = [
        float(np.sqrt(np.mean(pcm[i : i + hop] ** 2)))
        for i in range(0, len(pcm) - hop + 1, hop)
    ]
    active = [idx for idx, e in enumerate(energies) if e >= threshold]
    if not active:
        return pcm
    start = max(0, (active[0] - 3) * hop)
    end = min(len(pcm), (active[-1] + 5) * hop)
    return pcm[start:end]


@dataclass(frozen=True)
class SttResult:
    label: str | None
    confidence: float
    raw_transcript: str
    engine: str
    latency_ms: int


HOTWORDS_BY_VOCAB: dict[str, str] = {
    "letters": "A, O, U, K, L, T, Z, R, N, D, a, o, u, ka, el, te, ze, er, en, de, а, о, у, ка, эль, тэ, зэ, эр, эн, дэ, ko'rinmayapti, bilmayman",
    "sivtsev": "Ш, Б, М, Н, К, Ы, ша, бэ, эм, эн, ка, ы, и, не вижу, ko'rinmayapti, bilmayman",
    "directions": "tepa, past, o'ng, chap, yuqori, quyi, vverx, vniz, pravo, levo, bilmayman",
    "digits": "nol, bir, ikki, uch, to'rt, besh, olti, yetti, sakkiz, to'qqiz",
}

INITIAL_PROMPT_BY_VOCAB: dict[str, str | None] = {
    "letters": None,
    "sivtsev": None,
    "directions": "Yo'nalish javobi:",
    "digits": "Son javobi:",
}


def _pcm_to_wav_bytes(pcm: np.ndarray, sr: int = 16000) -> bytes:
    int16_pcm = np.clip(pcm * 32767.0, -32768, 32767).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(int16_pcm.tobytes())
    return buf.getvalue()


def _gemini_classify_letter(wav_bytes: bytes, vocab_name: str, settings) -> tuple[str | None, str]:
    api_key = (getattr(settings, "ai_api_key", "") or "").strip()
    if not api_key or getattr(settings, "environment", "") == "test" or getattr(settings, "ai_provider", "gemini") != "gemini":
        return None, ""
    if vocab_name == "sivtsev":
        choices = "Ш, Б, М, Н, К, Ы"
        prompt = (
            "The user is taking an eye-chart vision test (Sivtsev-Golovin Cyrillic chart) "
            "speaking in Uzbek or Russian. They spoke ONE letter from ONLY this set: "
            f"{choices} (or said they cannot see it -> UNKNOWN). "
            "Note: Uzbek/Russian speakers often pronounce Ы as 'ы', 'и', 'i', or 'yeri', and Ш as 'sha', Б as 'be', М as 'em', Н as 'en', К as 'ka'. "
            "Reply with ONLY a single character from {Ш, Б, М, Н, К, Ы}, or UNKNOWN, or NONE if silent/unclear."
        )
    else:
        choices = "A, O, U, K, L, T, Z, R, N, D"
        prompt = (
            "The user is taking an eye-chart vision test speaking in Uzbek, Russian, or English. "
            "They spoke ONE letter from ONLY this set: "
            f"{choices} (or said they cannot see it -> UNKNOWN). "
            "Reply with ONLY a single uppercase Latin letter from {A, O, U, K, L, T, Z, R, N, D}, or UNKNOWN, or NONE if silent/unclear."
        )

    model_name = getattr(settings, "stt_gemini_model", "") or "gemini-3.6-flash"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {
                        "inlineData": {
                            "mimeType": "audio/wav",
                            "data": base64.b64encode(wav_bytes).decode("ascii"),
                        }
                    },
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.0,
            "maxOutputTokens": 64,
            **ai_providers.fast_generation(model_name),
        },
    }
    try:
        resp = httpx.post(
            url, json=payload, headers={"x-goog-api-key": api_key},
            timeout=float(getattr(settings, "stt_gemini_timeout_s", 4.5)),
        )
        if resp.status_code != 200:
            delay = None
            if resp.status_code == 429:
                delay = ai_providers.retry_after(resp, GEMINI_QUOTA_COOLDOWN_S)
            elif resp.status_code in (401, 403):
                delay = GEMINI_COOLDOWN_S
            _gemini_record(False, f"HTTP {resp.status_code}", cooldown=delay)
            return None, ""
        raw = ai_providers.gemini_text(resp.json())
        _gemini_record(True)
        if not raw or "NONE" in raw.upper():
            return None, raw
        if "UNKNOWN" in raw.upper():
            return "unknown", raw
        m = match_vocab(raw, vocab_name)
        return m.label, raw
    except Exception as exc:  # noqa: BLE001 - tarmoq/timeout/JSON xatosi
        _gemini_record(False, type(exc).__name__)
        return None, ""


@dataclass
class WhisperTuning:
    """Bitta harf/so'z uchun Whisper sozlamalari (scripts/eval_letter_stt.py bilan o'lchangan).

    306 ta TTS namunasida (o'zbek/rus ovozlari, 3 xil tezlik): eski sozlama 58.5% / 2.1 s,
    shu sozlama 67.0% / 1.4 s. 15-dekabr: lug'at tuzatishlari ("harfi" -> "ха эр", "буклыша",
    "Ko'rinmayapti" uchun 2-o'tish) bilan 76.5% -> 82.7%, noto'g'ri harf soni o'zgarmadi (28).
    beam_size=3 sinaldi: 80.7% va sekinroq — 1 qoldirildi. Hotwords foydali, lekin cheklovsiz Whisper ro'yxatni javobga
    ko'chirib yozardi ("A, O, U," / "бэ, бэ, бэ…"): max_new_tokens va takrorlarni yig'ish buni kesadi.
    """

    use_hotwords: bool = True
    max_new_tokens: int = 10
    no_repeat_ngram_size: int = 0
    beam_size: int = 1


TUNING = WhisperTuning()


def _collapse_repeats(text: str, max_tokens: int = 4) -> str:
    """"u, u, u, u" -> "u"; juda uzun matnni birinchi bir necha so'zga qisqartiradi."""
    out: list[str] = []
    for raw in text.replace(",", " ").split():
        tok = raw.strip(".!?;:")
        if not tok:
            continue
        if out and out[-1].lower() == tok.lower():
            continue
        out.append(tok)
        if len(out) >= max_tokens:
            break
    return " ".join(out)


def _run_whisper_pass(
    model,
    pcm: np.ndarray,
    hotwords: str | None,
    initial_prompt: str | None = None,
    language: str | None = None,
) -> str:
    segments, _ = model.transcribe(
        pcm,
        language=language,
        beam_size=TUNING.beam_size,
        best_of=1,
        temperature=0.0,
        without_timestamps=True,
        no_speech_threshold=0.7,
        condition_on_previous_text=False,
        vad_filter=False,
        hotwords=hotwords if TUNING.use_hotwords else None,
        initial_prompt=initial_prompt,
        max_new_tokens=TUNING.max_new_tokens,
        no_repeat_ngram_size=TUNING.no_repeat_ngram_size,
    )
    valid_texts: list[str] = []
    for seg in segments:
        if getattr(seg, "no_speech_prob", 0.0) > 0.88:
            continue
        if getattr(seg, "avg_logprob", 0.0) < -2.7:
            continue
        txt = seg.text.strip()
        if txt:
            valid_texts.append(txt)
    return _collapse_repeats(" ".join(valid_texts).strip())


def whisper_pass_languages(vocab_name: str, lang_hint: str | None) -> list[str | None]:
    """Whisper qaysi tillarda (tartib bilan) o'tkaziladi. None = avtomatik aniqlash.

    Keyingi o'tish faqat oldingisi harf topmasa ishlaydi. Tartib 306 ta namunadagi barcha
    kombinatsiyalarni solishtirib tanlangan (scripts/eval_letter_stt.py, 15-dekabr):
    - sivtsev: ["ru", None] 96/108 (10 ta noto'g'ri harf) -> ["en", "ru", "uz"] 104/108 (3 ta).
      Rus rejimi "Эн" ni "М" deb yozadi, ingliz rejimi "n" deb to'g'ri yozadi.
    - letters: ["ru", None] -> ["ru", "uz", "en"]: avto-til o'tishi ikki baravar sekin
      (til aniqlash, ~1,4 s) va aniqroq ham emas; o'zbekcha "U", "Ka harfi" uz rejimida yaxshiroq.
    """
    if vocab_name == "sivtsev":
        return ["en", "ru", "uz"]
    if vocab_name == "letters" or lang_hint == "ru":
        return ["ru", "uz", "en"]
    return [None, "en"]


PASS_LANGUAGES_FN = whisper_pass_languages

# Oxirgi zaxira: hotwords'siz rus o'tishi. Hotwords Whisper'ni ro'yxatdagi so'zlarga og'diradi va juda qisqa
# "А."/"Ка харфи" ni ba'zan bo'sh qoldiradi; hotwords'siz o'tish ularni topadi (306 namunada +5 to'g'ri).
# Lekin u ko'proq "gallyutsinatsiya" qiladi ("Слышь а", "Да"), shuning uchun faqat BITTA so'z va u
# odatiy so'z bo'lmasa qabul qilinadi — shunda noto'g'ri harf soni oshmaydi.
_FALLBACK_REJECT = {"da", "net", "ne", "nu", "vot", "tak", "eto"}


# Rus o'tishi adashtiradigan juftlar uchun ikkinchi o'tish (faqat shu harf chiqqanda ishlaydi):
#  - "O": rus rejimi o'zbekcha "U" ni ham "о" deb yozadi (306 namunada: O 6, U 6). O'zbek rejimi
#    U uchun "u"/"o u" yozadi, O uchun hech qachon — shunda U.
#  - "D": rus rejimi "Тэ" ni "дэ" deb yozadi; ingliz rejimi aniq "t" desa — T.
_RECHECK: dict[str, tuple[str, frozenset[str], str]] = {
    "O": ("uz", frozenset({"u", "o u", "uu"}), "U"),
    "D": ("en", frozenset({"t", "tee", "ti"}), "T"),
}


def recheck_letter(label: str | None, first_lang: str | None, run_pass) -> str | None:
    """run_pass(lang) -> transcript. Faqat lotin harflari va rus o'tishi natijasi uchun."""
    rule = _RECHECK.get(label or "")
    if rule is None or first_lang != "ru":
        return label
    from app.services.vocab import match_key

    lang, keys, new_label = rule
    return new_label if match_key(run_pass(lang)) in keys else label


def fallback_transcript_ok(text: str) -> bool:
    from app.services.vocab import match_key

    tokens = [t for t in match_key(text).split(" ") if t]
    return len(tokens) == 1 and tokens[0] not in _FALLBACK_REJECT


def transcribe_command(
    audio_bytes: bytes, vocab_name: str, lang_hint: str | None = None, *, allow_cloud_voice: bool | None = None
) -> SttResult:
    """Decode audio, reject silence, pad short clips, run faster-whisper with hotwords + prompt, and match."""
    t0 = time.perf_counter()
    pcm = decode_audio_to_16k_mono(audio_bytes)
    pcm = trim_silence_rms(pcm, threshold=0.01)

    # Reject empty or near-silent clips before calling Whisper
    peak = float(np.max(np.abs(pcm))) if len(pcm) > 0 else 0.0
    if len(pcm) < 1000 or peak < 0.011:
        return SttResult(
            label=None,
            confidence=0.0,
            raw_transcript="",
            engine="whisper-vad",
            latency_ms=int((time.perf_counter() - t0) * 1000),
        )

    # Normalize peak to ~0.78 and pad 250 ms silence on both ends so short consonants aren't clipped
    if peak > 0:
        pcm = (pcm / peak * 0.78).astype(np.float32)
    pad = np.zeros(4000, dtype=np.float32)
    padded_pcm = np.concatenate([pad, pcm, pad])

    settings = get_settings()
    # Gemini (tarmoq) va Whisper (CPU) PARALLEL ishlaydi. Avval ketma-ket edi: Gemini 2,6 s kutib
    # xato berardi, keyin Whisper boshlanardi — prodda javob medianasi 5,7 s edi.
    gemini_future: Future | None = None
    use_cloud = (
        allow_cloud_voice is not False
        and vocab_name in ("letters", "sivtsev")
        and getattr(settings, "environment", "") != "test"
    )
    if use_cloud and getattr(settings, "ai_api_key", "") and gemini_available():
        gemini_future = _GEMINI_POOL.submit(
            _gemini_classify_letter, _pcm_to_wav_bytes(padded_pcm), vocab_name, settings
        )

    def _gemini_result(wait_s: float) -> SttResult | None:
        if gemini_future is None:
            return None
        try:
            gem_label, gem_raw = gemini_future.result(timeout=max(0.0, wait_s))
        except Exception:  # noqa: BLE001 - vaqt tugadi yoki xato: Whisper natijasi qoladi
            return None
        if gem_label is None:
            return None
        return SttResult(
            label=gem_label,
            confidence=0.95,
            raw_transcript=gem_raw or gem_label,
            engine="gemini-audio",
            latency_ms=int((time.perf_counter() - t0) * 1000),
        )

    model = _get_whisper_model()
    hotwords = HOTWORDS_BY_VOCAB.get(vocab_name)
    prompt = INITIAL_PROMPT_BY_VOCAB.get(vocab_name)

    pass_langs = PASS_LANGUAGES_FN(vocab_name, lang_hint)

    pass_cache: dict[str | None, str] = {}

    def run_pass(plang: str | None) -> str:
        if plang not in pass_cache:
            pass_cache[plang] = _run_whisper_pass(
                model, padded_pcm, hotwords=hotwords, initial_prompt=prompt, language=plang
            )
        return pass_cache[plang]

    transcript = ""
    match = match_vocab("", vocab_name)
    for idx, plang in enumerate(pass_langs):
        if idx > 0 and peak < 0.02:
            break
        cand_txt = run_pass(plang)
        if not transcript and cand_txt:
            transcript = cand_txt
        cand_match = match_vocab(cand_txt, vocab_name)
        if cand_match.label is not None:
            transcript = cand_txt
            match = cand_match
            if vocab_name == "letters":
                checked = recheck_letter(match.label, plang, run_pass)
                if checked != match.label:
                    match = type(match)(label=checked, score=match.score, matched_token=match.matched_token)
            break

    if match.label is None and vocab_name in ("letters", "sivtsev") and peak >= 0.02:
        fb_txt = _run_whisper_pass(model, padded_pcm, hotwords=None, initial_prompt=None, language="ru")
        if fb_txt and fallback_transcript_ok(fb_txt):
            fb_match = match_vocab(fb_txt, vocab_name)
            if fb_match.label is not None:
                transcript = fb_txt
                match = fb_match

    whisper_res = SttResult(
        label=match.label,
        confidence=match.score,
        raw_transcript=transcript,
        engine="whisper-base",
        latency_ms=int((time.perf_counter() - t0) * 1000),
    )
    deadline = t0 + float(getattr(settings, "stt_gemini_timeout_s", 4.5)) + 0.3
    if gemini_future is not None:
        # No waiting on remote speech if Whisper already has a match.
        if whisper_res.label is not None and not gemini_future.done():
            return whisper_res
        gemini = _gemini_result(deadline - time.perf_counter())
        if gemini is not None:
            return gemini
    if whisper_res.label is not None:
        return whisper_res
    # Legacy clients never opted into a second cloud processor.
    remaining = deadline - time.perf_counter()
    if (use_cloud and allow_cloud_voice is True and remaining > 0.25
            and getattr(settings, "groq_stt_api_key", "") and ai_providers.groq_audio.ready()):
        future = _GEMINI_POOL.submit(
            ai_providers.groq_transcript, _pcm_to_wav_bytes(padded_pcm), settings, remaining
        )
        try:
            text = future.result(timeout=max(0.0, deadline - time.perf_counter()))
        except TimeoutError:
            future.cancel()
            return whisper_res
        matched = match_vocab(text, vocab_name)
        if matched.label is not None:
            return SttResult(matched.label, matched.score, text, "groq-whisper",
                             int((time.perf_counter() - t0) * 1000))
    return whisper_res
