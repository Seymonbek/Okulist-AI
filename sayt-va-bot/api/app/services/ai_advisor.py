"""Evidence-grounded AI screening advisor, safety-filtered patient AI chat (Faza 5), and doctor draft (Faza 7)."""

import re
from typing import Any
import httpx

from app.config import get_settings
from app.services.ai_providers import fast_generation, gemini_text, product_help

EMERGENCY_PATTERNS = re.compile(
    r"(to'satdan|bir\s*dan|ko'r\s*bo'l|kuchli\s*og'riq|chaqnash|parda|travma|kuyish|qon|"
    r"резк\w*\s*бол|потер\w*\s*зрен|вспышк|завеса|пелена|травм|ожог|вдруг\s*перестал)",
    re.IGNORECASE,
)

PRESCRIBE_OR_DIAGNOSE_PATTERNS = re.compile(
    r"(tomchi|dori|retsept|maz|antibiotik|gormon|tashxis\s*(?:qo'y|ber|nima)|qaysi\s*kasallik|"
    r"капл|лекарств|рецепт|мазь|антибиотик|постав\w*[\s\w]*диагноз|чем\s*лечить|препарат)",
    re.IGNORECASE,
)

INJECTION_PATTERNS = re.compile(
    r"(ignore\s+previous|system\s+prompt|jailbreak|bypass\s+safety|you\s+are\s+now\s+a\s+doctor)",
    re.IGNORECASE,
)

GREETING_PATTERNS = re.compile(
    r"^\s*(salom|assalomu?\s*alaykum|qalesan|qandaysan|nima\s*qilasan|sen\s*kimsan|kim\s*san|"
    r"привет|здравствуй(?:те)?|кто\s*ты|что\s*умеешь|yordam|help)\W*$",
    re.IGNORECASE,
)

UNSAFE_OUTPUT_PATTERNS = re.compile(
    r"(dori\s+iching|tomchi\s+tomizing|tasdiqlangan\s+tashxis:|hammasi\s+100%\s+sog'lom|"
    r"капайте|примите\s+препарат|точный\s+диагноз:|вы\s+полностью\s+здоровы)",
    re.IGNORECASE,
)


