import { directory, listPostings } from './db'
import { check, evaluate, METRIC, languageName } from './eligibility'
import { fr, type T } from './i18n'
import { OFFERS } from './offers'
import { seatOf, type Seat } from './posting'
import { findAircraft } from './aircraft'
import { implied } from './profile'
import type { Criterion, Offer, Profile } from './types'

const key = (s: string) => s.toLowerCase().replace(/\b(airlines?|airways|aviation|air lines)\b/g, '').replace(/[^a-z0-9]/g, '') || s.toLowerCase()
/** Une page, sans sa langue ni ses paramètres. */
const page = (u: string) => u.toLowerCase().replace(/^https?:\/\/(?:www\.)?/, '').replace(/([/?&=])(?:en|fr|de|es|it|pt|nl|pl)(?:-[a-z]{2})?(?=[/&#]|$)/g, '$1').replace(/(?:lang|locale|language)=[^&#]*/g, '').replace(/[/?&#]+$/, '')
/** La même annonce, relevée deux fois : même titre chez la même compagnie, ou la même page dans une autre langue. */
function single(list: Offer[]): Offer[] {
  const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  const seen = new Map<string, number>(), out: Offer[] = [], worth = (o: Offer) => o.criteria.length + (o.live?.sure ? 10 : 0)
  for (const o of list) {
    // « Air Exemple » et « flyAir Exemple » sont la même compagnie. Le numéro d'une annonce la suit d'une adresse à l'autre.
    const ref = o.url.match(/(?<![\d-])\d{6,}(?!\d)/g)?.at(-1), title = flat(o.titleEn || o.title), same = `t|${key(o.airline).replace(/^fly(?=.{5})/, '')}|${title}|${flat(o.place ?? '')}|${o.place ? o.country : ''}`, where = `p|${page(o.url)}|${o.live?.seat ?? ''}`, number = ref && `n|${key(o.airline)}|${ref}|${title}`, keys = [same, where, ...(number ? [number] : [])]
    const i = seen.get(same) ?? (number ? seen.get(number) : undefined) ?? [seen.get(where)].find(n => n !== undefined && out[n].url !== o.url)
    if (i === undefined) { for (const k of keys) if (!seen.has(k)) seen.set(k, out.length); out.push(o); continue }
    for (const k of keys) if (!seen.has(k)) seen.set(k, i); if (worth(o) > worth(out[i])) out[i] = o
  }
  return out
}
/** Toutes les compagnies connues, pour repérer celle que vise un CV. */
export const airlineNames = () => [...new Set([...catalog().map(o => o.airline), ...directory().map(c => c.name)])]
export const seat = (o: Offer): Seat => o.live?.seat ?? seatOf(o.titleEn || o.title)
/** Toutes les offres : celles dont les critères ont été relevés à la main, et les annonces trouvées en ligne. Le même poste n'apparaît qu'une fois. */
export function catalog(found = listPostings(), fixed = OFFERS): Offer[] {
  // Une page de candidature ouverte ne s'ajoute pas aux annonces précises de la même compagnie.
  const who = (o: Offer) => `${key(o.airline)}|${o.country}`, precise = new Set([...found.filter(o => !o.live?.open), ...fixed.filter(o => o.status !== 'fermee')].map(who)), opened = new Map<string, Offer>()
  // Une seule candidature ouverte par compagnie, celle où l'on peut écrire si elle existe.
  for (const o of found) if (o.live?.open && !precise.has(who(o)) && (!opened.has(who(o)) || (o.email && !opened.get(who(o))!.email))) opened.set(who(o), o)
  const live = single(found.filter(o => !o.live?.open || opened.get(who(o)) === o))
  const used = new Set<string>(), out: Offer[] = []
  for (const o of fixed) {
    const plane = findAircraft(o.titleEn || o.title)?.name, twins = live.filter(l => ((page(l.url) === page(o.url) && (key(l.airline).includes(key(o.airline)) || key(o.airline).includes(key(l.airline)))) || (key(l.airline) === key(o.airline) && l.country === o.country)) && seat(l) === seat(o) && (!plane || !l.live?.plane || l.live.plane === plane))
    // Plusieurs annonces précises valent mieux qu'une fiche générale ; une seule confirme la fiche, dont les critères sont vérifiés.
    if (twins.length > 1) continue
    if (twins.length === 1) { used.add(twins[0].id); out.push({ ...o, /* Une annonce de plus d'un an ne prouve pas que le poste est ouvert. */ status: twins[0].status === 'ouverte' ? 'ouverte' : o.status, url: twins[0].url, checkedAt: twins[0].checkedAt, live: { ...twins[0].live!, sure: true, guess: undefined, checked: true } }) } else out.push(o)
  }
  return [...out, ...live.filter(l => !used.has(l.id))]
}

/** Une réponse qui manque au profil, posée là où elle sert. « patch » est ce qu'on enregistre. */
export type Question = { key: string; label: string; count: number } & ({ kind: 'choix'; options: { label: string; patch?: Record<string, unknown>; declare?: boolean }[] } | { kind: 'nombre' | 'date'; path: string } | { kind: 'pays' } | { kind: 'profil' })
function ask(c: Criterion, p: Profile, t: T): Omit<Question, 'count'> | null {
  const pick = (k: string, label: string, options: [string, Record<string, unknown>][]) => ({ key: k, label, kind: 'choix', options: options.map(([l, patch]) => ({ label: l, patch })) }) as Omit<Question, 'count'>
  const yes = t('Oui'), no = t('Non')
  switch (c.t) {
    case 'ir': return pick('ir', t('Quelle qualification IR as-tu ?', 'Which instrument rating do you hold?'), [[t('Aucune', 'None'), { ir: 'none' }], ['IR/SE', { ir: 'se' }], ['IR/ME', { ir: 'me' }]])
    case 'mcc': return pick('mcc', t('As-tu fait ton MCC ?', 'Have you done an MCC course?'), [[no, { mcc: 'none' }], ['MCC', { mcc: 'mcc' }], ['APS MCC', { mcc: 'aps' }]])
    case 'flag': return c.field === 'uprt' ? pick('uprt', t('As-tu l’UPRT avancé ?', 'Have you done advanced UPRT?'), [[yes, { uprt: true }], [no, { uprt: false }]]) : pick('atplTheory', t('As-tu l’ATPL théorique ?', 'Have you passed the ATPL theory exams?'), [[yes, { atplTheory: true }], [no, { atplTheory: false }]])
    case 'medical': return pick('medical', t('Quel certificat médical as-tu ?', 'Which medical certificate do you hold?'), [[t('Classe 1', 'Class 1 / First Class'), { 'medical.cls': '1' }], [t('Classe 2', 'Class 2 / Second Class'), { 'medical.cls': '2' }], [t('Aucun', 'None'), { 'medical.cls': 'none' }]])
    case 'language': return pick(`langue-${c.code}`, t(`Quel est ton niveau OACI en ${languageName(c.code).toLowerCase()} ?`, `What is your ICAO level in ${t(languageName(c.code))}?`), [[t('Aucun', 'None'), { [`languages.${c.code}`]: 0 }], ...['4', '5', '6'].map((n): [string, Record<string, unknown>] => [n, { [`languages.${c.code}`]: Number(n) }])])
    case 'education': return pick('education', t('Quel est ton niveau d’études ?', 'What is your level of education?'), [[t('Sans bac', 'No diploma'), { education: 'none' }], [t('Bac', 'High school'), { education: 'bac' }], [t('Bac+3', 'Bachelor’s'), { education: 'bachelor' }]])
    case 'hours': { const m = c.of ?? 'total'; return { key: `h-${m}`, label: t(`Combien d’heures as-tu ${METRIC[m]} ?`, `How many hours do you have: ${t(METRIC[m])}?`), kind: 'nombre', path: m === 'total' ? 'totalHours' : m === 'pic' ? 'picHours' : ['ifr', 'night', 'xc', 'multiCrew', 'instructor', 'recent12', 'recent90', 'sim'].includes(m) ? `extras.${m}` : `totals.${m}` } as Omit<Question, 'count'> }
    case 'pic': case 'hoursByTraining': return p.training || (c.integrated === c.modular) ? ask({ t: 'hours', min: c.modular, ...(c.t === 'pic' && { of: 'pic' }) }, p, t) : pick('training', t('As-tu suivi une formation intégrée ou modulaire ?', 'Was your training integrated or modular?'), [[t('Intégrée', 'Integrated'), { training: 'integrated' }], [t('Modulaire', 'Modular'), { training: 'modular' }]])
    case 'age': return { key: 'age', label: t('Quelle est ta date de naissance ?', 'What is your date of birth?'), kind: 'date', path: 'birthDate' } as Omit<Question, 'count'>
    case 'height': return { key: 'taille', label: t('Quelle est ta taille, en cm ?', 'How tall are you, in cm?'), kind: 'nombre', path: 'heightCm' } as Omit<Question, 'count'>
    case 'licence': return { key: 'licence', label: t('Indique ta licence', 'Add your licence'), kind: 'profil' } as Omit<Question, 'count'>
    case 'nationality': case 'rightToWork': if (p.nationalities.length) return null; return { key: 'nationalite', label: t('Quelle est ta nationalité ?', 'What is your nationality?'), kind: 'pays' } as Omit<Question, 'count'>
    case 'type': if (p.types === null) return { key: 'types', label: t('As-tu une qualification de type ?', 'Do you hold a type rating?'), kind: 'choix', options: [{ label: no, patch: { types: [] } }] } as Omit<Question, 'count'>; return { key: 'type', label: t('Complète tes heures sur type', 'Complete your hours on type'), kind: 'profil' } as Omit<Question, 'count'>
    case 'anyOf': { const open = c.options.find(o => { const s = o.map(x => check(x, p, undefined, t).state); return !s.includes('ko') }); const next = open?.find(x => check(x, p, undefined, t).state === 'unknown'); return next ? ask(next, p, t) : null }
    default: { const a = check(c, p, undefined, t).ask; return a ? { key: a.key, label: a.question, kind: 'choix', options: [{ label: yes, declare: true }, { label: no, declare: false }] } as Omit<Question, 'count'> : null }
  }
}
/** Les questions dont dépendent le plus d'offres, celles déjà perdues pour une autre raison mises à part. */
export function questions(offers: Offer[], raw: Profile, t: T = fr, max = 3): Question[] {
  const p = implied(raw).profile, out = new Map<string, Question>()
  for (const o of offers) {
    if (o.status === 'fermee') continue
    const v = evaluate(o, raw, undefined, t); if (v.state !== 'incomplete') continue
    for (const k of new Set(v.checks.flatMap((c, i) => (c.state === 'unknown' ? [i] : [])))) { const q = ask(o.criteria[k], p, t); if (!q) continue; const old = out.get(q.key); if (old) old.count++; else out.set(q.key, { ...q, count: 1 } as Question) }
  }
  return [...out.values()].sort((a, b) => b.count - a.count).slice(0, max)
}
