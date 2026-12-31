import { workZones } from './geo'
import type { Criterion, Offer, Profile } from './types'

export type Check = { state: 'ok' | 'ko' | 'unknown'; label: string; ask?: { key: string; question: string } }
export type Verdict = { state: 'eligible' | 'incomplete' | 'ineligible'; checks: Check[] }

const FLAG = { meIr: 'IR multimoteur (IR/ME)', atplTheory: 'ATPL théorique', uprt: 'UPRT avancé', medical1: 'Médical classe 1 valide' }
const LANG: Record<string, string> = { en: 'Anglais', fr: 'Français', de: 'Allemand', es: 'Espagnol' }
export const languageName = (c: string) => LANG[c] ?? c

export function ageOn(birthDate: string, now: Date) {
  const [y, m, d] = birthDate.split('-').map(Number)
  if (!y || !m || !d) return null
  const had = now.getMonth() + 1 > m || (now.getMonth() + 1 === m && now.getDate() >= d)
  return now.getFullYear() - y - (had ? 0 : 1)
}

const from = (value: boolean | null, label: string): Check => ({ state: value === null ? 'unknown' : value ? 'ok' : 'ko', label })
const atLeast = (value: number | null, min: number | null) => (value === null || min === null ? null : value >= min)

export function check(c: Criterion, p: Profile, now = new Date()): Check {
  switch (c.t) {
    case 'licence': {
      const match = p.licences.some(l => c.types.includes(l.type) && (!c.authorities || c.authorities.includes(l.authority)))
      return from(p.licences.length ? match : null, `${c.types.join(' ou ')}${c.authorities ? ` ${c.authorities.join(' ou ')}` : ''}`)
    }
    case 'flag': return from(p[c.field], FLAG[c.field])
    case 'mcc': return from(p.mcc === null ? null : p.mcc !== 'none', 'MCC')
    case 'hours': return from(atLeast(p.totalHours, c.min), `${c.min} h de vol au total`)
    case 'hoursByTraining':
    case 'pic': {
      const min = p.training ? c[p.training] : null
      const value = c.t === 'pic' ? p.picHours : p.totalHours
      const unit = c.t === 'pic' ? 'h commandant de bord' : 'h de vol'
      // Sans le type de formation, on conclut quand même si les deux seuils donnent la même réponse.
      const low = Math.min(c.integrated, c.modular), high = Math.max(c.integrated, c.modular)
      const result = min !== null ? atLeast(value, min) : value === null ? null : value >= high ? true : value < low ? false : null
      return from(result, min !== null || low === high ? `${min ?? low} ${unit}` : `${c.integrated} ${unit} (intégré) ou ${c.modular} (modulaire)`)
    }
    case 'language': {
      const level = p.languages[c.code]
      return from(level === undefined ? null : level >= c.level, `${languageName(c.code)} niveau ${c.level}`)
    }
    case 'nationality': return from(p.nationalities.length ? p.nationalities.some(n => c.any.includes(n)) : null, c.label)
    case 'rightToWork': {
      if (!p.nationalities.length && !p.rightToWork.length) return from(null, c.label)
      const zones = workZones(p.nationalities, p.rightToWork)
      return from(c.any.some(z => zones.has(z)), c.label)
    }
    case 'age': {
      const age = p.birthDate ? ageOn(p.birthDate, now) : null
      const label = c.min && c.max ? `Entre ${c.min} et ${c.max} ans` : c.min ? `${c.min} ans minimum` : `${c.max} ans maximum`
      return from(age === null ? null : age >= (c.min ?? 0) && age <= (c.max ?? 200), label)
    }
    case 'education': {
      const rank = { none: 0, bac: 1, bachelor: 2 }
      return from(p.education === null ? null : rank[p.education] >= rank[c.min], c.min === 'bac' ? 'Niveau bac' : 'Licence ou équivalent (bac+3)')
    }
    case 'height': return from(p.heightCm === null ? null : p.heightCm >= c.min && p.heightCm <= c.max, `Taille entre ${c.min} et ${c.max} cm`)
    case 'declared': {
      const answer = p.declared[c.key]
      const res = from(answer === undefined ? null : answer === c.expect, c.question)
      return res.state === 'unknown' ? { ...res, ask: { key: c.key, question: c.question } } : res
    }
    case 'anyOf': {
      const options = c.options.map(all => all.map(x => check(x, p, now)))
      if (options.some(o => o.every(x => x.state === 'ok'))) return { state: 'ok', label: c.label }
      const open = options.find(o => o.every(x => x.state !== 'ko'))
      return open ? { state: 'unknown', label: c.label, ask: open.find(x => x.ask)?.ask } : { state: 'ko', label: c.label }
    }
  }
}

export function evaluate(offer: Offer, p: Profile, now = new Date()): Verdict {
  const checks = offer.criteria.map(c => check(c, p, now))
  const state = checks.some(c => c.state === 'ko') ? 'ineligible' : checks.some(c => c.state === 'unknown') ? 'incomplete' : 'eligible'
  return { state, checks }
}
