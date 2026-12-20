"""Deterministic rule engine for KO'ZIM vision screening."""

from dataclasses import dataclass
from functools import lru_cache
import json
from pathlib import Path
from typing import Any

ADVICE_PATH = Path(__file__).resolve().parent.parent / "data" / "advice.json"

SEVERITY_RANK = {
    "incomplete": -1,
    "invalid": -1,
    "green": 0,
    "yellow": 1,
    "red": 2,
    "emergency": 3,
}

RULE_VERSION = "1.2.0"


@lru_cache
def load_advice_config() -> dict[str, Any]:
    """Load advice rules JSON once and cache it."""
    with ADVICE_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def _normalize_lang(lang: str | None) -> str:
    if lang in ("uz-latn", "uz-cyrl", "ru"):
        return lang
    if lang == "uz":
        return "uz-latn"
    return "uz-latn"


def logmar_to_decimal(logmar: float) -> float:
    """Convert logMAR to decimal acuity rounded to 2 decimal places."""
    return round(10 ** (-logmar), 2)


def logmar_to_snellen(logmar: float) -> str:
    """Convert logMAR to 6/x Snellen equivalent string."""
    denom = round(6 * (10**logmar))
    return f"6/{denom}"


def color_tritan_errors(payload: dict[str, Any], score: dict[str, Any] | None = None) -> int:
    """Ko'k-sariq (tritan) plastinadagi xatolar: sayt `tritanErrors` yuboradi, qurilma — `plates` ro'yxati."""
    score = score or {}
    for src in (score, payload):
        if src.get("tritanErrors") is not None:
            return int(src["tritanErrors"])
    plates = payload.get("plates") or []
    return sum(1 for p in plates if isinstance(p, dict) and p.get("axis") == "tritan" and not p.get("correct", True))


def color_needs_attention(payload: dict[str, Any], score: dict[str, Any] | None = None) -> bool:
    """2+ xato yoki ko'k-sariq plastina xato — kuzatish (sariq). Tritan buzilishi ko'pincha orttirilgan bo'ladi."""
    score = score or {}
    err_count = int(score.get("errors", payload.get("errors", 0)) or 0)
    return err_count >= 2 or color_tritan_errors(payload, score) >= 1


def classify_va_eye(logmar: float) -> str:
    """Classify a single eye's visual acuity per Spec 4.1 conservative thresholds."""
    if logmar <= 0.1 + 1e-9:
        return "green"
    if logmar <= 0.3 + 1e-9:
        return "yellow"
    return "red"


@dataclass(frozen=True)
class EvaluationOutput:
    overall: str
    status: str
    rule_version: str
    clinical_review_status: str
    disclaimer: str
    summary_text: str
    cards: list[dict[str, Any]]
    eye_metrics: dict[str, Any]
    doctor_review_required: bool


def _build_card(rule_obj: dict[str, Any], lang: str) -> dict[str, Any]:
    loc = rule_obj[lang]
    return {
        "id": rule_obj["id"],
        "severity": rule_obj["severity"],
        "what_detected": loc["what_detected"],
        "what_it_could_mean": loc["what_it_could_mean"],
        "actions": loc["actions"],
        "timeframe": loc["timeframe"],
        "specialist": loc["specialist"],
    }


def _summary_for_overall(overall: str, lang: str) -> str:
    summaries = {
        "uz-latn": {
            "incomplete": "Test natijalari to'liq saqlanmadi. Iltimos, skriningni yakunigacha bajaring.",
            "invalid": "Tekshiruv sharti (masalan, nazorat plastinasi yoki kalibrlash) o'tilmadi — natija haqiqiy emas.",
            "green": "Skrining ko'rsatkichlari yaxshi. Profilaktika uchun yiliga 1 marta shifokor ko'rigidan o'ting.",
            "yellow": "Ba'zi ko'rsatkichlar qo'shimcha kuzatuv yoki optometrist tekshiruvini tavsiya etadi.",
            "red": "Sezilarli o'zgarish belgisi aniqlandi. Yaqin kunlarda oftalmolog ko'rigidan o'tish tavsiya etiladi.",
            "emergency": "Shoshilinch belgilar qayd etildi. Test to'xtatildi — darhol tibbiy yordamga murojaat qiling.",
        },
        "uz-cyrl": {
            "incomplete": "Тест натижалари тўлиқ сақланмади. Илтимос, скринингни охиригача бажаринг.",
            "invalid": "Текширув шарти ўтилмади — натижа ҳақиқий эмас.",
            "green": "Скрининг кўрсаткичлари яхши. Профилактика учун йилига 1 марта шифокор кўригидан ўтинг.",
            "yellow": "Баъзи кўрсаткичлар қўшимча кузатув ёки оптометрист текширувини тавсия этади.",
            "red": "Сезиларли ўзгариш белгиси аниқланди. Яқин кунларда офтальмолог кўригидан ўтиш тавсия этилади.",
            "emergency": "Шошилинч белгилар қайд этилди. Тест тўхтатилди — дарҳол тиббий ёрдамга мурожаат қилинг.",
        },
        "ru": {
            "incomplete": "Результаты теста сохранены не полностью. Завершите проверку заново.",
            "invalid": "Контрольное условие (калибровка или контрольная пластина) не пройдено — результат недействителен.",
            "green": "Показатели скрининга в пределах нормы. Проходите профилактический осмотр раз в год.",
            "yellow": "Некоторые показатели требуют планового наблюдения или визита к оптометристу.",
            "red": "Выявлены заметные отклонения. Рекомендуется обратиться к офтальмологу в ближайшее время.",
            "emergency": "Отмечены тревожные симптомы. Тест остановлен — немедленно обратитесь за медицинской помощью.",
        },
    }
    return summaries[lang].get(overall, summaries[lang]["incomplete"])


