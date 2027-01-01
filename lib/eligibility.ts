import { findAircraft } from './aircraft'
import { fr, type T } from './i18n'
import { workZones } from './geo'
import { hoursOf, implied, typeRow } from './profile'
import { RATINGS, type Criterion, type Metric, type Offer, type Profile } from './types'

export type Check = { state: 'ok' | 'ko' | 'unknown'; label: string; /** Ce qu'il manque précisément, quand on peut le chiffrer. */ gap?: string; ask?: { key: string; question: string } }
export type Verdict = { state: 'eligible' | 'incomplete' | 'ineligible'; checks: Check[] }

const FLAG = { atplTheory: 'ATPL théorique', uprt: 'UPRT avancé' }
export const LANG: Record<string, string> = { en: 'Anglais', fr: 'Français', de: 'Allemand', es: 'Espagnol', it: 'Italien', pt: 'Portugais', nl: 'Néerlandais', el: 'Grec', pl: 'Polonais', tr: 'Turc', ar: 'Arabe', ru: 'Russe', zh: 'Chinois', ja: 'Japonais' }
export const METRIC: Record<Metric, string> = {
  total: 'de vol au total', sic: 'copilote', picus: 'PICUS', dual: 'en double commande', pic: 'commandant de bord', se: 'en monomoteur', me: 'en multimoteur', picMe: 'commandant de bord en multimoteur', turbine: 'sur turbine', picTurbine: 'commandant de bord sur turbine', jet: 'sur jet',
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

export function check(c: Criterion, p: Profile, now = new Date(), t: T = fr): Check {
  const or = t(' ou ', ' or '), day2 = (d: string) => t.date(d), short = (v: { min: number; max: number } | null, min: number) => (v && v.max < min ? { gap: t(`encore ${t.n(min - v.max)} h`, `${t.n(min - v.max)} h short`) } : {})
  switch (c.t) {
    case 'licence': {
      const match = p.licences.some(l => c.types.includes(l.type) && (!c.authorities || c.authorities.includes(l.authority)))
      return from(p.licences.length ? match : null, `${t('Licence', 'Licence')} ${c.types.map(x => (c.authorities?.length === 1 && c.authorities[0] === 'FAA' ? { ATPL: 'ATP', CPL: 'Commercial' }[x as string] ?? x : x)).join(or)}${c.authorities ? ` ${c.authorities.map(a => t(a)).join(or)}` : ''}`)
    }
    case 'flag': return from(p[c.field], t(FLAG[c.field]))
    case 'mcc': return from(p.mcc === null ? null : p.mcc !== 'none', 'MCC')
    case 'ir': {
      const label = c.me ? t('IR multimoteur (IR/ME)', 'Multi-engine instrument rating') : t('IR (IR/SE ou IR/ME)', 'Instrument rating')
      if (p.ir && p.ir !== 'none' && expired(p.irExpires, now)) return from(false, `${label}, ${t('expirée le', 'expired')} ${day2(p.irExpires)}`)
      return from(p.ir === null ? null : p.ir === 'me' || (!c.me && p.ir === 'se'), label)
    }
    case 'medical': {
      const m = p.medical, label = c.cls === '2' ? t('Médical classe 2 au minimum', 'Class 2 medical or better') : t('Médical classe 1', 'Class 1 medical')
      if (m.cls === null) return from(null, label)
      if (m.cls !== '1' && !(c.cls === '2' && m.cls === '2')) return from(false, label)
      const date = c.single && m.expiresSingle ? m.expiresSingle : m.expires
      if (expired(date, now)) return from(false, `${label}, ${t('expiré le', 'expired')} ${day2(date)}`)
      const block = c.single && m.limits.find(l => l === 'OML' || l === 'OCL')
      return block ? from(false, t(`${label} sans ${block}, car le poste est monopilote`, `${label} without ${block} (single-pilot job)`)) : from(true, c.single ? t(`${label} sans OML (poste monopilote)`, `${label} without OML (single-pilot job)`) : label)
    }
    case 'hours': { const v = hoursOf(p, c.of ?? 'total'); return { ...from(atLeast(v, c.min), `${t.n(c.min)} h ${t(METRIC[c.of ?? 'total'])}`), ...short(v, c.min) } }
    case 'type': {
      const mine = p.types?.filter(x => c.names.some(n => plain(x.name).includes(plain(n)) || (!!findAircraft(x.name) && findAircraft(x.name)?.name === findAircraft(n)?.name))), names = c.names.join(or), label = t(`Qualification ${names}${c.pic ? `, dont ${c.pic} h commandant de bord` : c.min ? `, avec ${t.n(c.min)} h sur type` : ''}`, `${names} type rating${c.pic ? ` with ${c.pic} h PIC` : c.min ? ` with ${t.n(c.min)} h on type` : ''}`)
      if (mine?.length && c.min) { const best = mine.map(x => x.total ?? (x.pic === null && x.sic === null ? null : (x.pic ?? 0) + (x.sic ?? 0))); return from(best.some(n => n !== null && n >= c.min!) ? true : best.some(n => n === null) ? null : false, label) }
      if (mine?.length && c.pic) { const best = mine.map(x => x.pic); return from(best.some(n => n !== null && n >= c.pic!) ? true : best.some(n => n === null) ? null : false, label) }
      return ask(p, mine ? mine.length > 0 || (p.declared[`type-${c.names.join('-')}`] ?? false) : null, `type-${c.names.join('-')}`, t(`As-tu une qualification ${names}${c.pic ? `, avec au moins ${c.pic} h commandant de bord dessus` : ''} ?`, `Do you hold a ${names} type rating${c.pic ? ` with at least ${c.pic} h PIC on type` : ''}?`), label)
    }
    case 'cs25': return ask(p, p.types ? p.types.some(x => x.cs === '25' || typeRow(x)?.endsWith('25')) : null, 'cs25', t('As-tu une qualification sur un avion CS-25 ?', 'Do you hold a CS-25 / Part 25 type rating?'), t('Qualification sur avion CS-25', 'CS-25 / Part 25 type rating'))
    case 'rating': { const names = c.any.map(r => t(RATINGS[r])).join(or); return ask(p, c.any.some(r => p.ratings.includes(r)) || null, `rating-${c.any.join('-')}`, t(`As-tu la qualification ${names} ?`, `Do you hold this rating: ${names}?`), names) }
    case 'hoursByTraining':
    case 'pic': {
      const min = p.training ? c[p.training] : null
      const value = hoursOf(p, c.t === 'pic' ? 'pic' : 'total')
      const unit = c.t === 'pic' ? t('h commandant de bord', 'h PIC') : t('h de vol', 'h total time')
      // Sans le type de formation, on conclut quand même si les deux seuils donnent la même réponse.
      const low = Math.min(c.integrated, c.modular), high = Math.max(c.integrated, c.modular)
      const result = min !== null ? atLeast(value, min) : atLeast(value, high) || (atLeast(value, low) === false ? false : null)
      return { ...from(result, min !== null || low === high ? `${min ?? low} ${unit}` : t(`${c.integrated} ${unit} (intégré) ou ${c.modular} (modulaire)`, `${c.integrated} ${unit} (integrated) or ${c.modular} (modular)`)), ...short(value, min ?? low) }
    }
    case 'language': {
      const level = p.languages[c.code]
      return from(level === undefined ? null : level >= c.level, `${t(languageName(c.code))} ${t('niveau', 'level')} ${c.level}`)
    }
    case 'nationality': return from(p.nationalities.length ? p.nationalities.some(n => c.any.includes(n)) : null, t(c.label))
    case 'rightToWork': {
      if (!p.nationalities.length && !p.rightToWork.length) return from(null, t(c.label))
      const zones = workZones(p.nationalities, p.rightToWork)
      return from(c.any.some(z => zones.has(z)), t(c.label))
    }
    case 'age': {
      const age = p.birthDate ? ageOn(p.birthDate, now) : null
      const label = c.min && c.max ? t(`Entre ${c.min} et ${c.max} ans`, `Age ${c.min} to ${c.max}`) : c.min ? t(`${c.min} ans minimum`, `At least ${c.min} years old`) : t(`${c.max} ans maximum`, `At most ${c.max} years old`)
      return from(age === null ? null : age >= (c.min ?? 0) && age <= (c.max ?? 200), label)
    }
    case 'education': {
      const rank = { none: 0, bac: 1, bachelor: 2 }
      return from(p.education === null ? null : rank[p.education] >= rank[c.min], c.min === 'bac' ? t('Niveau bac', 'High school diploma') : t('Licence ou équivalent (bac+3)', 'Bachelor’s degree'))
    }
    case 'height': return from(p.heightCm === null ? null : p.heightCm >= c.min && p.heightCm <= c.max, t(`Taille entre ${c.min} et ${c.max} cm`, `Height ${c.min} to ${c.max} cm`))
    case 'declared': {
      const answer = p.declared[c.key]
      const res = from(answer === undefined ? null : answer === c.expect, t(c.question))
      return res.state === 'unknown' ? { ...res, ask: { key: c.key, question: t(c.question) } } : res
    }
    case 'anyOf': {
      const options = c.options.map(all => all.map(x => check(x, p, now, t)))
      if (options.some(o => o.every(x => x.state === 'ok'))) return { state: 'ok', label: t(c.label) }
      const open = options.find(o => o.every(x => x.state !== 'ko'))
      return open ? { state: 'unknown', label: t(c.label), ask: open.find(x => x.ask)?.ask } : { state: 'ko', label: t(c.label) }
    }
  }
}

export function evaluate(offer: Offer, raw: Profile, now = new Date(), t: T = fr): Verdict {
  const p = implied(raw).profile
  const checks = offer.criteria.map(c => check(c, p, now, t))
  const state = checks.some(c => c.state === 'ko') ? 'ineligible' : checks.some(c => c.state === 'unknown') ? 'incomplete' : 'eligible'
  return { state, checks }
}
