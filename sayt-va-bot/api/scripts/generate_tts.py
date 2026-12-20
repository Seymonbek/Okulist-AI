"""Generate pre-recorded Uzbek (uz-UZ-MadinaNeural) and Russian (ru-RU-SvetlanaNeural) voice prompts."""

import asyncio
from pathlib import Path
import sys

import edge_tts

PROMPTS = {
    "uz": {
        "voice": "uz-UZ-MadinaNeural",
        "items": {
            "welcome_intake": "Assalomu alaykum! Okulist AI ko'rish skriningiga xush kelibsiz. Boshlashdan oldin ism familiyangizni va ko'zingiz haqidagi beshta qisqa savolni belgilang.",
            "mic_check": "Mikrofonni sinab ko'ramiz. Iltimos, baland ovozda A deb ayting.",
            "prep_mobile": "Telefonni qo'lingiz to'liq cho'zilgan masofada ko'z darajasida tuting. Chap ko'zingizni kaftingiz bilan muloyim yoping.",
            "prep_desktop": "Ekrandan taxminan bir qadam orqaga o'tiring. Chap ko'zingizni kaftingiz bilan muloyim yoping.",
            "test_od_letters": "O'ng ko'z tekshiruvi boshlandi. Ekrandagi harfni baland ovozda ayting.",
            "test_od_echart": "O'ng ko'z tekshiruvi boshlandi. E harfi qaysi tomonga ochiqligini ayting: tepa, past, o'ng yoki chap.",
            "cover_right": "Barakalla! Endi o'ng ko'zingizni kaftingiz bilan yoping. Chap ko'zni tekshiramiz.",
            "test_os_letters": "Chap ko'z tekshiruvi boshlandi. Harflarni ovoz bilan ayting.",
            "test_os_echart": "Chap ko'z tekshiruvi boshlandi. E harfi yo'nalishini ayting.",
            "test_color": "Endi ranglarni ajratish testi. Ikkala ko'zingiz bilan doira ichidagi raqamni ko'rib, ovoz bilan ayting.",
            "test_astig": "Astigmatizm tekshiruvi. Markazga qarang va barcha chiziqlar bir xil qoramtirmi, tanlang.",
            "test_amsler": "Markaziy ko'rish testi. Nuqtaga qarang: egilgan yoki xira kataklar bo'lsa belgilang.",
            "test_near": "Yaqinni ko'rish testi. Ekranni qulay o'qish masofasida tutib, eng kichik o'qiy oladigan satrni tanlang.",
            "results_green": "Tekshiruv yakunlandi! Skrining ko'rsatkichlaringiz yaxshi. Yiliga bir marta shifokor ko'rigidan o'tishni unutmang.",
            "results_attention": "Tekshiruv yakunlandi! Natijalaringiz va tavsiyalar ekranda tayyor.",
            "repeat_prompt": "Uzr, eshitilmadi. Iltimos, balandroq qaytaring.",
        },
    },
    "ru": {
        "voice": "ru-RU-SvetlanaNeural",
        "items": {
            "welcome_intake": "Здравствуйте! Добро пожаловать в скрининг зрения Окулист Эй Ай. Пожалуйста, укажите имя, фамилию и ответьте на пять коротких вопросов о глазах.",
            "mic_check": "Проверим микрофон. Пожалуйста, громко скажите букву А.",
            "prep_mobile": "Держите телефон на расстоянии вытянутой руки на уровне глаз. Мягко прикройте левый глаз ладонью.",
            "prep_desktop": "Отойдите от экрана примерно на один шаг. Мягко прикройте левый глаз ладонью.",
            "test_od_letters": "Проверка правого глаза началась. Громко называйте букву на экране.",
            "test_od_echart": "Проверка правого глаза началась. Скажите, куда открыта буква Е.",
            "cover_right": "Отлично! Теперь мягко прикройте правый глаз ладонью. Проверим левый глаз.",
            "test_os_letters": "Проверка левого глаза началась. Называйте буквы вслух.",
            "test_os_echart": "Проверка левого глаза началась. Назовите направление буквы Е.",
            "test_color": "Теперь тест на цветовосприятие. Смотрите обоими глазами и назовите цифру в круге.",
            "test_astig": "Тест на астигматизм. Посмотрите в центр и отметьте, все ли линии одинаково чёткие.",
            "test_amsler": "Тест центрального зрения. Смотрите на точку в центре и отметьте искажения, если они есть.",
            "test_near": "Тест зрения вблизи. Выберите самую мелкую строку, которую читаете свободно.",
            "results_green": "Скрининг завершён! Ваши показатели в пределах нормы. Проходите осмотр у врача раз в год.",
            "results_attention": "Скрининг завершён! Ваши результаты и рекомендации готовы на экране.",
            "repeat_prompt": "Не удалось распознать. Пожалуйста, повторите громче.",
        },
    },
}


async def generate_all(force_keys: set[str] | None = None) -> None:
    root = Path(__file__).resolve().parents[2] / "web" / "public" / "audio"
    for lang_key, cfg in PROMPTS.items():
        out_dir = root / lang_key
        out_dir.mkdir(parents=True, exist_ok=True)
        voice = cfg["voice"]
        for key, text in cfg["items"].items():
            target = out_dir / f"{key}.mp3"
            if target.exists() and target.stat().st_size > 1000 and (not force_keys or key not in force_keys):
                continue
            await edge_tts.Communicate(text, voice, rate="-6%", pitch="-2Hz").save(str(target))
            print(f"Generated {target.relative_to(root)}")


if __name__ == "__main__":
    keys = set(sys.argv[1:]) if len(sys.argv) > 1 else None
    asyncio.run(generate_all(keys))