def evaluate_session(
    results: list[dict[str, Any]],
    lang: str = "uz-latn",
    age_years: int | None = None,
    emergency_flags: list[str] | None = None,
    session_kind: str = "combined",
    calibration_method: str | None = None,
    force_incomplete: bool = False,
) -> EvaluationOutput:
    """Deterministically evaluate all results in a screening session (never returns green when empty)."""
    cfg = load_advice_config()
    norm_lang = _normalize_lang(lang)
    rules_by_id = {r["id"]: r for r in cfg["rules"]}
    disclaimer = cfg["disclaimers"][norm_lang]

    cards: list[dict[str, Any]] = []
    overall = "green"
    session_status = "completed"
    clinical_review_status = str(cfg["meta"].get("clinical_review_status", "clinical_review_required"))

    def bump(sev: str) -> None:
        nonlocal overall
        if SEVERITY_RANK.get(sev, -1) > SEVERITY_RANK.get(overall, -1):
            overall = sev

    # 1. Emergency check takes top priority
    if emergency_flags and len(emergency_flags) > 0:
        bump("emergency")
        cards.append(_build_card(cfg["emergency"], norm_lang))
        return EvaluationOutput(
            overall=overall,
            status="completed",
            rule_version=RULE_VERSION,
            clinical_review_status=clinical_review_status,
            disclaimer=disclaimer,
            summary_text=_summary_for_overall(overall, norm_lang),
            cards=cards,
            eye_metrics={},
            doctor_review_required=bool(cfg["meta"].get("doctor_review_required", True)),
        )

    clinical_results = [r for r in results if r.get("test_code") != "survey"]
    va_results = [r for r in clinical_results if r.get("test_code") in ("va", "va_letters")]
    color_results = [r for r in clinical_results if r.get("test_code") == "color"]

    # Enforce completeness: missing results cannot silently pass as "green" (Faza 0 blocker)
    if not clinical_results or (session_kind != "color" and not va_results and not color_results):
        return EvaluationOutput(
            overall="incomplete",
            status="incomplete",
            rule_version=RULE_VERSION,
            clinical_review_status=clinical_review_status,
            disclaimer=disclaimer,
            summary_text=_summary_for_overall("incomplete", norm_lang),
            cards=[{
                "id": "session_incomplete",
                "severity": "yellow",
                "what_detected": _summary_for_overall("incomplete", norm_lang),
                "what_it_could_mean": "Test o'lchovlari serverga saqlanmagan yoki seans tugallanmagan.",
                "actions": ["Yorug' xonada skriningni boshidan yakunigacha qayta bajaring."],
                "timeframe": "Hozir",
                "specialist": "Optometrist",
            }],
            eye_metrics={},
            doctor_review_required=True,
        )

    # 2. Age < 6 notice
    if age_years is not None and age_years < 6:
        bump("yellow")
        cards.append(_build_card(rules_by_id["va_under_6_notice"], norm_lang))

    # 3. Visual Acuity (T1 Tumbling E or T1b Letters) for OD and OS
    va_by_eye: dict[str, dict[str, Any]] = {}
    for res in va_results:
        if res.get("eye") in ("OD", "OS"):
            score = res.get("score") or {}
            logmar = score.get("logmar")
            if logmar is not None:
                logmar_f = float(logmar)
                sev = classify_va_eye(logmar_f)
                va_by_eye[res["eye"]] = {
                    "logmar": round(logmar_f, 2),
                    "decimal": logmar_to_decimal(logmar_f),
                    "snellen": logmar_to_snellen(logmar_f),
                    "severity": sev,
                }
                bump(sev)

    has_red_va = any(m["severity"] == "red" for m in va_by_eye.values())
    has_yellow_va = any(m["severity"] == "yellow" for m in va_by_eye.values())

    if has_red_va:
        cards.append(_build_card(rules_by_id["va_red"], norm_lang))
    elif has_yellow_va:
        cards.append(_build_card(rules_by_id["va_yellow"], norm_lang))

    # Notice if optical calibration was explicitly marked as estimated rather than bank-card measured
    if va_by_eye and calibration_method == "estimated":
        cards.append({
            "id": "calibration_estimated_notice",
            "severity": "yellow",
            "what_detected": (
                "Предварительная оценка без ручной калибровки экрана банковской картой."
                if norm_lang == "ru"
                else "Ekran o'lchami bank karta bilan qo'lda o'lchanmasdan taxminiy hisoblandi."
            ),
            "what_it_could_mean": (
                "Для максимально точного измерения в миллиметрах используйте калибровку картой в настройках."
                if norm_lang == "ru"
                else "Aniq klinik o'lchov uchun optometrist ko'rigi yoki sozlamalarda karta bilan kalibrlash tavsiya etiladi."
            ),
            "actions": [
                "Sozlamalar -> Ekran o'lchamini qo'lda sozlash orqali aniqlikni oshirishingiz mumkin."
                if norm_lang != "ru"
                else "Вы можете откалибровать экран банковской картой в настройках."
            ],
            "timeframe": "Ixtiyoriy" if norm_lang != "ru" else "По желанию",
            "specialist": "Optometrist",
        })

    # 4. Inter-eye asymmetry (>= 0.2 logMAR difference)
    if "OD" in va_by_eye and "OS" in va_by_eye:
        diff = abs(va_by_eye["OD"]["logmar"] - va_by_eye["OS"]["logmar"])
        if diff >= 0.2 - 1e-9:
            bump("red")
            cards.append(_build_card(rules_by_id["va_asymmetry"], norm_lang))

    # 5. Additional tests (T2 Color, T3 Astigmatism, T4 Amsler, T5 Near, T6 Survey)
    for res in results:
        code = res.get("test_code")
        score = res.get("score") or {}
        payload = res.get("payload") or {}

        if code == "amsler" and payload.get("has_anomaly"):
            bump("red")
            cards.append(_build_card(rules_by_id["amsler_red"], norm_lang))
        elif code == "astig" and payload.get("unequal_lines"):
            bump("yellow")
            cards.append(_build_card(rules_by_id["astig_notice"], norm_lang))
        elif code == "color":
            control_ok = payload.get("controlPassed", True)
            if not control_ok:
                overall = "invalid"
                session_status = "invalid"
                cards.append({
                    "id": "color_control_invalid",
                    "severity": "yellow",
                    "what_detected": (
                        "Контрольная цветная пластина не распознана — результат недействителен."
                        if norm_lang == "ru"
                        else "Rang testining nazorat plastinasi o'tilmadi — natija haqiqiy emas."
                    ),
                    "what_it_could_mean": (
                        "Вероятно, низкая яркость экрана или включён фильтр синего света."
                        if norm_lang == "ru"
                        else "Ekran yorug'ligi past yoki ko'k nur filtri (Night Shift) yoqilgan bo'lishi mumkin."
                    ),
                    "actions": [
                        "Ekran yorug'ligini ko'taring, Night Shift rejimini o'chiring va testni qayta o'tkazing."
                        if norm_lang != "ru"
                        else "Повысьте яркость экрана, отключите фильтр синего света и повторите тест."
                    ],
                    "timeframe": "Qayta sinov" if norm_lang != "ru" else "Повторный тест",
                    "specialist": "Oftalmolog",
                })
            elif color_needs_attention(payload, score):
                bump("yellow")
                cards.append(_build_card(rules_by_id["color_notice"], norm_lang))
        elif code == "eye_photo":
            card = eye_photo_card(payload, norm_lang)
            if card:
                bump(card["severity"])
                cards.append(card)
        elif code == "near" and payload.get("difficulty"):
            bump("yellow")
            cards.append(_build_card(rules_by_id["near_yellow"], norm_lang))
        elif code == "survey":
            screen_hours = float(payload.get("screen_hours", 0))
            if screen_hours >= 6 and (payload.get("dry_eyes") or payload.get("headache")):
                bump("yellow")
                cards.append(_build_card(rules_by_id["screen_fatigue_habit"], norm_lang))

    if not force_incomplete and not any(c["id"] not in ("calibration_estimated_notice",) for c in cards):
        cards.insert(0, _build_card(rules_by_id["va_green"], norm_lang))

    if force_incomplete:
        session_status = "incomplete"
        if overall in ("green", "yellow"):
            overall = "incomplete"
        cards.insert(0, {
            "id": "kiosk_letters_incomplete",
            "severity": "yellow",
            "what_detected": _summary_for_overall("incomplete", norm_lang),
            "what_it_could_mean": "Harf testi ikki ko‘z uchun to‘liq yakunlanmadi." if norm_lang != "ru" else "Проверка букв для обоих глаз завершена не полностью.",
            "actions": ["Qulay sharoitda testni qayta bajaring yoki okulistga murojaat qiling."] if norm_lang != "ru" else ["Повторите проверку в удобных условиях или обратитесь к офтальмологу."],
            "timeframe": "Qayta sinov" if norm_lang != "ru" else "Повторная проверка",
            "specialist": "Oftalmolog",
        })

    return EvaluationOutput(
        overall=overall,
        status=session_status,
        rule_version=RULE_VERSION,
        clinical_review_status=clinical_review_status,
        disclaimer=disclaimer,
        summary_text=_summary_for_overall("incomplete" if force_incomplete and overall != "red" else overall, norm_lang),
        cards=cards,
        eye_metrics=va_by_eye,
        doctor_review_required=bool(cfg["meta"].get("doctor_review_required", True)),
    )

