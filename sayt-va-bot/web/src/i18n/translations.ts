import type { LangCode } from '../types'

export const EMERGENCY_SYMPTOM_KEYS = [
  'sudden_loss',
  'flashes_floaters',
  'severe_pain',
  'eye_injury',
  'sudden_double_vision',
] as const

export type EmergencySymptomKey = (typeof EMERGENCY_SYMPTOM_KEYS)[number]

export const translations: Record<
  LangCode,
  {
    appTitle: string
    tagline: string
    disclaimerShort: string
    disclaimerFull: string
    doctorConfirmBadge: string
    startTest: string
    historyBtn: string
    settingsBtn: string
    back: string
    continueBtn: string
    largeFontLabel: string
    darkModeLabel: string
    languageLabel: string
    consentTitle: string
    consentPoints: string[]
    consentAgree: string
    emergencyTitle: string
    emergencySubtitle: string
    emergencySymptoms: Record<EmergencySymptomKey, string>
    emergencyNone: string
    emergencyConfirm: string
    emergencyAlertTitle: string
    emergencyAlertBody: string
    emergencyCall103: string
    profileTitle: string
    profileSubtitle: string
    nameLabel: string
    namePlaceholder: string
    birthYearLabel: string
    usesGlassesLabel: string
    yes: string
    no: string
    newProfileBtn: string
    calibrationTitle: string
    calibrationCardHint: string
    calibrationSliderLabel: string
    calibrationPxReadout: string
    calibrationDistanceTitle: string
    calibrationDistanceBody: string
    calibrationBrightnessTip: string
    calibrationSmallWarning: string
    coverLeftTitle: string
    coverLeftBody: string
    coverRightTitle: string
    coverRightBody: string
    readyEyeBtn: string
    testRowLabel: string
    testEyeRight: string
    testEyeLeft: string
    testPolarityToggle: string
    testPrompt: string
    directions: {
      up: string
      down: string
      right: string
      left: string
      unknown: string
    }
    secondsLeft: string
    resultsTitle: string
    severityLabels: {
      green: string
      yellow: string
      red: string
      emergency: string
    }
    rightEyeLabel: string
    leftEyeLabel: string
    decimalLabel: string
    snellenLabel: string
    adviceHeading: string
    cardDetected: string
    cardMeaning: string
    cardActions: string
    cardTimeframe: string
    cardSpecialist: string
    retakeBtn: string
    historyTitle: string
    historyEmpty: string
    settingsTitle: string
    deleteDataBtn: string
    deleteDataConfirm: string
    deleteDataDone: string
    loading: string
    offlineNote: string
  }
