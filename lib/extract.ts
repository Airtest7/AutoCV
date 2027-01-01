import { extractText, getDocumentProxy } from 'unpdf'
import { HOUR_ROWS, type DocKind, type Extra, type HourRow, type Profile } from './types'

export async function pdfText(data: Buffer) {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(data))
    return (await extractText(pdf, { mergePages: true })).text
  } catch { return '' }
}

/** Type réel du fichier d'après ses premiers octets, quel que soit son nom. */
export function sniff(d: Buffer) {
  if (d.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf'
  if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return 'image/jpeg'
  if (d.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  return null
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const NAME_RULES: [DocKind, RegExp][] = [
  ['incident', /incident|accident/], ['casier', /casier|criminal|police (check|certificate)/], ['travail', /\bvisa\b|permis de travail|work permit|titre de sejour/],
  ['qualification', /type rating|qualification de type/], ['heures', /attestation.*heures|hours? (certificate|statement)/], ['photo', /photo d ?identite|passport photo|\bportrait\b/],
  ['recommandation', /recommand|recommend|reference/], ['lettre', /motivation|cover|\blm\b|lettre/], ['ecole', /school|ecole|head of training|\bht\b.*report|rapport|training report/],
  ['cv', /\bcv\b|curriculum|resume/], ['medical', /medical|\bmed\b|classe? ?1|class ?1/], ['uprt', /uprt/], ['mcc', /\bmcc\b|\baps\b|\bjoc\b/],
  ['carnet', /carnet|log ?book/], ['atpl', /atpl/], ['anglais', /toeic|toefl|ielts|fcl ?055|english|anglais|\belp\b/], ['passeport', /passe?port/],
  ['diplome', /diplome|degree|\bbac\b|bachelor|master/], ['licence', /licen[cs]e|\bcpl\b|\bfcl\b/],
]
const TEXT_RULES: [DocKind, RegExp][] = [
  ['lettre', /(madame|monsieur|dear (sir|madam|hiring|recruit))[\s\S]{100,}(sinceres|cordialement|sincerely|regards|disposition)/],
  ['medical', /medical certificate|certificat medical/], ['uprt', /upset prevention/], ['mcc', /certificate[\s\S]{0,200}multi.?crew cooperation/],
  ['cv', /experience[\s\S]*(formation|education|competences|skills)|(formation|education)[\s\S]*experience/], ['passeport', /passport|passeport/],
  ['atpl', /air law[\s\S]*meteorology/], ['licence', /flight crew licen[cs]e|licence de pilote/],
]
export function classify(filename: string, text: string): DocKind {
  const name = plain(filename).replace(/\.\w+$/, '').replace(/[_\-.]+/g, ' ')
  return NAME_RULES.find(([, r]) => r.test(name))?.[0] ?? TEXT_RULES.find(([, r]) => r.test(plain(text)))?.[0] ?? 'autre'
}

/** Lit dans un CV ce qui est écrit noir sur blanc. Ne déduit jamais une réponse négative. */
export function readCv(raw: string): Partial<Profile> {
  const t = plain(raw).replace(/[ \t\u00a0\u202f]+/g, ' ')
  const out: Partial<Profile> = {}
  const num = (r: RegExp) => { const m = t.match(r); return m ? Number(m[1].replace(/[ .,](?=\d{3}\b)/g, '').replace(/[.,]\d+$/, '')) : null }
  const email = raw.match(/[\w.+-]+@[\w-]+\.[\w.-]+\w/)?.[0]; if (email) out.email = email
  const phone = raw.match(/\+\d[\d ().-]{7,17}\d|\b0\d(?:[ .-]?\d{2}){4}\b/)?.[0]; if (phone) out.phone = phone.trim()
  const N = String.raw`(\d{1,2}[ .,]\d{3}|\d{2,5})`, H = String.raw` ?(?:h\b|hrs?\b|heures?\b|hours?\b)`
  const total = num(new RegExp(String.raw`(?:total(?:es?)?(?: (?:time|flight time|flight hours|hours|heures|de vol))*|heures de vol|flight hours) ?:? ?${N}`)) ?? num(new RegExp(`${N}${H} (?:de vol|total|au total|of flight)`))
  if (total) out.totalHours = total
  const pic = num(new RegExp(String.raw`(?:\bpic\b|\bcdb\b|commandant de bord|pilot in command) ?(?:time|hours)? ?:? ?${N}`)) ?? num(new RegExp(`${N}${H} (?:de |en |as |of )?(?:pic|cdb|commandant de bord)`))
  if (pic) out.picHours = pic
  const type = /\batpl\b(?! ?\(?(?:a\))? ?(?:theor|frozen|gele))(?<!frozen atpl)/.test(t) && !/\bcpl\b/.test(t) ? 'ATPL' : /\bcpl\b/.test(t) ? 'CPL' : /\bmpl\b/.test(t) ? 'MPL' : null
  const authority = /\beasa\b/.test(t) ? 'EASA' : /\buk caa\b/.test(t) ? 'UK CAA' : /\bfaa\b/.test(t) ? 'FAA' : /\bcasa\b/.test(t) ? 'CASA' : null
  if (type && authority) out.licences = [{ type, authority }]
  if (/\b(me ?\/? ?ir|ir ?\/? ?me|ir ?\/? ?mep?)\b|multi.?engine instrument/.test(t)) out.ir = 'me'
  else if (/\b(se ?\/? ?ir|ir ?\/? ?sep?)\b|single.?engine instrument/.test(t)) out.ir = 'se'
  if (/atpl ?(\(a\) )?(theor|frozen|gele)|frozen atpl|atpl gele/.test(t)) out.atplTheory = true
  if (/\buprt\b/.test(t)) out.uprt = true
  if (/\baps\b/.test(t)) out.mcc = 'aps'; else if (/\bmcc\b/.test(t)) out.mcc = 'mcc'
  if (/(medical|medecin)[^\n]{0,20}class(e)? ?1|class(e)? ?1[^\n]{0,20}medical/.test(t)) out.medical = { cls: '1', expires: '', expiresSingle: '', limits: [] }
  if (/\b(integrated|integree?)\b/.test(t)) out.training = 'integrated'; else if (/\b(modular|modulaire)\b/.test(t)) out.training = 'modular'
  const languages: Record<string, number> = {}
  for (const [code, names] of [['en', 'anglais|english'], ['fr', 'francais|french'], ['de', 'allemand|german|deutsch'], ['es', 'espagnol|spanish|castellano']]) {
    const m = t.match(new RegExp(String.raw`(?:${names})[^\d\n]{0,25}(?:niveau|level|icao|oaci|fcl ?055)[^\d\n]{0,12}([4-6])\b`)); if (m) languages[code] = Number(m[1])
  }
  if (Object.keys(languages).length) out.languages = languages
  return { ...out, ...readHours(raw) }
}

const HOUR_LABELS: [string, string][] = [
  ['total', 'total(?: flight)? (?:time|hours)|total time of flight|grand total|total general|heures totales|temps total'], ['pic', 'pilot.?in.?command|\\bpic\\b|commandant de bord|\\bcdb\\b'],
  ['sep', '\\bsep\\b(?: ?\\(?land\\)?)?|single.?engine(?: piston)?|monomoteurs?(?: piston)?'], ['mep', '\\bmep\\b(?: ?\\(?land\\)?)?|multi.?engine(?: piston)?|multimoteurs?(?: piston)?'], ['set', '\\bset\\b|single.?engine turbine'],
  ['ifr', '\\bifr\\b|instrument(?: time| flight)?|\\bimc\\b'], ['night', 'night|nuit'], ['xc', 'cross.?country|\\bxc\\b|navigation'], ['multiCrew', 'multi.?(?:crew|pilot)|equipage multiple'],
  ['instructor', 'instructor|instructeur'], ['sim', '\\bfstd\\b|\\bfnpt(?: ?[i1l|]{1,2}\\b)?|\\bffs\\b|simulator|simulateur|synthetic'],
]
/** Heures écrites en toutes lettres à côté de leur nom : « MEP : 32:15 », « 45 h IFR ». Le reste est laissé de côté. */
export function readHours(raw: string): Pick<Partial<Profile>, 'totalHours' | 'picHours' | 'hours' | 'extras'> {
  const t = plain(raw).replace(/[ \t\u00a0\u202f]+/g, ' ')
  const N = String.raw`(\d{1,2}[ .,]\d{3}(?!\d)|\d{1,5})(?:[:h](\d{2})\b|[.,](\d{1,2})\b)?`
  const out: ReturnType<typeof readHours> = {}, hours: Profile['hours'] = {}, extras: Profile['extras'] = {}
  for (const [key, label] of HOUR_LABELS) {
    // Le nom puis la valeur, sinon la valeur suivie d'une unité puis le nom.
    const m = t.match(new RegExp(`(?:${label})(?: (?:time|hours|heures|flight|de vol))* ?(?::|=|-)? ?${N}(?! ?(?:%|/|-\\d|an|year|mois|month))`)) ?? t.match(new RegExp(`\\b${N} ?(?:h|hrs?|heures?|hours?)\\b (?:de |en |of |as |d')?(?:${label})`))
    if (!m) continue
    const n = Math.round((Number(m[1].replace(/[ .,]/g, '')) + (m[2] ? Number(m[2]) / 60 : m[3] ? Number(`0.${m[3]}`) : 0)) * 100) / 100
    // Une année ou un zéro n'est pas une expérience.
    if (!n || n > 40000 || (!m[2] && !m[3] && n >= 1990 && n <= 2035 && !/\d[ .,]\d{3}/.test(m[1]))) continue
    if (key === 'total') out.totalHours = n
    else if (key === 'pic') out.picHours = n
    else if (key in HOUR_ROWS) hours[key as HourRow] = { other: n }
    else extras[key as Extra] = n
  }
  if (Object.keys(hours).length) out.hours = hours
  if (Object.keys(extras).length) out.extras = extras
  return out
}

const empty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)
/**
 * Complète le profil. Une valeur saisie par le candidat n'est jamais écrasée ;
 * une valeur lue dans une ancienne pièce est remplacée par la plus récente, sauf si l'ancienne fait davantage foi.
 */
const RANK: Partial<Record<DocKind, number>> = { carnet: 3, licence: 3, medical: 3, heures: 2 }
export function mergeProfile(p: Profile, found: Partial<Profile>, source?: { name: string; kind: DocKind }) {
  const next: Profile = structuredClone(p), filled: string[] = []
  const put = (path: string, obj: any, key: string, v: unknown) => {
    if (empty(v) || !(empty(obj[key]) || (path in p.sources && (RANK[source?.kind ?? 'cv'] ?? 1) >= (RANK[p.sources[path].kind] ?? 1)))) return
    if (JSON.stringify(obj[key]) === JSON.stringify(v)) return
    obj[key] = v; filled.push(path); if (source) next.sources[path] = source
  }
  for (const [k, v] of Object.entries(found) as [keyof Profile, any][]) {
    if (k === 'hours') {
      // Une ligne déjà détaillée par le candidat n'est pas doublée par un total lu ailleurs.
      for (const [row, cols] of Object.entries(v)) { const own = Object.keys(p.hours[row as HourRow] ?? {}).some(c => !(`hours.${row}.${c}` in p.sources)); const rank = RANK[source?.kind ?? 'cv'] ?? 1; if (own || Object.entries(p.sources).some(([s, f]) => s.startsWith(`hours.${row}.`) && (RANK[f.kind] ?? 1) > rank)) continue; const to: any = {}; const before = filled.length; for (const [c, n] of Object.entries(cols as object)) put(`hours.${row}.${c}`, to, c, n); if (filled.length > before) next.hours[row as HourRow] = to }
    } else if (k === 'extras' || k === 'languages' || k === 'medical') { for (const [c, n] of Object.entries(v)) put(`${k}.${c}`, next[k], c, n) }
    else put(k, next, k, v)
  }
  return { profile: next, filled }
}