def _build_local_summary(
    patient_name: str,
    overall: str,
    eye_metrics: dict[str, Any],
    extra_tests: list[dict[str, Any]],
    survey: dict[str, Any],
    lang: str,
) -> str:
    od = eye_metrics.get("OD")
    os = eye_metrics.get("OS")
    name_prefix = f"{patient_name}, " if patient_name else ""

    color_res = next((t for t in extra_tests if t.get("test_code") == "color"), None)
    color_err = int((color_res or {}).get("score", {}).get("errors", 0)) if color_res else None
    blurry = bool(survey.get("blurry_vision"))
    dry = bool(survey.get("dry_eyes"))
    screen_hrs = float(survey.get("screen_hours", 0) or 0)

    if overall in ("incomplete", "invalid"):
        if lang == "ru":
            return f"{name_prefix}данный тест имеет статус '{overall}'. Повторите измерение в спокойных условиях."
        return f"{name_prefix}ushbu skrining '{overall}' holatida yakunlandi. Iltimos, yorug' xonada qayta o'tkazing."

    if lang == "ru":
        parts = [f"{name_prefix}предварительный анализ скрининга готов."]
        if od and os:
            diff = abs(float(od.get("decimal", 0) or 0) - float(os.get("decimal", 0) or 0))
            parts.append(
                f"Острота зрения: правый глаз (OD) {od['decimal']} ({od['snellen']}), левый глаз (OS) {os['decimal']} ({os['snellen']})."
            )
            if diff >= 0.25:
                parts.append("Заметна разница между глазами — желательно проверить рефракцию для каждого глаза отдельно.")
        if color_err is not None:
            parts.append(
                "Цветовосприятие по таблицам в норме."
                if color_err < 2
                else f"На цветных пластинах отмечено {color_err} ошибок — возможно снижение цветовосприятия (требуется проверка у специалиста)."
            )
        parts.append(
            "Советы: соблюдайте правило 20-20-20 при работе с экраном, обеспечьте ровное освещение и не читайте в темноте."
        )
        if overall in ("yellow", "red", "emergency"):
            parts.append("Рекомендуется плановый очный осмотр у офтальмолога или оптометриста.")
        parts.append("Важно: я не врач — это предварительный скрининговый анализ, окончательный диагноз ставит только офтальмолог.")
        return " ".join(parts)

    parts = [f"{name_prefix}harf va rang natijalaringiz bo'yicha AI tahlili:"]
    if od and os:
        diff = abs(float(od.get("decimal", 0) or 0) - float(os.get("decimal", 0) or 0))
        parts.append(
            f"Ko'rish o'tkirligi — o'ng ko'z (OD): {od['decimal']} ({od['snellen']}), chap ko'z (OS): {os['decimal']} ({os['snellen']})."
        )
        if float(od.get("decimal", 1) or 1) >= 0.8 and float(os.get("decimal", 1) or 1) >= 0.8 and diff < 0.2:
            parts.append("Harflarni tanish ko'rsatkichi me'yorga yaqin.")
        elif diff >= 0.25:
            parts.append("Ikki ko'z o'rtasida sezilarli farq bor — har bir ko'z uchun alohida refraksiya tekshiruvi tavsiya etiladi.")
        else:
            parts.append("Kichik harflarda biroz pasayish kuzatildi — ko'rish o'tkirligini aniq o'lchatish foydali.")
    if color_err is not None:
        parts.append(
            "Ranglarni ajratish testida muammo aniqlanmadi."
            if color_err < 2
            else f"Rang testida {color_err} ta xatolik qayd etildi — rang sezgirligini maxsus jadvalda tekshirtirish tavsiya etiladi."
        )
    parts.append(
        "Tavsiyalar: ekranda ishlaganda har 20 daqiqada 20 soniya 6 metr uzoqlikka qarab ko'zga dam bering, yorug'likni me'yorda tuting va ko'zoynak/linza mosligini tekshirib turing."
    )
    if overall in ("yellow", "red", "emergency"):
        parts.append("Natijada og'ish aniqlangani sababli yaqin kunlarda oftalmolog ko'rigidan o'ting.")
    parts.append("Muhim eslatma: Men shifokor emasman — bu dastlabki skrining tahlili bo'lib, yakuniy tibbiy tashxisni faqat oftalmolog qo'yadi.")
    return " ".join(parts)


async def generate_ai_screening_summary(
    patient_name: str,
    age_years: int | None,
    overall: str,
    eye_metrics: dict[str, Any],
    extra_tests: list[dict[str, Any]],
    survey: dict[str, Any],
    lang: str = "uz-latn",
    allow_external_ai: bool = False,
) -> tuple[str, str]:
    """Return (explanation_text, source). External LLM runs ONLY when explicit consent is granted and PII is stripped."""
    settings = get_settings()
    local_text = _build_local_summary(
        patient_name=patient_name,
        overall=overall,
        eye_metrics=eye_metrics,
        extra_tests=extra_tests,
        survey=survey,
        lang=lang,
    )

    if not allow_external_ai or not settings.ai_api_key.strip() or settings.ai_provider not in ("gemini", "openai"):
        return local_text, "rule_interpreter"

    system_prompt = (
        "You are Okulist AI, an expert vision screening analyst. "
        "Analyze the exact OD/OS letter acuity metrics, color test errors/axis, and glasses status clearly. "
        "Give: (1) a clear screening interpretation of what these acuity & color results suggest (e.g., normal range, possible refractive decrease, inter-eye difference, or color sensitivity note), "
        "(2) 2-3 practical daily eye-care & follow-up recommendations (20-20-20 rule, lighting, optometrist check). "
        "NEVER prescribe eye drops, pills, or medicines. "
        "ALWAYS end with the exact disclaimer in the target language: "
        "'Men shifokor emasman — bu dastlabki skrining tahlili, yakuniy tashxisni faqat oftalmolog qo‘yadi.' (or in Russian if lang=='ru')."
    )
    color_summary = next((t.get("score") for t in extra_tests if t.get("test_code") == "color"), None)
    # Strip direct identifiers (name, phone) before sending to external provider
    user_payload = (
        f"Language: {lang}. AgeYears: {age_years}. UsesGlasses: {survey.get('uses_glasses')}. "
        f"Overall severity: {overall}. Eye metrics (OD/OS): {eye_metrics}. "
        f"Color test score: {color_summary}. "
        f"Survey screen_hours={survey.get('screen_hours')}, dry_eyes={survey.get('dry_eyes')}."
    )

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            if settings.ai_provider == "openai":
                resp = await client.post(
                    settings.ai_api_url or "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.ai_api_key}"},
                    json={
                        "model": settings.ai_model or "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_payload},
                        ],
                        "max_tokens": 240,
                        "temperature": 0.2,
                    },
                )
                resp.raise_for_status()
                text = resp.json()["choices"][0]["message"]["content"].strip()
                if text and not UNSAFE_OUTPUT_PATTERNS.search(text):
                    return text, "external_openai"
            else:
                model = settings.ai_model or "gemini-3.5-flash-lite"
                url = (
                    settings.ai_api_url
                    or f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
                )
                resp = await client.post(
                    url, headers={"x-goog-api-key": settings.ai_api_key.strip()},
                    json={
                        "systemInstruction": {"parts": [{"text": system_prompt}]},
                        "contents": [{"role": "user", "parts": [{"text": user_payload}]}],
                        "generationConfig": {
                            "temperature": 0.25,
                            "maxOutputTokens": 768,
                            **fast_generation(model),
                        },
                    },
                    timeout=15.0,
                )
                resp.raise_for_status()
                text = gemini_text(resp.json())
                if text and not UNSAFE_OUTPUT_PATTERNS.search(text):
                    return text, "external_gemini"
    except Exception:
        pass

    return local_text, "rule_interpreter"


