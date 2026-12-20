"""Closed-vocabulary Uzbek/Cyrillic/Russian normalization and fuzzy matching (Spec 5.3).

Harf lug'ati (``letters`` va ``sivtsev``) ``app/data/letter_vocab.json`` dan o'qiladi. Xuddi shu fayl
qurilma ilovasida (``qurilma/src/lib/letterVocab.json``) ishlatiladi va ``tests/test_letter_vocab.py``
ikkalasi bir xilligini hamda moslashtirish qoidalari bir xil natija berishini tekshiradi.
"""

from dataclasses import dataclass
from functools import lru_cache
import json
from pathlib import Path
import re

CYRILLIC_TO_LATIN = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "yo",
    "ж": "j", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
    "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
    "ф": "f", "х": "x", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sh",
    "ъ": "", "ы": "i", "ь": "", "э": "e", "ю": "yu", "я": "ya",
    "ў": "o'", "қ": "q", "ғ": "g'", "ҳ": "h",
}

APOSTROPHE_VARIANTS = ("‘", "’", "ʻ", "ʼ", "`", "´")

LETTER_VOCAB_PATH = Path(__file__).resolve().parents[1] / "data" / "letter_vocab.json"

# Javob sifatida noto'g'ri qabul qilinishi mumkin bo'lgan Whisper "gallyutsinatsiyalari" uchun.
_UNKNOWN_LABEL = "unknown"

VOCAB_SYNONYMS: dict[str, dict[str, list[str]]] = {
    "directions": {
        "up": ["tepa", "tepaga", "yuqori", "yuqoriga", "vverx", "verx", "top", "up"],
        "down": ["past", "pastga", "quyi", "vniz", "niz", "bottom", "down"],
        "right": ["o'ng", "ong", "o'ngga", "ongga", "pravo", "napravo", "sprava", "right"],
        "left": ["chap", "chapga", "levo", "nalevo", "sleva", "left"],
        "unknown": ["bilmayman", "ko'rmayman", "korolmayman", "ne vizhu", "ne znayu", "skip"],
    },
    "digits": {
        "0": ["0", "nol", "no'l", "nul", "zero"],
        "1": ["1", "bir", "odin", "raz", "one"],
        "2": ["2", "ikki", "iki", "dva", "two"],
        "3": ["3", "uch", "tri", "three"],
        "4": ["4", "to'rt", "tort", "chetire", "chetyre", "four"],
        "5": ["5", "besh", "pyat", "five"],
        "6": ["6", "olti", "shest", "six"],
        "7": ["7", "yetti", "yeti", "sem", "seven"],
        "8": ["8", "sakkiz", "sakiz", "vosem", "eight"],
        "9": ["9", "to'qqiz", "toqqiz", "devyat", "nine"],
        "unknown": ["bilmayman", "ko'rmayman", "korolmayman", "ne vizhu"],
    },
}


def normalize_text(raw: str) -> str:
    """Lowercase, unify Uzbek apostrophes, transliterate Cyrillic, strip punctuation."""
    text = raw.strip().lower()
    for ap in APOSTROPHE_VARIANTS:
        text = text.replace(ap, "'")

    out: list[str] = []
    for ch in text:
        out.append(CYRILLIC_TO_LATIN.get(ch, ch))
    joined = "".join(out)
    joined = re.sub(r"[^a-z0-9'\s]", " ", joined)
    return re.sub(r"\s+", " ", joined).strip()


def match_key(raw: str) -> str:
    """Moslashtirish kaliti: normalize_text + apostroflarsiz (o'ng == ong)."""
    return re.sub(r"\s+", " ", normalize_text(raw).replace("'", "")).strip()


def phonetic_key(token: str) -> str:
    """Reduce Uzbek/Russian spelling variations to a coarse phonetic key."""
    s = token.replace("'", "")
    s = s.replace("q", "k").replace("x", "h")
    s = re.sub(r"(.)\1+", r"\1", s)
    return s


def levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, start=1):
        curr = [i]
        for j, cb in enumerate(b, start=1):
            cost = 0 if ca == cb else 1
            curr.append(min(curr[-1] + 1, prev[j] + 1, prev[j - 1] + cost))
        prev = curr
    return prev[-1]


@dataclass(frozen=True)
class VocabMatch:
    label: str | None
    score: float
    matched_token: str | None


@dataclass(frozen=True)
class _LetterTables:
    letters: dict[str, dict[str, list[str]]]  # "latin"/"sivtsev" -> belgi -> kalitlar
    control: dict[str, list[str]]  # CANNOT_SEE/REPEAT/STOP -> kalitlar
    fillers: frozenset[str]
    hallucinations: tuple[str, ...]


