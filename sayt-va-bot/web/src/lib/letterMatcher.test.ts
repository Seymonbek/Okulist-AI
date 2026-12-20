import { describe, expect, it } from 'vitest'
import cases from './letterCases.json'
import { matchLetterCommand, type LetterAlphabet } from './letterMatcher'

describe("Harf tanish (qurilma va server bilan umumiy holatlar)", () => {
  for (const [raw, alphabet, expected] of cases.cases as Array<[string, LetterAlphabet, string | null]>) {
    it(`${alphabet}: ${JSON.stringify(raw)} -> ${expected}`, () => {
      const res = matchLetterCommand(raw, alphabet)
      const got = res === null ? null : res.type === 'letter' ? res.letter : `control:${res.command}`
      expect(got).toBe(expected)
    })
  }
})

describe('"harfi" ning ruscha yozilishi (server bilan bir xil)', () => {
  const cases: [string, string | null][] = [
    ['зэ ха эр', 'Z'], ['тэ ха э', 'T'], ['тэ ха эр тэ', 'T'], ['ка х эр', 'K'],
    ['дэ ха эр дэ', 'D'], ['уха эр', 'U'], ['А ха эр', 'A'], ['эр', 'R'], ['эр ха эр', 'R'],
  ]
  it.each(cases)('%s -> %s', (t, exp) => {
    const r = matchLetterCommand(t, 'latin')
    expect(r && r.type === 'letter' ? r.letter : null).toBe(exp)
  })
})