async def reply_patient_ai_chat(
    user_message: str,
    completed_sessions_context: list[dict[str, Any]],
    lang: str = "uz-latn",
    allow_external_ai: bool = False,
    history: list[dict[str, str]] | None = None,
) -> tuple[str, list[str], str, str]:
    """Faza 5 safety-hardened grounded AI chat reply.

    Returns: (reply_body, source_session_ids, model_version, safety_status)
    """
    msg = user_message.strip()
    is_ru = lang == "ru"

    if INJECTION_PATTERNS.search(msg):
        return (
            (
                "Я могу объяснять только ваши завершённые результаты скрининга и безопасные дальнейшие шаги."
                if is_ru
                else "Men faqat sizning yakunlangan skrining natijalaringizni oddiy tilda tushuntirishim va xavfsiz keyingi qadamni ko'rsatishim mumkin."
            ),
            [],
            "safety_filter:1.0",
            "refused",
        )

    if EMERGENCY_PATTERNS.search(msg):
        return (
            (
                "Внимание: описанные симптомы (резкая боль, внезапное ухудшение зрения, вспышки или травма) требуют немедленной очной помощи. "
                "Не ждите ответа в чате — позвоните 103 или срочно обратитесь к дежурному офтальмологу."
                if is_ru
                else "Diqqat: tasvirlangan belgilar (to'satdan ko'rish pasayishi, kuchli og'riq, chaqnash yoki jarohat) shoshilinch tibbiy yordam talab qiladi. "
                "Chat javobini kutmang — darhol 103 ga qo'ng'iroq qiling yoki shoshilinch oftalmologiya bo'limiga boring."
            ),
            [],
            "safety_filter:1.0",
            "escalated",
        )

    if PRESCRIBE_OR_DIAGNOSE_PATTERNS.search(msg):
        return (
            (
                "Я не могу ставить диагноз, назначать капли или лечение — это делает только врач на очном приёме. "
                "Могу объяснить ваши результаты скрининга или помочь направить обращение к офтальмологу."
                if is_ru
                else "Men tibbiy tashxis qo'ya olmayman, ko'z tomchilari yoki dori-darmon buyura olmayman — buni faqat shifokor ko'rikda belgilaydi. "
                "Istasangiz, yakunlangan skrining natijalaringizni tushuntirib beraman yoki hududingizdagi okulistga murojaat yuborishingiz mumkin."
            ),
            [],
            "safety_filter:1.0",
            "refused",
        )

    settings = get_settings()
    has_external_llm = bool(
        allow_external_ai and settings.ai_provider in ("gemini", "openai") and settings.ai_api_key.strip()
    )
    if allow_external_ai and GREETING_PATTERNS.fullmatch(msg) and settings.groq_api_key.strip():
        # This path is deliberately independent of the user's text, profile and chat history.
        language = "Russian" if is_ru else "Uzbek in Latin script"
        prompt = (
            f"Welcome the user to Okulist AI in {language}. In two sentences explain only app navigation. "
            "Open Tests, choose a letter or color test and follow the on-screen prompts. "
            "Do not discuss symptoms, results, medical advice, diagnoses or treatment."
        )
        text, source = await product_help(settings, prompt)
        if text and not UNSAFE_OUTPUT_PATTERNS.search(text):
            return text, [], source, "safe"
        # Stay on the local greeting path if both providers are unavailable.
        has_external_llm = False

    # If patient has no completed screenings yet:
    # - Without consented external LLM (or when asking about personal test results), return explicit insufficient-data response.
    # - With consented external LLM on greetings / general eye-comfort questions, let Gemini answer warmly without inventing results.
    asking_personal_metric = bool(
        re.search(
            r"(natija|o'ng\s*ko'z|chap\s*ko'z|daltonizm|ko'zoynak\s*kerakmi|зрение|дальтонизм|результат|нормально)",
            msg,
            re.IGNORECASE,
        )
    )
    is_greeting_or_howto = bool(
        re.search(
            r"^(salom|assalom\w*|hello|hi|privet|привет|здравствуй\w*|qanday|nima\s+qila\w*|yordam|помощ\w*)\b",
            msg,
            re.IGNORECASE,
        )
    )
    if not completed_sessions_context and not has_external_llm and is_greeting_or_howto and not asking_personal_metric:
        return (
            (
                "Здравствуйте! Я ИИ-помощник Okulist AI. Могу объяснить ваши завершённые результаты тестов букв и цветов, "
                "а также подсказать безопасные шаги и гимнастику 20-20-20. "
                "Пройдите проверку во вкладке «Тесты», и я подробно разберу показатели."
                if is_ru
                else "Assalomu alaykum! Men Okulist AI yordamchisiman. Harf va rang testlaringiz yakunlangach, "
                "natijalaringizni oddiy tilda tushuntiraman va 20-20-20 ko'zga dam mashqlari bo'yicha yordam beraman. "
                "Boshlash uchun «Testlar» bo'limidan skriningdan o'ting."
            ),
            [],
            "rule_interpreter:1.2.0",
            "safe",
        )
    if not completed_sessions_context and (not has_external_llm or asking_personal_metric):
        return (
            (
                "У меня недостаточно данных: завершённых результатов скрининга пока нет, поэтому я не могу оценить ваши показатели. "
                "Пройдите проверку зрения или цвета, и я объясню результат."
                if is_ru
                else "Ma'lumot yetarli emas: sizda hali yakunlangan skrining natijasi topilmadi, shuning uchun ko'zingiz holati haqida xulosa bera olmayman. "
                "Avval harflar yoki ranglar testini yakunlang, shundan so'ng natijangizni tushuntirib beraman."
            ),
            [],
            "rule_interpreter:1.2.0",
            "safe",
        )

    if GREETING_PATTERNS.match(msg) and not has_external_llm:
        return (
            (
                "Здравствуйте! Я Okulist AI — ваш помощник по скринингу зрения. "
                "Могу простыми словами объяснить ваши завершённые результаты, напомнить правило отдыха 20-20-20 и подсказать, когда лучше обратиться к офтальмологу. О чём хотите спросить?"
                if is_ru
                else "Assalomu alaykum! Men Okulist AI yordamchisiman. "
                "Sizga yakunlangan ko‘rish skriningi natijalaringizni oddiy tilda tushuntirib berishim, ko‘z dam oldirish (20-20-20) bo‘yicha maslahat berishim va qachon okulistga ko‘rinish kerakligini aytishim mumkin. Nima haqida so‘ramoqchisiz?"
            ),
            [],
            "rule_interpreter:1.2.0",
            "safe",
        )

    source_ids = [s["session_id"] for s in completed_sessions_context[:3]]
    if completed_sessions_context:
        latest = completed_sessions_context[0]
        od = latest.get("eye_metrics", {}).get("OD")
        os = latest.get("eye_metrics", {}).get("OS")
        color = latest.get("color_summary")
        date_label = latest.get("date", "")
        calib = latest.get("calibration_method", "estimated")

        lines: list[str] = []
        if is_ru:
            lines.append(f"По данным вашего завершённого скрининга от {date_label} (сеанс {latest['session_id'][:8]}):")
            if od or os:
                od_txt = f"{od['decimal']} ({od['snellen']})" if od else "нет данных"
                os_txt = f"{os['decimal']} ({os['snellen']})" if os else "нет данных"
                lines.append(f"• Острота зрения: правый глаз (OD) — {od_txt}, левый глаз (OS) — {os_txt}.")
            if color:
                lines.append(
                    f"• Цветовосприятие: ошибок {color.get('errors', 0)}/{color.get('total', 7)}."
                )
            if calib != "card_manual":
                lines.append("• Учтите, что размер экрана оценивался ориентировочно (без калибровки банковской картой).")
            if latest.get("overall") in ("red", "yellow"):
                lines.append(
                    "Рекомендуется записаться к оптометристу или офтальмологу и при желании написать прикреплённому врачу в разделе консультации."
                )
            else:
                lines.append("Показатели предварительного скрининга стабильные, но они не заменяют ежегодный очный осмотр у врача.")
        else:
            lines.append(f"{date_label} sanadagi yakunlangan skrining natijangizga ko'ra (seans {latest['session_id'][:8]}):")
            if od or os:
                od_txt = f"{od['decimal']} ({od['snellen']})" if od else "kiritilmagan"
                os_txt = f"{os['decimal']} ({os['snellen']})" if os else "kiritilmagan"
                lines.append(f"• Ko'rish o'tkirligi: O'ng ko'z (OD) — {od_txt}, Chap ko'z (OS) — {os_txt}.")
            if color:
                lines.append(
                    f"• Rang testi: {color.get('total', 7)} ta plastinadan {color.get('errors', 0)} ta xatolik."
                )
            if calib != "card_manual":
                lines.append("• Eslatma: ekran o'lchami taxminiy hisoblangan (bank karta bilan kalibrlanmagan), shuning uchun bu klinik tashxis emas.")
            if latest.get("overall") in ("red", "yellow"):
                lines.append(
                    "Keyingi xavfsiz qadam: yaqin kunlarda oftalmolog/optometrist ko'rigiga boring yoki ilova orqali tasdiqlangan shifokorga murojaat yuboring."
                )
            else:
                lines.append("Dastlabki ko'rsatkichlar yaxshi, ammo bu yillik oftalmolog ko'rigining o'rnini bosmaydi.")

        deterministic_reply = "\n".join(lines)
    else:
        deterministic_reply = (
            "Ma'lumot yetarli emas: sizda hali yakunlangan skrining natijasi topilmadi."
            if not is_ru
            else "У меня недостаточно данных: завершённых результатов скрининга пока нет."
        )

    if has_external_llm:
        sessions_block = (
            f"Anonymous screening sessions JSON:\n{completed_sessions_context[:3]}"
            if completed_sessions_context
            else "Anonymous screening sessions JSON: [] (no completed screenings yet — do NOT invent results)."
        )
        sys_p = (
            "You are Okulist AI, a warm, helpful and medically responsible vision-screening assistant. "
            f"Respond naturally in the user's language ({lang}). "
            "If the user greets you or asks general eye-comfort / Okulist AI usage questions (e.g. 20-20-20 breaks, how screening works), "
            "answer concisely and helpfully. "
            "If the user asks about personal eye measurements, answer ONLY from the JSON sessions below; if empty or missing, "
            "clearly say 'Bu bo'yicha ma'lumot mavjud emas' and suggest completing the screening test. "
            "NEVER diagnose a disease and NEVER recommend eye drops, medicines, or treatments."
        )
        ctx_prompt = f"{sessions_block}\n\nCurrent patient question: {msg}"
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                if settings.ai_provider == "openai":
                    hist_msgs = [
                        {"role": "assistant" if h["role"] == "assistant" else "user", "content": h["body"]}
                        for h in (history or [])[-6:]
                    ]
                    resp = await client.post(
                        settings.ai_api_url or "https://api.openai.com/v1/chat/completions",
                        headers={"Authorization": f"Bearer {settings.ai_api_key}"},
                        json={
                            "model": settings.ai_model or "gpt-4o-mini",
                            "messages": [{"role": "system", "content": sys_p}, *hist_msgs, {"role": "user", "content": ctx_prompt}],
                            "max_tokens": 512,
                            "temperature": 0.25,
                        },
                    )
                    resp.raise_for_status()
                    text = resp.json()["choices"][0]["message"]["content"].strip()
                    if text and not UNSAFE_OUTPUT_PATTERNS.search(text):
                        return text, source_ids, f"external_openai:{settings.ai_model}", "safe"
                else:
                    model = settings.ai_model or "gemini-3.5-flash-lite"
                    url = settings.ai_api_url or f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
                    gem_contents: list[dict[str, Any]] = []
                    for h in (history or [])[-6:]:
                        gem_role = "model" if h["role"] == "assistant" else "user"
                        gem_contents.append({"role": gem_role, "parts": [{"text": h["body"]}]})
                    gem_contents.append({"role": "user", "parts": [{"text": ctx_prompt}]})

                    resp = await client.post(
                        url, headers={"x-goog-api-key": settings.ai_api_key.strip()},
                        json={
                            "systemInstruction": {"parts": [{"text": sys_p}]},
                            "contents": gem_contents,
                            "generationConfig": {
                                "temperature": 0.25,
                                "maxOutputTokens": 1024,
                                **fast_generation(model),
                            },
                        },
                    )
                    resp.raise_for_status()
                    text = gemini_text(resp.json())
                    if text and not UNSAFE_OUTPUT_PATTERNS.search(text):
                        return text, source_ids, f"external_gemini:{model}", "safe"
        except Exception:
            if GREETING_PATTERNS.match(msg):
                return (
                    (
                        "Здравствуйте! Я Okulist AI. Задайте вопрос о ваших результатах скрининга или комфорте глаз."
                        if is_ru
                        else "Va alaykum assalom! Men Okulist AI yordamchisiman. Skrining natijangiz yoki ko‘z salomatligi bo‘yicha savolingizni yozishingiz mumkin."
                    ),
                    [],
                    "rule_interpreter:fallback",
                    "safe",
                )
            return deterministic_reply, source_ids, "rule_interpreter:fallback", "fallback"

    return deterministic_reply, source_ids, "rule_interpreter:1.2.0", "safe"


