import { useEffect, useState } from 'react'
import {
  ArrowRight, CalendarDays, Check, ChevronDown, CircleHelp,
  Download, Eye, FileText, HeartPulse, Layers3, LockKeyhole,
  MapPin, Menu, MessageCircle, Mic, Monitor, QrCode, ShieldCheck,
  Smartphone, UserRound, UsersRound, X,
} from 'lucide-react'
import './HowItWorksView.css'

interface HowItWorksViewProps {
  isRu: boolean
  isAuthenticated?: boolean
  showHeader?: boolean
  onRegister: () => void
  onLogin?: () => void
  onDemo?: () => void
  onHome: () => void
}

const faqs = [
  {
    question: 'Test tashxis qo‘yadimi?',
    answer: 'Yo‘q. Bu dastlabki skrining; aniq tashxis uchun okulist ko‘rigi kerak.',
    questionRu: 'Тест ставит диагноз?',
    answerRu: 'Нет. Это предварительный скрининг; для точного диагноза нужен осмотр офтальмолога.',
  },
  {
    question: 'Natijani qayerdan olaman?',
    answer: 'Saytdagi shaxsiy profilingizdan ko‘rasiz. Qurilmada test qilgan bo‘lsangiz, QR orqali Telegram botga bog‘lab, PDFni yuklab olasiz.',
    questionRu: 'Где получить результат?',
    answerRu: 'В личном профиле на сайте. После теста на устройстве привяжите результат через QR к Telegram-боту и скачайте PDF.',
  },
  {
    question: 'Qurilmadagi QR qanday ishlaydi?',
    answer: 'QR botni ochadi va bir martalik kod yordamida shu tekshiruvni profilingizga bog‘laydi. QRning o‘zida tibbiy ma’lumot bo‘lmaydi.',
    questionRu: 'Как работает QR на устройстве?',
    answerRu: 'QR открывает бота и с помощью одноравого кода привязывает проверку к вашему профилю. Медицинских данных в QR нет.',
  },
  {
    question: 'Natijamni kim ko‘ra oladi?',
    answer: 'Profilingizga siz kirasiz. Okulist faqat siz natijani ulashishga rozilik berganingiz va u vakolatli bo‘lgan holatda ko‘ra oladi.',
    questionRu: 'Кто видит мой результат?',
    answerRu: 'Только вы и специалист, которому вы дали согласие на просмотр.',
  },
  {
    question: 'Okulistga qanday yozaman?',
    answer: 'Profilingizdagi “Okulist bilan aloqa” bo‘limidan hududingizdagi mavjud mutaxassisni tanlang va xabar yuboring.',
    questionRu: 'Как написать офтальмологу?',
    answerRu: 'Выберите доступного специалиста в разделе «Связь с врачом» в вашем профиле и отправьте сообщение.',
  },
]

