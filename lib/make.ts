import type { Cv, From, Section } from './cv'
import { LANG } from './eligibility'
import { EN } from './en'
import { hoursOf, implied, typeHours } from './profile'
import { RATINGS, type Metric, type Profile } from './types'

/** CV et lettre écrits à partir du profil. Chaque phrase reprend une information du candidat : rien n'est inventé, rien n'est arrondi. */
type Lang = 'fr' | 'en'
// Créer un format coûte cher : chacun n'est créé qu'une fois.
const NUM = { fr: new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }), en: new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 }) }, dayIn = (place: string) => new Intl.DateTimeFormat(place, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), DAY = { fr: dayIn('fr-FR'), us: dayIn('en-US'), en: dayIn('en-GB') }
export const num = (n: number, l: Lang) => NUM[l].format(n)
const day = (iso: string, l: Lang, us = false) => (Number.isNaN(Date.parse(`${iso}T12:00:00Z`)) ? iso : DAY[l === 'fr' ? 'fr' : us ? 'us' : 'en'].format(new Date(`${iso}T12:00:00Z`))).replace(/^1 (?=\p{L})/u, l === 'fr' ? '1er ' : '1 ')
const both = (l: Lang, fr: string, en: string) => (l === 'fr' ? fr : en)
/** Une valeur n'est donnée que si elle est sûre. */
export const sure = (p: Profile, m: Metric) => { const h = hoursOf(p, m); return h && h.min === h.max && h.min > 0 ? h.min : null }
const HOURS: [Metric, string, string][] = [['total', 'Total', 'Total'], ['pic', 'Commandant de bord', 'PIC'], ['sic', 'Copilote', 'SIC'], ['me', 'Multimoteur', 'Multi-engine'], ['turbine', 'Turbine', 'Turbine'], ['jet', 'Jet', 'Jet'], ['cs25', 'CS-25', 'CS-25 / Part 25'], ['multiCrew', 'Équipage multiple', 'Multi-crew'], ['ifr', 'IFR', 'IFR'], ['night', 'Nuit', 'Night'], ['instructor', 'Instruction donnée', 'Instruction given'], ['sim', 'Simulateur', 'Simulator']]
const licence = (x: Profile['licences'][number]) => (x.authority === 'FAA' ? `${{ PPL: 'Private', CPL: 'Commercial', ATPL: 'ATP', MPL: 'MPL' }[x.type]} FAA` : `${x.type}(A) ${x.authority}`)
const rating = (r: Profile['ratings'][number], l: Lang) => (l === 'fr' ? RATINGS[r] : EN[RATINGS[r]] ?? RATINGS[r])
const ir = (p: Profile) => (p.ir === 'me' ? 'IR/ME' : p.ir === 'se' ? 'IR/SE' : '')

