import { cvText, type Cv } from './cv'
import { cvLanguage } from './cv-read'
import { applyEdits, type Edit, type Point, type Proposal } from './edits'
import { evaluate } from './eligibility'
import { countryName } from './geo'
import { findNumber, hourAt, isHourPath } from './hour-paths'
import { readHoursOf, textLines } from './hours'
import { fr, type T } from './i18n'
import { letterLang } from './letter'
import { fromProfile, headline, hourName, num, sure, topic } from './make'
import { implied } from './profile'
import type { From } from './cv'
import { EXTRAS, type Criterion, type Metric, type Offer, type Profile } from './types'

const low = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), digits = (s: string) => s.replace(/(\d)[ \u00a0\u202f.,](?=\d{3}(?!\d))/g, '$1')
const SPOKEN: Record<string, string> = { en: 'anglais|english', fr: 'francais|french', de: 'allemand|german', es: 'espagnol|spanish', it: 'italien|italian', pt: 'portugais|portuguese', nl: 'neerlandais|dutch', el: 'grec|greek', pl: 'polonais|polish', tr: 'turc|turkish', ar: 'arabe|arabic', ru: 'russe|russian', zh: 'chinois|chinese|mandarin', ja: 'japonais|japanese' }

/** Compagnie que la présentation dit vouloir rejoindre. « Stage chez X » est un fait du parcours : il reste. */
export function aimed(summary: string, names: string[]): { name: string; found: string } | null {
  const goals = summary.split(/(?<=[.!?])\s+|\n/).filter(s => /rejoindre|integrer|postul|candidat|reve|objectif|souhait|souhaite|devenir|au sein|join|obtain|seeking|apply|objective|dream|looking for|position (?:with|at)|career (?:with|at)|become/.test(low(s))); if (!goals.length) return null
  // Le nom le plus long d'abord, avec ses majuscules, et jamais en début de phrase : certaines compagnies portent un nom commun.
  for (const name of names.filter(n => n.length > 4 && summary.includes(n.split(' ')[0])).sort((a, b) => b.length - a.length)) { const r = new RegExp(`(?<=.)(?<![\\p{L}\\d])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\d])`, 'u'); for (const g of goals) { const found = g.match(r)?.[0]; if (found) return { name, found } } }
  return null
}

/** Ce que le candidat a déjà et que cette offre demande : la ligne à écrire, et de quoi savoir si son CV la dit déjà. */
function facts(c: Criterion, p: Profile, l: 'fr' | 'en'): { from: From; line: string; said: RegExp | ((cv: string, paths: Set<string>) => boolean) }[] {
  const made = fromProfile(p, l), colon = l === 'fr' ? ' : ' : ': ', pick = (from: From, r: RegExp, said: RegExp) => { const line = made[from]?.body.split('\n').find(x => r.test(low(x))); return line ? [{ from, line, said }] : [] }
  switch (c.t) {
    case 'licence': return pick('licences', /^licen[cs]e/, /\b(?:cpl|atpl?|mpl)\b|commercial pilot|airline transport/)
    case 'ir': return pick('licences', /^ir\b/, /\b(?:me|se)? ?[/-]? ?ir(?:\/[ms]e)?\b|instrument|\bifr rat/)
    case 'mcc': return pick('licences', /^mcc/, /\bmcc\b|multi.?crew co/)
    case 'flag': return c.field === 'uprt' ? pick('licences', /^uprt/, /uprt|upset/) : pick('licences', /^atpl/, /atpl[^\n]{0,30}theor|theor[^\n]{0,20}atpl|frozen|\bf-?atpl\b|atpl[^\n]{0,20}(?:credit|exam)/)
    case 'medical': return pick('medical', /./, /class(?:e)? ?1|first.?class|medical[^\n]{0,30}1\b/)
    case 'language': return pick('languages', new RegExp(`^(?:${SPOKEN[c.code] ?? c.code})`), new RegExp(`(?:${SPOKEN[c.code] ?? c.code})[^\\n]{0,45}(?:[3-6]\\b|maternel|native|mother|bilingu|courant|fluent)`))
    case 'hours': { const m: Metric = c.of ?? 'total', n = sure(p, m); return n ? [{ from: 'hours', line: `${hourName(m, l)}${colon}${num(n, l)} h`, said: (cv, paths) => paths.has(m === 'total' ? 'totalHours' : m === 'pic' ? 'picHours' : m in EXTRAS ? `extras.${m}` : `totals.${m}`) || new RegExp(`(?<!\\d)${String(Math.floor(n))}(?!\\d)`).test(digits(cv)) }] : [] }
    case 'type': return (p.types ?? []).filter(x => c.names.includes(x.name)).flatMap(x => pick('types', new RegExp(`^${low(x.name).replace(/[^a-z0-9]+/g, '.?')}`), new RegExp(low(x.name).split(/[/ ]/)[0].replace(/[^a-z0-9]+/g, '.?'))))
    case 'nationality': case 'rightToWork': return p.nationalities.length ? [{ from: 'available', line: `${l === 'fr' ? 'Nationalité' : 'Nationality'}${colon}${p.nationalities.map(n => countryName(n, l)).join(', ')}`, said: /nationalit|right to work|droit de travail|passe?port|citizen|citoyen/ }] : []
    default: return []
  }
}

