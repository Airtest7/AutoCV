import type { DocKind } from './types'

// Ce fichier sert aussi dans le navigateur : il ne lit ni la base, ni le profil.
/** Ce que le candidat envoie : son texte, et seulement les pièces qu'il a cochées. */
export type Mail = { subject: string; body: string; docs: DocKind[]; /** Fichiers personnels joints, par leur identifiant. */ files?: string[] }
export type Lang = 'fr' | 'en'
/** Un morceau d'une ligne. « start » ou « end » le font reconnaître quand sa valeur a changé dans le profil. */
export type Part = { key: string; text: string; start?: string; end?: string; /** Proposé, mais pas mis d'office. */ off?: boolean }
/** Une ligne du profil à mettre dans l'e-mail. « old » : débuts employés par les versions précédentes du site. */
export type Line = { key: string; label: string; head: string; parts: Part[]; old?: string[] }

/** Les infos que le candidat peut mettre dans un e-mail, dans l'ordre où elles s'écrivent. */
export const LINES = { licence: 'Licences', hours: 'Heures', ratings: 'Qualifications', medical: 'Médical', languages: 'Langues', available: 'Disponibilité', nationality: 'Nationalité', base: 'Ville', phone: 'Téléphone' } as const

const FRENCH = ['FR', 'BL', 'MF', 'GP', 'MQ', 'GF', 'RE', 'YT', 'PM', 'NC', 'PF', 'WF', 'MC']
/** Langue dans laquelle on écrit à une compagnie. */
export const langOf = (country: string): Lang => (FRENCH.includes(country) ? 'fr' : 'en')
/** Dans un modèle, le nom de la compagnie s'écrit {compagnie} ou {company}. */
export const nameIt = (m: Mail, airline: string): Mail => { const put = (s: string) => s.replace(/\{(compagnie|company)\}/g, () => airline); return { ...m, subject: put(m.subject), body: put(m.body) } }

// Lignes du profil ------------------------------------------------------------
const text = (l: Line, on: (p: Part) => boolean, kept?: Map<string, string>, rest: string[] = []) => l.head + [...l.parts.filter(on).map(p => kept?.get(p.key) ?? p.text), ...rest].join(', ')
export const lineText = (l: Line) => text(l, p => !p.off)
const isPart = (p: Part, s: string) => s === p.text || (!!p.start && s.startsWith(p.start)) || (!!p.end && s.endsWith(p.end))
const tidy = (s: string) => s.replace(/\n{3,}/g, '\n\n').trim()

