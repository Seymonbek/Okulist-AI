interface TelegramWebAppLike {
  initData?: string
  colorScheme?: 'light' | 'dark'
  safeAreaInset?: { top?: number; bottom?: number }
  contentSafeAreaInset?: { top?: number; bottom?: number }
  themeParams?: {
    bg_color?: string
    secondary_bg_color?: string
    text_color?: string
    hint_color?: string
    button_color?: string
  }
  ready?: () => void
  expand?: () => void
  disableVerticalSwipes?: () => void
  onEvent?: (event: string, handler: () => void) => void
  BackButton?: {
    show?: () => void
    hide?: () => void
    onClick?: (cb: () => void) => void
    offClick?: (cb: () => void) => void
  }
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void
    notificationOccurred?: (type: 'success' | 'warning' | 'error') => void
  }
}

function getTg(): TelegramWebAppLike | undefined {
  return (window as unknown as { Telegram?: { WebApp?: TelegramWebAppLike } }).Telegram?.WebApp
}

function safeCall(fn?: () => void): void {
  try {
    fn?.()
  } catch {
    // Older Telegram clients may not support newer WebApp methods.
  }
}

function applySafeInsets(tg: TelegramWebAppLike): void {
  const root = document.documentElement.style
  const top = (tg.safeAreaInset?.top ?? 0) + (tg.contentSafeAreaInset?.top ?? 0)
  const bottom = tg.safeAreaInset?.bottom ?? 0
  if (top > 0) root.setProperty('--safe-top', `${top}px`)
  if (bottom > 0) root.setProperty('--safe-bottom', `${bottom}px`)
}

export function initTelegramWebApp(): {
  initData: string
  colorScheme: 'light' | 'dark'
  isInsideTelegram: boolean
} {
  const tg = getTg()
  // Oddiy brauzerda (Telegram tashqarisida) SDK chaqiruvlari faqat konsolga shovqin chiqaradi.
  if (tg && (tg.initData ?? '').trim()) {
    safeCall(() => tg.ready?.())
    safeCall(() => tg.expand?.())
    safeCall(() => tg.disableVerticalSwipes?.())
    applySafeInsets(tg)
    safeCall(() => tg.onEvent?.('safeAreaChanged', () => applySafeInsets(tg)))
    safeCall(() => tg.onEvent?.('contentSafeAreaChanged', () => applySafeInsets(tg)))
  }

  const initData = tg?.initData ?? ''
  const colorScheme = tg?.colorScheme === 'dark' ? 'dark' : 'light'

  return {
    initData,
    colorScheme,
    isInsideTelegram: Boolean(initData),
  }
}

export function triggerHaptic(type: 'light' | 'success' | 'warning'): void {
  const tg = getTg()
  if (!tg?.HapticFeedback) return
  if (type === 'light') {
    tg.HapticFeedback.impactOccurred?.('light')
  } else {
    tg.HapticFeedback.notificationOccurred?.(type)
  }
}

/**
 * Telegram'ning o'z "Orqaga" tugmasi (sarlavhada). Telegram tashqarisida hech narsa qilmaydi.
 * handler=null — tugma yashiriladi. Qaytarilgan funksiya bilan oldingi handler olib tashlanadi.
 */
export function setTelegramBackButton(handler: (() => void) | null): () => void {
  const tg = getTg()
  const bb = tg?.BackButton
  if (!tg || !(tg.initData ?? '').trim() || !bb) return () => undefined
  if (!handler) {
    safeCall(() => bb.hide?.())
    return () => undefined
  }
  safeCall(() => bb.onClick?.(handler))
  safeCall(() => bb.show?.())
  return () => {
    safeCall(() => bb.offClick?.(handler))
    safeCall(() => bb.hide?.())
  }
}
