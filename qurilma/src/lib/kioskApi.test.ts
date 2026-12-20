import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getKioskCredentials, saveKioskCredentials } from './kioskApi'

const values = new Map<string, string>()

beforeEach(() => {
  values.clear()
  vi.stubGlobal('window', { location: { hostname: '16-176-216-76.sslip.io' } })
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  })
})

afterEach(() => vi.unstubAllGlobals())

describe('kiosk API origin', () => {
  it('uses the local /api proxy on the deployed kiosk', () => {
    expect(getKioskCredentials().apiBaseUrl).toBe('')
  })

  it('migrates a saved temporary server address to the local proxy', () => {
    saveKioskCredentials({
      apiBaseUrl: 'https://3-26-70-60.sslip.io/',
      kioskId: 'kiosk-01',
      kioskKey: 'test-key',
    })
    expect(getKioskCredentials().apiBaseUrl).toBe('')
  })

  it('keeps an explicitly configured API host', () => {
    saveKioskCredentials({
      apiBaseUrl: 'https://example.org/',
      kioskId: 'kiosk-01',
      kioskKey: 'test-key',
    })
    expect(getKioskCredentials().apiBaseUrl).toBe('https://example.org')
  })

  it('drops a stale localhost dev key on deployed kiosk origins', () => {
    saveKioskCredentials({
      apiBaseUrl: '',
      kioskId: 'kiosk-01',
      kioskKey: 'okl-kiosk-dev-key-2026',
    })
    expect(getKioskCredentials().kioskKey).toBe('')
  })
})
