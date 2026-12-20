/**
 * Sana va vaqtni o'zbek/rus tilida bir xil ko'rsatish.
 *
 * Brauzerlar `uz-UZ` lokalini yaxshi bilmaydi ("2026 M12 12" chiqadi), shuning uchun o'zbekcha oy
 * nomlari qo'lda beriladi. Server vaqtni UTC'da, ba'zan zonasiz ("2026-12-12T09:00:00") qaytaradi:
 * zonasiz qiymat UTC deb o'qiladi va foydalanuvchining mahalliy vaqtida ko'rsatiladi.
 */

const UZ_MONTHS_SHORT = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek']
const UZ_MONTHS_LONG = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr',
]

export type DateStyle = 'dayMonth' | 'short' | 'long' | 'dateTime' | 'time'

export function parseServerDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'number') return new Date(value)
  const hasZone = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(value)
  const isoLike = /^\d{4}-\d{2}-\d{2}T/.test(value)
  const d = new Date(isoLike && !hasZone ? `${value}Z` : value)
  return Number.isNaN(d.getTime()) ? null : d
}

const pad = (n: number) => String(n).padStart(2, '0')

export function formatDate(
  value: string | number | Date | null | undefined,
  isRu: boolean,
  style: DateStyle = 'short',
): string {
  const d = parseServerDate(value)
  if (!d) return '—'
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  if (style === 'time') return time

  if (isRu) {
    const opts: Intl.DateTimeFormatOptions =
      style === 'dayMonth'
        ? { day: '2-digit', month: 'short' }
        : style === 'long'
          ? { day: 'numeric', month: 'long', year: 'numeric' }
          : { day: '2-digit', month: 'short', year: 'numeric' }
    const datePart = d.toLocaleDateString('ru-RU', opts)
    return style === 'dateTime' ? `${datePart}, ${time}` : datePart
  }

  const day = d.getDate()
  const month = d.getMonth()
  const year = d.getFullYear()
  if (style === 'dayMonth') return `${day}-${UZ_MONTHS_SHORT[month]}`
  if (style === 'long') return `${year}-yil ${day}-${UZ_MONTHS_LONG[month]}`
  const datePart = `${day}-${UZ_MONTHS_SHORT[month]}, ${year}`
  return style === 'dateTime' ? `${datePart}, ${time}` : datePart
}
