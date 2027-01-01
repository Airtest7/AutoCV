import { extractText, extractTextItems, getDocumentProxy } from 'unpdf'
import { findAircraft } from './aircraft'
import { hoursFrom, textLines, type Cell, type Line } from './hours'
import type { DocKind, HourRow, Profile, Rating, TypeRating } from './types'

export async function pdfText(data: Buffer) {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(data))
    return (await extractText(pdf, { mergePages: true })).text
  } catch { return '' }
}

type Item = Awaited<ReturnType<typeof extractTextItems>>['items'][number]
/** Morceaux d'une même ligne, séparés là où il y a un vrai blanc. */
function pageLines(page: Item, p = 0): Line[] {
  const rows: { y: number; size: number; items: Item }[] = []
  for (const it of page.filter(i => i.str.trim())) { const size = it.fontSize || 10, row = rows.find(r => Math.abs(r.y - it.y) < Math.min(r.size, size) * .45); if (row) row.items.push(it); else rows.push({ y: it.y, size, items: [it] }) }
  return rows.sort((a, b) => b.y - a.y).map(({ items, size, y }) => {
    const line: Cell[] = []
    for (const it of items.sort((a, b) => a.x - b.x)) { const last = line.at(-1), gap = last ? it.x - last.x - last.w : Infinity; if (last && gap < size * .9) { last.text += (gap > size * .12 ? ' ' : '') + it.str.trim(); last.w = it.x + it.width - last.x } else line.push({ x: it.x, w: it.width, text: it.str.trim(), y, s: it.fontSize || size, p }) }
    return line
  })
}
/** Texte et mise en page d'un PDF, page par page. */
export async function pdfPages(data: Buffer): Promise<{ text: string; lines: Line[] }[]> {
  let texts: string[]
  try { texts = (await extractText(await getDocumentProxy(new Uint8Array(data)), { mergePages: false })).text.map(x => x.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n')) } catch { return [] }
  if (!texts.some(t => t.trim())) return texts.map(text => ({ text, lines: [] }))
  try { const { items } = await extractTextItems(new Uint8Array(data)); return texts.map((text, i) => ({ text, lines: pageLines(items[i] ?? [], i) })) } catch { return texts.map(text => ({ text, lines: textLines(text) })) }
}
/** Le même, pour toute la pièce. */
export async function pdfRead(data: Buffer): Promise<{ text: string; lines: Line[] }> {
  const pages = await pdfPages(data)
  return { text: pages.map(p => p.text).join('\n'), lines: pages.flatMap(p => p.lines) }
}

/** Type réel du fichier d'après ses premiers octets, quel que soit son nom. */
export function sniff(d: Buffer) {
  if (d.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf'
  if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return 'image/jpeg'
  if (d.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  return null
}

export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const NAME_RULES: [DocKind, RegExp][] = [
  ['incident', /incident|accident/], ['casier', /casier|criminal|police (check|certificate)/], ['travail', /\bvisa\b|permis de travail|work permit|titre de sejour/],
  ['qualification', /type rating|qualification de type/], ['heures', /attestation.*heures|hours? (certificate|statement)/], ['photo', /photo d ?identite|passport photo|\bportrait\b/],
  ['recommandation', /recommand|recommend|reference/], ['lettre', /motivation|cover|\blm\b|lettre/], ['ecole', /school|ecole|head of training|\bht\b.*report|rapport|training report/],
  ['cv', /\bcv\b|curriculum|resume/], ['medical', /medical|\bmed\b|classe? ?1|class ?1/], ['uprt', /uprt/], ['mcc', /\bmcc\b|\baps\b|\bjoc\b/],
  ['carnet', /carnet|log ?book/], ['atpl', /atpl/], ['anglais', /toeic|toefl|ielts|fcl ?055|english|anglais|\belp\b/], ['passeport', /passe?port/],
  ['diplome', /diplome|degree|\bbac\b|bachelor|master/], ['licence', /licen[cs]e|\bcpl\b|\bfcl\b/],
]
// Un CV parle de plusieurs choses à la fois et donne une adresse e-mail. Il cite aussi le médical ou la licence, donc on le cherche avant eux.
const CV_TOPICS = [/experience|employment|parcours|career/, /formation|education|training|diplome/, /flight (time|hours|experience)|heures de vol|total time|\btt\b|hours|\bheures\b/, /langues?\b|languages?\b/, /licen[cs]es?|certificates|qualifications|ratings/, /competences|skills|interets|interests|references|profil\b|profile|summary|objective/]
export const looksLikeCv = (t: string) => {
  const topics = CV_TOPICS.filter(r => r.test(t)).length
  if (topics >= 4 || (topics >= 3 && /[\w.+-]+@[\w-]+\.\w/.test(t))) return true
  // Un CV de pilote réduit à l'essentiel : sa licence et ses heures détaillées. Une licence n'a pas d'heures, un carnet se nomme lui-même.
  if (/log ?book|carnet de vol/.test(t) || !/licen[cs]e|\b(?:atpl?|cpl|mpl)\b|airline transport|commercial pilot/.test(t)) return false
  const h = hoursFrom(textLines(t)); return [h.totalHours, h.picHours, ...Object.values(h.totals ?? {}), ...Object.values(h.extras ?? {}), ...(h.types ?? [])].filter(x => x != null).length >= 4
}
/** Type annoncé par le nom du fichier. */
export const nameKind = (filename: string): DocKind | undefined => { const name = plain(filename).replace(/\.\w+$/, '').replace(/[_\-.]+/g, ' '); return NAME_RULES.find(([, r]) => r.test(name))?.[0] }

/** Date écrite en chiffres, au format AAAA-MM-JJ. Vide si elle n'existe pas. */
export const iso = (s: string) => {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/) ?? s.match(/^(\d{1,2})[./ -](\d{1,2})[./ -](\d{4})$/)
  if (!m) return ''
  const [y, mo, d] = m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]], t = new Date(Date.UTC(+y, +mo - 1, +d))
  return t.getUTCMonth() === +mo - 1 && t.getUTCDate() === +d ? `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}` : ''
}
const MONTHS: [string, number][] = [['jan', 1], ['fe[bv]', 2], ['mar', 3], ['a[pv][rv]', 4], ['ma[iy]', 5], ['jun|juin', 6], ['jul|juil', 7], ['aug|aou', 8], ['sep', 9], ['oct', 10], ['nov', 11], ['dec', 12]]
/** Toutes les dates d'un texte sans accents, et leur place. */
export function datesIn(t: string): { at: number; date: string }[] {
  const out: { at: number; date: string }[] = []
  for (const m of t.matchAll(/\b(\d{4}-\d{2}-\d{2}|\d{1,2} ?[./-] ?\d{1,2} ?[./-] ?\d{4}|\d{1,2} \d{1,2} \d{4})\b/g)) { const date = iso(m[1].replace(/ ?([./-]) ?/g, '$1')); if (date) out.push({ at: m.index, date }) }
  for (const m of t.matchAll(/\b(\d{1,2})[ .-]{0,2}([a-z]{3,9})\.?[ .-]{0,2}(\d{4})\b/g)) { const mo = MONTHS.find(([r]) => new RegExp(`^(?:${r})`).test(m[2]))?.[1], date = mo ? iso(`${m[1]}/${mo}/${m[3]}`) : ''; if (date) out.push({ at: m.index, date }) }
  return out.sort((a, b) => a.at - b.at)
}
const AUTHORITY: [string, string][] = [['EASA', '\\beasa\\b|part.?fcl|\\bdgac\\b|\\blba\\b'], ['UK CAA', '\\buk ?-?caa\\b|uk part.?fcl|\\buk atpl|\\buk cpl'], ['FAA', '\\bfaa\\b'], ['Transports Canada', 'transport canada|transports canada|\\btcca\\b'], ['CASA', '\\bcasa\\b(?! ?\\d)'], ['CAA NZ', 'caa ?nz|nzcaa|new zealand caa'], ['GCAA', '\\bgcaa\\b'], ['GACA', '\\bgaca\\b'], ['QCAA', '\\bqcaa\\b'], ['SACAA', '\\bsacaa\\b'],
  ['DGCA (Inde)', 'dgca'], ['CAAS', '\\bcaas\\b'], ['HKCAD', 'hkcad|hong kong cad'], ['CAAC', '\\bcaac\\b'], ['JCAB', '\\bjcab\\b'], ['KOCA', '\\bkoca\\b'], ['CAAT', '\\bcaat\\b'], ['CAAP', '\\bcaap\\b'], ['CAAM', '\\bcaam\\b'], ['CAAV', '\\bcaav\\b'], ['ANAC (Brésil)', '\\banac\\b'], ['AFAC', '\\bafac\\b']]
const RATING: [Rating, string][] = [['sepLand', '\\bsep ?\\(?(?:land|terre|l\\b)|\\basel\\b|single.?engine land'], ['sepSea', '\\bsep ?\\(?(?:sea|mer|s\\b)|\\bases\\b|single.?engine sea|seaplane rating|qualification hydravion'], ['mepLand', '\\bmep ?\\(?(?:land|terre|l\\b)|\\bamel\\b|multi.?engine land'], ['mepSea', '\\bames\\b|multi.?engine sea'], ['night', 'night rating|qualification (?:de )?vol de nuit|\\bvfr nuit|\\bvfr night'],
  ['pbn', '\\bpbn\\b'], ['fi', '\\bfi ?\\(a\\)|\\bcfi\\b|flight instructor (?:rating|certificate)|certified flight instructor|qualification (?:d.)?instructeur'], ['iri', '\\biri\\b|\\bcfii\\b'], ['cri', '\\bcri\\b|\\bmei\\b'], ['tri', '\\btri ?\\(?a?\\)?\\b(?!.?reacteur)'], ['sfi', '\\bsfi\\b'], ['aerobatic', 'aerobatic rating|qualification voltige'], ['tailwheel', 'tail ?wheel|train classique|tail.?dragger'], ['mountain', 'mountain rating|qualification montagne'], ['tow', 'towing rating|banner tow|glider tow|remorquage'], ['drop', 'largage|parachut|skydiv|jump pilot']]
const LANGS: [string, string][] = [['en', 'anglais|english'], ['fr', 'francais|french'], ['de', 'allemand|german|deutsch'], ['es', 'espagnol|spanish|castellano'], ['it', 'italien|italian'], ['pt', 'portugais|portuguese'], ['nl', 'neerlandais|dutch'], ['pl', 'polonais|polish'], ['ar', 'arabe|arabic'], ['ru', 'russe|russian'], ['zh', 'chinois|chinese|mandarin'], ['ja', 'japonais|japanese']]
const NATION: [string, string][] = [['FR', 'fran[c]aise?|french|france'], ['US', 'americaine?|american|united states|usa|us\\b'], ['GB', 'britannique|british|united kingdom|uk\\b'], ['BE', 'belge|belgian|belgi'], ['CH', 'suisse|swiss'], ['DE', 'allemande?|german'], ['ES', 'espagnole?|spanish'], ['IT', 'italien|italian'], ['PT', 'portugais|portuguese'], ['NL', 'neerlandais|dutch'], ['IE', 'irlandais|irish'], ['CA', 'canadien|canadian'], ['AU', 'australien|australian'], ['NZ', 'new zealand|neo.?zelandais'], ['IN', 'indien|indian'], ['SG', 'singapour|singaporean'], ['MY', 'malaisien|malaysian'], ['ID', 'indonesien|indonesian'], ['PH', 'philippin|filipino'], ['TH', 'thai'], ['VN', 'vietnam'], ['JP', 'japonais|japanese'], ['KR', 'coreen|korean|south korean'], ['CN', 'chinois|chinese'], ['AE', 'emirien|emirati'], ['MA', 'marocaine?|moroccan'], ['TN', 'tunisien|tunisian'], ['DZ', 'algerien|algerian'], ['BR', 'bresilien|brazilian'], ['MX', 'mexicain|mexican'], ['ZA', 'sud.?africain|south african'], ['KE', 'kenyane?|kenyan'], ['GR', 'grec|greek'], ['PL', 'polonais|polish'], ['SE', 'suedois|swedish'], ['NO', 'norvegien|norwegian'], ['DK', 'danois|danish'], ['FI', 'finlandais|finnish'], ['AT', 'autrichien|austrian'], ['TR', 'turque?|turkish']]
/** Prénom et nom, quand le CV commence par eux. */
function nameFrom(raw: string): Partial<Profile> {
  const line = raw.split('\n').map(l => l.trim()).filter(l => l && !/^(curriculum|cv|resume|résumé)\b/i.test(l))[0]?.replace(/^(mr|mrs|ms|mme|m\.|capt(ain)?\.?|f\/?o)\s+/i, '') ?? ''
  const words = line.split(/\s+/)
  if (words.length < 2 || words.length > 4 || !words.every(w => /^\p{Lu}[\p{L}'’-]*\.?$/u.test(w)) || /pilot|officer|captain|licen|profil|contact|experience|airline|aviation|commandant|copilote/i.test(line)) return {}
  const caps = words.filter(w => !/^\p{Lu}\.?$/u.test(w) && w === w.toUpperCase()), nice = (w: string) => w.toLowerCase().replace(/(^|[-'’])\p{L}/gu, c => c.toUpperCase())
  // « MARTIN Léa » et « Léa MARTIN » : le nom est en capitales.
  const last = caps.length && caps.length < words.filter(w => !/^\p{Lu}\.?$/u.test(w)).length ? caps : words.slice(1).filter(w => !/^\p{Lu}\.?$/u.test(w)), first = words.filter(w => !last.includes(w) && !/^\p{Lu}\.?$/u.test(w))
  return first.length ? { firstName: first.map(nice).join(' '), lastName: last.map(w => (w === w.toUpperCase() ? nice(w) : w)).join(' ') } : {}
}

/** Le nom est écrit en plus gros que le reste, même quand le CV commence par une colonne « Contact ». L'adresse e-mail le confirme. */
function nameIn(lines: Line[], email?: string): Partial<Profile> | null {
  const cells = lines.flat().filter(c => (c.p ?? 1) === (lines.flat()[0]?.p ?? 1)), sizes = cells.flatMap(c => c.s ?? []); if (sizes.length < 8) return null
  const glue = (s: string) => (/^\S(?: \S){2,}(?: {2,}\S(?: \S)+)*$/.test(s) ? s.split(/ {2,}/).map(w => w.replace(/ /g, '')).join(' ') : s), big = Math.max(...sizes), body = [...sizes].sort((a, b) => a - b)[sizes.length >> 1]
  const top = cells.filter(c => (c.s ?? 0) >= big * .92 && big > body * 1.25).map(c => glue(c.text)), box = plain(email?.split('@')[0] ?? '').replace(/[^a-z]+/g, '')
  const known = (p: Partial<Profile>) => p.lastName && box.length > 3 && plain(p.lastName).split(/[^a-z]+/).some(w => w.length > 2 && box.includes(w))
  const all = [...(top.length === 2 || top.length === 3 ? [top.join(' ')] : []), ...top, ...cells.slice(0, 30).map(c => glue(c.text))].map(nameFrom).filter(p => p.lastName)
  return all.find(known) ?? (top.length ? top.map(nameFrom).find(p => p.lastName) ?? (top.length < 4 && nameFrom(top.join(' ')).lastName ? nameFrom(top.join(' ')) : null) : null)
}
/** Lit dans un CV ce qui est écrit noir sur blanc. Ne déduit jamais une réponse négative. */
export function readCv(raw: string, lines: Line[] = textLines(raw)): Partial<Profile> {
  const t = plain(raw).replace(/[ \t\u00a0\u202f]+/g, ' ')
  const out: Partial<Profile> = {}
  const email = raw.match(/[\w.+-]+@[\w-]+\.[\w.-]+\w/)?.[0]; if (email) out.email = email
  const phone = raw.match(/\+\d[\d ().-]{7,17}\d|\b0\d(?:[ .-]?\d{2}){4}\b/)?.[0]; if (phone) out.phone = phone.trim()
  Object.assign(out, nameIn(lines, email) ?? nameFrom(raw))
  const faa = /\bfaa\b|airline transport pilot|commercial pilot certificate|airmen|\b(?:first|second|third).class medical|\b[as]{1,2}[em][ls]\b/.test(t)
  const authority = AUTHORITY.find(([, r]) => new RegExp(`(?:${r})`).test(t))?.[0] ?? (faa ? 'FAA' : null)
  // « ATPL théorique », « frozen ATPL » et « ATP written » ne sont pas une licence ATPL.
  const atpl = /\batpl\b(?! ?\(?(?:a\))? ?(?:theor|frozen|gele|subject|exam|credit|knowledge))(?<!(?:frozen|theorie|theory|theorique) atpl)|airline transport pilot(?! (?:written|knowledge|theor))|\batp\b(?= ?(?:certificate|multi|mel|amel|,|\n|-|\/|$))/.test(t)
  const type = atpl && !/\bcpl\b|commercial pilot/.test(t) ? 'ATPL' : /\bcpl\b|commercial pilot (?:licen[cs]e|certificate)|commercial pilot,|licence de pilote professionnel/.test(t) ? 'CPL' : /\bmpl\b|multi.?crew pilot licen/.test(t) ? 'MPL' : atpl ? 'ATPL' : null
  if (type && authority) out.licences = [{ type, authority }]
  if (/\b(me ?\/? ?ir|ir ?\/? ?me|ir ?\/? ?mep?|mep ?\/? ?ir|ir ?\(?me\)?|ir ?\(a\)[ /-]{0,3}me)\b|multi.?engine instrument|instrument.{0,12}multi.?engine|\bamel\b[^\n]{0,40}instrument|instrument (?:rating|airplane)[^\n]{0,40}\bamel\b|multi.?engine land[^\n]{0,20}instrument|instrument (?:rating|airplane)[^\n]{0,40}multi.?engine land/.test(t)) out.ir = 'me'
  else if (/\b(se ?\/? ?ir|ir ?\/? ?sep?|ir ?\(a\)[ /-]{0,3}se)\b|single.?engine instrument/.test(t) || (/\binstrument (?:rating|airplane)\b/.test(t) && !/multi.?engine|\bamel\b|\bmep\b/.test(t))) out.ir = 'se'
  if (/atpl ?(\(a\) )?(theor|frozen|gele|subjects|exams)|frozen atpl|atpl gele|theorie atpl|atp (?:written|knowledge)|atp.?ctp/.test(t)) out.atplTheory = true
  if (/\buprt\b/.test(t)) out.uprt = true
  if (/\baps\b/.test(t)) out.mcc = 'aps'; else if (/\bmcc\b|multi.?crew co.?operation/.test(t)) out.mcc = 'mcc'
  const med = t.match(/(?:medical|medecin|medicale?)[^\n]{0,20}class(?:e)? ?([123])|class(?:e)? ?([123])[^\n]{0,20}(?:medical|medicale)/), ord = t.match(/\b(first|second|third|1st|2nd|3rd).class[^\n]{0,6}(?:medical|faa)/)
  const cls = med?.[1] ?? med?.[2] ?? (ord && { f: '1', '1': '1', s: '2', '2': '2', t: '3', '3': '3' }[ord[1][0]])
  if (cls) out.medical = { cls: cls as '1', expires: '', expiresSingle: '', limits: [] }
  const average = t.match(/atpl[^\n]{0,40}(?:moyenne|average|avg)[^\d\n]{0,12}(\d{2,3}(?:[.,]\d{1,2})?) ?%/)?.[1]; if (average && Number(average.replace(',', '.')) <= 100) out.atplAverage = Number(average.replace(',', '.'))
  // « IR/ME valide jusqu'au 30/06/2027 » : la date va au sujet cité juste avant elle.
  for (const { at, date } of datesIn(t)) {
    const before = t.slice(Math.max(0, at - 80), at).split('\n').at(-1)!; if (!/(?:valid\w*|valable|expir\w*|jusqu.{0,4}|until|\bexp\b)[^\d]{0,14}$/.test(before)) continue
    // 04/07 n'a pas le même sens en Europe et aux États-Unis : dans le doute, rien.
    const raw = t.slice(at, at + 12).match(/^(\d{1,2})[./ -](\d{1,2})[./ -]/); if (authority === 'FAA' && raw && raw[1] !== raw[2]) continue
    const [topic] = [['medical', /medical|class(?:e)? ?[12]\b/g], ['ir', /\bir\b|\bir ?\(|instrument/g], ['english', /anglais|english|oaci|icao|fcl.?055/g]].map(([k, r]) => [k, [...before.matchAll(r as RegExp)].at(-1)?.index ?? -1] as const).sort((a, b) => b[1] - a[1])
    if (topic[1] < 0) continue
    if (topic[0] === 'medical' && out.medical) out.medical.expires ||= date; else if (topic[0] === 'ir' && out.ir) out.irExpires ??= date; else if (topic[0] === 'english') out.englishExpires ??= date
  }
  if (/\b(integrated|integree?)\b|part 141/.test(t)) out.training = 'integrated'; else if (/\b(modular|modulaire)\b/.test(t)) out.training = 'modular'
  const ratings = RATING.filter(([, r]) => new RegExp(`(?:${r})`).test(t)).map(([k]) => k); if (ratings.length) out.ratings = ratings
  const born = t.match(/(?:date of birth|birth ?date|\bd\.?o\.?b\b|nee? le|date de naissance|born(?: on)?)[^\d\n]{0,6}(\d{1,2}[./ -]\d{1,2}[./ -]\d{4}|\d{4}-\d{2}-\d{2})/)?.[1]
  // 04/07/1999 est le 4 juillet en Europe, le 7 avril aux États-Unis : dans le doute, on laisse vide.
  if (born) { const [d, m] = born.split(/[./ -]/).map(Number); if (!(authority === 'FAA' && d <= 12 && m <= 12 && d !== m && !/^\d{4}/.test(born))) { const v = authority === 'FAA' && m > 12 && d <= 12 ? iso(born.replace(/^(\d+)([./ -])(\d+)/, '$3$2$1')) : iso(born); if (v) out.birthDate = v } }
  const nat = t.match(/(?:nationalit(?:y|e)|citizenship|citizen of)[ :]{1,4}([a-z ]{4,30})/)?.[1] ?? (/\bu\.?s\.? citizen\b/.test(t) ? 'american' : ''), who = NATION.find(([, r]) => new RegExp(`^(?:${r})`).test(nat.trim())); if (who) out.nationalities = [who[0]]
  const languages: Record<string, number> = {}
  for (const [code, names] of LANGS) {
    const m = t.match(new RegExp(String.raw`(?:${names})[^\d\n]{0,25}(?:niveau|level|icao|oaci|elp|fcl ?055)[^\d\n]{0,12}([4-6])\b`)) ?? t.match(new RegExp(String.raw`(?:icao|oaci|elp)[^\d\n]{0,12}(?:level|niveau)? ?([4-6])[^\d\n]{0,6}(?:${names})`)); if (m) languages[code] = Number(m[1])
  }
  const elp = t.match(/(?:english language proficiency|\belp\b|icao english)[^\d\n]{0,12}([4-6])\b/)?.[1]; if (elp) languages.en ??= Number(elp)
  if (Object.keys(languages).length) out.languages = languages
  return { ...out, ...hoursFrom(lines) }
}

/** Heures d'un texte sans mise en page. Avec un PDF ou une image, passer les lignes et leurs colonnes à hoursFrom. */
export const readHours = (raw: string) => hoursFrom(textLines(raw))

const empty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)
/**
 * Complète le profil. Une valeur saisie par le candidat n'est jamais écrasée ;
 * une valeur lue dans une ancienne pièce est remplacée par la plus récente, sauf si l'ancienne fait davantage foi.
 */
const RANK: Partial<Record<DocKind, number>> = { carnet: 3, licence: 3, medical: 3, passeport: 3, heures: 2, mcc: 2, uprt: 2, atpl: 2, anglais: 2, qualification: 2 }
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
    } else if (k === 'types') {
      // Les qualifications s'ajoutent ; une heure manquante se complète, une heure saisie reste.
      if (p.types && !p.types.length && !('types' in p.sources)) continue
      const list = structuredClone(p.types ?? []), key = (n: string) => findAircraft(n)?.name ?? n.toUpperCase().replace(/[^A-Z0-9]/g, ''), mine = 'types' in p.sources && (RANK[source?.kind ?? 'cv'] ?? 1) >= (RANK[p.sources.types.kind] ?? 1)
      let changed = false
      for (const t of v as TypeRating[]) {
        const old = list.find(x => key(x.name) === key(t.name))
        if (!old) { list.push(t); changed = true; continue }
        for (const f of ['pic', 'sic', 'total'] as const) if (t[f] && t[f] !== old[f] && (!old[f] || mine)) { old[f] = t[f]; changed = true }
      }
      if (changed) { next.types = list; filled.push('types'); if (source) next.sources.types = source }
    } else if (k === 'extras' || k === 'totals' || k === 'languages' || k === 'medical') { for (const [c, n] of Object.entries(v)) put(`${k}.${c}`, next[k], c, n) }
    else put(k, next, k, v)
  }
  return { profile: next, filled }
}
