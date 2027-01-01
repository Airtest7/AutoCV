import type { Answers } from './answers'
import { catalog, seat } from './catalog'
import type { Cv } from './cv'
import { directory } from './db'
import { applyEdits } from './edits'
import { evaluate } from './eligibility'
import { countryName } from './geo'
import type { T } from './i18n'
import { OFFERS } from './offers'
import { suggest } from './suggest'
import { emptyProfile, type Offer, type Profile } from './types'

/** Ce que les réponses de l'accueil apprennent au profil. « Non » n'est retenu que pour ce qui a été demandé. */
export const profileFrom = (a: Answers, p: Profile = emptyProfile): Profile => ({ ...p, licences: [{ type: a.licence, authority: a.authority }], totalHours: a.hours, ir: a.ir ? 'me' : 'none', mcc: a.mcc ? 'mcc' : 'none', atplTheory: a.licence === 'ATPL' || a.theory })

// La page d'accueil est publique : le catalogue n'y est relu qu'une fois par minute. Seules les offres vues ouvertes comptent, pas celles à confirmer.
let memo: { at: number; offers: Offer[]; stats: { jobs: number; airlines: number; mails: number } } | null = null
function open() {
  if (!memo || Date.now() - memo.at > 60_000) { const all = catalog().filter(o => o.status !== 'fermee'), book = directory(); memo = { at: Date.now(), offers: all.filter(o => o.status === 'ouverte' && seat(o) !== 'instructor' && !o.live?.open && (!o.live || o.live.sure)), stats: { jobs: all.length, airlines: book.length, mails: book.filter(c => c.email).length } } }
  return memo
}
export const stats = () => open().stats

export type Row = { id: string; code: string; airline: string; title: string; place: string; /** Jours depuis la publication, quand l'annonce le dit. */ days: number | null; /** L'annonce dit ses minimums. */ sure: boolean }
/** Le médical classe 1 et l'anglais niveau 4 sont supposés acquis, sans qualification de type, et la page le dit. */
const supposed = (a: Answers) => profileFrom(a, { ...emptyProfile, medical: { ...emptyProfile.medical, cls: '1' }, languages: { en: 4 }, types: [] })
export type Near = { code: string; airline: string; title: string; gap: string }
/** Ce que la page d'accueil ne demande pas mais qui ferme vraiment un poste : une qualification, ou des heures précises. Dans le doute, l'offre ne compte pas. */
const closed = (o: Offer, p: Profile) => evaluate(o, p).checks.some((c, i) => { const k = o.criteria[i]; return c.state === 'ko' || (c.state === 'unknown' && (['type', 'cs25', 'rating'].includes(k.t) || (k.t === 'declared' && /^(?:qt|exp)-/.test(k.key)) || (k.t === 'hours' && !(k.of === 'pic' && k.min <= 100)))) })
/** Une annonce trouvée en ligne qui ne donne pas ses heures minimum ou la licence voulue, ou un poste de pilote d'essai : elle est montrée à part, à vérifier. */
const silent = (o: Offer) => !!o.live && !o.live.checked && (!!o.live.guess || /test pilot|pilote d.essai/i.test(o.titleEn || o.title) || !o.criteria.some(c => c.t === 'licence' || c.t === 'anyOf') || (seat(o) !== 'cadet' && !/non[- ]?type|low[- ]?hour|no experience|graduate|entry level/i.test(o.titleEn || o.title) && !o.criteria.some(c => ['hours', 'hoursByTraining', 'pic', 'anyOf'].includes(c.t))))
/** Offres que ces réponses n'écartent pas, les plus récentes d'abord. */
export function matches(a: Answers, t: T): { total: number; maybe: number; rows: Row[] } {
  const p = supposed(a), list = open().offers.filter(o => !closed(o, p) && (seat(o) !== 'captain' || (a.licence === 'ATPL' && (!silent(o) || a.hours >= 3000)))), seen = new Set<string>(), rows: Row[] = [], sure = list.filter(o => !silent(o)), recent = (l: Offer[]) => [...l].sort((x, y) => (y.live?.posted ?? '').localeCompare(x.live?.posted ?? ''))
  for (const o of [...recent(sure), ...recent(list.filter(silent))]) {
    if (rows.length === 7) break
    if (seen.has(o.airline)) continue
    seen.add(o.airline); rows.push({ id: o.id, code: o.code, airline: o.airline, title: t.lang === 'en' ? o.titleEn : o.title, place: t(o.place) || countryName(o.country, t.lang), days: o.live?.posted ? Math.max(0, Math.floor((Date.now() - Date.parse(o.live.posted)) / 86_400_000)) : null, sure: !silent(o) })
  }
  return { total: sure.length, maybe: list.length - sure.length, rows }
}
/** L'offre à laquelle il manque le moins d'heures, et rien d'autre. */
export function nearest(a: Answers, t: T): Near | null {
  const p = supposed(a)
  let best: { by: number; near: Near } | null = null
  for (const o of open().offers) {
    const ko = evaluate(o, p, undefined, t).checks.filter(c => c.state === 'ko'), by = ko.length === 1 && ko[0].gap ? Number(ko[0].gap.replace(/\D/g, '')) : 0
    if (by && (!best || by < best.by)) best = { by, near: { code: o.code, airline: o.airline, title: t.lang === 'en' ? o.titleEn : o.title, gap: ko[0].gap! } }
  }
  return best?.near ?? null
}