@lru_cache
def _letter_tables() -> _LetterTables:
    data = json.loads(LETTER_VOCAB_PATH.read_text(encoding="utf-8"))

    def keys(values: list[str]) -> list[str]:
        seen: list[str] = []
        for value in values:
            k = match_key(value)
            if k and k not in seen:
                seen.append(k)
        return seen

    return _LetterTables(
        letters={name: {label: keys(v) for label, v in data[name].items()} for name in ("latin", "sivtsev")},
        control={cmd: keys(v) for cmd, v in data["control"].items()},
        fillers=frozenset(keys(data["fillers"])),
        hallucinations=tuple(keys(data["hallucinations"])),
    )


def _contains_phrase(norm: str, phrase: str) -> bool:
    """So'z chegarasi bilan qidirish: 'yana' 'ulyana' ichida topilmaydi."""
    return re.search(rf"(?:^| ){re.escape(phrase)}(?: |$)", norm) is not None


# "Буква ша" -> "буклыша" / "бук воша" (o'lchovda uchragan): bukly-, buklo-, bukvo- ham
_GLUED_PREFIXES = ("bukva", "bukvo", "bukli", "bukly", "buklo", "bukv")
_GLUED_SUFFIXES = ("xarfi", "xarfe", "xarf", "harfi", "harfe", "harf", "arfe")


def _strip_glued_prefix(token: str) -> str:
    """Whisper "буква ка" / "U harfi" ni ko'pincha bitta so'z qilib yozadi:
    "bukvaka" -> "ka", "bukviy" -> "iy", "uxarfe" -> "u", "irxarfe" -> "ir"."""
    for prefix in _GLUED_PREFIXES:
        if token.startswith(prefix) and len(token) > len(prefix):
            token = token[len(prefix):]
            break
    for suffix in _GLUED_SUFFIXES:
        if token.endswith(suffix) and len(token) > len(suffix):
            token = token[: -len(suffix)]
            break
    return token


# O'zbekcha "harfi" so'zini Whisper ruscha rejimda "ха эр", "х эр", "ха э", "харфи" deb yozadi
# ("Ze harfi" -> "зэ ха эр"). O'lchov: 306 TTS namunasidagi xatolarning eng katta guruhi shu edi.
# Faqat HARFDAN KEYIN kelganda olib tashlanadi: yolg'iz "эр" (R harfi) tegilmaydi.
_HARFI_AFTER_TOKEN = re.compile(r"(?<=\S) (?:xa ?er ?(?:fi|f)?|x ?er(?:fi)?|xa e|xarfi?|xarf)(?= |$)")
_KORIN_LONG = re.compile(r"^k[ao] r\S* \S+")
_KORIN_SHORT = re.compile(r"^k[ao] r\S*$")
_HARFI_GLUED = re.compile(r"^(\S{1,3}?)xa er(?= |$)")


def _strip_cyrillic_harfi(norm: str) -> str:
    norm = _HARFI_GLUED.sub(r"\1", norm)  # "уха эр" -> "u"
    return _HARFI_AFTER_TOKEN.sub("", norm).strip()


