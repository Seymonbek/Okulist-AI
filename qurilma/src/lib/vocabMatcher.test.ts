import { describe, expect, it } from 'vitest'
import cases from './letterCases.json'
import vocab from './letterVocab.json'
import { matchKey, matchLetterCommand } from './vocabMatcher'
import type { LetterAlphabet } from '../types'

function describeResult(raw: string, alphabet: LetterAlphabet): string | null {
  const res = matchLetterCommand(raw, alphabet)
  if (!res) return null
  return res.type === 'letter' ? res.letter : `control:${res.command}`
}

describe('Harf tanish lug\'ati (server bilan umumiy holatlar)', () => {
  for (const [raw, alphabet, expected] of cases.cases as Array<[string, LetterAlphabet, string | null]>) {
    it(`${alphabet}: ${JSON.stringify(raw)} -> ${expected}`, () => {
      expect(describeResult(raw, alphabet)).toBe(expected)
    })
  }
})

describe('Lug\'at yaxlitligi', () => {
  for (const alphabet of ['latin', 'sivtsev'] as const) {
    it(`${alphabet}: bitta kalit ikki xil harfga tegishli emas`, () => {
      const owner = new Map<string, string>()
      for (const [label, aliases] of Object.entries(vocab[alphabet])) {
        for (const alias of aliases) {
          const key = matchKey(alias)
          const prev = owner.get(key)
          expect(prev === undefined || prev === label, `${key}: ${prev} va ${label}`).toBe(true)
          owner.set(key, label)
        }
      }
    })

    it(`${alphabet}: har bir harf o'z nomi bilan tanilib, boshqaruv so'zi bilan to'qnashmaydi`, () => {
      for (const [label, aliases] of Object.entries(vocab[alphabet])) {
        for (const alias of aliases) {
          expect(describeResult(alias, alphabet), alias).toBe(label)
        }
      }
    })
  }
})