/** Sections que le profil sait remplir. Une section sans information n'existe pas. */
export function fromProfile(raw: Profile, l: Lang): Partial<Record<From, Section>> {
  const p = implied(raw).profile, us = p.country === 'US', out: Partial<Record<From, Section>> = {}, c = l === 'fr' ? ' : ' : ': ', add = (from: From, title: string, lines: string[]) => { if (lines.length) out[from] = { title, body: lines.join('\n'), from } }, until = (d: string) => (d ? both(l, `, jusqu’au ${day(d, 'fr')}`, `, valid until ${day(d, 'en', us)}`) : '')
  add('hours', both(l, 'Heures de vol', 'Flight hours'), HOURS.flatMap(([m, fr, en]) => { const n = sure(p, m); return n ? [`${both(l, fr, en)}${c}${num(n, l)} h`] : [] }))
  add('licences', both(l, 'Licences et qualifications', 'Licences and ratings'), [
    ...(p.licences.length ? [`${both(l, 'Licence', 'Licence')}${c}${p.licences.map(licence).join(', ')}`] : []), ...(ir(p) ? [`IR${c}${ir(p)}${until(p.irExpires)}`] : []),
    ...(p.atplTheory && !p.licences.some(x => x.type === 'ATPL') ? [`${both(l, 'ATPL théorique', 'ATPL theory')}${c}${both(l, 'obtenu', 'passed')}${p.atplAverage ? both(l, `, moyenne ${num(p.atplAverage, l)} %`, `, average ${num(p.atplAverage, l)}%`) : ''}`] : []),
    ...(p.mcc === 'aps' || p.mcc === 'mcc' ? [`MCC${c}${p.mcc === 'aps' ? 'APS MCC' : both(l, 'obtenu', 'completed')}`] : []), ...(p.uprt ? [`UPRT${c}${both(l, 'avancé', 'advanced')}`] : []),
    ...(p.ratings.length ? [`${both(l, 'Qualifications', 'Ratings')}${c}${p.ratings.map(r => rating(r, l)).join(', ')}`] : []),
  ])
  add('types', both(l, 'Qualifications de type', 'Type ratings'), (p.types ?? []).filter(x => x.name).map(x => { const pic = x.pic ?? 0, sic = x.sic ?? 0, all = x.total ?? (pic + sic || null); return `${x.name}${c}${[all ? `${num(all, l)} h` : '', pic && sic ? both(l, `dont ${num(pic, l)} h commandant de bord`, `${num(pic, l)} h PIC`) : '', x.last ? both(l, `dernier vol le ${day(x.last, 'fr')}`, `last flown ${day(x.last, 'en', us)}`) : ''].filter(Boolean).join(', ') || both(l, 'obtenue', 'held')}` }))
  add('medical', both(l, 'Médical', 'Medical'), ['1', '2', '3'].includes(p.medical.cls ?? '') ? [`${both(l, 'Classe', 'Class')} ${p.medical.cls}${until(p.medical.expires)}`] : [])
  add('languages', both(l, 'Langues', 'Languages'), Object.entries(p.languages).filter(([k, n]) => n >= 1 && LANG[k]).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${both(l, LANG[k], EN[LANG[k]] ?? LANG[k])}${c}${raw.languages[k] === undefined ? both(l, 'courant', 'fluent') : both(l, `niveau ${n} OACI`, `ICAO level ${n}`)}`))
  add('available', both(l, 'Disponibilité', 'Availability'), p.available || p.relocate ? [[p.available && both(l, `Disponible à partir du ${day(p.available, 'fr')}`, `Available from ${day(p.available, 'en', us)}`), p.relocate && both(l, 'mobile partout', 'willing to relocate')].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase())] : [])
  return out
}
/** Sujet d'une section écrite à la main, pour ne pas dire deux fois la même chose. */
const TOPIC: [From, RegExp][] = [['hours', /heures? de vol|flight (?:hours|time|experience)|exp[ée]rience (?:de vol|a[ée]ronautique)|^hours$|^heures$/i], ['types', /type rating|qualifications? de type/i], ['licences', /licen|^qualifications?$|^ratings?$|certificat(?:e|ion)s?$/i], ['medical', /m[ée]dical/i], ['languages', /langu/i], ['available', /disponib|availab/i]]
export const topic = (s: Section): From | null => s.from ?? TOPIC.find(([, r]) => r.test(s.title.trim()))?.[0] ?? null
const EXP = /exp[ée]rience|employment|parcours|career/i, EDU = /formation|education|training|dipl[ôo]me/i

export function headline(raw: Profile, l: Lang) {
  const p = implied(raw).profile, type = p.types?.find(x => x.name)?.name, bits = [p.licences[0] && licence(p.licences[0]), ir(p), p.atplTheory && !p.licences.some(x => x.type === 'ATPL') ? both(l, 'ATPL théorique', 'ATPL theory') : '', p.mcc === 'aps' ? 'APS MCC' : p.mcc === 'mcc' ? 'MCC' : '', type].filter(Boolean)
  return bits.length ? `${both(l, 'Pilote', 'Pilot')}, ${bits.join(', ')}` : ''
}
export function summary(raw: Profile, l: Lang) {
  const p = implied(raw).profile, total = sure(p, 'total'), pic = sure(p, 'pic'), lic = p.licences.map(licence).join(both(l, ' et ', ' and ')), out: string[] = []
  const hours = total ? both(l, `${num(total, l)} h de vol${pic ? `, dont ${num(pic, l)} h commandant de bord` : ''}`, `${num(total, l)} flight hours${pic ? `, including ${num(pic, l)} h PIC` : ''}`) : ''
  if (lic) out.push(both(l, `Pilote titulaire d’une licence ${lic}${hours ? `, avec ${hours}` : ''}.`, `Pilot holding a ${lic} licence${hours ? ` with ${hours}` : ''}.`)); else if (hours) out.push(both(l, `Pilote avec ${hours}.`, `Pilot with ${hours}.`))
  if (p.training) out.push(p.training === 'integrated' ? both(l, 'Formation intégrée.', 'Integrated training.') : both(l, 'Formation modulaire.', 'Modular training.'))
  if (p.available || p.relocate) out.push(`${[p.available && both(l, `disponible à partir du ${day(p.available, 'fr')}`, `available from ${day(p.available, 'en', p.country === 'US')}`), p.relocate && both(l, 'mobile partout', 'willing to relocate')].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase())}.`)
  return out.join(' ')
}

/** CV complet : ce que le profil sait, plus les expériences, formations et autres sections déjà présentes dans l'ancien CV. */
const TITLES: [RegExp, string, string][] = [[/^exp[ée]riences?( professionnelles?)?$|^(work |professional )?experience$/i, 'Expérience', 'Experience'], [/^formations?$|^education$/i, 'Formation', 'Education'], [/^comp[ée]tences$|^skills$/i, 'Compétences', 'Skills'], [/^(centres? d.)?int[ée]r[êe]ts$|^loisirs$|^interests$|^hobbies$/i, 'Centres d’intérêt', 'Interests'], [/^r[ée]f[ée]rences$/i, 'Références', 'References']]
/** Nom d'un type d'heures sur un CV. */
export const hourName = (m: Metric, l: Lang): string => { const h = HOURS.find(([k]) => k === m) ?? MORE.find(([k]) => k === m); return h ? both(l, h[1], h[2]) : '' }
const MORE: [Metric, string, string][] = [['picus', 'PICUS', 'PICUS'], ['dual', 'Double commande', 'Dual received'], ['se', 'Monomoteur', 'Single-engine'], ['picMe', 'Commandant de bord multimoteur', 'Multi-engine PIC'], ['picTurbine', 'Commandant de bord sur turbine', 'Turbine PIC'], ['cs23', 'CS-23', 'CS-23 / Part 23'], ['xc', 'Navigation', 'Cross-country'], ['recent12', '12 derniers mois', 'Last 12 months'], ['recent90', '90 derniers jours', 'Last 90 days']]
/** Un titre courant suit la langue du CV. Le texte du candidat, lui, n'est pas traduit. */
const titled = (s: Section, l: Lang): Section => { const t = TITLES.find(([r]) => r.test(s.title.trim())); return t ? { ...s, title: both(l, t[1], t[2]) } : s }
/** Change la langue d'un CV. Ce qui vient du profil est réécrit ; le texte du candidat reste, seuls ses titres courants suivent. */
export const inLanguage = (cv: Cv, p: Profile, l: Lang): Cv => (cv.auto?.length || cv.sections.some(s => s.from) ? makeCv(p, l, cv) : { ...cv, lang: l, sections: cv.sections.map(s => titled(s, l)) })
export function makeCv(p: Profile, l: Lang, old: Cv | null = null): Cv {
  const auto = fromProfile(p, l), kept = (old?.sections ?? []).map(s => titled(s, l)).filter(s => { const t = topic(s); return !t || !auto[t] }), exp = kept.filter(s => EXP.test(s.title)), edu = kept.filter(s => EDU.test(s.title) && !EXP.test(s.title)), rest = kept.filter(s => !exp.includes(s) && !edu.includes(s)), blank = (title: string): Section => ({ title, body: '' })
  const { hours, licences, types, medical, languages, available } = auto
  // L'accroche de l'ancien CV est la voix du candidat : on la garde.
  const head = headline(p, l), own = old?.summary && !old.auto?.includes('summary') ? old.summary : ''
  return { lang: l, auto: [...(head ? ['headline' as const] : []), ...(own ? [] : ['summary' as const])], headline: head || old?.headline || '', summary: own || summary(p, l), sections: [hours, licences, types, ...(exp.length ? exp : [blank(both(l, 'Expérience', 'Experience'))]), ...(edu.length ? edu : [blank(both(l, 'Formation', 'Education'))]), languages, medical, ...rest, available].filter((s): s is Section => !!s) }
}
/** Ce qui vient du profil dit toujours la même chose que lui : des heures ajoutées dans le profil arrivent seules sur le CV. */
export function live(cv: Cv, p: Profile): Cv {
  const l = cv.lang ?? 'fr', auto = fromProfile(p, l), head = cv.auto?.includes('headline') && headline(p, l), sum = cv.auto?.includes('summary') && summary(p, l)
  return { ...cv, ...(head && { headline: head }), ...(sum && { summary: sum }), sections: cv.sections.map(s => { const now = s.from && auto[s.from]; return now ? { ...s, body: now.body } : s }) }
}

export const TONES = { sobre: ['Sobre', 'Formal'], direct: ['Direct', 'Direct'], chaleureux: ['Chaleureux', 'Warm'] } as const
export type Tone = keyof typeof TONES
export const POINTS = { formation: ['Ma formation', 'My training'], heures: ['Mes heures', 'My hours'], equipage: ['Le travail en équipage', 'Crew work'], instruction: ['L’instruction', 'Instructing'], types: ['Ma qualification de type', 'My type rating'], langues: ['Mes langues', 'My languages'], mobilite: ['Ma disponibilité', 'My availability'] } as const
export type Point = keyof typeof POINTS
/** Arguments que le profil permet de défendre. Les autres ne sont pas proposés. */
export function pointsOf(raw: Profile): Point[] {
  const p = implied(raw).profile
  return (Object.keys(POINTS) as Point[]).filter(k => (k === 'formation' ? !!p.training || !!p.atplTheory : k === 'heures' ? !!sure(p, 'total') : k === 'equipage' ? p.mcc === 'aps' || p.mcc === 'mcc' || !!sure(p, 'multiCrew') : k === 'instruction' ? p.ratings.includes('fi') || !!sure(p, 'instructor') : k === 'types' ? !!p.types?.some(t => t.name) : k === 'langues' ? Object.values(raw.languages).some(n => n >= 4) : !!p.available || !!p.relocate))
}
/** Lettre modèle : {compagnie} et {poste} se remplissent ensuite pour chaque offre. */
export function makeLetter(raw: Profile, l: Lang, o: { tone: Tone; points: Point[]; own?: string }): string {
  const p = implied(raw).profile, fr = l === 'fr', T = (a: [string, string], b: [string, string], c: [string, string]) => ({ sobre: a, direct: b, chaleureux: c })[o.tone][fr ? 0 : 1], has = (k: Point) => o.points.includes(k), lic = p.licences.map(licence).join(fr ? ' et ' : ' and '), total = sure(p, 'total'), pic = sure(p, 'pic'), out: string[] = []
  out.push(fr ? 'Madame, Monsieur,' : 'Dear Sir or Madam,')
  out.push(T(['Je vous adresse ma candidature au poste suivant : {poste}, chez {compagnie}.', 'Please accept my application for the following position at {compagnie}: {poste}.'], ['Je postule chez {compagnie} pour le poste suivant : {poste}.', 'I am applying to {compagnie} for the following position: {poste}.'], ['C’est avec beaucoup d’enthousiasme que je vous adresse ma candidature chez {compagnie}, pour le poste suivant : {poste}.', 'I am delighted to apply to {compagnie} for the following position: {poste}.']))
  const who = [lic && (fr ? `Je suis titulaire d’une licence ${lic}${ir(p) ? `, avec la qualification ${ir(p)}` : ''}${has('heures') && total ? ',' : ''}` : `I hold a ${lic} licence${ir(p) ? ` with ${ir(p)}` : ''}`), has('heures') && total ? (fr ? `${lic ? 'et je totalise' : 'Je totalise'} ${num(total, l)} heures de vol${pic ? `, dont ${num(pic, l)} comme commandant de bord` : ''}` : `${lic ? 'and have logged' : 'I have logged'} ${num(total, l)} flight hours${pic ? `, ${num(pic, l)} of them as pilot in command` : ''}`) : ''].filter(Boolean).join(' '), para: string[] = who ? [`${who}.`] : []
  if (has('formation')) para.push(p.training ? (fr ? `Ma formation ${p.training === 'integrated' ? 'intégrée' : 'modulaire'} m’a appris à travailler avec rigueur et à préparer chaque vol avec soin.` : `My ${p.training} training taught me to work with discipline and to prepare every flight carefully.`) : fr ? 'J’ai obtenu l’ATPL théorique.' : 'I have passed the ATPL theory exams.')
  if (has('types')) { const names = (p.types ?? []).filter(t => t.name).map(t => t.name); if (names.length) para.push(fr ? `J’ai une qualification de type sur ${names.join(', ')}.` : `I am type rated on the ${names.join(', ')}.`) }
  if (para.length) out.push(para.join(' '))
  const more: string[] = []
  if (has('equipage')) { const n = sure(p, 'multiCrew'); more.push(fr ? `${p.mcc === 'aps' ? 'L’APS MCC' : p.mcc === 'mcc' ? 'La formation MCC' : 'Mon expérience'}${n ? `${p.mcc && p.mcc !== 'none' ? ' et ' : ', soit '}${num(n, l)} heures en équipage,` : ''} ${n && p.mcc && p.mcc !== 'none' ? 'm’ont' : 'm’a'} appris à communiquer clairement et à partager la charge de travail.` : `${p.mcc === 'aps' ? 'My APS MCC' : p.mcc === 'mcc' ? 'My MCC course' : 'My experience'}${n ? ` and ${num(n, l)} multi-crew hours` : ''} taught me to communicate clearly and share the workload.`) }
  if (has('instruction')) { const n = sure(p, 'instructor'); more.push(fr ? `L’instruction${n ? `, que j’ai pratiquée pendant ${num(n, l)} heures,` : ''} m’a appris à expliquer, à anticiper et à rester calme.` : `Instructing${n ? ` for ${num(n, l)} hours` : ''} taught me to explain, to think ahead and to stay calm.`) }
  if (has('langues')) { const ls = Object.entries(raw.languages).filter(([c, n]) => n >= 4 && LANG[c]).map(([c, n]) => (fr ? `l’${LANG[c].toLowerCase()} au niveau ${n}`.replace(/^l’(?![aeiouyé])/, 'le ') : `${EN[LANG[c]] ?? LANG[c]} at ICAO level ${n}`)); if (ls.length) more.push(fr ? `Je parle ${ls.join(', ').replace(/, ([^,]*)$/, ' et $1')} OACI.` : `I speak ${ls.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`) }
  if (more.length) out.push(more.join(' '))
  if (o.own?.trim()) out.push(o.own.trim())
  if (!para.length && !more.length && !o.own?.trim()) out.push(fr ? 'Je souhaite rejoindre les équipages de {compagnie}.' : 'I would like to join the crews of {compagnie}.')
  else out.push(T(['Je souhaite aujourd’hui mettre ces acquis au service de {compagnie} et poursuivre ma progression au sein de vos équipages.', 'I would now like to bring these skills to {compagnie} and continue to develop within your crews.'], ['Je veux mettre ces acquis au service de {compagnie} et progresser avec vos équipages.', 'I want to bring these skills to {compagnie} and grow with your crews.'], ['Rejoindre les équipages de {compagnie} serait pour moi une vraie fierté, et l’occasion de continuer à apprendre chaque jour.', 'Joining the crews of {compagnie} would make me proud, and would let me keep learning every day.']))
  const free = has('mobilite') ? [p.relocate && (fr ? 'mobile' : 'willing to relocate'), p.available && (fr ? `disponible à partir du ${day(p.available, 'fr')}` : `available from ${day(p.available, 'en', p.country === 'US')}`)].filter(Boolean).join(fr ? ' et ' : ' and ') : ''
  out.push(`${free ? (fr ? `Je suis ${free}. ` : `I am ${free}. `) : ''}${T(['Je reste à votre disposition pour un entretien ou une sélection.', 'I would welcome an interview or assessment at your convenience.'], ['Je peux passer un entretien ou une sélection dès que vous le souhaitez.', 'I am ready for an interview or assessment whenever you wish.'], ['J’espère avoir l’occasion d’échanger avec vous lors d’un entretien ou d’une sélection.', 'I would love to meet you for an interview or assessment.'])}`)
  out.push('{prenom} {nom}')
  return out.join('\n\n')
}
