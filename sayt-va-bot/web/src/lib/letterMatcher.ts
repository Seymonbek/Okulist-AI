// Qurilmadagi qurilma/src/lib/vocabMatcher.ts bilan bir xil (umumiy lug'at va qoidalar). O'zgartirsangiz, ikkalasini ham yangilang.
import vocab from './letterVocab.json'

export type LetterAlphabet = 'latin' | 'sivtsev'
type OptotypeLetter = string

/**
 * Harf testi transkriptini belgi yoki buyruqqa aylantiradi.
 *
 * Lug'at (letterVocab.json) va qoidalar serverdagi `api/app/services/vocab.py` bilan bir xil:
 * kirill -> lotin, apostroflar olib tashlanadi, so'ng boshqaruv so'zlari -> aniq moslik ->
 * fonetik moslik -> Levenshtein <= 1 (faqat >= 4 belgili so'zlar).
 */

export type ControlCommand = 'CANNOT_SEE' | 'REPEAT' | 'STOP'

export type LetterMatchResult =
  | { type: 'letter'; letter: OptotypeLetter }
  | { type: 'control'; command: ControlCommand }
  | null

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ў: "o'", қ: 'q', ғ: "g'", ҳ: 'h',
}

/** Server `match_key` bilan bir xil. */
export function matchKey(raw: string): string {
  let text = raw.trim().toLowerCase().replace(/[‘’ʻʼ`´]/g, "'")
  text = Array.from(text, (ch) => CYRILLIC_TO_LATIN[ch] ?? ch).join('')
  return text
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/'/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function phoneticKey(token: string): string {
  return token.replace(/'/g, '').replace(/q/g, 'k').replace(/x/g, 'h').replace(/(.)\1+/g, '$1')
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a) return b.length
  if (!b) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const curr = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr.push(Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost))
    }
    prev = curr
  }
  return prev[b.length]
}

function toKeys(values: string[]): string[] {
  const out: string[] = []
  for (const v of values) {
    const k = matchKey(v)
    if (k && !out.includes(k)) out.push(k)
  }
  return out
}

function toTable(src: Record<string, string[]>): Array<[string, string[]]> {
  return Object.entries(src).map(([label, values]) => [label, toKeys(values)])
}

const TABLES = {
  latin: toTable(vocab.latin),
  sivtsev: toTable(vocab.sivtsev),
}
const CONTROL = toTable(vocab.control) as Array<[ControlCommand, string[]]>
const FILLERS = new Set(toKeys(vocab.fillers))
const HALLUCINATIONS = toKeys(vocab.hallucinations)

/** So'z chegarasi bilan qidirish: "yana" "ulyana" ichida topilmaydi. */
function containsPhrase(norm: string, phrase: string): boolean {
  return ` ${norm} `.includes(` ${phrase} `)
}

// "Буква ша" -> "буклыша" / "бук воша" (o'lchovda uchragan)
const GLUED_PREFIXES = ['bukva', 'bukvo', 'bukli', 'bukly', 'buklo', 'bukv']
const GLUED_SUFFIXES = ['xarfi', 'xarfe', 'xarf', 'harfi', 'harfe', 'harf', 'arfe']

/** Whisper "буква ка" / "U harfi" ni bitta so'z qilib yozadi: "bukvaka" -> "ka", "uxarfe" -> "u". */
function stripGluedPrefix(token: string): string {
  for (const prefix of GLUED_PREFIXES) {
    if (token.startsWith(prefix) && token.length > prefix.length) {
      token = token.slice(prefix.length)
      break
    }
  }
  for (const suffix of GLUED_SUFFIXES) {
    if (token.endsWith(suffix) && token.length > suffix.length) {
      token = token.slice(0, -suffix.length)
      break
    }
  }
  return token
}

/**
 * O'zbekcha "harfi" Whisper'da ruscha "ха эр", "х эр", "ха э", "харфи" bo'lib chiqadi ("Ze harfi" -> "зэ ха эр").
 * Faqat harfdan keyin olib tashlanadi — yolg'iz "эр" (R) tegilmaydi. Server (vocab.py) bilan bir xil qoida.
 */
const HARFI_AFTER_TOKEN = /(?<=\S) (?:xa ?er ?(?:fi|f)?|x ?er(?:fi)?|xa e|xarfi?|xarf)(?= |$)/g
const KORIN_LONG = /^k[ao] r\S* \S+/
const KORIN_SHORT = /^k[ao] r\S*$/
const HARFI_GLUED = /^(\S{1,3}?)xa er(?= |$)/

function stripCyrillicHarfi(norm: string): string {
  return norm.replace(HARFI_GLUED, '$1').replace(HARFI_AFTER_TOKEN, '').trim()
}

export function matchLetterCommand(
  rawTranscript: string,
  alphabet: LetterAlphabet = 'latin',
): LetterMatchResult {
  // "бук в аше" -> "bukvashe": ajralib qolgan "буква" ni qayta yopishtiramiz
  const norm = matchKey(rawTranscript).replace(/(?:^| )buk ?v ?/g, ' bukv').trim()
  if (!norm) return null

  if (HALLUCINATIONS.some((p) => containsPhrase(norm, p))) return null

  for (const [command, phrases] of CONTROL) {
    if (phrases.some((p) => containsPhrase(norm, p))) return { type: 'control', command }
  }

  // O'zbekcha "Ko'rinmayapti" rus rejimida "ка ры ка" bo'lib chiqadi: "К" deb olinmasin (server bilan bir xil)
  if (KORIN_LONG.test(norm)) return { type: 'control', command: 'CANNOT_SEE' }
  if (KORIN_SHORT.test(norm)) return null
  let tokens = stripCyrillicHarfi(norm)
    .split(' ')
    .filter((t) => t && !FILLERS.has(t))
    .map(stripGluedPrefix)
    .filter((t) => t && !FILLERS.has(t))
  // "тэ (harfi) тэ" -> bitta harf
  if (tokens.length > 1 && new Set(tokens).size === 1) tokens = tokens.slice(0, 1)
  if (tokens.length === 0 || tokens.length > 3) return null

  // Boshqaruv so'zlari biroz buzilgan holda ("belmayma" ~ "bilmayman"): faqat uzun so'zlar, <= 2 tahrir
  for (const tok of tokens) {
    if (tok.length < 7) continue
    for (const [command, phrases] of CONTROL) {
      if (phrases.some((p) => !p.includes(' ') && p.length >= 7 && levenshtein(tok, p) <= 2)) {
        return { type: 'control', command }
      }
    }
  }

  const table = TABLES[alphabet === 'sivtsev' ? 'sivtsev' : 'latin']
  const lookup = (cand: string): string | null => {
    for (const [label, aliases] of table) if (aliases.includes(cand)) return label
    const pk = phoneticKey(cand)
    if (pk) {
      for (const [label, aliases] of table) if (aliases.some((a) => phoneticKey(a) === pk)) return label
    }
    if (cand.length >= 4) {
      for (const [label, aliases] of table) {
        if (aliases.some((a) => a.length >= 4 && levenshtein(cand, a) <= 1)) return label
      }
    }
    return null
  }

  // Butun ibora (masalan "qattiq i"), so'ng har bir so'z alohida.
  const whole = lookup(tokens.join(' '))
  if (whole) return { type: 'letter', letter: whole as OptotypeLetter }
  const found = new Set(tokens.map(lookup).filter((l): l is string => l !== null))
  // Gapda ikki xil harf bo'lsa ("a... yo'q, o") javob noaniq: baholanmaydi, bemor qayta aytadi.
  if (found.size === 1) return { type: 'letter', letter: [...found][0] as OptotypeLetter }

  return null
}
