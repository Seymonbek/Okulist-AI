"""Seed catalogs for official Uzbekistan locations (Faza 1) and eye-rest exercises (Faza 3)."""

from datetime import datetime, timezone
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import DoctorAccount, ExerciseCatalog, Location, Profile, User


DEFAULT_EXERCISES = [
    {
        "code": "20_20_20",
        "version": "1.0",
        "clinical_status": "clinical_review_required",
        "title_uz": "20-20-20 Uzoqqa qarash tanaffusi",
        "title_ru": "Правило 20-20-20 (отдых вдаль)",
        "benefit_uz": "Ekrandan charchoqni kamaytirish uchun uzoqqa qisqa qarash tanaffusi. Davolash emas.",
        "benefit_ru": "Короткий перерыв с взглядом вдаль для комфорта глаз. Не является лечением.",
        "duration_seconds": 20,
        "steps_uz": [
            "Ekrandan ko'zingizni uzing va kamida 6 metr uzoqlikka qarang.",
            "Yelkangizni bo'sh tuting va ko'zingizni qismang.",
            "20 soniyalik taymer tugaguncha erkin nafas oling.",
        ],
        "steps_ru": [
            "Отведите взгляд от экрана и посмотрите вдаль (~6 метров).",
            "Расслабьте плечи и не щурьтесь.",
            "Спокойно дышите до сигнала окончания 20 секунд.",
        ],
    },
    {
        "code": "palming",
        "version": "1.0",
        "clinical_status": "clinical_review_required",
        "title_uz": "Palming — Iliq kaft dami",
        "title_ru": "Пальминг — отдых тёплыми ладонями",
        "benefit_uz": "Yopiq ko'zlar bilan yorug'likdan qisqa dam olish. Agar bosim yoki og'riq sezsangiz to'xtating.",
        "benefit_ru": "Краткий отдых от яркого света с закрытыми глазами. При боли прекратите.",
        "duration_seconds": 30,
        "steps_uz": [
            "Ikki kaftni ishqalab iliting.",
            "Ko'zni yuming va kaftlarni ko'z soqqasiga BOSMASDAN ustiga tuting.",
            "4 soniya nafas oling — 4 soniya chiqaring.",
        ],
        "steps_ru": [
            "Согрейте ладони друг о друга.",
            "Закройте глаза и прикройте ладонями БЕЗ давления на веки.",
            "Дышите ровно: 4 с вдох — 4 с выдох.",
        ],
    },
    {
        "code": "figure8",
        "version": "1.0",
        "clinical_status": "clinical_review_required",
        "title_uz": "Sakkizlik bo'ylab yumshoq kuzatish",
        "title_ru": "Плавное слежение «Восьмёрка»",
        "benefit_uz": "Ko'zni sekin harakatlantirib charchoqni yozish mashqi. Bosh aylansa to'xtating.",
        "benefit_ru": "Мягкое движение взгляда для снятия напряжения от фиксации на экране.",
        "duration_seconds": 30,
        "steps_uz": [
            "Boshni qimirlatmasdan harakatlanuvchi nuqtani ko'z bilan kuzating.",
            "Noqulaylik yoki og'riq paydo bo'lsa darhol to'xtating.",
        ],
        "steps_ru": [
            "Держите голову неподвижно и плавно следите взглядом за точкой.",
            "При дискомфорте или боли сразу остановитесь.",
        ],
    },
    {
        "code": "near_far",
        "version": "1.0",
        "clinical_status": "clinical_review_required",
        "title_uz": "Yaqin – Uzoq fokus tanaffusi",
        "title_ru": "Переключение взгляда Близь – Даль",
        "benefit_uz": "Yaqin ekrandan uzoq masofaga nigohni yumshoq ko'chirish dami.",
        "benefit_ru": "Мягкое переключение фокуса с близкого предмета вдаль для комфорта.",
        "duration_seconds": 36,
        "steps_uz": [
            "Indikator YAQIN deganda 20 sm masofadagi barmoqqa qarang.",
            "Indikator UZOQ deganda deraza ortiga yoki 6 metr uzoqlikka qarang.",
        ],
        "steps_ru": [
            "На сигнале БЛИЗЬ посмотрите на палец (~20 см).",
            "На сигнале ДАЛЬ переведите взгляд на 6 метров вдаль.",
        ],
    },
    {
        "code": "blink_reset",
        "version": "1.0",
        "clinical_status": "clinical_review_required",
        "title_uz": "Ko'zni yumshoq yumib-ochish",
        "title_ru": "Мягкое полное моргание",
        "benefit_uz": "Ekranda kam miltillash sababli quruqlik hissini kamaytirishga yordam beradi.",
        "benefit_ru": "Помогает освежить поверхность глаза при длительной работе за экраном.",
        "duration_seconds": 25,
        "steps_uz": [
            "Ko'zlarni qattiq qismasdan ohista to'liq yuming va 1–2 soniyadan keyin oching.",
        ],
        "steps_ru": [
            "Мягко полностью закройте веки без нажима и откройте через 1–2 секунды.",
        ],
    },
    {
        "code": "typing",
        "version": "1.0",
        "clinical_status": "clinical_review_required",
        "title_uz": "Klaviaturada so'z yozish",
        "title_ru": "Печать слов на клавиатуре",
        "benefit_uz": "1 daqiqalik ko'z-qo'l muvofiqligi va diqqat mashqi. Davolash emas; keyin 20 soniya uzoqqa qarang.",
        "benefit_ru": "Минутная тренировка координации глаз и рук и внимания. Не лечение; затем 20 секунд смотрите вдаль.",
        "duration_seconds": 60,
        "steps_uz": [
            "Darajani tanlang va ekrandagi so'zni yozing.",
            "Probel yoki Enter bilan keyingi so'zga o'ting.",
            "Mashqdan keyin 20 soniya uzoqqa qarang.",
        ],
        "steps_ru": [
            "Выберите уровень и печатайте слово с экрана.",
            "Пробел или Enter — следующее слово.",
            "После упражнения 20 секунд смотрите вдаль.",
        ],
    },
]

