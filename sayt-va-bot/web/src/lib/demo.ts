import { evaluateLocally } from './localEvaluator'
import type { EyeTestResultPayload, HistoryItem, LangCode, Profile, SessionEvaluation } from '../types'

export function demoProfile(): Profile {
  return {
    id: 'demo-profile',
    display_name: 'Demo ishtirokchi',
    birth_year: null,
    uses_glasses: false,
    created_at: new Date().toISOString(),
  }
}

export function demoEvaluation(lang: LangCode): SessionEvaluation {
  const eye = (side: 'OD' | 'OS'): EyeTestResultPayload => ({
    eye: side,
    mode: 'letters',
    distance_mm: 1000,
    px_per_mm: 3.78,
    best_logmar: 0.1,
    decimal: 0.8,
    snellen: '6/7.5',
    rows: [],
  })
  return {
    ...evaluateLocally(lang, eye('OD'), eye('OS'), null),
    session_id: 'demo-sample',
    summary_text: lang === 'ru' ? 'Пример результата скрининга' : 'Namunaviy skrining natijasi',
  }
}

export function demoHistory(lang: LangCode): HistoryItem[] {
  const sample = demoEvaluation(lang)
  return [{
    id: sample.session_id,
    session_kind: 'letters',
    status: 'completed',
    started_at: sample.finished_at,
    finished_at: sample.finished_at,
    overall: sample.overall,
    input_mode: 'demo',
    eye_metrics: sample.eye_metrics,
  }]
}
