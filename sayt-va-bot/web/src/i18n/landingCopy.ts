export type LandingLang = 'uz' | 'ru' | 'en'

export interface LandingCopy {
  meta: {
    title: string
    description: string
  }
  nav: {
    home: string
    login: string
    register: string
    howItWorks: string
    features: string
    faq: string
    privacy: string
    startCta: string
    goToApp: string
    menuOpen: string
    menuClose: string
  }
  hero: {
    badge: string
    h1: string
    subtitle: string
    primaryCta: string
    secondaryCta: string
    trustLine: string
    mockupTitle: string
    mockupSub: string
    mockupBadge: string
    mockupItems: Array<{ title: string; tag: string }>
  }
  problem: {
    eyebrow: string
    title: string
    subtitle: string
    cards: Array<{ title: string; desc: string }>
  }
  how: {
    eyebrow: string
    title: string
    subtitle: string
    steps: Array<{ num: string; title: string; desc: string }>
  }
  features: {
    eyebrow: string
    title: string
    subtitle: string
    items: Array<{ id: string; title: string; desc: string; tag: string }>
  }
  audience: {
    eyebrow: string
    title: string
    subtitle: string
    groups: Array<{ title: string; desc: string }>
  }
  trust: {
    eyebrow: string
    title: string
    subtitle: string
    points: Array<{ title: string; desc: string }>
  }
  warning: {
    title: string
    text: string
  }
  faq: {
    eyebrow: string
    title: string
    items: Array<{ q: string; a: string }>
  }
  finalCta: {
    title: string
    subtitle: string
    button: string
  }
  footer: {
    desc: string
    linksTitle: string
    legalTitle: string
    ursuLabel: string
    privacyPolicy: string
    terms: string
    contactLabel: string
    contactValue: string
    disclaimer: string
    copyright: string
  }
  privacyNotice: {
    text: string
    accept: string
  }
}