# Structured Uzbekistan Region -> District -> Mahalla hierarchy sample (expandable via admin)
LOCATION_TREE = [
    {
        "code": "UZ-TK",
        "name_uz": "Toshkent shahri",
        "name_ru": "г. Ташкент",
        "districts": [
            {
                "code": "UZ-TK-YUN",
                "name_uz": "Yunusobod tumani",
                "name_ru": "Юнусабадский район",
                "mahallas": [
                    ("UZ-TK-YUN-M4", "4-mavze mahallasi", "Махалля 4-квартал"),
                    ("UZ-TK-YUN-BOD", "Bodomzor mahallasi", "Махалля Бодомзор"),
                    ("UZ-TK-YUN-MIN", "Minor mahallasi", "Махалля Минор"),
                ],
            },
            {
                "code": "UZ-TK-CHI",
                "name_uz": "Chilonzor tumani",
                "name_ru": "Чиланзарский район",
                "mahallas": [
                    ("UZ-TK-CHI-NOV", "Novza mahallasi", "Махалля Новза"),
                    ("UZ-TK-CHI-KAT", "Katta Qozirabot mahallasi", "Махалля Катта Козиработ"),
                ],
            },
            {
                "code": "UZ-TK-MIR",
                "name_uz": "Mirzo Ulug'bek tumani",
                "name_ru": "Мирзо-Улугбекский район",
                "mahallas": [
                    ("UZ-TK-MIR-BUY", "Buyuk Ipak Yo'li mahallasi", "Махалля Буюк Ипак Йули"),
                    ("UZ-TK-MIR-YUG", "Yalangoch mahallasi", "Махалля Ялангоч"),
                ],
            },
        ],
    },
    {
        "code": "UZ-SAM",
        "name_uz": "Samarqand viloyati",
        "name_ru": "Самаркандская область",
        "districts": [
            {
                "code": "UZ-SAM-SH",
                "name_uz": "Samarqand shahri",
                "name_ru": "г. Самарканд",
                "mahallas": [
                    ("UZ-SAM-SH-REG", "Registon mahallasi", "Махалля Регистан"),
                    ("UZ-SAM-SH-SOG", "So'g'diyona mahallasi", "Махалля Сугдиёна"),
                ],
            },
            {
                "code": "UZ-SAM-URG",
                "name_uz": "Urgut tumani",
                "name_ru": "Ургутский район",
                "mahallas": [
                    ("UZ-SAM-URG-CHOR", "Chorchinor mahallasi", "Махалля Чорчинор"),
                ],
            },
        ],
    },
    {
        "code": "UZ-FAR",
        "name_uz": "Farg'ona viloyati",
        "name_ru": "Ферганская область",
        "districts": [
            {
                "code": "UZ-FAR-SH",
                "name_uz": "Farg'ona shahri",
                "name_ru": "г. Фергана",
                "mahallas": [
                    ("UZ-FAR-SH-MAR", "Markaziy mahalla", "Центральная махалля"),
                    ("UZ-FAR-SH-QIR", "Qirguli mahallasi", "Махалля Киргули"),
                ],
            },
        ],
    },
    {
        "code": "UZ-AND",
        "name_uz": "Andijon viloyati",
        "name_ru": "Андижанская область",
        "districts": [
            {
                "code": "UZ-AND-SH",
                "name_uz": "Andijon shahri",
                "name_ru": "г. Андижан",
                "mahallas": [
                    ("UZ-AND-SH-BOB", "Bobur mahallasi", "Махалля Бобур"),
                ],
            },
        ],
    },
]


