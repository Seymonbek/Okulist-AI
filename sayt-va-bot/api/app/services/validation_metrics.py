"""Qurilma natijasini shifokor tekshiruvi bilan solishtirish (klinik validatsiya).

Kirish: CSV (``docs/final/validatsiya_shablon.csv``). Har qatorda bitta odam:
qurilma natijasi (OD/OS o'tkirlik va xulosa) va shifokor natijasi (OD/OS va xulosa).

Chiqish: sezgirlik/o'ziga xoslik (95% Wilson oralig'i), PPV/NPV, chalkashlik jadvali va
o'tkirlik bo'yicha mos kelish (Bland–Altman, 1 va 2 qator ichida).
"""

from __future__ import annotations

import csv
from dataclasses import dataclass, field
import io
import math
import re
from statistics import mean, pstdev

# Taqqoslash uchun mahalliy benchmark: Toshkent, 3–6 yoshli 540 bola (TDTU, 2025, annotatsiya)
BENCHMARK = {"sensitivity": 82.5, "specificity": 74.3, "source": "Toshkent, 3–6 yosh, 540 bola (TDTU, 2025)"}

APP_POSITIVE = {"yellow", "red", "emergency", "sariq", "qizil", "shoshilinch"}
APP_NEGATIVE = {"green", "yashil"}
DOCTOR_POSITIVE = {"ha", "yes", "1", "true", "referral", "yo'naltirildi", "yonaltirildi", "kerak"}
DOCTOR_NEGATIVE = {"yo'q", "yoq", "no", "0", "false", "normal", "kerak emas"}


def parse_acuity(raw: str | None) -> float | None:
    """'0.8', '0,8', '6/7.5', '20/25' -> o'nlik o'tkirlik. Bo'sh/noaniq -> None."""
    if raw is None:
        return None
    text = raw.strip().replace(",", ".")
    if not text or text in {"-", "—"}:
        return None
    m = re.fullmatch(r"(\d+(?:\.\d+)?)\s*/\s*(\d+(?:\.\d+)?)", text)
    if m:
        num, den = float(m.group(1)), float(m.group(2))
        return round(num / den, 3) if den else None
    try:
        value = float(text)
    except ValueError:
        return None
    return value if 0 < value <= 2.5 else None


def to_logmar(decimal_va: float) -> float:
    return -math.log10(decimal_va)


def wilson(successes: int, total: int, z: float = 1.96) -> tuple[float, float] | None:
    if total == 0:
        return None
    p = successes / total
    denom = 1 + z * z / total
    centre = (p + z * z / (2 * total)) / denom
    half = z * math.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / denom
    return round(100 * max(0.0, centre - half), 1), round(100 * min(1.0, centre + half), 1)


@dataclass
class Rate:
    num: int
    den: int

    @property
    def pct(self) -> float | None:
        return round(100 * self.num / self.den, 1) if self.den else None

    @property
    def ci(self) -> tuple[float, float] | None:
        return wilson(self.num, self.den)


@dataclass
class ValidationResult:
    rows_total: int = 0
    rows_used: int = 0
    skipped: list[str] = field(default_factory=list)
    tp: int = 0
    fp: int = 0
    tn: int = 0
    fn: int = 0
    eyes_compared: int = 0
    bias_logmar: float | None = None
    loa_logmar: tuple[float, float] | None = None
    within_1_line: Rate | None = None
    within_2_lines: Rate | None = None

    @property
    def sensitivity(self) -> Rate:
        return Rate(self.tp, self.tp + self.fn)

    @property
    def specificity(self) -> Rate:
        return Rate(self.tn, self.tn + self.fp)

    @property
    def ppv(self) -> Rate:
        return Rate(self.tp, self.tp + self.fp)

    @property
    def npv(self) -> Rate:
        return Rate(self.tn, self.tn + self.fn)


def _norm(value: str | None) -> str:
    return (value or "").strip().lower().replace("‘", "'").replace("’", "'")


def _doctor_positive(row: dict[str, str], threshold: float) -> bool | None:
    """Shifokor yo'naltirgan bo'lsa yoki biror ko'zda o'tkirlik chegaradan past bo'lsa — musbat."""
    verdict = _norm(row.get("shifokor_yonaltirdi"))
    if verdict in DOCTOR_POSITIVE:
        return True
    od, os_ = parse_acuity(row.get("shifokor_od")), parse_acuity(row.get("shifokor_os"))
    if verdict in DOCTOR_NEGATIVE:
        return False
    if od is None and os_ is None:
        return None
    return any(v is not None and v < threshold for v in (od, os_))


