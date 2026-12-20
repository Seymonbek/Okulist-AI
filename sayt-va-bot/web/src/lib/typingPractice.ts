/**
 * Klaviaturada so'z yozish mashqi: so'zlar ro'yxati, harfma-harf solishtirish va natija hisobi.
 * UI'dan alohida, shuning uchun to'liq testlanadi (typingPractice.test.ts).
 */

export type TypingLevel = 'easy' | 'medium' | 'hard'
export type TypingLang = 'uz' | 'ru'

export const TYPING_SESSION_SECONDS = 60

const WORDS: Record<TypingLang, Record<TypingLevel, string[]>> = {
  uz: {
    easy: [
      'ko‘z', 'nur', 'kun', 'oy', 'gul', 'suv', 'non', 'uy', 'yo‘l', 'tog‘', 'bog‘', 'qor', 'ish', 'kitob',
      'olma', 'nok', 'qush', 'tosh', 'daryo', 'havo', 'yaxshi', 'bola', 'ona', 'ota', 'dil', 'sen', 'men',
      'biz', 'ular', 'tez', 'sekin', 'yangi', 'eski', 'katta', 'kichik', 'oq', 'qora', 'sariq', 'yashil',
    ],
    medium: [
      'ko‘zoynak', 'shifokor', 'salomat', 'tekshiruv', 'ko‘rish', 'diqqat', 'mashq', 'dam olish', 'oyna',
      'ekran', 'telefon', 'kompyuter', 'yorug‘lik', 'masofa', 'harflar', 'raqamlar', 'ranglar', 'natija',
      'sog‘liq', 'g‘alaba', 'o‘qituvchi', 'talaba', 'maktab', 'kutubxona', 'shahar', 'qishloq', 'bahor',
      'kuz', 'qish', 'yoz', 'quyosh', 'yulduz', 'osmon', 'shamol', 'yomg‘ir', 'ko‘prik', 'o‘rmon',
    ],
    hard: [
      'oftalmolog', 'akkomodatsiya', 'astigmatizm', 'miltillatish', 'ko‘z gavhari', 'to‘r parda',
      'qorachiq', 'shox parda', 'uzoqni ko‘rmaslik', 'yaqinni ko‘rmaslik', 'ko‘rish o‘tkirligi',
      'muvofiqlashtirish', 'mustaqillik', 'O‘zbekiston', 'Toshkent', 'Samarqand', 'mas’uliyat',
      'tashxis', 'profilaktika', 'g‘amxo‘rlik', 'sog‘lom turmush', 'to‘g‘ri o‘tirish', 'ta’lim',
    ],
  },
  ru: {
    easy: [
      'глаз', 'свет', 'день', 'дом', 'сад', 'вода', 'хлеб', 'путь', 'гора', 'снег', 'кот', 'мир', 'лес',
      'река', 'небо', 'чай', 'сон', 'нос', 'рука', 'мама', 'папа', 'друг', 'книга', 'окно', 'стол',
    ],
    medium: [
      'очки', 'врач', 'здоровье', 'проверка', 'зрение', 'внимание', 'отдых', 'экран', 'телефон', 'компьютер',
      'расстояние', 'буквы', 'цифры', 'цвета', 'результат', 'учитель', 'студент', 'школа', 'город', 'весна',
    ],
    hard: [
      'офтальмолог', 'аккомодация', 'астигматизм', 'моргание', 'хрусталик', 'сетчатка', 'роговица',
      'близорукость', 'дальнозоркость', 'острота зрения', 'координация', 'профилактика', 'Узбекистан',
    ],
  },
}

