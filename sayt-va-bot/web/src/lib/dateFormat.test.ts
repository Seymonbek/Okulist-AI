import { describe, expect, it } from 'vitest'
import { formatDate, parseServerDate } from './dateFormat'

describe('formatDate', () => {
  it("o'zbekcha oy nomlari bilan", () => {
    const d = new Date(2026, 11, 12, 9, 5)
    expect(formatDate(d, false, 'short')).toBe('12-dek, 2026')
    expect(formatDate(d, false, 'dayMonth')).toBe('12-dek')
    expect(formatDate(d, false, 'long')).toBe('2026-yil 12-dekabr')
    expect(formatDate(d, false, 'dateTime')).toBe('12-dek, 2026, 09:05')
    expect(formatDate(null, false)).toBe('—')
  })

  it('zonasiz server vaqtini UTC deb o\'qiydi', () => {
    expect(parseServerDate('2026-12-12T09:00:00')?.toISOString()).toBe('2026-12-12T09:00:00.000Z')
    expect(parseServerDate('2026-12-12T09:00:00+05:00')?.toISOString()).toBe('2026-12-12T04:00:00.000Z')
  })
})