/** Le même CV est comparé à cent offres : ses heures ne sont lues qu'une fois. */
const read = new Map<string, ReturnType<typeof readHoursOf>['notes']>()
const notesOf = (text: string) => { let n = read.get(text); if (!n) { if (read.size > 300) read.clear(); read.set(text, (n = readHoursOf(textLines(text)).notes)) } return n }

/** Modifications que le site propose seul, sans IA : il compare l'offre, le profil et le CV. Rien n'est inventé, tout vient du profil. */
export function suggest(offer: Offer, raw: Profile, cv: Cv, names: string[] = [], t: T = fr): Proposal {
  const l = cv.lang ?? cvLanguage(cvText(cv)), p = implied(raw).profile, text = low(cvText(cv)), edits: Edit[] = [], made = fromProfile(raw, l), met = evaluate(offer, raw, undefined, t).checks.flatMap((c, i) => (c.state === 'ok' ? [{ c: offer.criteria[i], label: c.label }] : [])), wants = met.map(x => x.c), points: Point[] = [], body = new Map<number, string>(), why = new Map<number | From, Set<string>>()
  const reason = (k: number | From, s: string) => { const set = why.get(k) ?? new Set(); set.add(s); why.set(k, set) }, place = (from: From) => { const at = cv.sections.findIndex(s => topic(s) === from); return at >= 0 ? at : from === 'medical' || from === 'types' ? cv.sections.findIndex(s => topic(s) === 'licences') : from === 'available' ? cv.sections.findIndex(s => /^(?:informations?|other information|divers)$/i.test(s.title)) : -1 }
  const paths = new Set<string>()
  // Des heures qui ont changé depuis que le CV a été écrit.
  for (const [i, s] of cv.sections.entries()) for (const note of notesOf(s.body)) {
    if (note.path) paths.add(note.path)
    if (s.from || !note.path || note.why || !isHourPath(note.path)) continue
    const now = hourAt(raw, note.path) ?? 0; if (now <= note.n || raw.sources[note.path]?.kind === 'cv') continue
    const lines = (body.get(i) ?? s.body).split('\n'), at = lines.findIndex(x => x.replace(/\s+/g, ' ').includes(note.line.slice(0, 40)) || note.line.includes(x.replace(/^- /, '').trim())), where = at >= 0 ? findNumber(lines[at], note.n) : null; if (!where) continue
    lines[at] = lines[at].slice(0, where[0]) + num(now, l) + lines[at].slice(where[1]); body.set(i, lines.join('\n')); reason(i, t(`Ton profil indique ${t.n(now)} h, ton CV en est resté à ${t.n(note.n)} h.`, `Your profile says ${t.n(now)} h, your resume still says ${t.n(note.n)} h.`))
  }
  // Ce que l'offre demande, que le candidat a, et que son CV ne dit pas.
  const fresh = new Map<From, string[]>(), what = new Map<number | From, string[]>()
  for (const { c, label } of met) {
    const list = c.t === 'anyOf' ? [] : facts(c, p, l), point: Point = { label, said: true }; if (list.length && !points.some(x => x.label === label)) points.push(point)
    for (const f of list) {
      if (typeof f.said === 'function' ? f.said(cvText(cv), paths) : f.said.test(text)) continue
      const i = place(f.from), k = i >= 0 ? i : f.from, lines = what.get(k) ?? []; point.said = false; point.by = i >= 0 ? `s${i}` : `n-${k}`; if (lines.includes(f.line)) continue
      what.set(k, [...lines, f.line]); if (i >= 0) body.set(i, [(body.get(i) ?? cv.sections[i].body).trimEnd(), /^- /m.test(cv.sections[i].body) && !/^[^-\n]/m.test(cv.sections[i].body) ? `- ${f.line}` : f.line].filter(Boolean).join('\n')); else fresh.set(f.from, [...(fresh.get(f.from) ?? []), f.line])
    }
  }
  for (const [k] of what) reason(k, t(`${offer.airline} le demande, tu l’as, et ton CV ne le dit pas.`, `${offer.airline} asks for it, you have it, and your resume does not say so.`))
  const said = (k: number | From) => [...(why.get(k) ?? [])].join(' ')
  // Le total écrit dans le titre ou la présentation vieillit aussi.
  const aged = (x: string) => { const n = notesOf(x).find(n => n.path === 'totalHours')?.n, now = raw.totalHours ?? 0, at = n && now > n ? findNumber(x, n) : null; return at ? { text: x.slice(0, at[0]) + num(now, l) + x.slice(at[1]), why: t(`Ton profil indique ${t.n(now)} h, ton CV en est resté à ${t.n(n!)} h.`, `Your profile says ${t.n(now)} h, your resume still says ${t.n(n!)} h.`) } : null }
  if (!/\b(?:cpl|atpl?|mpl)\b|commercial|airline transport/i.test(cv.headline)) { const h = headline(raw, l); if (h && h !== cv.headline) edits.push({ id: 'titre', at: 'headline', text: h, why: t('Ta licence et tes qualifications se lisent dès la première ligne.', 'Your licence and ratings show in the very first line.') }) }
  else { const old = aged(cv.headline); if (old) edits.push({ id: 'titre', at: 'headline', ...old }) }
  // Le nom d'une autre compagnie dans la présentation : la candidature est perdue d'avance.
  const aim = aimed(cv.summary, names.filter(n => low(n) !== low(offer.airline) && !low(offer.airline).includes(low(n))))
  const old = aged(cv.summary), intro = old?.text ?? cv.summary
  if (aim || old) edits.push({ id: 'presentation', at: 'summary', text: aim ? intro.replace(aim.found, offer.airline) : intro, why: [aim && t(`Ta présentation vise ${aim.name}, pas ${offer.airline}.`, `Your summary targets ${aim.name}, not ${offer.airline}.`).replace(/([!?.])\.$/, '$1'), old?.why].filter(Boolean).join(' ') })
  for (const [i, b] of body) if (b !== cv.sections[i].body) edits.push({ id: `s${i}`, at: 'section', i, title: cv.sections[i].title, text: b, why: said(i) })
  for (const [from, lines] of fresh) edits.push({ id: `n-${from}`, at: 'new', title: (from !== 'available' && made[from]?.title) || (l === 'fr' ? 'Informations' : 'Other information'), text: lines.join('\n'), why: said(from) })
  // Le tri se fait d'abord sur les licences et les heures : elles passent avant le reste.
  const first = (['types', 'hours', 'licences'] as From[]).filter(f => f !== 'types' || wants.some(c => c.t === 'type')).map(f => cv.sections.findIndex(s => topic(s) === f)).filter(i => i >= 0), order = [...first, ...cv.sections.map((_, i) => i).filter(i => !first.includes(i))]
  if (first.length && wants.some(c => c.t === 'hours' || c.t === 'licence' || c.t === 'type') && order.some((n, i) => n !== i) && first.some(i => cv.sections.slice(0, i).some((_, j) => !first.includes(j)))) edits.push({ id: 'ordre', at: 'order', order, why: t('Cette compagnie trie d’abord sur les licences et les heures : elles passent en haut.', 'This airline screens on licences and hours first, so they move to the top.') })
  return { by: 'site', base: cv, edits, points, letter: null, ...(l !== letterLang(offer) && { note: l === 'fr' ? t('Cette compagnie recrute en anglais et ton CV est en français. Dépose ta version anglaise pour elle, ou fais traduire ton CV par l’IA.', 'This airline recruits in English and your resume is in French. Upload your English version for it, or let the AI translate yours.') : t('Cette compagnie recrute en français et ton CV est en anglais.', 'This airline recruits in French and your resume is in English.') }) }
}

/** Les mêmes points pour des modifications venues d'ailleurs : chacune est essayée seule sur le CV. */
export function pointsWith(offer: Offer, raw: Profile, cv: Cv, edits: Edit[], t: T = fr): Point[] {
  const look = (x: Cv) => suggest(offer, raw, x, [], t).points!, tries = edits.filter(e => e.at !== 'order').map(e => ({ id: e.id, points: look(applyEdits(cv, [e])) }))
  return look(cv).map((x, i) => { const by = tries.find(y => y.points[i]?.said)?.id; return { label: x.label, said: x.said, ...(!x.said && by && { by }) } })
}
