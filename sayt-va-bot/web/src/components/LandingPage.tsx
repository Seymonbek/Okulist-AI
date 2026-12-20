import {
  Activity,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  ClipboardList,
  Eye,
  FileText,
  Grid3X3,
  LockKeyhole,
  Menu,
  Palette,
  ShieldCheck,
  Type,
  UserRound,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { LANDING_COPY, type LandingLang } from '../i18n/landingCopy'
import { trackEvent } from '../lib/analytics'
import { BrandMark } from './BrandMark'
import './LandingPage.css'

interface LandingPageProps {
  lang: LandingLang
  isAuthenticated?: boolean
  onChangeLang: (lang: LandingLang) => void
  onStartScreening: (source: string) => void
  onLogin: () => void
  onOpenHowItWorks?: () => void
}

const featureIcons = [Type, Palette, Grid3X3, Eye, ClipboardList, Activity]
const journeyIcons = [UserRound, Eye, FileText]
const previewLabels: Record<LandingLang, { welcome: string; history: string; saved: string }> = {
  uz: { welcome: 'Xush kelibsiz!', history: 'Natijalar tarixi', saved: 'Skrining natijalarini bir joyda ko‘ring' },
  ru: { welcome: 'Добро пожаловать!', history: 'История результатов', saved: 'Смотрите результаты в одном месте' },
  en: { welcome: 'Welcome!', history: 'Results history', saved: 'Find your screening results in one place' },
}

export function LandingPage({
  lang,
  isAuthenticated = false,
  onChangeLang,
  onStartScreening,
  onLogin,
  onOpenHowItWorks,
}: LandingPageProps) {
  const copy = LANDING_COPY[lang] || LANDING_COPY.uz
  const preview = previewLabels[lang]
  const [menuOpen, setMenuOpen] = useState(false)
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [noticeDismissed, setNoticeDismissed] = useState(true)
  const journey = [copy.how.steps[0], copy.how.steps[2], copy.how.steps[3]]

  useEffect(() => {
    document.title = copy.meta.title
    document.documentElement.lang = lang
    document.querySelector('meta[name="description"]')?.setAttribute('content', copy.meta.description)
  }, [copy.meta.description, copy.meta.title, lang])

  useEffect(() => {
    try {
      setNoticeDismissed(window.localStorage.getItem('okulist_privacy_notice_ok') === '1')
    } catch {
      setNoticeDismissed(false)
    }
  }, [])

  const start = (source: string) => {
    trackEvent(source === 'hero' ? 'hero_cta_click' : 'start_screening', { source, lang })
    onStartScreening(source)
  }

  const changeLang = (next: LandingLang) => {
    trackEvent('lang_change', { lang: next })
    onChangeLang(next)
  }

  const openHow = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!onOpenHowItWorks) return
    event.preventDefault()
    setMenuOpen(false)
    onOpenHowItWorks()
  }

  const dismissNotice = () => {
    setNoticeDismissed(true)
    try {
      window.localStorage.setItem('okulist_privacy_notice_ok', '1')
    } catch {
      // The notice can still be dismissed when storage is unavailable.
    }
  }

  const languagePicker = (location: 'desktop' | 'mobile') => (
    <div className="lp-language" role="group" aria-label="Language">
      {(['uz', 'ru', 'en'] as const).map((code) => (
        <button
          key={`${location}-${code}`}
          type="button"
          onClick={() => changeLang(code)}
          aria-pressed={lang === code}
          className={lang === code ? 'is-active' : ''}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  )

  return (
    <div className="lp-root" id="top">
      <header className="lp-header">
        <div className="lp-container lp-header-inner">
          <a href="#top" className="lp-brand" aria-label="Okulist AI bosh sahifa">
            <BrandMark className="lp-brand-icon" />
            <span>Okulist <strong>AI</strong></span>
          </a>

          <nav className="lp-nav" aria-label="Asosiy navigatsiya">
            <a className="is-current" href="#top">{copy.nav.home}</a>
            <a href="/qanday-ishlaydi" onClick={openHow}>{copy.nav.howItWorks}</a>
            <a href="#imkoniyatlar">{copy.nav.features}</a>
            <a href="#faq">{copy.nav.faq}</a>
          </nav>

          <div className="lp-header-actions">
            {languagePicker('desktop')}
            {!isAuthenticated && (
              <button type="button" className="lp-btn lp-btn-outline lp-login" onClick={onLogin}>
                {copy.nav.login}
              </button>
            )}
            <button type="button" className="lp-btn lp-btn-primary lp-register" onClick={() => start('header')}>
              {isAuthenticated ? copy.nav.goToApp : copy.nav.register}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            className="lp-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="lp-mobile-nav"
            aria-label={menuOpen ? copy.nav.menuClose : copy.nav.menuOpen}
            onClick={() => setMenuOpen((current) => !current)}
          >
            {menuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>

        {menuOpen && (
          <div className="lp-mobile-menu" id="lp-mobile-nav">
            <nav aria-label="Mobil navigatsiya">
              <a href="#top" onClick={() => setMenuOpen(false)}>{copy.nav.home}</a>
              <a href="/qanday-ishlaydi" onClick={openHow}>{copy.nav.howItWorks}</a>
              <a href="#imkoniyatlar" onClick={() => setMenuOpen(false)}>{copy.nav.features}</a>
              <a href="#faq" onClick={() => setMenuOpen(false)}>{copy.nav.faq}</a>
            </nav>
            <div className="lp-mobile-actions">
              {languagePicker('mobile')}
              {!isAuthenticated && (
                <button type="button" className="lp-btn lp-btn-outline" onClick={() => { setMenuOpen(false); onLogin() }}>
                  {copy.nav.login}
                </button>
              )}
              <button type="button" className="lp-btn lp-btn-primary" onClick={() => { setMenuOpen(false); start('mobile_header') }}>
                {isAuthenticated ? copy.nav.goToApp : copy.nav.register}
              </button>
            </div>
          </div>
        )}
      </header>

      <main>
        <section className="lp-hero" aria-labelledby="lp-hero-title">
          <div className="lp-hero-wash" aria-hidden="true" />
          <div className="lp-container lp-hero-grid">
            <div className="lp-hero-copy">
              <p className="lp-eyebrow"><span className="lp-eyebrow-dot" />{copy.hero.badge}</p>
              <h1 id="lp-hero-title">{copy.hero.h1}</h1>
              <p className="lp-hero-lede">{copy.hero.subtitle}</p>
              <div className="lp-hero-actions">
                <button type="button" className="lp-btn lp-btn-primary lp-btn-large" onClick={() => start('hero')}>
                  {isAuthenticated ? copy.nav.goToApp : copy.hero.primaryCta}
                  <ArrowRight size={21} aria-hidden="true" />
                </button>
                <a className="lp-btn lp-btn-outline lp-btn-large" href="/qanday-ishlaydi" onClick={openHow}>
                  {copy.hero.secondaryCta}
                </a>
              </div>
              <p className="lp-hero-note"><ShieldCheck size={19} aria-hidden="true" />{copy.hero.trustLine}</p>
            </div>

            <div className="lp-product-stage" aria-label={copy.hero.mockupTitle}>
              <div className="lp-product-window">
                <div className="lp-product-sidebar">
                  <div className="lp-product-brand"><BrandMark className="lp-product-logo" /><span>Okulist <b>AI</b></span></div>
                  <div className="lp-product-nav is-selected"><Eye size={18} /><span>{copy.nav.home}</span></div>
                  <div className="lp-product-nav"><ClipboardList size={18} /><span>{copy.features.eyebrow}</span></div>
                  <div className="lp-product-nav"><BarChart3 size={18} /><span>{preview.history}</span></div>
                </div>
                <div className="lp-product-main">
                  <div className="lp-product-topline"><span className="lp-product-line" /><span className="lp-product-avatar" /></div>
                  <div className="lp-product-heading">
                    <p>{preview.welcome}</p>
                    <span>{copy.hero.mockupSub}</span>
                  </div>
                  <div className="lp-product-tests">
                    <div className="lp-product-test"><span className="lp-product-letter">A</span><span><b>{copy.hero.mockupItems[0].title}</b><small>{copy.hero.mockupItems[0].tag}</small></span><ArrowRight size={18} /></div>
                    <div className="lp-product-test"><span className="lp-product-colors"><i /><i /><i /></span><span><b>{copy.hero.mockupItems[1].title}</b><small>{copy.hero.mockupItems[1].tag}</small></span><ArrowRight size={18} /></div>
                  </div>
                  <div className="lp-product-bottom">
                    <div><span className="lp-product-icon"><FileText size={21} /></span><span><b>{preview.history}</b><small>{preview.saved}</small></span></div>
                    <span className="lp-product-check"><Check size={17} /></span>
                  </div>
                </div>
              </div>
              <span className="lp-stage-caption">{copy.hero.mockupTitle}</span>
            </div>
          </div>
        </section>

        <section className="lp-journey" id="qanday-ishlaydi" aria-label={copy.how.title}>
          <div className="lp-container lp-journey-grid">
            {journey.map((step, index) => {
              const Icon = journeyIcons[index]
              return (
                <div className="lp-journey-item" key={step.num}>
                  <span className="lp-journey-icon"><Icon size={29} strokeWidth={1.8} aria-hidden="true" /></span>
                  <div><span className="lp-journey-num">0{index + 1}</span><h2>{step.title}</h2><p>{step.desc}</p></div>
                  {index < journey.length - 1 && <ArrowRight className="lp-journey-arrow" size={27} aria-hidden="true" />}
                </div>
              )
            })}
          </div>
        </section>

        <section className="lp-section lp-features" id="imkoniyatlar">
          <div className="lp-container">
            <div className="lp-section-head"><div><p className="lp-kicker">{copy.features.eyebrow}</p><h2>{copy.features.title}</h2></div><p>{copy.features.subtitle}</p></div>
            <div className="lp-feature-grid">
              {copy.features.items.map((item, index) => {
                const Icon = featureIcons[index] || Eye
                return <article className="lp-feature" key={item.id}><span className="lp-feature-icon"><Icon size={27} strokeWidth={1.8} aria-hidden="true" /></span><div><span className="lp-feature-tag">{item.tag}</span><h3>{item.title}</h3><p>{item.desc}</p></div></article>
              })}
            </div>
          </div>
        </section>

        <section className="lp-section lp-trust" id="maxfiylik">
          <div className="lp-container lp-trust-grid">
            <div><p className="lp-kicker">{copy.trust.eyebrow}</p><h2>{copy.trust.title}</h2><p className="lp-trust-lede">{copy.trust.subtitle}</p></div>
            <div className="lp-trust-list">
              {copy.trust.points.slice(0, 2).map((point, index) => <div className="lp-trust-item" key={point.title}><span>{index === 0 ? <LockKeyhole size={22} /> : <ShieldCheck size={22} />}</span><div><h3>{point.title}</h3><p>{point.desc}</p></div></div>)}
            </div>
          </div>
        </section>

        <section className="lp-section lp-faq" id="faq">
          <div className="lp-container lp-faq-grid">
            <div><p className="lp-kicker">{copy.faq.eyebrow}</p><h2>{copy.faq.title}</h2><p className="lp-faq-aside">{copy.footer.disclaimer}</p></div>
            <div className="lp-faq-list">
              {copy.faq.items.slice(0, 4).map((item, index) => {
                const expanded = openFaq === index
                return <div className="lp-faq-item" key={item.q}><h3><button type="button" aria-expanded={expanded} aria-controls={`lp-faq-${index}`} onClick={() => { setOpenFaq(expanded ? null : index); if (!expanded) trackEvent('faq_open', { item: item.q, lang }) }}><span>{item.q}</span><ChevronDown className={expanded ? 'is-open' : ''} size={21} aria-hidden="true" /></button></h3><div id={`lp-faq-${index}`} hidden={!expanded}><p>{item.a}</p></div></div>
              })}
            </div>
          </div>
        </section>

        <section className="lp-final">
          <div className="lp-container lp-final-inner"><div><p className="lp-kicker">Okulist AI</p><h2>{copy.finalCta.title}</h2><p>{copy.finalCta.subtitle}</p></div><button type="button" className="lp-btn lp-btn-primary lp-btn-large" onClick={() => start('final_cta')}>{isAuthenticated ? copy.nav.goToApp : copy.hero.primaryCta}<ArrowRight size={20} aria-hidden="true" /></button></div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-grid"><div><div className="lp-brand"><BrandMark className="lp-brand-icon" /><span>Okulist <strong>AI</strong></span></div><p>{copy.footer.desc}</p></div><nav aria-label="Pastki navigatsiya"><a href="/qanday-ishlaydi" onClick={openHow}>{copy.nav.howItWorks}</a><a href="#imkoniyatlar">{copy.nav.features}</a><a href="#faq">{copy.nav.faq}</a><a href="#maxfiylik">{copy.nav.privacy}</a></nav><p className="lp-footer-disclaimer">{copy.footer.disclaimer}</p></div>
        <div className="lp-container lp-footer-bottom"><span>{copy.footer.copyright}</span><span>{copy.footer.contactLabel}: {copy.footer.contactValue}</span></div>
      </footer>

      {!noticeDismissed && <div className="lp-cookie" role="region" aria-label={copy.privacyNotice.text}><p>{copy.privacyNotice.text}</p><button type="button" className="lp-btn lp-btn-primary" onClick={dismissNotice}>{copy.privacyNotice.accept}</button></div>}
    </div>
  )
}
