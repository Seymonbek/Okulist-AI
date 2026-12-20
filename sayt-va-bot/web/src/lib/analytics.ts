export type AnalyticsEventName =
  | 'hero_cta_click'
  | 'start_screening'
  | 'faq_open'
  | 'lang_change'

export interface AnalyticsPayload {
  source?: string
  lang?: string
  item?: string
}

/**
 * Abstract analytics dispatcher.
 * Ready to connect to a concrete provider (GA4, Plausible, PostHog) later.
 */
export function trackEvent(name: AnalyticsEventName, payload: AnalyticsPayload = {}): void {
  if (typeof window === 'undefined') return

  const eventRecord = {
    event: name,
    ...payload,
    ts: Date.now(),
  }

  const w = window as unknown as {
    dataLayer?: Array<Record<string, unknown>>
    __okulistAnalytics?: Array<Record<string, unknown>>
  }

  if (Array.isArray(w.dataLayer)) {
    w.dataLayer.push(eventRecord)
  }

  if (!Array.isArray(w.__okulistAnalytics)) {
    w.__okulistAnalytics = []
  }
  w.__okulistAnalytics.push(eventRecord)
}