export const LANDING_COPY: Record<LandingLang, LandingCopy> = {
  uz: {
    meta: {
      title: "Okulist AI — Uydan chiqmasdan dastlabki ko‘rish skriningi",
      description:
        "Telefon yoki kompyuter orqali ko‘rish o‘tkirligi, rang ajratish, astigmatizm va Amsler to‘rini dastlabki tekshiring. Tashxis emas, qulay skrining.",
    },
    nav: {
      home: 'Bosh sahifa',
      login: 'Kirish',
      register: "Ro‘yxatdan o‘tish",
      howItWorks: 'Qanday ishlaydi',
      features: 'Imkoniyatlar',
      faq: "Ko‘p so‘raladigan savollar",
      privacy: 'Maxfiylik',
      startCta: 'Skriningni boshlash',
      goToApp: "Ilovaga o‘tish",
      menuOpen: 'Menyuni ochish',
      menuClose: 'Menyuni yopish',
    },
    hero: {
      badge: 'Dastlabki ko‘rish skriningi',
      h1: "Ko‘zingiz salomatligini nazorat qiling",
      subtitle:
        "Harf va rang skriningi, natijalar tarixi va okulist bilan aloqa — barchasi bir joyda.",
      primaryCta: 'Bepul boshlash',
      secondaryCta: 'Qanday ishlaydi',
      trustLine: "Tashxis emas, dastlabki skrining • Ma'lumotlaringiz himoyalangan • O‘zbek va rus tillarida",
      mockupTitle: "Ko‘rish skriningi",
      mockupSub: "Qulay 6 ta tekshiruv va mashq",
      mockupBadge: 'O‘ng va chap ko‘z alohida',
      mockupItems: [
        { title: 'Harf testi', tag: 'Ovoz / Tugma' },
        { title: 'Rang testi', tag: 'Bosib tanlash' },
        { title: 'Astigmatizm', tag: 'Chiziqlar' },
        { title: "Amsler to‘ri", tag: "Markaziy ko‘rish" },
      ],
    },
    problem: {
      eyebrow: 'Nega bu muhim?',
      title: "Ko‘rishni muntazam tekshirish nega kerak?",
      subtitle:
        "Kundalik ekran yuklamasi va vaqt o‘tishi bilan yuzaga keladigan o‘zgarishlarni erta payqash mutaxassisga o‘z vaqtida murojaat qilishga yordam beradi.",
      cards: [
        {
          title: "Ekran charchog‘i sezilmaydi",
          desc: "Kun davomida telefon va kompyuter qarshisida ishlash ko‘z zo‘riqishi hamda quruqlikni oshirishi mumkin.",
        },
        {
          title: "O‘zgarishlar asta-sekin boshlanadi",
          desc: "Harf yoki mayda yozuvlarni o‘qishdagi kichik pasayishni o‘z vaqtida sezish osonroq bo‘ladi.",
        },
        {
          title: 'Uyda dastlabki tayyorgarlik',
          desc: "Klinikaga borishdan oldin bolalar, ota-onalar va keksalar holatini tinch sharoitda ko‘zdan kechirish mumkin.",
        },
      ],
    },
    how: {
      eyebrow: 'Jarayon',
      title: 'Qanday ishlaydi?',
      subtitle: "Oddiy 4 qadamda tekshiruvdan o‘ting va natijani saqlang.",
      steps: [
        {
          num: '01',
          title: 'Profil yarating',
          desc: "Email yoki Telegram orqali kiring — natijalaringiz tarixingizda tartibli saqlanadi.",
        },
        {
          num: '02',
          title: 'Ekran va masofani sozlang',
          desc: "Ilova ekran o‘lchamini kalibrlash va ko‘zdan kerakli masofani saqlashda yo‘l-yo‘riq beradi.",
        },
        {
          num: '03',
          title: 'Testlarni bajaring',
          desc: "Bir ko‘zni yopib, harf, rang, astigmatizm yoki yaqinni ko‘rish testlariga ovozli yoxud tugma bilan javob bering.",
        },
        {
          num: '04',
          title: 'Natijani saqlang va ulashing',
          desc: "PDF hisobotni oling, Telegram bot yoki Gmail orqali saqlang va zarur bo‘lsa shifokorga ko‘rsating.",
        },
      ],
    },
    features: {
      eyebrow: 'Mavjud testlar',
      title: 'Ilovada nimalarni tekshirish mumkin?',
      subtitle: "Faqat dastlabki skrining uchun mo‘ljallangan real testlar va ko‘z mashqlari.",
      items: [
        {
          id: 'letters',
          title: 'Harf testi',
          desc: "O‘ng va chap ko‘zning ko‘rish o‘tkirligini alohida, ovozli yoki tugma orqali tekshiradi.",
          tag: "Ko‘rish o‘tkirligi",
        },
        {
          id: 'color',
          title: 'Rang testi',
          desc: "Mikrofonsiz, doira ichidagi sonni bosib tanlash orqali rang ajratishni tekshiradi.",
          tag: 'Rang ajratish',
        },
        {
          id: 'astigmatism',
          title: 'Astigmatizm skriningi',
          desc: "12 soat yo‘nalishidagi chiziqlar ravshanligini solishtirib, dastlabki belgilarni ko‘rsatadi.",
          tag: 'Chiziqlar testi',
        },
        {
          id: 'amsler',
          title: "Amsler to‘ri",
          desc: "Markaziy ko‘rishda chiziqlarning to‘lqinsimon ko‘rinishi yoki xira nuqtalarni belgilash imkonini beradi.",
          tag: "Markaziy ko‘rish",
        },
        {
          id: 'near',
          title: "Yaqinni ko‘rish (40 sm)",
          desc: "40 sm masofada N14 dan N6 gacha bo‘lgan matnlarni o‘qish qulayligini baholaydi.",
          tag: 'Yaqin masofa',
        },
        {
          id: 'exercises',
          title: "Ko‘zga dam (20-20-20)",
          desc: "Ekran charchog‘ini kamaytirish uchun 20-20-20 va Palming taymerli mashqlarini taqdim etadi.",
          tag: 'Dam olish mashqi',
        },
      ],
    },
    audience: {
      eyebrow: 'Kimlar uchun?',
      title: 'Har bir yosh va kundalik ehtiyoj uchun qulay',
      subtitle: "Oddiy interfeys, katta tugmalar va ovozli yo‘riqnoma bilan barcha foydalanuvchilarga mos.",
      groups: [
        {
          title: 'Kattalar',
          desc: "Kundalik hayotda ko‘rish o‘tkirligini muntazam kuzatib borish va o‘zgarishlarni qayd etish uchun.",
        },
        {
          title: 'Ota-onalar va bolalar',
          desc: "Maktab yoshidagi bolalarda ko‘rish o‘zgarishlarini uyda dastlabki ko‘zdan kechirish uchun.",
        },
        {
          title: 'Ofis va ekran xodimlari',
          desc: "Kompyuterda uzoq ishlovchilar uchun skrining hamda 20-20-20 ko‘zga dam mashqlari bilan.",
        },
        {
          title: 'Keksalar',
          desc: "Yaqinlari yordamida yaqinni ko‘rish va Amsler to‘rini uydan chiqmasdan tekshirish uchun.",
        },
      ],
    },
    trust: {
      eyebrow: 'Ishonch va xavfsizlik',
      title: "Ma'lumotlaringiz qanday ishlanadi?",
      subtitle: "Shaxsiy ma’lumotlar maxfiyligi va shifokor maslahatining ustuvorligi tamoyili asosida.",
      points: [
        {
          title: 'Himoyalangan ulanish',
          desc: "Barcha ma’lumotlar shifrlangan HTTPS ulanishi orqali uzatiladi va faqat sizning shaxsiy hisobingizda saqlanadi.",
        },
        {
          title: "Ma'lumotni boshqarish huquqi",
          desc: "Natijalar tarixini ko‘rishingiz, PDF yuklab olishingiz yoki istalgan vaqtda profilingizni butunlay o‘chirishingiz mumkin.",
        },
        {
          title: 'URSU loyihasi (TODO: tasdiqlang)',
          desc: "Xizmat ursu.uz ekotizimi ostida ishlab chiqilgan. Yakuniy tibbiy xulosa faqat oftalmolog ko‘rigida beriladi.",
        },
      ],
    },
    warning: {
      title: 'Muhim tibbiy ogohlantirish',
      text: "Natijalar tashxis emas. Ko‘rish yomonlashsa, og‘riq, yorug‘lik chaqnashi, ko‘rishning keskin yo‘qolishi bo‘lsa — zudlik bilan shifokorga murojaat qiling.",
    },
    faq: {
      eyebrow: 'Savol-javob',
      title: "Ko‘p so‘raladigan savollar",
      items: [
        {
          q: 'Bu testlar aniqmi va tashxis qo‘yadimi?',
          a: "Yo‘q. Okulist AI tibbiy tashxis qo‘ymaydi. Bu faqat ko‘rish holatini dastlabki baholash va mutaxassisga murojaat qilish zarurligini aniqlashga yordam beruvchi skrining vositasidir.",
        },
        {
          q: 'Shifokor ko‘rigini almashtiradimi?',
          a: "Almashtirmaydi. To‘liq ko‘z tekshiruvi, ko‘zoynak retsepti va davolash faqat malakali oftalmolog shifokor tomonidan klinik sharoitda amalga oshiriladi.",
        },
        {
          q: "Ma'lumotlarim va natijalarim saqlanadimi?",
          a: "Ha, hisobingizga kirganingizda skrining natijalari shaxsiy tarixingizda saqlanadi. Xohlasangiz profil sozlamalaridan hisobingizni o‘chirishingiz mumkin.",
        },
        {
          q: 'Bolalar uchun ishlatsa bo‘ladimi?',
          a: "Ha, ota-onalar yordamida bolalar ham harf va rang testlaridan o‘tishi mumkin. Biroq bolalar ko‘zini aniq tekshirish uchun albatta bolalar oftalmologiga murojaat qiling.",
        },
        {
          q: 'Xizmat pullikmi yoki bepulmi?',
          a: "Hozirda asosiy veb-skrining testlari va ko‘zga dam mashqlari bepul taqdim etiladi (TODO: yakuniy tarif siyosatini tasdiqlang).",
        },
        {
          q: 'Natija yomon chiqsa nima qilaman?',
          a: "Vahimaga tushmang: testni yaxshi yoritilgan xonada, to‘g‘ri masofadan qayta tekshirib ko‘ring va natija PDF hisoboti bilan oftalmolog shifokor qabuliga yoziling.",
        },
        {
          q: 'Qaysi qurilmalarda ishlaydi?',
          a: "Zamonaviy brauzeri bor har qanday smartfon, planshet, noutbuk yoki kompyuterda ishlaydi. Ovozli javob uchun mikrofon ruxsati kerak bo‘ladi, lekin tugmalar bilan ham ishlaydi.",
        },
      ],
    },
    finalCta: {
      title: "Ko‘zingiz holatini hoziroq tekshiring",
      subtitle: "Bir necha daqiqa vaqt ajrating va natijalaringizni shaxsiy tarixingizda saqlang.",
      button: 'Skriningni boshlash',
    },
    footer: {
      desc: "Okulist AI — O‘zbekistondagi foydalanuvchilar uchun qulay dastlabki ko‘rish skriningi veb-xizmati.",
      linksTitle: "Bo‘limlar",
      legalTitle: "Ma'lumot va aloqa",
      ursuLabel: 'ursu.uz',
      privacyPolicy: 'Maxfiylik siyosati (TODO: tasdiqlang)',
      terms: 'Foydalanish shartlari (TODO: tasdiqlang)',
      contactLabel: 'Aloqa (Mansur Durdimatov)',
      contactValue: '+998-95-105-39-09 • durdimatovm3909@gmail.com • @durdimatov_mansur',
      disclaimer: "Ushbu xizmat tibbiy tashxis qo‘ymaydi va shifokor maslahatini almashtirmaydi.",
      copyright: '© 2026 Okulist AI. Barcha huquqlar himoyalangan.',
    },
    privacyNotice: {
      text: "Sayt interfeys tilini va seans holatini saqlash uchun brauzer xotirasidan foydalanadi.",
      accept: 'Tushunarli',
    },
  },

  ru: {
    meta: {
      title: 'Okulist AI — Предварительный скрининг зрения из дома',
      description:
        'Проверьте остроту зрения, цветовосприятие, астигматизм и сетку Амслера с телефона или компьютера. Не является диагнозом.',
    },
    nav: {
      home: 'Главная',
      login: 'Войти',
      register: 'Регистрация',
      howItWorks: 'Как это работает',
      features: 'Возможности',
      faq: 'Частые вопросы',
      privacy: 'Конфиденциальность',
      startCta: 'Начать скрининг',
      goToApp: 'Открыть приложение',
      menuOpen: 'Открыть меню',
      menuClose: 'Закрыть меню',
    },
    hero: {
      badge: 'Предварительный скрининг зрения',
      h1: 'Следите за здоровьем ваших глаз',
      subtitle:
        'Пройдите предварительный скрининг остроты зрения, цветовосприятия и центрального зрения с телефона или компьютера. Результаты сохраняются в вашей истории.',
      primaryCta: 'Начать бесплатно',
      secondaryCta: 'Как это работает',
      trustLine: 'Не диагноз, а предварительный скрининг • Данные защищены • На узбекском и русском',
      mockupTitle: 'Скрининг зрения',
      mockupSub: '6 реальных проверок и упражнений',
      mockupBadge: 'Правый и левый глаз отдельно',
      mockupItems: [
        { title: 'Тест букв', tag: 'Голос / Кнопки' },
        { title: 'Тест цветов', tag: 'Выбор числа' },
        { title: 'Астигматизм', tag: 'Линии' },
        { title: 'Сетка Амслера', tag: 'Центральное зрение' },
      ],
    },
    problem: {
      eyebrow: 'Зачем проверять?',
      title: 'Почему важно регулярно проверять зрение?',
      subtitle:
        'Своевременное внимание к нагрузке от экранов и изменениям зрения помогает вовремя обратиться к специалисту.',
      cards: [
        {
          title: 'Усталость от экранов накапливается',
          desc: 'Долгая работа за телефоном и компьютером повышает напряжение и сухость глаз.',
        },
        {
          title: 'Изменения начинаются постепенно',
          desc: 'Раннее обнаружение снижения чёткости помогает не откладывать визит к врачу.',
        },
        {
          title: 'Удобно для всей семьи',
          desc: 'Можно спокойно провести первичную проверку дома для детей, родителей и пожилых близких.',
        },
      ],
    },
    how: {
      eyebrow: 'Процесс',
      title: 'Как это работает?',
      subtitle: 'Пройдите проверку за 4 понятных шага.',
      steps: [
        {
          num: '01',
          title: 'Создайте профиль',
          desc: 'Войдите через Email или Telegram — результаты будут храниться в вашей личной истории.',
        },
        {
          num: '02',
          title: 'Настройте экран и дистанцию',
          desc: 'Приложение подскажет калибровку экрана и правильное расстояние до глаз.',
        },
        {
          num: '03',
          title: 'Пройдите тесты',
          desc: 'Поочерёдно закройте один глаз и отвечайте голосом или нажатием кнопок на экране.',
        },
        {
          num: '04',
          title: 'Сохраните результат',
          desc: 'Получите PDF-отчёт, сохраните в Telegram-боте или Gmail и при необходимости покажите врачу.',
        },
      ],
    },
    features: {
      eyebrow: 'Доступные тесты',
      title: 'Что можно проверить в приложении?',
      subtitle: 'Только реально реализованные скрининг-тесты и упражнения для отдыха глаз.',
      items: [
        {
          id: 'letters',
          title: 'Тест букв',
          desc: 'Проверяет остроту зрения правого и левого глаза отдельно, голосом или кнопками.',
          tag: 'Острота зрения',
        },
        {
          id: 'color',
          title: 'Тест цветов',
          desc: 'Проверка цветовосприятия без микрофона — выбором числа на экране.',
          tag: 'Цветовосприятие',
        },
        {
          id: 'astigmatism',
          title: 'Скрининг астигматизма',
          desc: 'Сравнение чёткости лучей по 12 направлениям для первичного выявления искажений.',
          tag: 'Тест линий',
        },
        {
          id: 'amsler',
          title: 'Сетка Амслера',
          desc: 'Позволяет отметить волнистые линии или тёмные пятна в центральном зрении.',
          tag: 'Центральное зрение',
        },
        {
          id: 'near',
          title: 'Зрение вблизи (40 см)',
          desc: 'Оценка комфорта чтения строк от N14 до N6 на расстоянии около 40 см.',
          tag: 'Ближняя дистанция',
        },
        {
          id: 'exercises',
          title: 'Отдых для глаз (20-20-20)',
          desc: 'Таймерные упражнения 20-20-20 и Пальминг для снятия зрительной усталости.',
          tag: 'Упражнения',
        },
      ],
    },
    audience: {
      eyebrow: 'Для кого',
      title: 'Удобно для любого возраста',
      subtitle: 'Простой интерфейс, крупные кнопки и голосовые подсказки.',
      groups: [
        {
          title: 'Взрослые',
          desc: 'Для регулярного контроля изменений зрения и ведения истории результатов.',
        },
        {
          title: 'Родители и дети',
          desc: 'Для первичной домашней проверки детей школьного возраста.',
        },
        {
          title: 'Офисные сотрудники',
          desc: 'Для тех, кто много работает за монитором, с упражнениями для отдыха глаз.',
        },
        {
          title: 'Пожилые люди',
          desc: 'Для проверки зрения вблизи и сетки Амслера дома с помощью близких.',
        },
      ],
    },
    trust: {
      eyebrow: 'Доверие и безопасность',
      title: 'Как обрабатываются ваши данные?',
      subtitle: 'Конфиденциальность данных и приоритет очной консультации врача.',
      points: [
        {
          title: 'Защищённое соединение',
          desc: 'Данные передаются по шифрованному соединению HTTPS и хранятся в вашем профиле.',
        },
        {
          title: 'Контроль над профилем',
          desc: 'Вы можете просматривать историю, скачивать PDF или полностью удалить профиль в любой момент.',
        },
        {
          title: 'Проект URSU (TODO: подтвердить)',
          desc: 'Сервис разработан в экосистеме ursu.uz. Окончательное медицинское заключение даёт только врач-офтальмолог.',
        },
      ],
    },
    warning: {
      title: 'Важное медицинское предупреждение',
      text: 'Результаты не являются диагнозом. При ухудшении зрения, боли, вспышках света или резкой потере зрения — немедленно обратитесь к врачу.',
    },
    faq: {
      eyebrow: 'Вопросы и ответы',
      title: 'Часто задаваемые вопросы',
      items: [
        {
          q: 'Это точный тест и ставит ли он диагноз?',
          a: 'Нет. Okulist AI не ставит медицинский диагноз. Это инструмент предварительного скрининга, помогающий понять, стоит ли обратиться к офтальмологу.',
        },
        {
          q: 'Заменяет ли сервис визит к врачу?',
          a: 'Не заменяет. Полную диагностику, подбор очков и лечение проводит только квалифицированный врач-офтальмолог.',
        },
        {
          q: 'Сохраняются ли мои данные?',
          a: 'Да, при входе в аккаунт история результатов сохраняется в вашем профиле. Вы можете удалить аккаунт в настройках в любое время.',
        },
        {
          q: 'Подходит ли для детей?',
          a: 'Да, с помощью родителей дети могут пройти тест букв и цветов. Для точной детской проверки обязательно обратитесь к детскому офтальмологу.',
        },
        {
          q: 'Сервис платный или бесплатный?',
          a: 'Сейчас базовые веб-тесты и упражнения для глаз доступны бесплатно (TODO: подтвердить условия).',
        },
        {
          q: 'Что делать, если результат плохой?',
          a: 'Повторите тест при хорошем освещении и правильном расстоянии до экрана, затем обратитесь к офтальмологу с сохранённым PDF-отчётом.',
        },
        {
          q: 'На каких устройствах работает?',
          a: 'Работает на смартфонах, планшетах и компьютерах с современным браузером. Голосовой ввод требует микрофон, но все тесты можно пройти кнопками.',
        },
      ],
    },
    finalCta: {
      title: 'Проверьте состояние зрения прямо сейчас',
      subtitle: 'Уделите пару минут и сохраните результаты в личной истории.',
      button: 'Начать скрининг',
    },
    footer: {
      desc: 'Okulist AI — удобный веб-сервис предварительного скрининга зрения.',
      linksTitle: 'Разделы',
      legalTitle: 'Информация и контакты',
      ursuLabel: 'ursu.uz',
      privacyPolicy: 'Политика конфиденциальности (TODO: подтвердить)',
      terms: 'Условия использования (TODO: подтвердить)',
      contactLabel: 'Контакты (Mansur Durdimatov)',
      contactValue: '+998-95-105-39-09 • durdimatovm3909@gmail.com • @durdimatov_mansur',
      disclaimer: 'Сервис не ставит медицинский диагноз и не заменяет консультацию врача.',
      copyright: '© 2026 Okulist AI. Все права защищены.',
    },
    privacyNotice: {
      text: 'Сайт использует локальное хранилище браузера для сохранения выбранного языка и сессии.',
      accept: 'Понятно',
    },
  },

  en: {
    meta: {
      title: 'Okulist AI — Preliminary Vision Screening from Home',
      description:
        'Check visual acuity, color vision, astigmatism, and Amsler grid from your phone or computer. Preliminary screening, not a medical diagnosis.',
    },
    nav: {
      home: 'Home',
      login: 'Sign in',
      register: 'Create account',
      howItWorks: 'How it works',
      features: 'Features',
      faq: 'FAQ',
      privacy: 'Privacy',
      startCta: 'Start screening',
      goToApp: 'Open app',
      menuOpen: 'Open menu',
      menuClose: 'Close menu',
    },
    hero: {
      badge: 'Preliminary Vision Screening',
      h1: 'Keep track of your eye health',
      subtitle:
        'Run a preliminary screening of visual acuity, color perception, and central vision on your phone or computer. Results are saved in your personal history.',
      primaryCta: 'Start for free',
      secondaryCta: 'How it works',
      trustLine: 'Preliminary screening, not a diagnosis • Data protected • Uzbek & Russian',
      mockupTitle: 'Vision Screening',
      mockupSub: '6 real checks & eye exercises',
      mockupBadge: 'Right & left eye separately',
      mockupItems: [
        { title: 'Letter test', tag: 'Voice / Tap' },
        { title: 'Color test', tag: 'Tap number' },
        { title: 'Astigmatism', tag: 'Lines' },
        { title: 'Amsler grid', tag: 'Central vision' },
      ],
    },
    problem: {
      eyebrow: 'Why it matters',
      title: 'Why check your vision regularly?',
      subtitle:
        'Noticing screen fatigue and subtle visual changes early helps you consult an eye specialist on time.',
      cards: [
        {
          title: 'Screen strain builds quietly',
          desc: 'Long hours in front of phones and monitors increase eye fatigue and dryness.',
        },
        {
          title: 'Changes happen gradually',
          desc: 'Tracking small shifts in reading sharpness makes it easier to know when to see a doctor.',
        },
        {
          title: 'Convenient for families',
          desc: 'Calmly run an initial check at home for children, parents, and older relatives.',
        },
      ],
    },
    how: {
      eyebrow: 'Process',
      title: 'How does it work?',
      subtitle: 'Complete your screening in 4 simple steps.',
      steps: [
        {
          num: '01',
          title: 'Create a profile',
          desc: 'Sign in with Email or Telegram so your results stay organized in your history.',
        },
        {
          num: '02',
          title: 'Calibrate screen & distance',
          desc: 'Follow the on-screen guide to set display scale and viewing distance.',
        },
        {
          num: '03',
          title: 'Complete the tests',
          desc: 'Cover one eye at a time and answer by voice or by tapping large on-screen buttons.',
        },
        {
          num: '04',
          title: 'Save & share results',
          desc: 'Download your PDF summary, receive it via Telegram or Gmail, and share with a doctor if needed.',
        },
      ],
    },
    features: {
      eyebrow: 'Available tests',
      title: 'What can you check in the app?',
      subtitle: 'Only real, implemented screening tests and eye relaxation exercises.',
      items: [
        {
          id: 'letters',
          title: 'Letter test',
          desc: 'Checks right and left eye visual acuity separately using voice or button input.',
          tag: 'Visual acuity',
        },
        {
          id: 'color',
          title: 'Color test',
          desc: 'Checks color perception without a microphone by tapping the number inside the plate.',
          tag: 'Color vision',
        },
        {
          id: 'astigmatism',
          title: 'Astigmatism screening',
          desc: 'Compares line clarity across 12 clock directions to spot potential distortion.',
          tag: 'Line dial',
        },
        {
          id: 'amsler',
          title: 'Amsler grid',
          desc: 'Lets you mark wavy lines or dark spots in your central visual field.',
          tag: 'Central vision',
        },
        {
          id: 'near',
          title: 'Near vision (40 cm)',
          desc: 'Assesses reading comfort from N14 down to N6 at roughly 40 cm distance.',
          tag: 'Near reading',
        },
        {
          id: 'exercises',
          title: 'Eye rest (20-20-20)',
          desc: 'Guided 20-20-20 and Palming timers to relieve digital eye strain.',
          tag: 'Relaxation',
        },
      ],
    },
    audience: {
      eyebrow: 'Who it is for',
      title: 'Built for every age and daily routine',
      subtitle: 'Clear layout, large tap targets, and optional voice guidance.',
      groups: [
        {
          title: 'Adults',
          desc: 'For tracking everyday visual clarity and keeping a personal screening log.',
        },
        {
          title: 'Parents & children',
          desc: 'For an initial at-home check for school-age children before a clinic visit.',
        },
        {
          title: 'Screen workers',
          desc: 'For people working long hours on computers, including 20-20-20 rest timers.',
        },
        {
          title: 'Older adults',
          desc: 'For checking near reading and the Amsler grid at home with family support.',
        },
      ],
    },
    trust: {
      eyebrow: 'Trust & safety',
      title: 'How is your data handled?',
      subtitle: 'Built around data privacy and the priority of professional medical care.',
      points: [
        {
          title: 'Encrypted connection',
          desc: 'All traffic is transmitted over HTTPS and stored securely in your personal profile.',
        },
        {
          title: 'Full profile control',
          desc: 'Review your history, export PDF reports, or permanently delete your account anytime.',
        },
        {
          title: 'URSU ecosystem (TODO: confirm)',
          desc: 'Developed under ursu.uz. Only a qualified ophthalmologist can provide a medical diagnosis.',
        },
      ],
    },
    warning: {
      title: 'Important medical notice',
      text: 'Results are not a diagnosis. If you experience worsening vision, eye pain, light flashes, or sudden vision loss — seek medical care immediately.',
    },
    faq: {
      eyebrow: 'FAQ',
      title: 'Frequently asked questions',
      items: [
        {
          q: 'Is this accurate and does it diagnose eye disease?',
          a: 'No. Okulist AI does not provide a medical diagnosis. It is a preliminary screening tool to help you decide when to see an eye doctor.',
        },
        {
          q: 'Does it replace an eye doctor?',
          a: 'No. Comprehensive eye exams, prescriptions, and treatment require an in-person ophthalmologist.',
        },
        {
          q: 'Is my data stored?',
          a: 'Yes, when signed in, your screening history is saved to your profile. You can delete your account anytime from settings.',
        },
        {
          q: 'Can children use it?',
          a: 'Yes, with parent assistance. For accurate pediatric eye care, always consult a pediatric ophthalmologist.',
        },
        {
          q: 'Is it free?',
          a: 'Currently the core web screening tests and eye exercises are free (TODO: confirm pricing policy).',
        },
        {
          q: 'What should I do if my result looks poor?',
          a: 'Repeat the test in good lighting at the recommended distance, and bring your PDF summary to an ophthalmologist.',
        },
        {
          q: 'Which devices are supported?',
          a: 'Any smartphone, tablet, or computer with a modern browser. Voice input uses a microphone, while all tests also work via buttons.',
        },
      ],
    },
    finalCta: {
      title: 'Check your vision right now',
      subtitle: 'Take a few minutes and keep your screening history in one place.',
      button: 'Start screening',
    },
    footer: {
      desc: 'Okulist AI — preliminary vision screening web service.',
      linksTitle: 'Sections',
      legalTitle: 'Info & Contact',
      ursuLabel: 'ursu.uz',
      privacyPolicy: 'Privacy Policy (TODO: confirm)',
      terms: 'Terms of Use (TODO: confirm)',
      contactLabel: 'Contact (Mansur Durdimatov)',
      contactValue: '+998-95-105-39-09 • durdimatovm3909@gmail.com • @durdimatov_mansur',
      disclaimer: 'This service does not provide a medical diagnosis and does not replace a doctor.',
      copyright: '© 2026 Okulist AI. All rights reserved.',
    },
    privacyNotice: {
      text: 'This site uses browser storage to remember your language preference and session.',
      accept: 'Got it',
    },
  },
}