/** O'zbekcha apostrof (o‘, g‘, ’) ko'rinishlari bir xil hisoblanadi: klaviaturada ' bilan yozish mumkin. */
export function normalizeTyping(value: string): string {
  return value.replace(/[‘’ʻʼ`´']/g, "'").normalize('NFC')
}

export function wordPool(lang: TypingLang, level: TypingLevel): string[] {
  return WORDS[lang][level]
}

/** Takrorlanmaydigan tasodifiy ketma-ketlik; `random` testlar uchun almashtiriladi. */
export function pickWords(
  lang: TypingLang,
  level: TypingLevel,
  count: number,
  random: () => number = Math.random,
): string[] {
  const pool = wordPool(lang, level)
  const out: string[] = []
  let bag: string[] = []
  while (out.length < count) {
    if (bag.length === 0) bag = [...pool]
    const idx = Math.floor(random() * bag.length)
    const [word] = bag.splice(idx, 1)
    if (out.length > 0 && out[out.length - 1] === word && pool.length > 1) {
      bag.push(word)
      continue
    }
    out.push(word)
  }
  return out
}

export type CharState = 'correct' | 'wrong' | 'pending'

/** Har bir harf holati (namuna bo'yicha). Ortiqcha yozilgan harflar `extra` sonida. */
export function compareChars(target: string, typed: string): { states: CharState[]; extra: number } {
  const t = Array.from(normalizeTyping(target))
  const y = Array.from(normalizeTyping(typed))
  const states: CharState[] = t.map((ch, i) => (i >= y.length ? 'pending' : y[i] === ch ? 'correct' : 'wrong'))
  return { states, extra: Math.max(0, y.length - t.length) }
}

export function isWordCorrect(target: string, typed: string): boolean {
  return normalizeTyping(target) === normalizeTyping(typed.trim())
}

export interface TypingStats {
  wordsCorrect: number
  wordsTotal: number
  correctChars: number
  typedChars: number
  errors: number
  /** Standart: 5 belgi = 1 so'z, faqat to'g'ri belgilar hisoblanadi. */
  wpm: number
  accuracy: number
}

export interface WordAttempt {
  target: string
  typed: string
}

export function computeStats(attempts: WordAttempt[], elapsedSeconds: number): TypingStats {
  let correctChars = 0
  let typedChars = 0
  let errors = 0
  let wordsCorrect = 0
  for (const a of attempts) {
    const { states, extra } = compareChars(a.target, a.typed)
    const ok = states.filter((s) => s === 'correct').length
    const wrong = states.filter((s) => s === 'wrong').length
    const missing = states.filter((s) => s === 'pending').length
    correctChars += ok
    typedChars += Array.from(normalizeTyping(a.typed)).length
    errors += wrong + missing + extra
    if (isWordCorrect(a.target, a.typed)) {
      wordsCorrect += 1
      correctChars += 1 // so'zdan keyingi bo'shliq
    }
  }
  const minutes = Math.max(elapsedSeconds, 1) / 60
  const totalChars = correctChars + errors
  return {
    wordsCorrect,
    wordsTotal: attempts.length,
    correctChars,
    typedChars,
    errors,
    wpm: Math.round(correctChars / 5 / minutes),
    accuracy: totalChars === 0 ? 0 : Math.round((correctChars / totalChars) * 100),
  }
}

const BEST_KEY = 'okulist.typing.best'

export function loadBestWpm(level: TypingLevel, lang: TypingLang): number {
  try {
    const raw = window.localStorage.getItem(BEST_KEY)
    const data = raw ? (JSON.parse(raw) as Record<string, number>) : {}
    return Number(data[`${lang}:${level}`]) || 0
  } catch {
    return 0
  }
}

/** Yangi rekord bo'lsa saqlaydi va true qaytaradi. */
export function saveBestWpm(level: TypingLevel, lang: TypingLang, wpm: number): boolean {
  try {
    const raw = window.localStorage.getItem(BEST_KEY)
    const data = raw ? (JSON.parse(raw) as Record<string, number>) : {}
    const key = `${lang}:${level}`
    if (wpm <= (Number(data[key]) || 0)) return false
    data[key] = wpm
    window.localStorage.setItem(BEST_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