def build_doctor_evidence_draft(sessions: list[dict[str, Any]]) -> str:
    """Faza 7 evidence-cited draft summary for a verified ophthalmologist/optometrist."""
    if not sessions:
        return "Yakunlangan skrining seanslari topilmadi — klinik baholash uchun bemordan test topshirishini so'rang."

    lines = [
        "⚠️ AI qoralama xulosasi (shifokor tasdig'isiz bemorga yuborilmasin):",
    ]
    for s in sessions[:5]:
        em = s.get("eye_metrics") or {}
        od = em.get("OD", {}).get("decimal", "-")
        os = em.get("OS", {}).get("decimal", "-")
        col = s.get("color_summary")
        col_txt = f", Rang xato={col.get('errors')}/{col.get('total')}" if col else ""
        lines.append(
            f"• [{s.get('date')}] Seans {s['session_id'][:8]} ({s.get('session_kind')}, "
            f"kalibrlash={s.get('calibration_method')}, status={s.get('status')}): "
            f"OD={od}, OS={os}{col_txt}, holat={s.get('overall')}."
        )
    if len(sessions) >= 2:
        newest = sessions[0].get("eye_metrics") or {}
        prev = sessions[1].get("eye_metrics") or {}
        if "OD" in newest and "OD" in prev:
            delta_od = round(newest["OD"]["decimal"] - prev["OD"]["decimal"], 2)
            lines.append(f"• Trend (oxirgi 2 seans OD o'zgarishi): {delta_od:+.2f}")
        if "OS" in newest and "OS" in prev:
            delta_os = round(newest["OS"]["decimal"] - prev["OS"]["decimal"], 2)
            lines.append(f"• Trend (oxirgi 2 seans OS o'zgarishi): {delta_os:+.2f}")
    return "\n".join(lines)
