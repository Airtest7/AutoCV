import { AUTHORITIES, type LicenceType } from './types'

/** Réponses données sur la page d'accueil, avant d'avoir un dossier. */
export type Answers = { licence: Exclude<LicenceType, 'PPL'>; authority: string; hours: number; ir: boolean; mcc: boolean; theory: boolean }
export const LICENCES = ['CPL', 'MPL', 'ATPL'] as const
/** Crans du curseur : serrés là où un jeune pilote se trouve. */
export const STEPS = [150, 180, 200, 230, 260, 300, 350, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000]
export const START: Answers = { licence: 'CPL', authority: 'EASA', hours: 200, ir: true, mcc: true, theory: true }

export function readAnswers(get: (k: string) => string | null | undefined): Answers | null {
  const licence = LICENCES.find(l => l === get('l')), authority = AUTHORITIES.find(a => a === get('a')), hours = Number(get('h'))
  return licence && authority && Number.isFinite(hours) && hours >= 0 && hours <= 40_000 ? { licence, authority, hours: Math.round(hours), ir: get('ir') === '1', mcc: get('mcc') === '1', theory: get('th') === '1' } : null
}
export const writeAnswers = (a: Answers) => new URLSearchParams({ l: a.licence, a: a.authority, h: String(a.hours), ir: a.ir ? '1' : '0', mcc: a.mcc ? '1' : '0', th: a.theory ? '1' : '0' }).toString()