> = {
  'uz-latn': {
    appTitle: 'Okulist AI',
    tagline: "Uydan chiqmasdan 2 daqiqalik dastlabki ko'rish skriningi",
    disclaimerShort: "Bu tibbiy tashxis emas — dastlabki skrining.",
    disclaimerFull:
      "Ushbu ilova tibbiy tashxis qo'ymaydi, dori yoki davolash tavsiya qilmaydi. Aniq tashxis uchun optometrist yoki oftalmolog ko'rigidan o'ting.",
    doctorConfirmBadge: 'Tibbiy chegaralar shifokor tomonidan tasdiqlanishi kerak',
    startTest: 'Testni boshlash',
    historyBtn: 'Oldingi natijalar',
    settingsBtn: 'Sozlamalar',
    back: 'Orqaga',
    continueBtn: 'Davom etish',
    largeFontLabel: 'Katta shrift rejimi (qariyalar uchun)',
    darkModeLabel: "Qorong'u mavzu",
    languageLabel: 'Til',
    consentTitle: 'Boshlashdan oldin muhim ma’lumot',
    consentPoints: [
      "Natija tibbiy tashxis emas, faqat ko'rish o'tkirligini dastlabki baholashdir.",
      "Ilova dori, ko'z tomchisi yoki davolash usuli tavsiya qilmaydi.",
      "Minimal ma'lumot (tug'ilgan yil va ko'zoynak holati) faqat natijani saqlash uchun ishlatiladi.",
      "Istalgan vaqtda barcha ma'lumotlaringizni Sozlamalar orqali o'chirishingiz mumkin.",
    ],
    consentAgree: "Tushundim va skrining o'tkazishga roziman",
    emergencyTitle: "Shoshilinch alomatlar bormi?",
    emergencySubtitle:
      "Agar sizda quyidagi belgilardan birortasi hozir mavjud bo'lsa, belgilang (bo'lmasa pastdagi tugmani bosing):",
    emergencySymptoms: {
      sudden_loss: "To'satdan ko'rish yo'qolishi yoki keskin pasayishi",
      flashes_floaters: "Ko'z oldida chaqnashlar, uchayotgan dog'lar ko'payishi yoki parda tushishi",
      severe_pain: "Kuchli ko'z og'rig'i (ko'ngil aynishi bilan)",
      eye_injury: "Ko'z shikastlanishi yoki kimyoviy modda tushishi",
      sudden_double_vision: "To'satdan qo'sh ko'rinish (yuz/qo'l bo'shashishi bilan)",
    },
    emergencyNone: "Yo'q, bunday belgilar yo'q — davom etish",
    emergencyConfirm: 'Belgilangan alomatlarni tasdiqlash',
    emergencyAlertTitle: 'Shoshilinch tibbiy yordam kerak!',
    emergencyAlertBody:
      "Bu belgilar shoshilinch tibbiy yordam talab qilishi mumkin. Skrining to'xtatildi. Darhol shifokorga yoki 103 ga murojaat qiling.",
    emergencyCall103: "103 ga qo'ng'iroq qilish",
    profileTitle: 'Kim tekshirilmoqda?',
    profileSubtitle: "Natija va maslahatlar yoshga mos bo'lishi uchun qisqa ma'lumot kiriting.",
    nameLabel: 'Ism (ixtiyoriy)',
    namePlaceholder: 'Masalan: Ali',
    birthYearLabel: "Tug'ilgan yil (ixtiyoriy)",
    usesGlassesLabel: "Hozir ko'zoynak yoki linza taqasizmi?",
    yes: 'Ha',
    no: "Yo'q",
    newProfileBtn: "Yangi oila a'zosi qo'shish",
    calibrationTitle: 'Ekran kalibrovkasi',
    calibrationCardHint:
      "Standart bank kartasini (eni 85.6 mm) ekranga qo'ying va ko'k to'rtburchak karta eniga tenglashguncha slayderni suring.",
    calibrationSliderLabel: 'Karta enini moslash',
    calibrationPxReadout: 'Aniqlangan zichlik',
    calibrationDistanceTitle: 'Masofa va yorug‘lik qoidasi',
    calibrationDistanceBody:
      "Kompyuter ekranidan 60–70 sm (qo'l uzunligicha) uzoqlikda o'tiring, ekran ko'z darajasida bo'lsin. Telefonda — qo'lni cho'zib, taxminan 60 sm. Ko'zoynak taqsangiz, yechmang.",
    calibrationBrightnessTip: "Ekran porloqligini 70–100% qilib oling.",
    calibrationSmallWarning:
      "Eslatma: bu ekranda eng mayda qatorlar (logMAR 0.0 / -0.1) chiziq qalinligi 1.5 px dan kichik bo'lishi mumkin.",
    coverLeftTitle: "Avval O'NG ko'zni tekshiramiz",
    coverLeftBody:
      "Ekrandan 60–70 sm (qo'l uzunligicha) uzoqlikda o'tiring. Chap ko'zingizni yuming yoki kaft bilan yoping — kamera tekshiradi. O'ng ko'z ochiq qolsin.",
    coverRightTitle: 'Endi CHAP ko‘zni tekshiramiz',
    coverRightBody:
      "O'ng ko'zingizni yuming yoki kaft bilan yoping — kamera tekshiradi. Chap ko'z ochiq qolsin, masofa 60–70 sm.",
    readyEyeBtn: "Tayyorman, boshlash",
    testRowLabel: 'Qator',
    testEyeRight: "O'ng ko'z (OD)",
    testEyeLeft: 'Chap ko‘z (OS)',
    testPolarityToggle: 'Fon',
    testPrompt: 'E harfi qaysi tomonga ochiq?',
    directions: {
      up: 'Tepa',
      down: 'Past',
      right: "O'ng",
      left: 'Chap',
      unknown: 'Bilmayman',
    },
    secondsLeft: 'soniya',
    resultsTitle: 'Skrining natijasi',
    severityLabels: {
      green: 'Yaxshi',
      yellow: 'Kuzatish tavsiya etiladi',
      red: 'Shifokorga murojaat tavsiya etiladi',
      emergency: 'Shoshilinch yordam kerak',
    },
    rightEyeLabel: "O'ng ko'z (OD)",
    leftEyeLabel: "Chap ko'z (OS)",
    decimalLabel: "O'nlik",
    snellenLabel: 'Snellen',
    adviceHeading: 'Kamchiliklar va nima qilish kerak',
    cardDetected: 'Nima aniqlandi',
    cardMeaning: 'Bu nimani anglatishi mumkin',
    cardActions: 'Nima qilish kerak',
    cardTimeframe: 'Qachongacha',
    cardSpecialist: 'Mutaxassis',
    retakeBtn: 'Qayta tekshirish',
    historyTitle: 'Oldingi skrininglar',
    historyEmpty: "Hali tugallangan skrininglar yo'q.",
    settingsTitle: 'Sozlamalar va maxfiylik',
    deleteDataBtn: "Barcha ma'lumotlarimni o'chirish",
    deleteDataConfirm: "Haqiqatan ham barcha profil va test tarixingizni o'chirmoqchimisiz?",
    deleteDataDone: "Barcha ma'lumotlaringiz o'chirildi.",
    loading: 'Yuklanmoqda...',
    offlineNote: "Server bilan aloqa yo'q — lokal hisoblash rejimida ishlayapti.",
  },
  'uz-cyrl': {
    appTitle: 'Okulist AI',
    tagline: 'Уйдан чиқмасдан 2 дақиқалик дастлабки кўриш скрининги',
    disclaimerShort: 'Бу тиббий ташхис эмас — дастлабки скрининг.',
    disclaimerFull:
      'Ушбу илова тиббий ташхис қўймайди, дори ёки даволаш тавсия қилмайди. Аниқ ташхис учун оптометрист ёки офтальмолог кўригидан ўтинг.',
    doctorConfirmBadge: 'Тиббий чегаралар шифокор томонидан тасдиқланиши керак',
    startTest: 'Тестни бошлаш',
    historyBtn: 'Олдинги натижалар',
    settingsBtn: 'Созламалар',
    back: 'Орқага',
    continueBtn: 'Давом этиш',
    largeFontLabel: 'Катта шрифт режими (қариялар учун)',
    darkModeLabel: 'Қоронғу мавзу',
    languageLabel: 'Тил',
    consentTitle: 'Бошлашдан олдин муҳим маълумот',
    consentPoints: [
      'Натижа тиббий ташхис эмас, фақат кўриш ўткирлигини дастлабки баҳолашдир.',
      'Илова дори, кўз томчиси ёки даволаш усули тавсия қилмайди.',
      'Минимал маълумот (туғилган йил ва кўзойнак ҳолати) фақат натижани сақлаш учун ишлатилади.',
      'Исталган вақтда барча маълумотларингизни Созламалар орқали ўчиришингиз мумкин.',
    ],
    consentAgree: 'Тушундим ва скрининг ўтказишга розиман',
    emergencyTitle: 'Шошилинч аломатлар борми?',
    emergencySubtitle:
      'Агар сизда қуйидаги белгилардан бирортаси ҳозир мавжуд бўлса, белгиланг (бўлмаса пастдаги тугмани босинг):',
    emergencySymptoms: {
      sudden_loss: 'Тўсатдан кўриш йўқолиши ёки кескин пасайиши',
      flashes_floaters: 'Кўз олдида чақнашлар, учаётган доғлар кўпайиши ёки парда тушиши',
      severe_pain: 'Кучли кўз оғриғи (кўнгил айниши билан)',
      eye_injury: 'Кўз шикастланиши ёки кимёвий модда тушиши',
      sudden_double_vision: 'Тўсатдан қўш кўриниш (юз/қўл бўшашиши билан)',
    },
    emergencyNone: 'Йўқ, бундай белгилар йўқ — давом этиш',
    emergencyConfirm: 'Белгиланган аломатларни тасдиқлаш',
    emergencyAlertTitle: 'Шошилинч тиббий ёрдам керак!',
    emergencyAlertBody:
      'Бу белгилар шошилинч тиббий ёрдам талаб қилиши мумкин. Скрининг тўхтатилди. Дарҳол шифокорга ёки 103 га мурожаат қилинг.',
    emergencyCall103: '103 га қўнғироқ қилиш',
    profileTitle: 'Ким текширилмоқда?',
    profileSubtitle: 'Натижа ва маслаҳатлар ёшга мос бўлиши учун қисқа маълумот киритинг.',
    nameLabel: 'Исм (ихтиёрий)',
    namePlaceholder: 'Масалан: Али',
    birthYearLabel: 'Туғилган йил (ихтиёрий)',
    usesGlassesLabel: 'Ҳозир кўзойнак ёки линза тақасизми?',
    yes: 'Ҳа',
    no: 'Йўқ',
    newProfileBtn: 'Янги оила аъзоси қўшиш',
    calibrationTitle: 'Экран калибровкаси',
    calibrationCardHint:
      'Стандарт банк картасини (эни 85.6 мм) экранга қўйинг ва кўк тўртбурчак карта энига тенглашгунча слайдерни суринг.',
    calibrationSliderLabel: 'Карта энини мослаш',
    calibrationPxReadout: 'Аниқланган зичлик',
    calibrationDistanceTitle: 'Масофа ва ёруғлик қоидаси',
    calibrationDistanceBody:
      'Компьютер экранидан 60–70 см (қўл узунлигича) узоқликда ўтиринг, экран кўз даражасида бўлсин. Телефонда — қўлни чўзиб, тахминан 60 см. Кўзойнак тақсангиз, ечманг.',
    calibrationBrightnessTip: 'Экран порлоқлигини 70–100% қилиб олинг.',
    calibrationSmallWarning:
      'Эслатма: бу экранда энг майда қаторлар (logMAR 0.0 / -0.1) чизиқ қалинлиги 1.5 px дан кичик бўлиши мумкин.',
    coverLeftTitle: 'Аввал ЎНГ кўзни текширамиз',
    coverLeftBody:
      'Экрандан 60–70 см (қўл узунлигича) узоқликда ўтиринг. Чап кўзингизни юминг ёки кафт билан ёпинг — камера текширади. Ўнг кўз очиқ қолсин.',
    coverRightTitle: 'Энди ЧАП кўзни текширамиз',
    coverRightBody:
      'Ўнг кўзингизни юминг ёки кафт билан ёпинг — камера текширади. Чап кўз очиқ қолсин, масофа 60–70 см.',
    readyEyeBtn: 'Тайёрман, бошлаш',
    testRowLabel: 'Қатор',
    testEyeRight: 'Ўнг кўз (OD)',
    testEyeLeft: 'Чап кўз (OS)',
    testPolarityToggle: 'Фон',
    testPrompt: 'Е ҳарфи қайси томонга очиқ?',
    directions: {
      up: 'Тепа',
      down: 'Паст',
      right: 'Ўнг',
      left: 'Чап',
      unknown: 'Билмайман',
    },
    secondsLeft: 'сония',
    resultsTitle: 'Скрининг натижаси',
    severityLabels: {
      green: 'Яхши',
      yellow: 'Кузатиш тавсия этилади',
      red: 'Шифокорга мурожаат тавсия этилади',
      emergency: 'Шошилинч ёрдам керак',
    },
    rightEyeLabel: 'Ўнг кўз (OD)',
    leftEyeLabel: 'Чап кўз (OS)',
    decimalLabel: 'Ўнлик',
    snellenLabel: 'Снеллен',
    adviceHeading: 'Камчиликлар ва нима қилиш керак',
    cardDetected: 'Нима аниқланди',
    cardMeaning: 'Бу нимани англатиши мумкин',
    cardActions: 'Нима қилиш керак',
    cardTimeframe: 'Қачонгача',
    cardSpecialist: 'Мутахассис',
    retakeBtn: 'Қайта текшириш',
    historyTitle: 'Олдинги скрининглар',
    historyEmpty: 'Ҳали тугалланган скрининглар йўқ.',
    settingsTitle: 'Созламалар ва махфийлик',
    deleteDataBtn: 'Барча маълумотларимни ўчириш',
    deleteDataConfirm: 'Ҳақиқатан ҳам барча профил ва тест тарихингизни ўчирмоқчимисиз?',
    deleteDataDone: 'Барча маълумотларингиз ўчирилди.',
    loading: 'Юкланмоқда...',
    offlineNote: 'Сервер билан алоқа йўқ — локал ҳисоблаш режимида ишлаяпти.',
  },
  ru: {
    appTitle: 'Okulist AI',
    tagline: 'Первичный скрининг зрения за 2 минуты не выходя из дома',
    disclaimerShort: 'Это не медицинский диагноз, а предварительный скрининг.',
    disclaimerFull:
      'Приложение не ставит медицинских диагнозов и не назначает лекарства или лечение. Для точного диагноза обратитесь к оптометристу или офтальмологу.',
    doctorConfirmBadge: 'Медицинские пороги подлежат подтверждению врачом',
    startTest: 'Начать тест',
    historyBtn: 'История результатов',
    settingsBtn: 'Настройки',
    back: 'Назад',
    continueBtn: 'Продолжить',
    largeFontLabel: 'Крупный шрифт (для пожилых)',
    darkModeLabel: 'Тёмная тема',
    languageLabel: 'Язык',
    consentTitle: 'Важная информация перед началом',
    consentPoints: [
      'Результат не является медицинским диагнозом — это предварительная оценка остроты зрения.',
      'Приложение не рекомендует капли, препараты или лечение.',
      'Минимальные данные (год рождения, ношение очков) используются только для сохранения результатов.',
      'Вы можете удалить все свои данные в любое время в Настройках.',
    ],
    consentAgree: 'Понятно, согласен на проведение скрининга',
    emergencyTitle: 'Есть ли срочные симптомы?',
    emergencySubtitle:
      'Отметьте, если прямо сейчас присутствует хотя бы один из этих признаков (иначе нажмите кнопку ниже):',
    emergencySymptoms: {
      sudden_loss: 'Внезапная потеря или резкое падение зрения',
      flashes_floaters: 'Вспышки перед глазами, множество «мушек» или ощущение «завесы»',
      severe_pain: 'Сильная боль в глазу (с тошнотой)',
      eye_injury: 'Травма глаза или попадание химического вещества',
      sudden_double_vision: 'Внезапное двоение (со слабостью лица/руки)',
    },
    emergencyNone: 'Нет, таких симптомов нет — продолжить',
    emergencyConfirm: 'Подтвердить отмеченные симптомы',
    emergencyAlertTitle: 'Требуется срочная медицинская помощь!',
    emergencyAlertBody:
      'Эти признаки могут требовать неотложной помощи. Скрининг остановлен. Немедленно обратитесь к врачу или вызовите 103.',
    emergencyCall103: 'Позвонить 103',
    profileTitle: 'Кто проходит проверку?',
    profileSubtitle: 'Укажите краткие данные для корректных рекомендаций.',
    nameLabel: 'Имя (необязательно)',
    namePlaceholder: 'Например: Али',
    birthYearLabel: 'Год рождения (необязательно)',
    usesGlassesLabel: 'Носите ли вы сейчас очки или линзы?',
    yes: 'Да',
    no: 'Нет',
    newProfileBtn: 'Добавить члена семьи',
    calibrationTitle: 'Калибровка экрана',
    calibrationCardHint:
      'Приложите стандартную банковскую карту (ширина 85.6 мм) к экрану и двигайте ползунок до совпадения ширины.',
    calibrationSliderLabel: 'Подогнать ширину карты',
    calibrationPxReadout: 'Определённая плотность',
    calibrationDistanceTitle: 'Дистанция и освещение',
    calibrationDistanceBody:
      'Сядьте в 60–70 см от экрана компьютера (на расстоянии вытянутой руки), экран на уровне глаз. С телефоном — вытянутая рука, около 60 см. Очки не снимайте.',
    calibrationBrightnessTip: 'Установите яркость экрана на 70–100%.',
    calibrationSmallWarning:
      'Примечание: на этом экране самые мелкие строки (logMAR 0.0 / -0.1) имеют толщину штриха менее 1.5 px.',
    coverLeftTitle: 'Сначала проверяем ПРАВЫЙ глаз',
    coverLeftBody:
      'Сядьте в 60–70 см от экрана. Закройте левый глаз или прикройте его ладонью — камера проверит. Правый глаз держите открытым.',
    coverRightTitle: 'Теперь проверяем ЛЕВЫЙ глаз',
    coverRightBody: 'Закройте правый глаз или прикройте его ладонью — камера проверит. Левый глаз открыт, расстояние 60–70 см.',
    readyEyeBtn: 'Готов, начать',
    testRowLabel: 'Строка',
    testEyeRight: 'Правый глаз (OD)',
    testEyeLeft: 'Левый глаз (OS)',
    testPolarityToggle: 'Фон',
    testPrompt: 'Куда открыта буква Е?',
    directions: {
      up: 'Вверх',
      down: 'Вниз',
      right: 'Вправо',
      left: 'Влево',
      unknown: 'Не вижу',
    },
    secondsLeft: 'сек',
    resultsTitle: 'Результат скрининга',
    severityLabels: {
      green: 'Хорошо',
      yellow: 'Рекомендуется наблюдение',
      red: 'Рекомендуется визит к врачу',
      emergency: 'Требуется срочная помощь',
    },
    rightEyeLabel: 'Правый глаз (OD)',
    leftEyeLabel: 'Левый глаз (OS)',
    decimalLabel: 'Десятичная',
    snellenLabel: 'Снеллен',
    adviceHeading: 'Что выявлено и что делать',
    cardDetected: 'Что выявлено',
    cardMeaning: 'Что это может означать',
    cardActions: 'Что делать',
    cardTimeframe: 'Сроки',
    cardSpecialist: 'Специалист',
    retakeBtn: 'Пройти заново',
    historyTitle: 'История скринингов',
    historyEmpty: 'Завершённых скринингов пока нет.',
    settingsTitle: 'Настройки и приватность',
    deleteDataBtn: 'Удалить все мои данные',
    deleteDataConfirm: 'Вы уверены, что хотите удалить все профили и историю тестов?',
    deleteDataDone: 'Все ваши данные удалены.',
    loading: 'Загрузка...',
    offlineNote: 'Нет связи с сервером — работает локальный расчёт.',
  },
}