export type Demo = { pilot: string; code: string; airline: string; title: string; points: { label: string; said: boolean }[]; lines: { s: string; head?: boolean; added?: boolean }[] }
/** L'adaptation du CV, calculée par le vrai moteur sur de vraies annonces, pour un pilote inventé. */
export function demo(t: T): Demo[] {
  const fr = t.lang === 'fr', p: Profile = { ...emptyProfile, firstName: 'Léa', lastName: 'Martin', licences: [{ type: 'CPL', authority: 'EASA' }], ir: 'me', atplTheory: true, uprt: true, mcc: 'aps', training: 'integrated', totalHours: 230, picHours: 110, totals: { me: 32 }, medical: { ...emptyProfile.medical, cls: '1' }, languages: { en: 5, fr: 6 }, nationalities: ['FR'], education: 'bac', birthDate: '2002-03-01', heightCm: 172, declared: {} }
  const cv: Cv = fr ? { lang: 'fr', headline: 'Pilote, CPL(A) EASA', summary: 'Rigoureuse et calme, à l’aise en équipage.', sections: [{ title: 'Heures de vol', body: 'Total : 230 h\nCommandant de bord : 110 h' }, { title: 'Licences', body: 'CPL(A) EASA' }, { title: 'Langues', body: 'Français : langue maternelle' }] }
    : { lang: 'en', headline: 'Pilot, CPL(A) EASA', summary: 'Calm and precise, at ease in a crew.', sections: [{ title: 'Flight hours', body: 'Total: 230 h\nPIC: 110 h' }, { title: 'Licences', body: 'CPL(A) EASA' }, { title: 'Languages', body: 'French: native' }] }
  const before = new Set([cv.headline, cv.summary, ...cv.sections.flatMap(s => [s.title, ...s.body.split('\n')])])
  return ['hop-opl', 'ryanair-cadet', 'sunexpress-fo'].flatMap(id => OFFERS.filter(o => o.id === id)).map(o => {
    const s = suggest(o, p, cv, [], t), out = applyEdits(cv, s.edits.filter(e => e.at !== 'order')), line = (x: string, head = false) => ({ s: x, ...(head && { head }), ...(!before.has(x) && { added: true }) })
    return { pilot: `${p.firstName} ${p.lastName}`, code: o.code, airline: o.airline, title: fr ? o.title : o.titleEn, points: s.points!.map(x => ({ label: x.label, said: x.said })), lines: [line(out.headline), line(out.summary), ...out.sections.flatMap(x => [line(x.title, true), ...x.body.split('\n').filter(Boolean).map(l => line(l))])] }
  })
}
