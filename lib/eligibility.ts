import { workZones } from './geo'
import { hoursOf } from './profile'
import { RATINGS, type Criterion, type Metric, type Offer, type Profile } from './types'

export type Check = { state: 'ok' | 'ko' | 'unknown'; label: string; ask?: { key: string; question: string } }
export type Verdict = { state: 'eligible' | 'incomplete' | 'ineligible'; checks: Check[] }

const FLAG = { atplTheory: 'ATPL théorique', uprt: 'UPRT avancé' }
export const LANG: Record<string, string> = { en: 'Anglais', fr: 'Français', de: 'Allemand', es: 'Espagnol', it: 'Italien', pt: 'Portugais', nl: 'Néerlandais', el: 'Grec', pl: 'Polonais', tr: 'Turc', ar: 'Arabe', ru: 'Russe', zh: 'Chinois', ja: 'Japonais' }
export const METRIC: Record<Metric, string> = {
  total: 'de vol au total', pic: 'commandant de bord', se: 'en monomoteur', me: 'en multimoteur', picMe: 'commandant de bord en multimoteur', turbine: 'sur turbine', picTurbine: 'commandant de bord sur turbine', jet: 'sur jet',
  cs23: 'sur CS-23', cs25: 'sur CS-25', ifr: 'IFR', night: 'de nuit', xc: 'en navigation', multiCrew: 'en équipage multiple', instructor: 'comme instructeur', recent12: 'sur 12 mois', recent90: 'sur 90 jours', sim: 'de simulateur',
}
export const languageName = (c: string) => LANG[c] ?? c

export function ageOn(birthDate: string, now: Date) {
  const [y, m, d] = birthDate.split('-').map(Number)
  if (!y || !m || !d) return null
  const had = now.getMonth() + 1 > m || (now.getMonth() + 1 === m && now.getDate() >= d)
  return now.getFullYear() - y - (had ? 0 : 1)
}

const from = (value: boolean | null, label: string): Check => ({ state: value === null ? 'unknown' : value ? 'ok' : 'ko', label })
const atLeast = (v: { min: number; max: number } | null, min: number | null) => (v === null || min === null ? null : v.min >= min ? true : v.max < min ? false : null)
const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** Une date non renseignée ne bloque rien ; une date passée, si. */
const expired = (date: string, now: Date) => !!date && date < day(now)
/** Le profil ne dit pas toujours non : on pose alors la question une fois. */
const ask = (p: Profile, known: boolean | null, key: string, question: string, label: string): Check => {
  const res = from(known ?? p.declared[key] ?? null, label)
  return res.state === 'unknown' ? { ...res, ask: { key, question } } : res
}
const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')

export function check(c: Criterion, p: Profile, now = new Date()): Check {
  switch (c.t) {
    case 'licence': {
      const match = p.licences.some(l => c.types.includes(l.type) && (!c.authorities || c.authorities.includes(l.authority)))
      return from(p.licences.length ? match : null, `${c.types.join(' ou ')}${c.authorities ? ` ${c.authorities.join(' ou ')}` : ''}`)
    }
    case 'flag': return from(p[c.field], FLAG[c.field])
    case 'mcc': return from(p.mcc === null ? null : p.mcc !== 'none', 'MCC')
    case 'ir': {
      const label = c.me ? 'IR multimoteur (IR/ME)' : 'IR (IR/SE ou IR/ME)'
      if (p.ir && p.ir !== 'none' && expired(p.irExpires, now)) return from(false, `${label}, expirée le ${p.irExpires.split('-').reverse().join('/')}`)
      return from(p.ir === null ? null : p.ir === 'me' || (!c.me && p.ir === 'se'), label)
    }
    case 'medical': {
      const m = p.medical, label = c.cls === '2' ? 'Médical classe 2 au minimum' : 'Médical classe 1'
      if (m.cls === null) return from(null, label)
      if (m.cls !== '1' && !(c.cls === '2' && m.cls === '2')) return from(false, label)
      const date = c.single && m.expiresSingle ? m.expiresSingle : m.expires
      if (expired(date, now)) return from(false, `${label}, expiré le ${date.split('-').reverse().join('/')}`)
      const block = c.single && m.limits.find(l => l === 'OML' || l === 'OCL')
      return block ? from(false, `${label} sans ${block}, car le poste est monopilote`) : from(true, c.single ? `${label} sans OML (poste monopilote)` : label)
    }
    case 'hours': return from(atLeast(hoursOf(p, c.of ?? 'total'), c.min), `${c.min} h ${METRIC[c.of ?? 'total']}`)
    case 'type': {
      const mine = p.types?.filter(t => c.names.some(n => plain(t.name).includes(plain(n)))), names = c.names.join(' ou '), label = `Qualification ${names}${c.pic ? `, dont ${c.pic} h commandant de bord` : ''}`
      if (mine?.length && c.pic) { const best = mine.map(t => t.pic); return from(best.some(n => n !== null && n >= c.pic!) ? true : best.some(n => n === null) ? null : false, label) }
      return ask(p, mine ? mine.length > 0 : null, `type-${c.names.join('-')}`, `As-tu une qualification ${names}${c.pic ? `, avec au moins ${c.pic} h commandant de bord dessus` : ''} ?`, label)
    }
    case 'cs25': return ask(p, p.types ? p.types.some(t => t.cs === '25') : null, 'cs25', 'As-tu une qualification sur un avion CS-25 ?', 'Qualification sur avion CS-25')
    case 'rating': { const names = c.any.map(r => RATINGS[r]).join(' ou '); return ask(p, c.any.some(r => p.ratings.includes(r)) || null, `rating-${c.any.join('-')}`, `As-tu la qualification ${names} ?`, names) }
    case 'hoursByTraining':
    case 'pic': {
      const min = p.training ? c[p.training] : null
      const value = hoursOf(p, c.t === 'pic' ? 'pic' : 'total')
      const unit = c.t === 'pic' ? 'h commandant de bord' : 'h de vol'
      // Sans le type de formation, on conclut quand même si les deux seuils donnent la même réponse.
      const low = Math.min(c.integrated, c.modular), high = Math.max(c.integrated, c.modular)
      const result = min !== null ? atLeast(value, min) : atLeast(value, high) || (atLeast(value, low) === false ? false : null)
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
