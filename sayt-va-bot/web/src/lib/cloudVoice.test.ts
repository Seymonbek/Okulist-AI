import { afterEach, expect, it, vi } from 'vitest'
import { sendSttCommand } from './api'
import type { VocabType } from '../types'

afterEach(() => vi.unstubAllGlobals())

it.each<[VocabType, string | null, boolean | undefined, string | null]>([
  ['letters', 'session', true, 'true'],
  ['sivtsev', 'session', true, 'true'],
  ['letters', 'session', undefined, null],
  ['letters', 'session', false, null],
  ['letters', null, true, null],
  ['directions', 'session', true, null],
])('cloud voice consent for %s, session %s, opt-in %s', async (vocab, session, allowed, expected) => {
  const send = vi.fn(async (_url: string, _options: RequestInit) => new Response('{}'))
  vi.stubGlobal('fetch', send)
  await sendSttCommand(new Blob(['synthetic'], { type: 'audio/wav' }), vocab, session, undefined, allowed)
  expect(send).toHaveBeenCalledOnce()
  const request = send.mock.calls[0][1]
  expect((request.body as FormData).get('allow_cloud_voice')).toBe(expected)
})