def evaluate_csv(text: str, threshold: float = 0.8) -> ValidationResult:
    reader = csv.DictReader(io.StringIO(text.lstrip("﻿")))
    res = ValidationResult()
    diffs: list[float] = []
    for idx, row in enumerate(reader, start=2):  # 1-qator sarlavha
        res.rows_total += 1
        app_verdict = _norm(row.get("qurilma_xulosa"))
        if app_verdict in APP_POSITIVE:
            app_pos = True
        elif app_verdict in APP_NEGATIVE:
            app_pos = False
        else:
            res.skipped.append(f"{idx}-qator: qurilma_xulosa noma'lum ({row.get('qurilma_xulosa')!r})")
            continue
        doc_pos = _doctor_positive(row, threshold)
        if doc_pos is None:
            res.skipped.append(f"{idx}-qator: shifokor natijasi yo'q")
            continue
        res.rows_used += 1
        if app_pos and doc_pos:
            res.tp += 1
        elif app_pos and not doc_pos:
            res.fp += 1
        elif not app_pos and doc_pos:
            res.fn += 1
        else:
            res.tn += 1
        for eye in ("od", "os"):
            a = parse_acuity(row.get(f"qurilma_{eye}"))
            d = parse_acuity(row.get(f"shifokor_{eye}"))
            if a and d:
                diffs.append(to_logmar(a) - to_logmar(d))
    res.eyes_compared = len(diffs)
    if diffs:
        res.bias_logmar = round(mean(diffs), 3)
        sd = pstdev(diffs) if len(diffs) > 1 else 0.0
        res.loa_logmar = (round(res.bias_logmar - 1.96 * sd, 3), round(res.bias_logmar + 1.96 * sd, 3))
        res.within_1_line = Rate(sum(1 for d in diffs if abs(d) <= 0.1 + 1e-9), len(diffs))
        res.within_2_lines = Rate(sum(1 for d in diffs if abs(d) <= 0.2 + 1e-9), len(diffs))
    return res


def _fmt(rate: Rate | None) -> str:
    if rate is None or rate.pct is None:
        return "—"
    ci = rate.ci
    return f"**{rate.pct}%** ({rate.num}/{rate.den}; 95% CI {ci[0]}–{ci[1]}%)" if ci else f"**{rate.pct}%**"


def render_markdown(r: ValidationResult, threshold: float = 0.8) -> str:
    lines = [
        "# Okulist AI — qurilma va shifokor natijasini solishtirish",
        "",
        f"Qatorlar: {r.rows_total}, hisobga olingani: **{r.rows_used}**. "
        f"Musbat (shifokorga kerak) mezoni: shifokor yo'naltirgan yoki biror ko'zda o'tkirlik < {threshold}. "
        "Qurilmada musbat: sariq, qizil yoki shoshilinch xulosa.",
        "",
        "## Skrining aniqligi",
        "",
        f"- Sezgirlik (muammoli odamni topish): {_fmt(r.sensitivity)}",
        f"- O'ziga xoslik (sog'lomni ortiqcha yubormaslik): {_fmt(r.specificity)}",
        f"- Musbat natija to'g'riligi (PPV): {_fmt(r.ppv)}",
        f"- Manfiy natija to'g'riligi (NPV): {_fmt(r.npv)}",
        "",
        "| | Shifokor: kerak | Shifokor: kerak emas |",
        "| --- | ---: | ---: |",
        f"| Qurilma: shifokorga | {r.tp} | {r.fp} |",
        f"| Qurilma: yaxshi | {r.fn} | {r.tn} |",
        "",
        f"Taqqoslash: {BENCHMARK['source']} — sezgirlik {BENCHMARK['sensitivity']}%, "
        f"o'ziga xoslik {BENCHMARK['specificity']}% (standart jadval bilan, boshqa yosh guruhi).",
        "",
        "## Ko'rish o'tkirligi bo'yicha mos kelish",
        "",
        f"- Solishtirilgan ko'zlar: **{r.eyes_compared}**",
    ]
    if r.eyes_compared:
        direction = "yomonroq" if (r.bias_logmar or 0) > 0 else "yaxshiroq"
        lines += [
            f"- O'rtacha farq (qurilma − shifokor): **{r.bias_logmar} logMAR** "
            f"(qurilma o'rtacha {abs(r.bias_logmar or 0) * 10:.1f} qator {direction} ko'rsatadi)",
            f"- Mos kelish chegaralari (95%): {r.loa_logmar[0]} … {r.loa_logmar[1]} logMAR",
            f"- 1 qator (0.1 logMAR) ichida: {_fmt(r.within_1_line)}",
            f"- 2 qator ichida: {_fmt(r.within_2_lines)}",
        ]
    if r.rows_used < 30:
        lines += [
            "",
            f"> ⚠️ Namuna kichik ({r.rows_used} kishi): ishonch oralig'i keng. Xulosa uchun kamida 30, "
            "yaxshisi 50+ kishi kerak, ulardan bir qismi ko'rishi past bo'lishi shart.",
        ]
    if r.skipped:
        lines += ["", "## Hisobga olinmagan qatorlar", ""] + [f"- {s}" for s in r.skipped]
    return "\n".join(lines) + "\n"