def match_letter_command(transcript: str, alphabet: str) -> tuple[str, str] | None:
    """Harf testi transkriptini tahlil qilish.

    Qaytaradi: ("letter", "K") | ("control", "CANNOT_SEE"|"REPEAT"|"STOP") | None.
    Qoidalar qurilmadagi ``matchLetterCommand`` bilan bir xil.
    """
    tables = _letter_tables()
    table = tables.letters["sivtsev" if alphabet == "sivtsev" else "latin"]
    # "бук в аше" -> "bukvashe": ajralib qolgan "буква" ni qayta yopishtiramiz
    norm = re.sub(r"(?:^| )buk ?v ?", " bukv", match_key(transcript)).strip()
    if not norm:
        return None

    for phrase in tables.hallucinations:
        if _contains_phrase(norm, phrase):
            return None

    # 1. Boshqaruv so'zlari (ko'rinmayapti, qaytaring, stop) — butun so'z/ibora sifatida
    for cmd, phrases in tables.control.items():
        for phrase in phrases:
            if _contains_phrase(norm, phrase):
                return ("control", cmd)

    # O'zbekcha "Ko'rinmayapti" rus rejimida "ка ры ка", "ка ра бэ" bo'lib chiqadi: "К" deb olinmasin.
    # "ko/ka + r..." va yana so'z — ko'rinmayapti; faqat "ka r" — noaniq (qayta aytilsin).
    if _KORIN_LONG.match(norm):
        return ("control", "CANNOT_SEE")
    if _KORIN_SHORT.match(norm):
        return None
    norm = _strip_cyrillic_harfi(norm)
    raw_tokens = [t for t in norm.split(" ") if t and t not in tables.fillers]
    tokens = [t for t in (_strip_glued_prefix(t) for t in raw_tokens) if t and t not in tables.fillers]
    # "тэ (harfi) тэ" -> "te te": bir harfning takrori — bitta harf
    if len(tokens) > 1 and len(set(tokens)) == 1:
        tokens = tokens[:1]
    if not tokens or len(tokens) > 3:
        return None

    # Boshqaruv so'zlari biroz buzilgan holda ("belmayma" ~ "bilmayman"): faqat uzun so'zlar, <= 2 tahrir
    for tok in tokens:
        if len(tok) < 7:
            continue
        for cmd, phrases in tables.control.items():
            if any(" " not in p and len(p) >= 7 and levenshtein(tok, p) <= 2 for p in phrases):
                return ("control", cmd)

    def lookup(cand: str) -> str | None:
        for label, aliases in table.items():
            if cand in aliases:
                return label
        pk = phonetic_key(cand)
        if pk:
            for label, aliases in table.items():
                if any(phonetic_key(a) == pk for a in aliases):
                    return label
        if len(cand) >= 4:
            for label, aliases in table.items():
                if any(len(a) >= 4 and levenshtein(cand, a) <= 1 for a in aliases):
                    return label
        return None

    # 2. Butun ibora (masalan "qattiq i"), so'ng har bir so'z alohida:
    #    aniq -> fonetik (qa == ka) -> Levenshtein <= 1 (faqat >= 4 belgili so'zlar).
    whole = lookup(" ".join(tokens))
    if whole:
        return ("letter", whole)
    found = {label for label in (lookup(t) for t in tokens) if label}
    # Gapda ikki xil harf bo'lsa ("a... yo'q, o") javob noaniq: baholanmaydi, bemor qayta aytadi.
    if len(found) == 1:
        return ("letter", found.pop())
    return None


# --- Faqat server (Whisper) uchun tozalash -------------------------------------------------------
# Qurilma brauzer tanishidan foydalanadi va bu xatolarni bermaydi, shuning uchun match_letter_command
# (qurilma bilan bir xil qoidalar, letterCases.json) o'zgarmaydi: tozalash undan OLDIN, faqat STT
# matniga qo'llanadi. Har bir qoida scripts/eval_letter_stt.py namunalaridagi haqiqiy Whisper
# xatolaridan olingan va sozlashda ishlatilmagan ovozlar to'plamida tekshirilgan.
_ACCENT_FOLD = str.maketrans("âàáäãêèéëîìíïôòóöõûùúüÂÀÁÄÊÈÉËÎÌÍÏÔÒÓÖÛÙÚÜ", "aaaaaeeeeiiiiooooouuuuaaaaeeeeiiiioooouuuu")
# "Ko'rinmayapti" buzilgan holda: "kakarunmayapti", "kota meapti", "kata meapti"
_CANNOT_SEE_TAIL = re.compile(r"(?:ma?y?apti|meapti|mayapt)$")
# Whisper "Er harfi" ni inglizcha/turkcha yozishi: "ear harfe", "Here", "yr"
_R_ALIASES = {"ear", "here", "hear", "yr", "iyr", "eer"}
# "harfi" so'zining buzilgan ko'rinishlari (harf nomidan keyin keladi): "hor fr", "xa er", "xa b"
_HARFI_GARBLE = re.compile(r"^[hxaoerlfiyvb]{1,6}$")
_HARFI_GLUED_TAIL = re.compile(r"^(\S{1,3}?)(?:h?alf[eiy]?|h?arf[eiy]?|xalf[ei]?)$")