export function HowItWorksView({
  isRu,
  isAuthenticated = false,
  showHeader = true,
  onRegister,
  onLogin,
  onDemo,
  onHome,
}: HowItWorksViewProps) {
  const [openFaq, setOpenFaq] = useState(0)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [activeChannel, setActiveChannel] = useState<'saytda' | 'qurilmada'>('saytda')
  const [activeNav, setActiveNav] = useState<'bosh-sahifa' | 'bosqichlar' | 'natijadan-keyin' | 'shifokor'>('bosh-sahifa')
  const tr = (uz: string, ru: string) => (isRu ? ru : uz)
  const handleLogin = onLogin || onRegister

  useEffect(() => {
    const updateActiveNav = () => {
      const sectionIds = ['bosh-sahifa', 'bosqichlar', 'natijadan-keyin', 'shifokor'] as const
      let current: typeof sectionIds[number] = 'bosh-sahifa'
      for (const id of sectionIds) {
        const section = document.getElementById(id)
        if (section && section.getBoundingClientRect().top <= 170) current = id
      }
      setActiveNav(current)
    }
    updateActiveNav()
    window.addEventListener('scroll', updateActiveNav, { passive: true })
    window.addEventListener('resize', updateActiveNav)
    return () => {
      window.removeEventListener('scroll', updateActiveNav)
      window.removeEventListener('resize', updateActiveNav)
    }
  }, [])

  return (
    <div className="how-page">
      {showHeader && (
        <header className="how-top-header">
          <div className="how-wrap how-top-inner">
            <button type="button" className="how-brand-btn" onClick={onHome} aria-label="Okulist AI">
              <img src="/logo_horizontal.svg" alt="Okulist AI" className="h-10 w-auto" />
            </button>

            <nav className="how-top-nav" aria-label={tr('Asosiy navigatsiya', 'Основная навигация')}>
              <a href="#bosh-sahifa" className={activeNav === 'bosh-sahifa' ? 'is-active' : undefined}>
                {tr('Bosh sahifa', 'Главная')}
              </a>
              <a href="#bosqichlar" className={activeNav === 'bosqichlar' ? 'is-active' : undefined}>
                {tr('Qanday ishlaydi', 'Как это работает')}
              </a>
              <a href="#natijadan-keyin" className={activeNav === 'natijadan-keyin' ? 'is-active' : undefined}>
                {tr('Imkoniyatlar', 'Возможности')}
              </a>
              <a href="#shifokor" className={activeNav === 'shifokor' ? 'is-active' : undefined}>
                {tr('Shifokorlar', 'Врачи')}
              </a>
            </nav>

            <div className="how-top-actions">
              {onDemo && !isAuthenticated && (
                <button type="button" className="how-btn-demo" onClick={onDemo}>
                  {tr('Demo', 'Демо')}
                </button>
              )}
              <button type="button" className="how-btn-ghost" onClick={handleLogin}>
                {tr('Kirish', 'Войти')}
              </button>
              <button type="button" className="how-btn-solid" onClick={onRegister}>
                {isAuthenticated ? tr('Ilovaga o‘tish', 'В приложение') : tr('Ro‘yxatdan o‘tish', 'Регистрация')}
              </button>
            </div>

            <button
              type="button"
              className="how-mobile-toggle"
              aria-expanded={mobileMenu}
              aria-label={tr('Menyu', 'Меню')}
              onClick={() => setMobileMenu((v) => !v)}
            >
              {mobileMenu ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>

          {mobileMenu && (
            <div className="how-mobile-drawer">
              <a href="#bosh-sahifa" onClick={() => setMobileMenu(false)}>
                {tr('Bosh sahifa', 'Главная')}
              </a>
              <a href="#bosqichlar" onClick={() => setMobileMenu(false)}>
                {tr('Qanday ishlaydi', 'Как это работает')}
              </a>
              <a href="#natijadan-keyin" onClick={() => setMobileMenu(false)}>
                {tr('Imkoniyatlar', 'Возможности')}
              </a>
              <a href="#shifokor" onClick={() => setMobileMenu(false)}>
                {tr('Shifokorlar', 'Врачи')}
              </a>
              <div className="how-mobile-drawer-actions">
                {onDemo && !isAuthenticated && (
                  <button type="button" className="how-btn-demo" onClick={() => { setMobileMenu(false); onDemo() }}>
                    {tr('Demo', 'Демо')}
                  </button>
                )}
                <button type="button" className="how-btn-ghost" onClick={() => { setMobileMenu(false); handleLogin() }}>
                  {tr('Kirish', 'Войти')}
                </button>
                <button type="button" className="how-btn-solid" onClick={() => { setMobileMenu(false); onRegister() }}>
                  {isAuthenticated ? tr('Ilovaga o‘tish', 'В приложение') : tr('Ro‘yxatdan o‘tish', 'Регистрация')}
                </button>
              </div>
            </div>
          )}
        </header>
      )}

      <main>
        <section id="bosh-sahifa" className="how-hero how-wrap" aria-labelledby="how-title">
          <div className="how-hero-copy">
            <h1 id="how-title">
              {tr('Ko‘z tekshiruvi', 'Как проходит проверка')}{' '}
              <span>{tr('qanday ishlaydi?', 'зрения?')}</span>
            </h1>
            <p>
              {tr(
                'Hisob yarating, harf va rang testlarini bajaring, natijani profilingizda saqlang.',
                'Создайте профиль, пройдите тест букв и цветов и сохраните результат в личном кабинете.',
              )}
            </p>
            <div className="how-actions">
              <button type="button" className="how-primary" onClick={onRegister}>
                {tr('Boshlash', 'Начать')} <ArrowRight size={18} />
              </button>
            </div>
          </div>

          <div
            className="how-browser"
            role="img"
            aria-label={tr('Ko‘z tekshiruvi jarayoni namuna ekrani', 'Пример интерфейса процесса проверки')}
          >
            <div className="how-browser-top">
              <span className="how-dots"><i /><i /><i /></span>
              <strong><Eye size={18} /> Okulist <em>AI</em></strong>
              <span className="how-top-pill" />
            </div>
            <div className="how-browser-body">
              <div className="how-browser-side">
                <span><UserRound size={16} /> {tr('Bosh sahifa', 'Главная')}</span>
                <span className="selected"><Layers3 size={16} /> {tr('Qanday ishlaydi', 'Как работает')}</span>
                <span><Eye size={16} /> {tr('Testlar', 'Тесты')}</span>
                <span><FileText size={16} /> {tr('Natijalar tarixi', 'История')}</span>
                <span><UserRound size={16} /> {tr('Profil', 'Профиль')}</span>
              </div>
              <div className="how-browser-main">
                <h3>{tr('Ko‘z tekshiruvi jarayoni', 'Процесс проверки зрения')}</h3>
                <p>{tr('Oddiy va qulay 3 bosqichda tekshiruvdan o‘ting.', 'Пройдите проверку в 3 простых и удобных шага.')}</p>
                <div className="how-progress">
                  <b>1</b><span /><b>2</b><span /><b>3</b>
                </div>
                <div className="how-browser-tiles">
                  <div><strong>A</strong><span>{tr('Harf testi', 'Тест букв')}</span><ArrowRight size={17} /></div>
                  <div><span className="how-color-mark" /><span>{tr('Rang testi', 'Тест цветов')}</span><ArrowRight size={17} /></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="bosqichlar" className="how-wrap how-steps" aria-label={tr('To‘rt bosqich', 'Четыре этапа')}>
          {[
            {
              icon: UserRound,
              title: tr('Profil yarating', 'Создайте профиль'),
              body: tr('Hisob oching va asosiy ma’lumotlaringizni kiriting.', 'Откройте аккаунт и заполните основные данные.'),
            },
            {
              icon: Eye,
              title: tr('Testlardan o‘ting', 'Пройдите тесты'),
              body: tr('Harf va rang testlarini oson va qulay tarzda bajaring.', 'Пройдите тест букв и цветов легко и удобно.'),
            },
            {
              icon: Layers3,
              title: tr('Natijani oling', 'Получите результат'),
              body: tr('Test natijangizni profilingizda saqlang va istalgan paytda ko‘rib chiqing.', 'Сохраните результат в профиле и просмотрите в любое время.'),
            },
            {
              icon: HeartPulse,
              title: tr('Okulistga murojaat qiling', 'Обратитесь к врачу'),
              body: tr('Natijangizni okulist bilan ulashing va kerak bo‘lsa, maslahat oling.', 'Поделитесь результатом с врачом и получите совет.'),
            },
          ].map((step, index) => (
            <div className="how-step" key={step.title}>
              <span className="how-icon"><step.icon size={25} /></span>
              <div>
                <strong>{index + 1}. {step.title}</strong>
                <p>{step.body}</p>
              </div>
            </div>
          ))}
        </section>

        <div className="how-switch how-wrap" aria-label={tr('Tekshiruv usullari', 'Способы проверки')}>
          <a
            href="#saytda"
            onClick={() => setActiveChannel('saytda')}
            className={activeChannel === 'saytda' ? 'is-active' : ''}
          >
            <Monitor size={18} /> {tr('Saytda', 'На сайте')}
          </a>
          <a
            href="#qurilmada"
            onClick={() => setActiveChannel('qurilmada')}
            className={activeChannel === 'qurilmada' ? 'is-active' : ''}
          >
            <Smartphone size={18} /> {tr('Qurilmada', 'На устройстве')}
          </a>
        </div>

        <section id="saytda" className="how-section how-wrap" aria-labelledby="how-web-title">
          <div className="how-section-heading">
            <h2 id="how-web-title">
              {tr('Saytda testlardan', 'Как проходят тесты')} <span>{tr('qanday o‘tiladi?', 'на сайте?')}</span>
            </h2>
            <p>{tr('Qulay joyga o‘tiring, ko‘rsatmalarga amal qiling va javob bering.', 'Устройтесь удобно, следуйте подсказкам и отвечайте.')}</p>
          </div>
          <div className="how-three-grid">
            <article className="how-card how-test-card">
              <div className="how-card-head"><b>1</b><h3>{tr('Tayyorlaning', 'Подготовьтесь')}</h3></div>
              <div className="how-prep-visual" aria-hidden="true">
                <div className="how-monitor"><Eye size={39} /><small>Okulist AI</small></div>
                <span className="how-prep-sun" />
              </div>
              <ul className="how-check-list">
                <li><Check size={17} /> {tr('Yorug‘likni tekshiring', 'Проверьте освещение')}</li>
                <li><Check size={17} /> {tr('Ekran ko‘rsatgan masofani saqlang', 'Соблюдайте указанное расстояние')}</li>
                <li><Check size={17} /> {tr('Ko‘zoynak holatini belgilang', 'Укажите, носите ли очки')}</li>
              </ul>
            </article>

            <article className="how-card how-test-card">
              <div className="how-card-head"><b>2</b><h3>{tr('Harf testi', 'Тест букв')}</h3></div>
              <div className="how-letter-visual" role="img" aria-label={tr('Namuna harf, haqiqiy test emas', 'Пример буквы, не реальный тест')}>
                <span>E</span>
              </div>
              <div className="how-answer-line">
                <Mic size={22} />
                <strong>{tr('Harfni ovoz bilan ayting', 'Назовите букву голосом')}</strong>
              </div>
            </article>

            <article className="how-card how-test-card">
              <div className="how-card-head"><b>3</b><h3>{tr('Rang testi', 'Тест цветов')}</h3></div>
              <div className="how-color-visual" role="img" aria-label={tr('Rang testi uchun namunaviy tasvir', 'Иллюстрация цветового теста')}>
                <div className="how-color-disc"><span>8</span></div>
              </div>
              <div className="how-answer-line">
                <strong>{tr('Ko‘rgan raqamingizni bosing', 'Нажмите увиденную цифру')}</strong>
              </div>
              <div className="how-number-choices" aria-hidden="true">
                <span>8</span><span>3</span><span>6</span><span>{tr('Ko‘rmadim', 'Не вижу')}</span>
              </div>
            </article>
          </div>
          <p className="how-disclaimer">
            <ShieldCheck size={20} />{' '}
            {tr('Testlar dastlabki skrining uchun; tashxisni okulist tasdiqlaydi.', 'Тесты предназначены для предварительного скрининга; диагноз подтверждает офтальмолог.')}
          </p>
        </section>

        <section id="qurilmada" className="how-section how-section-wash" aria-labelledby="how-kiosk-title">
          <div className="how-wrap">
            <div className="how-section-heading">
              <h2 id="how-kiosk-title">
                {tr('Qurilmada tekshiruv', 'Как работает проверка')} <span>{tr('qanday ishlaydi?', 'на устройстве?')}</span>
              </h2>
              <p>
                {tr(
                  'Ismingizni kiriting, testlarni bajaring, xulosani qurilmada ko‘ring va QR orqali telefoningizga oling.',
                  'Введите имя, пройдите тесты, посмотрите результат на устройстве и получите его по QR на телефон.',
                )}
              </p>
            </div>

            <div className="how-four-grid">
              <article className="how-card how-kiosk-card">
                <span className="how-card-index">1</span>
                <h3>{tr('Ism kiriting', 'Введите имя')}</h3>
                <div className="how-device">
                  <Eye size={25} />
                  <div className="how-device-input"><UserRound size={17} /> {tr('Ism', 'Имя')}</div>
                  <span className="how-device-button">{tr('Davom etish', 'Продолжить')} →</span>
                </div>
              </article>

              <article className="how-card how-kiosk-card">
                <span className="how-card-index">2</span>
                <h3>{tr('Testlardan o‘ting', 'Пройдите тесты')}</h3>
                <div className="how-kiosk-tests">
                  <div><strong>E</strong><span>{tr('Harf testi — Ovoz orqali javob bering', 'Тест букв — ответьте голосом')}</span><Mic size={18} /></div>
                  <div><span className="how-color-mark" /><span>{tr('Rang testi — Raqamni ekranda bosing', 'Тест цветов — нажмите цифру')}</span><Check size={18} /></div>
                </div>
              </article>

              <article className="how-card how-kiosk-card">
                <span className="how-card-index">3</span>
                <h3>{tr('Natija + QR', 'Результат + QR')}</h3>
                <div className="how-result-preview" role="img" aria-label={tr('Qurilmadagi natija va namunaviy QR tasviri', 'Пример результата и QR на устройстве')}>
                  <div>
                    <ShieldCheck size={22} />
                    <strong>{tr('Dastlabki xulosa', 'Предварительный итог')}</strong>
                    <small>{tr('Okulist ko‘rigi tavsiya etiladi', 'Рекомендуется осмотр врача')}</small>
                  </div>
                  <QrCode size={62} strokeWidth={1.5} />
                </div>
              </article>

              <article className="how-card how-kiosk-card">
                <span className="how-card-index">4</span>
                <h3>{tr('Bot va PDF', 'Бот и PDF')}</h3>
                <div className="how-phone" role="img" aria-label={tr('Telegram botdagi PDF namuna tasviri', 'Пример PDF в Telegram-боте')}>
                  <div><MessageCircle size={17} /> Okulist AI bot</div>
                  <p><Check size={17} /> {tr('Natija saqlandi. Xulosa faylini (PDF) yuklab olishingiz mumkin.', 'Результат сохранён. Вы можете скачать PDF.')}</p>
                  <p><FileText size={19} /> Okulist_AI_xulosa.pdf <Download size={16} /></p>
                </div>
              </article>
            </div>

            <p className="how-disclaimer">
              <LockKeyhole size={20} />{' '}
              {tr('Rasmdagi QR namuna. Haqiqiy QR test yakunida yaratiladi va shaxsiy ma’lumotni o‘z ichiga olmaydi.', 'QR на рисунке — пример. Настоящий QR создаётся после теста и не содержит личных данных.')}
            </p>
          </div>
        </section>

        <section id="natijadan-keyin" className="how-section how-wrap" aria-labelledby="how-after-title">
          <div className="how-section-heading">
            <h2 id="how-after-title">
              {tr('Natijadan keyin', 'Что делать после')} <span>{tr('nima qilasiz?', 'результата?')}</span>
            </h2>
            <p>{tr('Xulosani saqlang, tushunib oling va kerak bo‘lsa okulistga murojaat qiling.', 'Сохраните результат, разберитесь в нём и при необходимости обратитесь к врачу.')}</p>
          </div>
          <div className="how-four-grid how-after-grid">
            {[
              {
                icon: Layers3,
                title: tr('Profil va PDF', 'Профиль и PDF'),
                body: tr('Skrining natijalaringizni profilingizda saqlang va PDF ko‘rinishida yuklab oling.', 'Сохраните результаты в профиле и скачайте PDF.'),
                note: tr('Natijalar tarixi', 'История результатов'),
              },
              {
                icon: MessageCircle,
                title: tr('AI yordamchi', 'AI-помощник'),
                body: tr('Skrining natijangizni oddiy tilda tushuntiradi va savol-javobda yordam beradi.', 'Помогает понять результат простыми словами.'),
                note: tr('Tashxis qo‘ymaydi', 'Не ставит диагноз'),
              },
              {
                icon: CalendarDays,
                title: tr('Okulist bilan aloqa', 'Связь с офтальмологом'),
                body: tr('Natija bo‘yicha savol bering va qulay vaqtda qabulga yoziling.', 'Задайте вопрос по результату и запишитесь на приём.'),
                doctor: true,
                note: tr('Hududingizdagi okulist', 'Врач в вашем районе'),
              },
              {
                icon: Eye,
                title: tr('Ko‘zga dam', 'Отдых для глаз'),
                body: tr('Ko‘z charchog‘ini kamaytirish uchun qisqa tanaffus taymeri va oddiy mashqlar.', 'Таймер короткого перерыва и простые упражнения.'),
                note: tr('Qisqa tanaffus vaqti', 'Короткий перерыв'),
              },
            ].map((item) => (
              <article className="how-card how-after-card" key={item.title}>
                <span className="how-icon"><item.icon size={24} /></span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
                <div className="how-after-mini"><item.icon size={20} /><span>{item.note}</span></div>
                {'doctor' in item && item.doctor ? (
                  <>
                    <a className="how-after-action" href="#shifokor">
                      {tr('Shifokorlar haqida', 'О врачах')} <ArrowRight size={16} />
                    </a>
                    <a className="how-after-overlay" href="#shifokor" aria-label={tr('Shifokorlar haqida', 'О врачах')} />
                  </>
                ) : (
                  <>
                    <button type="button" className="how-after-action" onClick={onRegister}>
                      {isAuthenticated ? tr('Ilovaga o‘tish', 'В приложение') : tr('Ro‘yxatdan o‘tish', 'Регистрация')} <ArrowRight size={16} />
                    </button>
                    <button type="button" className="how-after-overlay" onClick={onRegister} aria-label={`${item.title} — ${isAuthenticated ? tr('Ilovaga o‘tish', 'В приложение') : tr('Ro‘yxatdan o‘tish', 'Регистрация')}`} />
                  </>
                )}
              </article>
            ))}
          </div>
          <p className="how-disclaimer">
            <LockKeyhole size={20} />{' '}
            {tr('Natijalar profilingizda saqlanadi; ulashish sizning roziligingiz bilan.', 'Результаты хранятся в профиле; доступ предоставляется с вашего согласия.')}
          </p>
        </section>

        <section id="shifokor" className="how-section how-section-wash" aria-labelledby="how-doctor-title">
          <div className="how-wrap how-doctor-layout">
            <div>
              <span className="how-kicker">{tr('REJALASHTIRILGAN PANEL / TEZ ORADA', 'ПЛАНИРУЕМАЯ ПАНЕЛЬ / СКОРО')}</span>
              <h2 id="how-doctor-title">
                {tr('Shifokor uchun', 'Как работает')} <span>{tr('qanday ishlaydi?', 'для врача?')}</span>
              </h2>
              <div className="how-doctor-steps">
                <div>
                  <span className="how-icon"><MapPin size={24} /></span>
                  <p>
                    <strong>{tr('1. Hududni biriktirish', '1. Привязка района')}</strong>
                    {tr('Mahalla yoki tuman bo‘yicha xizmat hududi tanlanadi.', 'Выбирается район обслуживания.')}
                  </p>
                </div>
                <div>
                  <span className="how-icon"><Eye size={24} /></span>
                  <p>
                    <strong>{tr('2. Natijani ko‘rish', '2. Просмотр результата')}</strong>
                    {tr('Faqat bemor rozilik bergan natijalar ko‘rsatiladi.', 'Показываются только результаты с согласия пациента.')}
                  </p>
                </div>
                <div>
                  <span className="how-icon"><MessageCircle size={24} /></span>
                  <p>
                    <strong>{tr('3. Aloqa va yo‘naltirish', '3. Связь и направление')}</strong>
                    {tr('Xabarga javob bering va kerak bo‘lsa ko‘rikka chaqiring.', 'Ответьте на сообщение и при необходимости пригласите на приём.')}
                  </p>
                </div>
              </div>
            </div>

            <div className="how-doctor-preview" role="img" aria-label={tr('Shifokor paneli maketi', 'Макет панели врача')}>
              <div className="how-doctor-preview-head">
                <Eye size={22} /><strong>Okulist <em>AI</em></strong>
              </div>
              <div className="how-doctor-preview-body">
                <aside><UsersRound size={23} /><MessageCircle size={23} /><Layers3 size={23} /></aside>
                <div>
                  <h3>{tr('Bemorlar', 'Пациенты')}</h3>
                  <div className="how-faux-filter">{tr('Hudud', 'Район')} <ChevronDown size={16} /></div>
                  {[1, 2, 3].map((n) => (
                    <div className="how-faux-row" key={n}><span /><i><b /><b /></i><ArrowRight size={15} /></div>
                  ))}
                </div>
                <div className="how-faux-chat">
                  <h4>{tr('Xabarlar', 'Сообщения')}</h4><span /><span /><span />
                </div>
              </div>
            </div>
          </div>

          <div className="how-wrap">
            <p className="how-disclaimer">
              <ShieldCheck size={20} />{' '}
              {tr('Bemor roziligisiz natija shifokorga ochilmaydi.', 'Без согласия пациента результат врачу не открывается.')}
            </p>
          </div>
        </section>

        <section id="savollar" className="how-section how-wrap how-faq" aria-labelledby="how-faq-title">
          <div className="how-section-heading">
            <h2 id="how-faq-title">{tr('Ko‘p beriladigan savollar', 'Частые вопросы')}</h2>
          </div>
          <div className="how-faq-list">
            {faqs.map((faq, index) => (
              <div className={`how-faq-item ${openFaq === index ? 'is-open' : ''}`} key={faq.question}>
                <h3>
                  <button
                    type="button"
                    aria-expanded={openFaq === index}
                    aria-controls={`how-faq-answer-${index}`}
                    onClick={() => setOpenFaq(openFaq === index ? -1 : index)}
                  >
                    <span className="how-faq-icon"><CircleHelp size={20} /></span>
                    <span>{isRu ? faq.questionRu : faq.question}</span>
                    <ChevronDown size={21} />
                  </button>
                </h3>
                <div id={`how-faq-answer-${index}`} hidden={openFaq !== index}>
                  <p>{isRu ? faq.answerRu : faq.answer}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="how-final">
          <div className="how-wrap how-final-inner">
            <div>
              <h2>{tr('Ko‘rish salomatligini', 'Начните следить за')} <span>{tr('kuzatishni boshlang', 'здоровьем глаз')}</span></h2>
              <p>{tr('Profil yarating va test jarayonini boshlang.', 'Создайте профиль и начните процесс тестирования.')}</p>
            </div>
            <div className="how-actions">
              <button type="button" className="how-primary" onClick={onRegister}>
                {isAuthenticated ? tr('Ilovaga o‘tish', 'В приложение') : tr('Ro‘yxatdan o‘tish', 'Регистрация')} <ArrowRight size={18} />
              </button>
              <a className="how-secondary" href="#shifokor">
                {tr('Shifokorlar haqida', 'О врачах')}
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="how-footer how-wrap">
        <button type="button" onClick={onHome} aria-label="Okulist AI">
          <img src="/logo_horizontal.svg" alt="Okulist AI" className="h-7 w-auto" />
        </button>
        <div className="how-footer-meta">
          <nav aria-label={tr('Pastki havolalar', 'Ссылки внизу')}>
            <a href="#maxfiylik">{tr('Maxfiylik', 'Конфиденциальность')}</a>
            <a href="#savollar">{tr('Yordam', 'Помощь')}</a>
            <a href="https://t.me/durdimatov_mansur" target="_blank" rel="noreferrer">
              {tr('Aloqa', 'Контакты')}
            </a>
          </nav>
          <p className="how-footer-contact">
            Mansur Durdimatov • +998-95-105-39-09 • durdimatovm3909@gmail.com • @durdimatov_mansur
          </p>
        </div>
      </footer>

      <div id="maxfiylik" className="how-privacy how-wrap">
        <LockKeyhole size={15} />{' '}
        {tr(
          'Tashxis emas, dastlabki skrining. Natijalar shaxsiy profilingizda saqlanadi.',
          'Не является диагнозом, предварительный скрининг. Результаты хранятся в личном профиле.',
        )}
      </div>
    </div>
  )
}
