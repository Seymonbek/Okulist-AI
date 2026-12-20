import { expect, it, vi } from 'vitest'
import { adjustExposure, blockingIssue, combinedStatus } from './scanSummary'

it('never masks a prior referral or an urgent scan', () => {
  expect(combinedStatus('emergency', null)).toBe('emergency')
  expect(combinedStatus('red', {level: 'ok', text: ''})).toBe('red')
  expect(combinedStatus('yellow', {level: 'unknown', text: ''})).toBe('yellow')
  expect(combinedStatus('red', {level: 'attention', urgency: 'urgent', text: ''})).toBe('emergency')
})
it('does not label incomplete screening as green', () => {
  expect(combinedStatus('green', null)).toBe('incomplete')
  expect(combinedStatus('green', {level:'unknown', text:''})).toBe('incomplete')
  expect(combinedStatus('green', {level:'attention', text:''})).toBe('yellow')
  expect(combinedStatus('green', {level:'ok', text:''})).toBe('green')
})
it('dim light alone allows limited mode but never bypasses blur or alignment', () => {
  expect(blockingIssue([{id:'dark'}])).toBeUndefined()
  for (const id of ['blurry','turned','eyes_closed','too_far'] as const)
    expect(blockingIssue([{id:'dark'}, {id}])?.id).toBe(id)
})
it('respects camera limits, restores exposure and tolerates missing support', async () => {
  const applyConstraints = vi.fn()
  const track = {getCapabilities: () => ({exposureCompensation:{min:-1,max:0.5,step:0.25}}), applyConstraints} as unknown as MediaStreamTrack
  await adjustExposure(track,true,0)
  expect(applyConstraints).toHaveBeenCalledWith({advanced:[{exposureCompensation:0.5}]})
  await adjustExposure(track,false,0)
  expect(applyConstraints).toHaveBeenLastCalledWith({advanced:[{exposureCompensation:0}]})
  await adjustExposure({applyConstraints} as unknown as MediaStreamTrack,true,0)
  expect(applyConstraints).toHaveBeenCalledTimes(2)
})
