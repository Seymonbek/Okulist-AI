import type { RingDirection } from '../types'
import vocab from './letterVocab.json'
import { levenshtein, matchKey, type ControlCommand } from './vocabMatcher'

/**
 * Landolt halqasi testida aytilgan so'zni yo'nalish yoki buyruqqa aylantiradi.
 *
 * Bemor o'zbekcha ("tepa", "o'ng"), ruscha ("вверх", "вправо") yoki aralash gapiradi.
 * Brauzerning ru-RU tanish tizimi o'zbekcha so'zni kirillda yozadi ("тепа", "унг") —
 * matchKey kirillni lotinga o'girgani uchun ular ham shu ro'yxat bilan topiladi.
 * Server (Whisper, `directions` lug'ati) yorliqlari bilan bir xil: up / down / left / right.
 */
export type DirectionMatchResult =
  | { type: 'direction'; direction: RingDirection }
  | { type: 'control'; command: ControlCommand }
  | null

const DIRECTION_WORDS: Record<RingDirection, string[]> = {
  up: [
    'tepa', 'tepaga', 'tepada', 'tepe', 'tepaga qarab', 'yuqori', 'yuqoriga', 'yuqorida', 'yukori', 'yukoriga',
    'ust', 'ustga', 'ustida', 'тепа', 'тепага', 'юқори', 'юкори',
    // ru-RU tanish tizimi o'zbekcha "tepa" ni yaqin ruscha so'zga aylantiradi
    'тёпа', 'тепо', 'тебя',
    'вверх', 'верх', 'наверх', 'вверху', 'сверху', 'кверху', 'vverx', 'verx', 'up', 'top',
  ],
  down: [
    'past', 'pastga', 'pastda', 'pas', 'quyi', 'quyiga', 'kuyi', 'паст', 'пастга', 'пасга', 'қуйи',
    'вниз', 'низ', 'внизу', 'снизу', 'книзу', 'vniz', 'niz', 'down', 'bottom',
  ],
  right: [
    "o'ng", 'ong', "o'ngga", 'ongga', "o'ngda", 'ongda', 'ung', 'ungga', 'унг', 'унгга', 'онг', 'ўнг', 'ўнгга',
    // ru-RU tizimi "o'ng" ni ko'pincha "он" / "ун" deb yozadi
    'он', 'ун', 'онга', 'унга',
    'вправо', 'право', 'направо', 'справа', 'vpravo', 'pravo', 'napravo', 'sprava', 'right',
  ],
  left: [
    'chap', 'chapga', 'chapda', 'chab', 'чап', 'чапга', 'чаб', 'чапп', 'шап',
    'влево', 'лево', 'налево', 'слева', 'vlevo', 'levo', 'nalevo', 'sleva', 'left',
  ],
}

const FILLER_WORDS = ['tomon', 'tomonga', 'tomonda', 'томон', 'томонга', 'qarab', 'karab', 'ochiq', 'очиқ', 'открыто', 'открыт', 'это', 'eto', 'mana', 'bu', 'ну', 'nu', 'halqa', 'kolco', 'кольцо']

function toKeys(values: string[]): string[] {
  const out: string[] = []
  for (const v of values) {
    const k = matchKey(v)
    if (k && !out.includes(k)) out.push(k)
  }
  return out
}

/** Testlar uchun: har bir yo'nalishning normallashtirilgan so'zlari */
export const DIRECTION_KEYS_FOR_TEST = () => TABLE
const TABLE = (Object.keys(DIRECTION_WORDS) as RingDirection[]).map(
  (dir) => [dir, toKeys(DIRECTION_WORDS[dir])] as const,
)
const FILLERS = new Set(toKeys(FILLER_WORDS))
// "pass" harf testida «ko'rinmayapti» buyrug'i, lekin Whisper o'zbekcha "past" (pastga) ni
// ko'pincha "pass" deb yozadi — yo'nalish rejimida u buyruq hisoblanmaydi.
const NOT_CONTROL_HERE = new Set(toKeys(['pass']))
const CONTROL = Object.entries(vocab.control).map(
  ([cmd, phrases]) =>
    [cmd as ControlCommand, toKeys(phrases as string[]).filter((p) => !NOT_CONTROL_HERE.has(p))] as const,
)
const HALLUCINATIONS = toKeys(vocab.hallucinations)

function containsPhrase(norm: string, phrase: string): boolean {
  return ` ${norm} `.includes(` ${phrase} `)
}

function lookup(token: string): RingDirection | null {
  for (const [dir, words] of TABLE) if (words.includes(token)) return dir
  // Biroz buzilgan uzun so'zlar ("napravа" → "napravo"): faqat 4+ harfli so'zlarda 1 tahrir
  if (token.length >= 4) {
    for (const [dir, words] of TABLE) {
      if (words.some((w) => w.length >= 4 && levenshtein(token, w) <= 1)) return dir
    }
  }
  return null
}

export function matchDirectionCommand(rawTranscript: string): DirectionMatchResult {
  const norm = matchKey(rawTranscript)
  if (!norm) return null
  if (HALLUCINATIONS.some((p) => containsPhrase(norm, p))) return null

  for (const [command, phrases] of CONTROL) {
    if (phrases.some((p) => containsPhrase(norm, p))) return { type: 'control', command }
  }

  const tokens = norm.split(' ').filter((t) => t && !FILLERS.has(t))
  if (tokens.length === 0 || tokens.length > 3) return null

  const whole = lookup(tokens.join(' '))
  if (whole) return { type: 'direction', direction: whole }
  const found = new Set(tokens.map(lookup).filter((d): d is RingDirection => d !== null))
  // Bir gapda ikki xil yo'nalish ("tepa... yo'q, past") — noaniq: baholanmaydi, qayta so'raladi
  if (found.size === 1) return { type: 'direction', direction: [...found][0] }
  return null
}

/** Server `directions` lug'ati yorlig'i → yo'nalish (server 'unknown' qaytarsa — null). */
export function normalizeServerDirection(label: string | null): RingDirection | null {
  if (label === 'up' || label === 'down' || label === 'left' || label === 'right') return label
  return null
}