export type Found = { at: number; /** Morceaux présents, tels qu'écrits dans l'e-mail. */ kept: Map<string, string>; /** Mots ajoutés par le candidat sur cette ligne. */ rest: string[]; /** Le profil a changé depuis. */ stale: boolean }
/** Retrouve une ligne dans le message, même si le candidat l'a retouchée. */
export function findLine(body: string, l: Line): Found | null {
  const rows = body.split('\n'), at = rows.findIndex(r => r.startsWith(l.head) || !!l.old?.some(o => r.startsWith(o)))
  if (at < 0) return null
  const kept = new Map<string, string>(), rest: string[] = []
  if (!rows[at].startsWith(l.head)) { for (const p of l.parts) if (!p.off) kept.set(p.key, p.text); return { at, kept, rest, stale: false } }
  for (const s of rows[at].slice(l.head.length).split(', ').map(x => x.trim()).filter(Boolean)) { const p = l.parts.find(x => !kept.has(x.key) && isPart(x, s)); if (p) kept.set(p.key, s); else rest.push(s) }
  // Une ligne d'un seul morceau, comme le téléphone, n'a rien d'autre à dire : c'est l'ancienne valeur.
  if (!kept.size && l.parts.length === 1 && rest.length) kept.set(l.parts[0].key, rest.splice(0).join(', '))
  return { at, kept, rest, stale: l.parts.some(p => kept.has(p.key) && kept.get(p.key) !== p.text) }
}
/** Les lignes ajoutées restent ensemble, après l'introduction, toujours dans le même ordre. */
function put(body: string, l: Line, all: Line[], row: string) {
  const rows = body.split('\n'), now = findLine(body, l)
  if (now) { if (row) rows[now.at] = row; else rows.splice(now.at, 1); return tidy(rows.join('\n')) }
  if (!row) return body
  const rank = all.findIndex(x => x.key === l.key), near = all.flatMap((x, i) => { const f = findLine(body, x); return f ? [{ i, at: f.at }] : [] }), before = near.filter(x => x.i < rank), after = near.filter(x => x.i > rank)
  if (before.length) rows.splice(Math.max(...before.map(x => x.at)) + 1, 0, row)
  else if (after.length) rows.splice(Math.min(...after.map(x => x.at)), 0, row)
  else { const parts = body.split('\n\n'); return tidy([...parts.slice(0, 2), row, ...parts.slice(2)].join('\n\n')) }
  return tidy(rows.join('\n'))
}
export const setLine = (m: Mail, l: Line, all: Line[], on: boolean): Mail => (on === !!findLine(m.body, l) ? m : { ...m, body: put(m.body, l, all, on ? lineText(l) : '') })
/** Met ou retire un seul morceau : les heures multimoteur sans les heures de nuit, par exemple. */
export function setPart(m: Mail, l: Line, all: Line[], key: string, on: boolean): Mail {
  const now = findLine(m.body, l); if (on === !!now?.kept.has(key)) return m
  const keep = (p: Part) => (p.key === key ? on : !!now?.kept.has(p.key)), some = l.parts.some(keep) || !!now?.rest.length
  return { ...m, body: put(m.body, l, all, some ? text(l, keep, now?.kept, now?.rest) : '') }
}
/** Reprend les valeurs du profil, sans toucher à ce que le candidat a choisi ou ajouté. */
export function refresh(m: Mail, l: Line, all: Line[]): Mail { const now = findLine(m.body, l); return now ? { ...m, body: put(m.body, l, all, text(l, p => now.kept.has(p.key), undefined, now.rest)) } : m }