async def ensure_seed_locations(db: AsyncSession) -> None:
    count = (await db.execute(select(func.count()).select_from(Location))).scalar_one()
    if count > 0:
        return
    for reg in LOCATION_TREE:
        r_obj = Location(
            level="region",
            code=reg["code"],
            name_uz=reg["name_uz"],
            name_ru=reg["name_ru"],
            is_active=True,
        )
        db.add(r_obj)
        await db.flush()
        for dist in reg["districts"]:
            d_obj = Location(
                parent_id=r_obj.id,
                level="district",
                code=dist["code"],
                name_uz=dist["name_uz"],
                name_ru=dist["name_ru"],
                is_active=True,
            )
            db.add(d_obj)
            await db.flush()
            for m_code, m_uz, m_ru in dist["mahallas"]:
                db.add(
                    Location(
                        parent_id=d_obj.id,
                        level="mahalla",
                        code=m_code,
                        name_uz=m_uz,
                        name_ru=m_ru,
                        is_active=True,
                    )
                )
    await db.commit()


async def ensure_seed_exercises(db: AsyncSession) -> None:
    """Katalogda yo'q mashqlarni qo'shadi (mavjud bazaga yangi mashq ham kiradi, borlari o'zgarmaydi)."""
    existing = set((await db.execute(select(ExerciseCatalog.code))).scalars().all())
    missing = [item for item in DEFAULT_EXERCISES if item["code"] not in existing]
    if not missing:
        return
    for item in missing:
        db.add(ExerciseCatalog(**item))
    await db.commit()


async def ensure_seed_default_reviewer(db: AsyncSession) -> tuple[User, Profile, DoctorAccount]:
    """Ensure the single default 'Tekshiruvchi' reviewer + platform Super Admin account exists."""
    cfg = get_settings()
    staff_key = f"staff:{cfg.staff_login_username.strip().lower()}"
    user = (await db.execute(select(User).where(User.web_client_id == staff_key))).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if not user:
        user = User(
            web_client_id=staff_key,
            role="platform_admin",
            lang="uz-latn",
            consent_at=now,
        )
        db.add(user)
        await db.flush()
    elif user.role != "platform_admin":
        user.role = "platform_admin"

    profile = (
        await db.execute(select(Profile).where(Profile.user_id == user.id).order_by(Profile.created_at.asc()).limit(1))
    ).scalar_one_or_none()
    if not profile:
        profile = Profile(user_id=user.id, display_name=cfg.staff_display_name)
        db.add(profile)
        await db.flush()

    doc = (await db.execute(select(DoctorAccount).where(DoctorAccount.user_id == user.id))).scalar_one_or_none()
    if not doc:
        doc = DoctorAccount(
            user_id=user.id,
            full_name=cfg.staff_display_name,
            specialty="Tekshiruvchi mutaxassis",
            verification_status="verified",
            license_reference="OKL-TEKSHIRUVCHI-01",
            verified_at=now,
        )
        db.add(doc)
    else:
        doc.full_name = cfg.staff_display_name
        doc.specialty = "Tekshiruvchi mutaxassis"
        doc.verification_status = "verified"
        if doc.verified_at is None:
            doc.verified_at = now

    await db.commit()
    await db.refresh(user)
    await db.refresh(profile)
    await db.refresh(doc)
    return user, profile, doc

