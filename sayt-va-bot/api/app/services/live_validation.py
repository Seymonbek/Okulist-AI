"""Aniqlik foizlari — faqat haqiqiy sinovlardan (validation_records jadvali).

Uchta o'lchov:
  * voice_letter — ishtirokchi ekrandagi harfni o'qiydi; tizim to'g'ri tanidimi (ovoz tanish aniqligi).
  * eye_cover   — ishtirokchiga "chapni yoping / o'ngni yoping / ikkalasi ochiq" deyiladi;
                  ko'z nazorati shu holatni to'g'ri aniqladimi.
  * eye_scan    — ko'z skaneri natijasi tekshiruvchi belgilagan haqiqiy holat bilan solishtiriladi
                  (har bir belgi uchun sezgirlik va o'ziga xoslik).

Har bir foiz 95% Wilson ishonch oralig'i va n bilan beriladi: kichik n da oraliq keng bo'ladi —
bu raqamni ortiqcha bo'rttirib ko'rsatmaslik uchun.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from typing import Any, Iterable

from app.services.validation_metrics import wilson

COVER_STATES = ("left", "right", "none")
SCAN_SIGNS = ("ptosis", "alignment", "redness", "pupil", "yellow")
POSITIVE_LEVELS = {"borderline", "attention", "possible", "present"}
NEGATIVE_LEVELS = {"ok", "absent"}


def _rate(num: int, den: int) -> dict[str, Any]:
    return {
        "correct": num,
        "n": den,
        "pct": round(100 * num / den, 1) if den else None,
        "ci95": wilson(num, den),
    }


def voice_stats(payloads: Iterable[dict]) -> dict[str, Any]:
    rows = [p for p in payloads if p.get("shown")]
    ok = [p for p in rows if (p.get("heard") or "").upper() == str(p["shown"]).upper()]
    per_letter: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    confusions: Counter[str] = Counter()
    for p in rows:
        shown = str(p["shown"]).upper()
        heard = (p.get("heard") or "").upper()
        per_letter[shown][1] += 1
        if heard == shown:
            per_letter[shown][0] += 1
        else:
            confusions[f"{shown}→{heard or '∅'}"] += 1
    return {
        "overall": _rate(len(ok), len(rows)),
        "no_answer": sum(1 for p in rows if not p.get("heard")),
        "per_letter": {k: _rate(*v) for k, v in sorted(per_letter.items())},
        "top_confusions": [{"pair": k, "count": c} for k, c in confusions.most_common(6)],
    }


def cover_stats(payloads: Iterable[dict]) -> dict[str, Any]:
    rows = [p for p in payloads if p.get("instructed") in COVER_STATES]
    matrix = {s: Counter() for s in COVER_STATES}
    for p in rows:
        matrix[p["instructed"]][p.get("detected") or "unknown"] += 1
    correct = sum(matrix[s][s] for s in COVER_STATES)
    return {
        "overall": _rate(correct, len(rows)),
        "per_state": {s: _rate(matrix[s][s], sum(matrix[s].values())) for s in COVER_STATES},
        # Eng xavfli xato: ko'z ochiq turganda "yopiq" deyish (test noto'g'ri ko'z bilan o'tadi)
        "false_cover": _rate(
            sum(matrix["none"][d] for d in ("left", "right")), sum(matrix["none"].values())
        ),
        "wrong_side": _rate(matrix["left"]["right"] + matrix["right"]["left"], sum(matrix["left"].values()) + sum(matrix["right"].values())),
        "matrix": {s: dict(matrix[s]) for s in COVER_STATES},
    }


def _sens_spec(pairs: list[tuple[bool, bool]]) -> dict[str, Any]:
    tp = sum(1 for pred, truth in pairs if pred and truth)
    fn = sum(1 for pred, truth in pairs if not pred and truth)
    tn = sum(1 for pred, truth in pairs if not pred and not truth)
    fp = sum(1 for pred, truth in pairs if pred and not truth)
    return {
        "sensitivity": _rate(tp, tp + fn),
        "specificity": _rate(tn, tn + fp),
        "accuracy": _rate(tp + tn, len(pairs)),
        "tp": tp,
        "fn": fn,
        "tn": tn,
        "fp": fp,
    }


def scan_stats(payloads: Iterable[dict]) -> dict[str, Any]:
    rows = list(payloads)
    out: dict[str, Any] = {"n_scans": len(rows), "signs": {}}
    for source in ("phone", "ai"):
        all_pairs: list[tuple[bool, bool]] = []
        for sign in SCAN_SIGNS:
            pairs: list[tuple[bool, bool]] = []
            for p in rows:
                truth = (p.get("truth") or {}).get(sign)
                level = ((p.get(source) or {}) or {}).get(sign)
                if truth is None or level is None:
                    continue
                if level in POSITIVE_LEVELS:
                    pairs.append((True, bool(truth)))
                elif level in NEGATIVE_LEVELS:
                    pairs.append((False, bool(truth)))
            all_pairs.extend(pairs)
            out["signs"].setdefault(sign, {})[source] = _sens_spec(pairs)
        out[source] = _sens_spec(all_pairs)
    return out


def build_stats(records: Iterable[tuple[str, str, dict]]) -> dict[str, Any]:
    """records: (kind, participant, payload)."""
    by_kind: dict[str, list[dict]] = defaultdict(list)
    people: dict[str, set[str]] = defaultdict(set)
    for kind, participant, payload in records:
        by_kind[kind].append(payload or {})
        people[kind].add(participant)
    return {
        "voice_letter": {**voice_stats(by_kind["voice_letter"]), "participants": len(people["voice_letter"])},
        "eye_cover": {**cover_stats(by_kind["eye_cover"]), "participants": len(people["eye_cover"])},
        "eye_scan": {**scan_stats(by_kind["eye_scan"]), "participants": len(people["eye_scan"])},
    }
