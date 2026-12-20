import { describe, expect, it } from 'vitest'
import {
  compareChars,
  computeStats,
  isWordCorrect,
  normalizeTyping,
  pickWords,
  wordPool,
} from './typingPractice'

describe('normalizeTyping', () => {
  it("o‘/g‘ apostroflarining hamma ko'rinishini bir xil qiladi", () => {
    expect(normalizeTyping('ko‘z')).toBe("ko'z")
    expect(normalizeTyping('ko’z')).toBe("ko'z")
    expect(normalizeTyping('koʻz')).toBe("ko'z")
    expect(normalizeTyping('ko`z')).toBe("ko'z")
  })
})

describe('isWordCorrect', () => {
  it("oddiy klaviaturadagi ' bilan yozilgan so'zni qabul qiladi", () => {
    expect(isWordCorrect('ko‘zoynak', "ko'zoynak")).toBe(true)
    expect(isWordCorrect('ko‘zoynak', "ko'zoynak ")).toBe(true)
    expect(isWordCorrect('ko‘zoynak', 'kozoynak')).toBe(false)
    expect(isWordCorrect('Toshkent', 'toshkent')).toBe(false)
  })
})

describe('compareChars', () => {
  it('har bir harf holatini beradi', () => {
    expect(compareChars('nur', 'nu')).toEqual({ states: ['correct', 'correct', 'pending'], extra: 0 })
    expect(compareChars('nur', 'nor')).toEqual({ states: ['correct', 'wrong', 'correct'], extra: 0 })
    expect(compareChars('oy', 'oyy')).toEqual({ states: ['correct', 'correct'], extra: 1 })
  })
})

describe('computeStats', () => {
  it("tezlik va aniqlikni to'g'ri hisoblaydi", () => {
    const stats = computeStats(
      [
        { target: 'kitob', typed: 'kitob' },
        { target: 'olma', typed: 'olma' },
        { target: 'nur', typed: 'nor' },
      ],
      30,
    )
    expect(stats.wordsCorrect).toBe(2)
    expect(stats.wordsTotal).toBe(3)
    expect(stats.errors).toBe(1)
    // to'g'ri belgilar: 5+1 + 4+1 + 2 = 13 -> 13/5 / 0.5 min = 5.2 -> 5
    expect(stats.correctChars).toBe(13)
    expect(stats.wpm).toBe(5)
    expect(stats.accuracy).toBe(93)
  })

  it("bo'sh urinishda nolga bo'linmaydi", () => {
    expect(computeStats([], 0)).toMatchObject({ wpm: 0, accuracy: 0, wordsTotal: 0 })
  })
})

describe('pickWords', () => {
  it("ketma-ket bir xil so'z chiqarmaydi va hovuzdan oladi", () => {
    let seed = 1
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }
    const words = pickWords('uz', 'easy', 120, rnd)
    expect(words).toHaveLength(120)
    for (let i = 1; i < words.length; i++) expect(words[i]).not.toBe(words[i - 1])
    const pool = new Set(wordPool('uz', 'easy'))
    expect(words.every((w) => pool.has(w))).toBe(true)
  })
})