// Pièces annoncées dans le message ---------------------------------------------
const NAMES: Partial<Record<DocKind, [string, string, boolean?]>> = {
  cv: ['mon CV', 'CV'], lettre: ['ma lettre de motivation', 'cover letter'], licence: ['ma licence', 'licence'], medical: ['mon certificat médical', 'medical certificate'], carnet: ['mon carnet de vol', 'logbook'], mcc: ['mon attestation MCC', 'MCC certificate'], uprt: ['mon attestation UPRT', 'UPRT certificate'],
  atpl: ['mes résultats ATPL théorique', 'ATPL theory results', true], passeport: ['mon passeport', 'passport'], ecole: ['le rapport de mon école', 'training report'], anglais: ["mon attestation de niveau d'anglais", 'English proficiency certificate'], diplome: ['mon diplôme', 'diploma'], heures: ["mon attestation d'heures", 'flight hours certificate'],
  qualification: ['ma qualification de type', 'type rating'], incident: ['mon attestation sans accident ni incident', 'accident-free statement'], recommandation: ['mes lettres de recommandation', 'recommendation letters', true], travail: ['mon permis de travail', 'work permit'], casier: ['mon casier judiciaire', 'criminal record check'], photo: ["ma photo d'identité", 'ID photo'],
}
const ORDER = Object.keys(NAMES) as DocKind[], MOST = 5
/** La phrase qui annonce les pièces jointes. Rien à joindre : pas de phrase. */
export function attachedLine(docs: DocKind[], files: number, lang: Lang): string {
  const i = lang === 'fr' ? 0 : 1, kinds = ORDER.filter(k => docs.includes(k)), named = kinds.length + (files ? 1 : 0) > MOST ? kinds.slice(0, MOST - 1) : kinds, more = docs.length - named.length + files, n = docs.length + files
  if (!n) return ''
  const others = more === 0 ? '' : lang === 'fr' ? (named.length ? (more > 1 ? `${more} autres documents` : 'un autre document') : more > 1 ? `${more} documents` : 'un document') : named.length ? (more > 1 ? `${more} other documents` : 'another document') : more > 1 ? `${more} documents` : 'one document'
  const list = [...named.map(k => NAMES[k]![i] as string), ...(others ? [others] : [])], joined = list.length > 1 ? `${list.slice(0, -1).join(', ')} ${lang === 'fr' ? 'et' : 'and'} ${list.at(-1)}` : list[0], many = n > 1 || !!NAMES[named[0]]?.[2]
  return lang === 'fr' ? `Vous trouverez ${joined} en ${many ? 'pièces jointes' : 'pièce jointe'}.` : `${named.length ? 'My ' : ''}${named.length ? joined : joined[0].toUpperCase() + joined.slice(1)} ${many ? 'are' : 'is'} attached.`
}
const SAID: Record<Lang, RegExp> = { fr: /Vous trouverez ([^.\n]+) en pièces? jointes?\./, en: /(?:My |(?=One document|\d+ documents))([^.\n]+?) (?:is|are) attached\./ }
const KNOWN: Record<Lang, Set<string>> = { fr: new Set(ORDER.map(k => NAMES[k]![0])), en: new Set(ORDER.map(k => NAMES[k]![1])) }
const COUNT = /^(un|one|another|\d+)( autres?| other)? documents?$/i
/** La phrase du site, si elle est encore là. Une phrase écrite par le candidat n'est jamais touchée. */
function said(body: string): { lang: Lang; text: string } | null {
  for (const lang of ['fr', 'en'] as const) { const m = body.match(SAID[lang]); if (m && m[1].split(/, | et | and /).every(x => KNOWN[lang].has(x) || COUNT.test(x))) return { lang, text: m[0] } }
  return null
}
/** Change les pièces jointes, et la phrase du message qui les annonce. */
export function setDocs(m: Mail, docs: DocKind[], files: string[], lang: Lang): Mail {
  const was = said(m.body), empty = !m.docs.length && !m.files?.length, say = attachedLine(docs, files.length, was?.lang ?? lang); let body = m.body
  if (was) body = say ? body.replace(was.text, () => say) : tidy(body.replace(was.text, '').replace(/[ \t]+$/gm, '').replace(/ {2,}/g, ' '))
  else if (empty && say) { const parts = body.split('\n\n'), at = parts.length > 2 ? 1 : 0; parts[at] = at ? `${parts[at]} ${say}` : `${parts[at]}\n\n${say}`; body = parts.join('\n\n') }
  const { files: _, ...rest } = m
  return { ...rest, body, docs, ...(files.length && { files }) }
}
/** Pièces dont le message parle alors qu'elles ne sont pas jointes. */
export function promised(m: Mail): DocKind[] {
  const body = m.body.replace(said(m.body)?.text ?? '', ''), talk = (r: RegExp) => r.test(body)
  return ([['cv', /\b(CV|curriculum|resume)\b/i], ['lettre', /lettre de motivation|cover letter/i]] as [DocKind, RegExp][]).filter(([k, r]) => !m.docs.includes(k) && talk(r)).map(([k]) => k)
}
/** Applique à un e-mail les cases cochées sur un autre, même écrit dans l'autre langue. Les phrases du candidat restent. */
export function copyChoices(from: Mail, fromLines: Line[], to: Mail, toLines: Line[], toLang: Lang): Mail {
  let m = to
  for (const l of toLines) {
    const src = fromLines.find(x => x.key === l.key), f = src && findLine(from.body, src)
    if (!f) { m = setLine(m, l, toLines, false); continue }
    for (const p of l.parts) m = setPart(m, l, toLines, p.key, f.kept.has(p.key))
    if (!findLine(m.body, l)) m = setLine(m, l, toLines, true)
  }
  return setDocs(m, from.docs, from.files ?? [], toLang)
}
