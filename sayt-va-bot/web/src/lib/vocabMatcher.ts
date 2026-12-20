import type { VocabType } from '../types'
import { matchLetterCommand } from './letterMatcher'

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo',
  ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u',
  ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh',
  ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ў: "o'", қ: 'q', ғ: "g'", ҳ: 'h',
}

const HALLUCINATION_PHRASES = [
  'thank you',
  'thanks for watching',
  'subscribe',
  'subtitles by',
  'amara org',
  'spasibo za prosmotr',
  'podpisivaytes',
]

// Harflar (letters/sivtsev) umumiy lug'atdan: letterVocab.json + letterMatcher.ts (server va qurilma bilan bir xil).
const VOCAB_SYNONYMS: Record<'directions' | 'digits', Record<string, string[]>> = {
  directions: {
    up: ['tepa', 'tepaga', 'yuqori', 'yuqoriga', 'vverx', 'verx', 'top', 'up'],
    down: ['past', 'pastga', 'quyi', 'vniz', 'niz', 'bottom', 'down'],
    right: ["o'ng", 'ong', "o'ngga", 'ongga', 'pravo', 'napravo', 'sprava', 'right'],
    left: ['chap', 'chapga', 'levo', 'nalevo', 'sleva', 'left'],
    unknown: ['bilmayman', "ko'rmayman", 'korolmayman', 'ne vizhu', 'ne znayu', 'skip'],
  },
  digits: {
    '0': ['0', 'nol', "no'l", 'nul', 'zero'],
    '1': ['1', 'bir', 'odin', 'raz', 'one'],
    '2': ['2', 'ikki', 'iki', 'dva', 'two'],
    '3': ['3', 'uch', 'tri', 'three'],
    '4': ['4', "to'rt", 'tort', 'chetire', 'chetyre', 'four'],
    '5': ['5', 'besh', 'pyat', 'five'],
    '6': ['6', 'olti', 'shest', 'six'],
    '7': ['7', 'yetti', 'yeti', 'sem', 'seven'],
    '8': ['8', 'sakkiz', 'sakiz', 'vosem', 'eight'],
    '9': ['9', "to'qqiz", 'toqqiz', 'devyat', 'nine'],
    unknown: ['bilmayman', "ko'rmayman", 'korolmayman', 'ne vizhu'],
  },
}

export function normalizeText(raw: string): string {
  const lowered = raw
    .trim()
    .toLowerCase()
    .replace(/[‘’ʻʼ`´]/g, "'")

  let out = ''
  for (const ch of lowered) {
    out += CYRILLIC_TO_LATIN[ch] ?? ch
  }
  return out
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function phoneticKey(token: string): string {
  return token
    .replace(/'/g, '')
    .replace(/q/g, 'k')
    .replace(/x/g, 'h')
    .replace(/(.)\1+/g, '$1')
}

function levenshtein(a: string, b: string): number {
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

export function matchVocab(
  transcript: string,
  vocabType: VocabType,
): { label: string | null; confidence: number } {
  if (vocabType === 'letters' || vocabType === 'sivtsev') {
    const res = matchLetterCommand(transcript, vocabType === 'sivtsev' ? 'sivtsev' : 'latin')
    if (!res) return { label: null, confidence: 0 }
    if (res.type === 'letter') return { label: res.letter, confidence: 0.96 }
    return res.command === 'CANNOT_SEE' ? { label: 'unknown', confidence: 0.9 } : { label: null, confidence: 0 }
  }
  const vocab = VOCAB_SYNONYMS[vocabType]
  const norm = normalizeText(transcript)
  if (!norm) return { label: null, confidence: 0 }

  if (HALLUCINATION_PHRASES.some((p) => norm.includes(p))) {
    return { label: null, confidence: 0 }
  }

  const tokens = norm
    .split(' ')
    .filter((t) => !['harf', 'harfi', 'bukva', 'bu', 'eto', 'menimcha', 'javob', 'otvet', 'vot'].includes(t))
  if (tokens.length === 0) return { label: null, confidence: 0 }
  if (tokens.length > 3) {
    const unk = (vocab.unknown ?? []).some((syn) => norm.includes(normalizeText(syn)))
    return unk ? { label: 'unknown', confidence: 0.88 } : { label: null, confidence: 0 }
  }

  const phrase = tokens.join(' ')
  const findUnique = (predicate: (syn: string) => boolean) => {
    const labels = Object.entries(vocab)
      .filter(([, syns]) => syns.some(predicate))
      .map(([label]) => label)
    return labels.length === 1 ? labels[0] : null
  }

  const exact = findUnique((syn) => phrase === normalizeText(syn))
  if (exact) return { label: exact, confidence: 0.96 }

  // A sentence containing several content words is ambiguous. Never select
  // the last token and grade it as the patient's answer.
  if (tokens.length !== 1) return { label: null, confidence: 0 }

  const key = phoneticKey(phrase)
  const phonetic = findUnique((syn) => key === phoneticKey(normalizeText(syn)))
  if (phonetic) return { label: phonetic, confidence: 0.88 }

  // One-edit matching on short letter names (e.g. "ka", "el") produces
  // collisions; reserve it for longer words with one unambiguous match.
  if (phrase.length >= 4) {
    const fuzzy = findUnique((syn) => {
      const normalized = normalizeText(syn)
      return normalized.length >= 4 && levenshtein(phrase, normalized) <= 1
    })
    if (fuzzy) return { label: fuzzy, confidence: 0.78 }
  }

  return { label: null, confidence: 0 }
}