# Ko'z rasmi tahlili (qurilma oxirida): telefon/iPad o'lchovi + ixtiyoriy AI ikkinchi fikri.
EYE_SIGN_NAMES = {
    "ptosis": ("qovoq tushishi (ptoz)", "опущение века (птоз)"),
    "retraction": ("qovoq ko'tarilishi", "ретракция века"),
    "alignment": ("g'ilaylik belgisi", "признак косоглазия"),
    "redness": ("ko'z oqi qizarishi", "покраснение склеры"),
    "yellow": ("ko'z oqi sarg'ayishi", "желтизна склеры"),
    "pupil": ("qorachiq oqarishi", "помутнение зрачка"),
    "subconjunctival_hemorrhage": ("ko'z oqiga qon quyilishi", "кровоизлияние под конъюнктиву"),
    "eyelid_swelling": ("qovoq shishi", "отёк века"),
    "eyelid_lesion": ("qovoqdagi bo'rtma", "образование на веке"),
    "discharge": ("ajralma", "выделения"),
    "pterygium": ("pterigium", "птеригиум"),
}


def eye_photo_card(payload: dict, lang: str) -> dict | None:
    """Faqat "shifokorga ko'rsating" darajasidagi belgilar natijani sariqqa o'tkazadi.

    Chegaraviy ("e'tibor bering") belgilar natijani o'zgartirmaydi — skaner tashxis emas.
    AI "bugunoq" desa ham sariq (qizil emas): tashqi rasm bo'yicha shoshilinchlikni shifokor hal qiladi.
    """
    ru = lang == "ru"
    findings = [f for f in (payload.get("findings") or []) if isinstance(f, dict)]
    attention = [f.get("id") for f in findings if f.get("level") == "attention"]
    urgency = payload.get("ai_urgency")
    if not attention and urgency not in ("soon", "urgent"):
        return None
    names = [EYE_SIGN_NAMES.get(i, (i, i))[1 if ru else 0] for i in attention if i]
    detected = ", ".join(names) if names else ("признаки по оценке ИИ" if ru else "AI baholagan belgilar")
    urgent = urgency == "urgent"
    return {
        "id": "eye_photo_attention",
        "severity": "yellow",
        "what_detected": (
            f"Анализ фото глаза: {detected}." if ru else f"Ko'z rasmi tahlili: {detected}."
        ),
        "what_it_could_mean": (
            "Это внешние признаки по фото, а не диагноз. Их нужно показать офтальмологу."
            if ru
            else "Bu rasmdagi tashqi belgilar, tashxis emas. Ularni okulistga ko'rsatish kerak."
        ),
        "actions": [
            "Покажитесь офтальмологу" + (" сегодня." if urgent else " в ближайшие дни.")
            if ru
            else "Okulistga " + ("bugunoq" if urgent else "yaqin kunlarda") + " ko'rining."
        ],
        "timeframe": ("Сегодня" if urgent else "1–2 недели") if ru else ("Bugun" if urgent else "1–2 hafta"),
        "specialist": "Oftalmolog",
    }
