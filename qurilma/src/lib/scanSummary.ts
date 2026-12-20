import type { SeverityLevel } from '../types'
import type { FindingLevel, QualityIssue } from './eyePhotoAnalysis'
import type { AiUrgency } from './eyeAiMerge'

export interface ScanSummary {
  level: FindingLevel
  urgency?: AiUrgency
  text: string
  advice?: string
}

export function combinedStatus(base: SeverityLevel, scan: ScanSummary | null): SeverityLevel {
  if (base === 'emergency' || scan?.urgency === 'urgent') return 'emergency'
  if (base === 'red' || base === 'yellow') return base
  if (scan?.level === 'attention' || scan?.urgency === 'soon') return 'yellow'
  if (base !== 'green') return base
  if (scan?.urgency === 'routine' || scan?.level === 'borderline') return 'yellow'
  return scan?.level === 'ok' && (!scan.urgency || scan.urgency === 'none') ? 'green' : 'incomplete'
}

// A shadow alone need not block eyelid geometry. Never use dim frames for colour or AI.
export function blockingIssue(issues: QualityIssue[]) {
  return issues.find(issue => issue.id !== 'dark')
}

export async function adjustExposure(track: MediaStreamTrack, dim: boolean, original: number) {
  const range = (track.getCapabilities?.() as { exposureCompensation?: {min:number; max:number; step?:number} })?.exposureCompensation
  if (!range || !Number.isFinite(original)) return
  const step = range.step || 0.1
  const value = dim ? Math.min(range.max, original + Math.max(1, Math.round(1 / step)) * step) : original
  await track.applyConstraints({advanced: [{ exposureCompensation: value } as MediaTrackConstraintSet]})
}