def whisper_fixups(transcript: str, vocab_name: str) -> str:
    """Whisper'ga xos buzilishlarni match_letter_command uchun tushunarli shaklga keltiradi."""
    text = transcript.translate(_ACCENT_FOLD)
    norm = match_key(text)
    if not norm:
        return transcript
    tokens = norm.split(" ")
    # 1) Ko'rinmayapti: uzun so'z "...mayapti/...meapti" bilan tugasa
    if any(len(t) >= 6 and _CANNOT_SEE_TAIL.search(t) for t in tokens):
        return "ko'rinmayapti"
    # 2) "Буква ша" -> "бухваша"/"бухлыша"/"Bukwa": к o'rniga х/w
    tokens = [re.sub(r"^bux(?=[vl])", "buk", t).replace("bukwa", "bukva") for t in tokens]
    # 3) Yopishgan "harfi": "kealfe" -> "ke", "irhalfe" -> "ir"
    tokens = [(_HARFI_GLUED_TAIL.sub(r"\1", t) if len(t) >= 4 else t) for t in tokens]
    if vocab_name == "letters":
        tokens = ["er" if t in _R_ALIASES else t for t in tokens]
    # 4) Harf nomidan keyin faqat "harfi" qoldiqlari kelsa ("a hor fr", "er xa er xa", "ze xa b"),
    #    birinchi so'zni qoldiramiz. Kamida bittasida h/x/f bo'lishi shart: "ka el" (ikki harf) tegilmaydi.
    if len(tokens) >= 2 and len(tokens[0]) <= 3:
        rest = tokens[1:]
        glued_x = len(tokens[0]) >= 2 and tokens[0].endswith("x")  # "ax er" = "A" + "xa er"
        if all(_HARFI_GARBLE.match(t) for t in rest) and (glued_x or any(re.search(r"[hxf]", t) for t in rest)):
            first = tokens[0]
            if len(first) >= 2 and first.endswith("x"):  # "ах эр" -> "ax er": "a"
                first = first[:-1]
            tokens = [first]
    return " ".join(tokens)


def _match_letters(transcript: str, vocab_name: str) -> VocabMatch:
    result = match_letter_command(transcript, "sivtsev" if vocab_name == "sivtsev" else "latin")
    if result is None:
        fixed = whisper_fixups(transcript, vocab_name)
        if fixed != transcript:
            result = match_letter_command(fixed, "sivtsev" if vocab_name == "sivtsev" else "latin")
    if result is None:
        return VocabMatch(label=None, score=0.0, matched_token=None)
    kind, value = result
    if kind == "letter":
        return VocabMatch(label=value, score=0.96, matched_token=match_key(transcript))
    if value == "CANNOT_SEE":
        return VocabMatch(label=_UNKNOWN_LABEL, score=0.9, matched_token=match_key(transcript))
    # REPEAT/STOP serverdan belgi sifatida qaytmaydi: qurilma xom matndan o'zi aniqlaydi.
    return VocabMatch(label=None, score=0.0, matched_token=None)


_GENERIC_HALLUCINATIONS = ("thank you", "thanks for watching", "subscribe", "subtitles by", "amara org", "bye")
_GENERIC_FILLERS = {"harf", "harfi", "bukva", "bu", "eto", "mmm", "emm", "nu", "mana"}


def match_vocab(transcript: str, vocab_name: str) -> VocabMatch:
    """Match an STT transcript against a closed vocabulary with fuzzy/phonetic fallback."""
    if vocab_name in ("letters", "sivtsev"):
        return _match_letters(transcript, vocab_name)

    vocab = VOCAB_SYNONYMS.get(vocab_name)
    if not vocab:
        return VocabMatch(label=None, score=0.0, matched_token=None)

    norm = match_key(transcript)
    if not norm:
        return VocabMatch(label=None, score=0.0, matched_token=None)
    if any(_contains_phrase(norm, p) for p in _GENERIC_HALLUCINATIONS):
        return VocabMatch(label=None, score=0.0, matched_token=None)

    tokens = [t for t in norm.split() if t not in _GENERIC_FILLERS]
    if not tokens:
        return VocabMatch(label=None, score=0.0, matched_token=None)

    if len(tokens) > 3:
        for syn in vocab.get("unknown", []):
            if _contains_phrase(norm, match_key(syn)):
                return VocabMatch(label="unknown", score=0.88, matched_token=norm)
        return VocabMatch(label=None, score=0.0, matched_token=None)

    candidates = [" ".join(tokens), *reversed(tokens)]
    for cand in candidates:
        for label, syns in vocab.items():
            if any(cand == match_key(s) for s in syns):
                return VocabMatch(label=label, score=0.96, matched_token=cand)
    for cand in candidates:
        pk = phonetic_key(cand)
        for label, syns in vocab.items():
            if pk and any(pk == phonetic_key(match_key(s)) for s in syns):
                return VocabMatch(label=label, score=0.88, matched_token=cand)
    for cand in candidates:
        if len(cand) < 4:
            continue
        for label, syns in vocab.items():
            for syn in syns:
                k = match_key(syn)
                if len(k) >= 4 and levenshtein(cand, k) <= 1:
                    return VocabMatch(label=label, score=0.78, matched_token=cand)
    return VocabMatch(label=None, score=0.0, matched_token=None)
