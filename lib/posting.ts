import { findAircraft } from './aircraft'
import { EEA } from './geo'
import { hoursFrom, textLines } from './hours'
import { BOARD, isFactory, isSchool, verdict } from './judge'
import type { Criterion, Metric, Offer, Profile } from './types'

/** Une annonce telle que le site de la compagnie la publie, avant lecture. */
export type Raw = { title: string; url: string; text: string; place?: string; country?: string; posted?: string; until?: string }
export type Seat = 'fo' | 'captain' | 'cadet' | 'instructor' | 'pilot'
export type Employer = { name: string; code: string; country: string }

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç', uuml: 'ü', ouml: 'ö', auml: 'ä', szlig: 'ß', hellip: '…', ge: '≥', middot: '·', trade: '', reg: '', copy: '' }
const entities = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d, h, n) => (d || h ? String.fromCodePoint(Math.min(d ? Number(d) : parseInt(h, 16), 0x10ffff)) : ENTITIES[n.toLowerCase()] ?? all))
/** Texte d'une page ou d'un fragment HTML, une ligne par paragraphe ou par puce. Certains sites livrent leur HTML encodé deux fois. */
export function plainText(html: string): string {
  const s = /&lt;\/?(p|li|ul|div|br|strong|h\d)\b/i.test(html) ? entities(html) : html
  return entities(s.replace(/<(script|style|noscript|svg|head)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(?:br|\/p|\/li|\/h\d|\/div|\/tr|\/ul|\/ol|\/dt|\/dd|\/section)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/[\u00a0\u200b\t\r]/g, ' ').split('\n').map(l => l.replace(/ {2,}/g, ' ').trim()).filter(Boolean).join('\n')
}
const low = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").toLowerCase()

const ROLE = /\b(?:pilots?|co-?pilots?|first officers?|captains?|f\/o|second[- ]in[- ]command|pilot[- ]in[- ]command|copilotes?|pilotes?|officiers? pilotes?|commandants? de bord|flugkapitan|flugzeugfuhrer\w*|kapitan|pilot(?:in|en|innen)|berufspilot\w*|verkehrsflugzeug\w*|comandantes?|copilotos?|pilotos?|primer oficial|primi? ufficial[ei]|piloti|pilota|gezagvoerder|piloot|styrman\w*|kaptajn|kapteeni|(?:flight|flying|fixed[- ]wing|cfi|cfii|ground and flight) instructors?|instructeurs? (?:de vol|pilote|avion)|fluglehrer\w*|(?:type rating|synthetic flight) (?:instructors?|examiners?))\b/
/** Sigles qui, en minuscules, sont des mots ailleurs (« quản trị »). */
const SIGLE = /\b(?:TR[IE](?:\/TR[IE])?|SF[IE])\b/
// Ce qui porte un mot du métier sans être un poste de pilote d'avion.
const OTHER = /helico|rotor|rotary|\bas ?3[0356][0-9]\b|\bh ?1[2-7]\d\b|\br-?(?:22|44|66)\b|\bbell ?\d{3}\b|\bec ?1[2-7]\d\b|\baw ?1[0-8]9\b|\bh1[2-7]\d\b|\bh-?60\b|\buh-|black ?hawk|\bs-?[679]\d\b|drone|\bu[ac][sv]s?\b|\bs?uas\b|unmanned|remote(?:ly)?[- ]pilot|\brp[ao]s?\b|telepilot|evtol|airship|\bblimp|balloon|boat|\bship\b|vessel|ferry(?! pilot)|marine\b|maritime|\btug|barge|yacht|deckhand|catamaran|harbou?r|banquet|restaurant|\bbar\b|beverage|casino|dining|fire captain|firefight(?:er|ing) captain|police|guard|security|correctional|pilot (?:plant|project|program|scale|line|production|test(?:ing)? (?:tech|engineer)|study|store|recruit|schedul|train(?:ing|er)s? (?:admin|coord|special|manag|records)|records|admin|support|services|hiring|resource|develop|benefits|data|coordinator|assistant|payroll|relations|experience|selection|safety)|auto-?pilot|copilot (?:studio|ai|adoption|developer|engineer|365)|microsoft|software|engineer(?!ing test)|developer|mechanic|technician|techniker|maintenance|mainten|sales|recruiter|scheduler|scheduling|dispatcher|analyst|accountant|crew (?:chief|resource|planning|control)|cabin|flight attendant|steward|hostess|loadmaster|\bramp\b|driver|truck|locomotive|intern(?:ship)?\b|administrat|coordinator|nurse|paramedic|simulator (?:tech|instructor)|ground instructor|team captain|data entry|marketing|specialist|specialiste|product manager|talent pool manager|stagiaire|space (?:flight|craft)|customer|bilingual agent|spotter|photographer/
// Rubriques et cours qui citent les pilotes, et « pilote de ligne » au sens de l'usine.
const SECTION = /^(?:how|where|what|why|when|who|meet|featured|about|more about|learn|read)\b|\bbecom(?:e|ing) (?:an?|our)\b|\bdeven(?:ez|ir)\b|\bq ?& ?a\b|^(?:view|see|explore|discover|search|browse|find|all|our)\b.*\b(?:careers?|jobs?|openings?|positions?|vacanc\w*|opportunit\w*)|\bminimum qualifications?\b|\bpathways?\b|\bcertificate\b|\bcredit for\b|\bflying operations$|\bcareer path\b|\bcalculator\b|pilote\w* (?:de |d'|en )?(?:lignes? (?:de |d'|automat|en )|production|process|machine|installation|presse|four|chargement|projet|flux|chantier|conditionnement|qualite|performance|usine|unite)|conditionnement|packaging/
/** Le titre annonce-t-il un poste aux commandes d'un avion ? */
export const isPilotJob = (title: string) => { const t = low(title); return (ROLE.test(t) || SIGLE.test(title)) && !OTHER.test(t) && !SECTION.test(t) && t.length < 180 }
/** Pages qui parlent de pilotes sans en recruter : écoles, cursus, services, actualités, hélicoptères. */
export const offTopic = (url: string) => /cabin-?crew|cabin-?attendant|helico|calc|enroll|academy|flight-?school|courses?\/|\/ft\/|pathway|flight-?path|pilot-program|pilot-services|career-path|become-an?-|devenir-|drone|heli-?[kc]opter|marine-pilot|coordinator|training-chief|\/blank$|\/about-[^/]+$|(?:^|[-_/])news/.test(low(new URL(url).pathname))
/** Une annonce déjà rangée, repassée au tri d'aujourd'hui : son titre nettoyé, ou rien si elle n'a plus sa place. */
export function sift(o: Offer): Offer | null {
  const said = verdict({ title: o.titleEn || o.title, url: o.url, airline: o.airline }); if (!said) return null
  if (o.live?.open) return offTopic(o.url) ? null : o
  // Le site de British Airways publie aussi les postes de sa filiale, qui les nomme toujours.
  if (/^https:\/\/careers\.ba\.com\//.test(o.url) && o.airline === 'BA CityFlyer' && !/city ?flyer/i.test(o.titleEn || o.title)) return sift({ ...o, airline: 'British Airways', code: 'BAW' })
  const title = cleanTitle(o.title, o.url), titleEn = o.titleEn && cleanTitle(o.titleEn, o.url)
  if (said === 'rubrique') return offTopic(o.url) ? null : opened(o)
  if (!isPilotJob(titleEn || title)) return null
  return byTitle(title === o.title && titleEn === o.titleEn ? o : { ...o, title, titleEn })
}
const NOT_RATED = /\b(?:non|un|not|no)[- ]?(?:type[- ]?)?rated\b/
/** Ce que le titre exige et que le texte n'avait pas dit : une qualification (« TYPE RATED ONLY »), l'ATPL d'un commandant, de l'expérience. Rend la même offre quand il n'y a rien à ajouter. */
function byTitle(o: Offer): Offer {
  const title = low(o.titleEn || o.title), slug = low(new URL(o.url).pathname).replace(/[^a-z0-9]+/g, ' '), all = `${title} ${slug}`, seat = seatOf(title), plane = planeIn(title), has = (...t: Criterion['t'][]) => c.some(x => t.includes(x.t)), key = (k: string) => `${k}-${title.replace(/[^a-z0-9]+/g, '-').slice(0, 60)}`, asked = (k: string) => c.some(x => x.t === 'declared' && x.key.startsWith(`${k}-`))
  let c = o.criteria, guess = o.live?.guess
  if (NOT_RATED.test(title)) { if (has('type')) c = c.filter(x => x.t !== 'type') }
  else if ((/\btype[- ]?rated\b/.test(all) || /\brated\b|\bqt (?:obligatoire|exigee|requise)/.test(title)) && !NOT_RATED.test(all) && !/rated or\b|(?:instrument|ir)[- ]rated/.test(title) && !has('type', 'cs25', 'anyOf') && !asked('qt')) c = [...c, plane?.typed ? { t: 'type', names: [plane.name] } : { t: 'declared', key: key('qt'), question: 'As-tu déjà la qualification de type que le titre de l’annonce demande ?', expect: true }]
  // Un commandant sur avion de ligne a l'ATPL, même quand l'annonce accepte la CPL pour ses copilotes.
  if (seat === 'captain' && (plane?.cs === '25' || /direct entry captain/.test(title)) && !has('anyOf') && !c.some(x => x.t === 'licence' && x.types.join() === 'ATPL')) c = has('licence') ? c.map(x => (x.t === 'licence' ? { ...x, types: ['ATPL'] } : x)) : [{ t: 'licence', types: ['ATPL'] }, ...c]
  if (seat === 'captain' && !has('hours', 'type', 'anyOf')) { c = [...c, { t: 'hours', min: 1500 }]; guess = true }
  if (/\bexperienced?\b/.test(title) && !/\b(?:no|without|low) (?:flight )?experience|experience not/.test(title) && !has('hours', 'type', 'anyOf') && !asked('exp')) c = [...c, { t: 'declared', key: key('exp'), question: 'As-tu déjà l’expérience que le titre de l’annonce demande ?', expect: true }]
  return c === o.criteria && (!o.live || o.live.seat === seat) ? o : { ...o, criteria: c, ...(o.live && { live: { ...o.live, seat, ...(guess && { guess }) } }) }
}
/** Une page qui recrute en continu, sans annonce précise. */
export const opened = (o: Offer): Offer => ({ ...o, title: 'Pilote, candidature ouverte', titleEn: 'Pilot, open application', live: { ...o.live!, seat: 'pilot', open: true } })

export function seatOf(title: string): Seat {
  const t = low(title)
  if (/cadet|trainee|ab.?initio|\bmpl\b|apprenti/.test(t)) return 'cadet'
  const fo = /first officer|f\/o|co-?pilot|second[- ]in[- ]command|\bsic\b|officier pilote|primer oficial|ufficial|styrman/.test(t), captain = /captain|\bchief pilot|chef pilote|\bpic\b|pilot[- ]in[- ]command|commandant|kapit|comandante|gezagvoerder|kaptajn|kapteeni/.test(t)
  if (/instruct|fluglehrer|\bcfii?\b|\btr[ie]\b|\bsfi\b|examiner/.test(t)) return 'instructor'
  return fo ? 'fo' : captain ? 'captain' : 'pilot'
}

const STATES = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR'.split(' '))
const PROVINCES = new Set('ON QC BC AB SK MB NS NB NL PE YT NT NU'.split(' '))
const STATE_NAMES = /\b(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming)\b/
const PROVINCE_NAMES = /\b(ontario|quebec|british columbia|alberta|saskatchewan|manitoba|nova scotia|new brunswick|newfoundland|yukon|nunavut|northwest territories)\b/
const ALIAS: [RegExp, string][] = [[/\b(usa|u\.s\.a?\.?|united states|etats-unis)\b/, 'US'], [/\b(uk|united kingdom|england|scotland|wales|great britain|royaume-uni)\b/, 'GB'], [/\b(uae|united arab emirates|dubai|abu dhabi|sharjah)\b/, 'AE'], [/\b(ksa|saudi)\b/, 'SA'], [/\bczech/, 'CZ'], [/\bhong kong\b/, 'HK'], [/\bdeutschland\b/, 'DE'], [/\b(osterreich)\b/, 'AT'], [/\b(schweiz|suisse)\b/, 'CH'], [/\bespana\b/, 'ES'], [/\bturk(ey|iye)\b/, 'TR'], [/\bviet ?nam\b/, 'VN'], [/\bivory coast\b/, 'CI'], [/\bmaldives\b/, 'MV'], [/\bpng\b/, 'PG'], [/\bkorea\b/, 'KR']]
let NAMES: [RegExp, string][] | undefined
/** Pays d'un lieu écrit en clair. Vide si rien ne permet de le dire. */
export function countryOf(place: string): string {
  const t = low(place); if (!t) return ''
  for (const [r, c] of ALIAS) if (r.test(t)) return c
  if (!NAMES) {
    NAMES = []
    for (const lang of ['en', 'fr', 'de']) { const dn = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' }); for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) { const code = String.fromCharCode(a, b), name = dn.of(code); if (name && name.length > 3 && !/^(EU|EZ|UN|QO|XA|XB|ZZ|AC|DG|IC|TA|CP|EA|JO|GE)$/.test(code)) NAMES.push([new RegExp(`\\b${low(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`), code]) } }
  }
  // « Jordan » et « Georgia » sont aussi un prénom et un État américain : ils demandent à être seuls.
  const own = NAMES.find(([r]) => r.test(t)); if (own) return own[1]
  if (/(^|, *)jordan$/.test(t)) return 'JO'
  const first = place.trim().match(/^([A-Z]{2})[- ]+(?:[A-Z]{2}\b|[A-Z][a-z])/); if (first && (first[1] === 'US' || first[1] === 'CA')) return first[1]
  const last = place.trim().match(/[, -]+([A-Z]{2})(?:[ ,]+\d{5}(?:-\d+)?)?(?:[ ,]+([A-Z]{2}))?$/)
  if (last?.[2] && last[2] === 'US') return 'US'
  if (last) return PROVINCES.has(last[1]) ? 'CA' : STATES.has(last[1]) ? 'US' : new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }).of(last[1]) ? last[1] : ''
  return STATE_NAMES.test(t) || /\bgeorgia\b/.test(t) ? 'US' : PROVINCE_NAMES.test(t) ? 'CA' : ''
}

const AUTHORITY: Record<string, string> = { US: 'FAA', GB: 'UK CAA', CA: 'Transports Canada', AU: 'CASA', NZ: 'CAA NZ', ZA: 'SACAA', IN: 'DGCA (Inde)', BR: 'ANAC (Brésil)', MX: 'AFAC', KE: 'KCAA' }
const SAID: [RegExp, string][] = [[/\beasa\b|part-?fcl/, 'EASA'], [/\buk ?caa\b|\buk[- ](?:part[- ])?(?:fcl|atpl|cpl|issued)|uk licen[cs]e/, 'UK CAA'], [/\bfaa\b|\bfar\b/, 'FAA'], [/transport(?:s)? canada|\btcca\b|canadian (?:atpl|cpl|commercial|airline)/, 'Transports Canada'], [/\bcasa\b/, 'CASA'], [/caa ?nz|nzcaa|new zealand (?:atpl|cpl)/, 'CAA NZ'], [/\bgcaa\b/, 'GCAA'], [/\bgaca\b/, 'GACA'], [/\bqcaa\b/, 'QCAA'], [/\bsacaa\b/, 'SACAA'], [/\bhkcad\b/, 'HKCAD'], [/\bdgca\b/, 'DGCA (Inde)'], [/\bcaas\b/, 'CAAS']]
const LANGS: [string, string][] = [['fr', 'french|francais|franzosisch'], ['de', 'german|deutsch\\w*|allemand'], ['es', 'spanish|espanol|castellano|espagnol'], ['it', 'italian|italiano'], ['pt', 'portuguese|portugues'], ['nl', 'dutch|nederlands'], ['pl', 'polish'], ['el', 'greek'], ['tr', 'turkish'], ['ru', 'russian'], ['zh', 'mandarin|chinese'], ['ja', 'japanese'], ['ar', 'arabic']]
const NATIONAL: [RegExp, string, string][] = [[/emirati|uae nationals?|uae citizen/, 'AE', 'Nationalité émirienne'], [/saudi (?:nationals?|citizens?|only)/, 'SA', 'Nationalité saoudienne'], [/omani (?:nationals?|citizens?|only)/, 'OM', 'Nationalité omanaise'], [/qatari (?:nationals?|citizens?)/, 'QA', 'Nationalité qatarienne'], [/indian (?:nationals?|citizens?|passport)/, 'IN', 'Nationalité indienne'], [/malaysian (?:nationals?|citizens?)/, 'MY', 'Nationalité malaisienne'], [/singapore citizens?|singaporeans?/, 'SG', 'Nationalité singapourienne'], [/filipino (?:nationals?|citizens?)|philippine passport/, 'PH', 'Nationalité philippine'], [/indonesian (?:nationals?|citizens?)/, 'ID', 'Nationalité indonésienne'], [/thai nationals?|thai nationality/, 'TH', 'Nationalité thaïlandaise']]
const SOFT = /prefer|desir|advantage|\ba plus\b|ideal|souhait|un plus|\bnice to have|\bbonus\b|\basset\b|wunsch|von vorteil|not (?:required|mandatory|necessary|essential)|would be|optional|highly (?:valued|regarded)|apprecie|recommended|considered (?:an?|favou?rabl)/
const HEAD_SOFT = /^(?:preferred|desired|desirable|nice to have|a plus|bonus|advantage|additional (?:preferred|desired)|souhaite|wunschenswert)|(?:preferred|desired|desirable) (?:qualifications?|skills|experience|requirements|but)|(?:preferred|desired)\W*$/
const HEAD_END = /^(?:about|who we are|company|benefits|compensation|pay|salary|what we offer|we offer|perks|why |equal opportunity|eeo|our offer|responsibilit|duties|job (?:summary|description)|essential (?:functions|duties)|the role|your role|tasks|a propos|avantages|physical (?:demands|requirements)|working conditions|disclaimer|apply|how to apply|next steps|pay range|schedule|overview|privacy|covid)/
const HEAD_HARD = /(?:minimum|required|basic|essential|mandatory)?\W*(?:qualifications?|requirements?|experience|conditions|profil|criteria|exigences|voraussetzungen|anforderungen|requisitos|licen[cs]es?|education|skills)\W*$|what you(?:'ll)? need|you (?:must )?have|must have|minimums?\W*$/

/** Lignes qui posent une condition, sans les « préféré », « un plus » et les paragraphes de présentation. */
function required(text: string, seat: Seat): string[] {
  const out: string[] = []; let mode: 'hard' | 'soft' | 'none' = 'hard', who: Seat | null = null
  // Un tiret collé à une puce, ou un point, sépare deux conditions écrites sur la même ligne.
  for (const line of low(text).split('\n').flatMap(l => l.split(/(?<=[a-z)\d])[.;] +(?=[a-z\d])| [•●▪·] ?/))) {
    const head = line.length < 70 && !/\d{3}/.test(line)
    if (head) {
      if (HEAD_SOFT.test(line)) { mode = 'soft'; continue } else if (HEAD_HARD.test(line)) mode = 'hard'; else if (HEAD_END.test(line)) mode = 'none'
      // Une annonce pour deux postes donne souvent un bloc par fonction.
      if (/^(?:for )?(?:the )?captains?\b.{0,25}$/.test(line)) who = 'captain'; else if (/^(?:for )?(?:the )?(?:first officers?|co-?pilots?)\b.{0,25}$/.test(line)) who = 'fo'; else if (HEAD_END.test(line) || HEAD_HARD.test(line)) who = null
    }
    if (mode === 'soft' || SOFT.test(line) || (who && seat !== 'pilot' && who !== seat)) continue
    // « Captain: 3 000 h » dans une annonce de copilote ne le concerne pas.
    if (seat === 'fo' && /^(?:captains?|pic)\W*[:–-]/.test(line) || seat === 'captain' && /^(?:first officers?|f\/o|sic|co-?pilots?)\W*[:–-]/.test(line)) continue
    out.push(line)
  }
  return out
}

const METRICS: Metric[] = ['ifr', 'night', 'xc', 'multiCrew', 'instructor', 'recent12', 'recent90']
/** Heures demandées : la même lecture que pour un CV, ligne par ligne. Entre deux seuils, le plus bas décide, sauf pour un commandant de bord. */
function hoursIn(lines: string[], seat: Seat): { of: Metric; min: number }[] {
  const found = new Map<Metric, number>(), keep = (of: Metric, n: number | undefined | null) => { if (!n || n < (of === 'total' ? 100 : ['pic', 'sic', 'turbine', 'jet', 'cs25', 'multiCrew', 'picTurbine', 'picMe'].includes(of) ? 50 : 10) || n > 15000) return; const old = found.get(of); found.set(of, old === undefined ? n : seat === 'captain' ? Math.max(old, n) : Math.min(old, n)) }
  for (const line of lines) {
    if (!/\d/.test(line) || line.length > 700 || !/hours?|hrs?\b|\d ?h\b|heures|stunden|horas|\bore\b|\btime\b|\btt\b|total|\bpic\b|\btpic\b/.test(line) || /per (?:month|year|week|day|hour)|\/ ?(?:month|year|hour)|guarantee|\bpay\b|salary|bonus|\$|€|£|a year|schedule|rest\b|hours? (?:of )?(?:notice|ground)|\bvacation|24 hours|within \d+ hours|hours? (?:prior|before|after)|landings|years'? (?:of )?experience/.test(line)) continue
    // « 1,500 hours or ATP minimums, 750 military » : la virgule et le « ou » ne coupent pas un nombre de son unité.
    const clean = line.replace(/(\d)\s*\+/g, '$1').replace(/\b(?:minimum|at least|minimum of|no less than|more than|over|greater than|a total of|approximately|about|min\.?)\b(?: of)?/g, ' ').replace(/hours?'/g, 'hours').replace(/\bfh\b/g, 'hours').replace(/total (?:fixed[- ]wing|logged|civil|documented|aircraft|airplane|pilot) /g, 'total ').replace(/(\d)k\b/g, '$1000')
    for (const part of clean.split(/ \(| (?:or|ou|oder) (?=\d)/)) {
      const r: Partial<Profile> = hoursFrom(textLines(part.replace(/[()]/g, ' ').replace(/ {2,}/g, ' ')))
      keep('total', r.totalHours); keep('pic', r.picHours)
      for (const [m, n] of Object.entries(r.totals ?? {})) if (!['dual', 'sim', 'picus'].includes(m)) keep(m as Metric, n)
      for (const m of METRICS) keep(m, r.extras?.[m as 'ifr'])
      for (const [row, cells] of Object.entries(r.hours ?? {})) { const n = Object.values(cells!).reduce((a, b) => a + b, 0); keep(row === 'sep' ? 'se' : row === 'mep' ? 'me' : row === 'set' ? 'turbine' : row.startsWith('jet') ? 'jet' : row === 'tp25' ? 'cs25' : 'turbine', n) }
      // « 1 500 hours » seul, dans une ligne d'expérience, parle du total.
      const bare = part.match(/(?:^|\s)(\d{1,2}[,. ]?\d{3}|\d{3})\s*(?:flight |flying )?(?:hours|hrs|heures|h|stunden|horas|ore|uur|tt)\b(.*)/)
      if (bare && !r.totalHours && !r.picHours && !r.types && !Object.keys(r.totals ?? {}).length && !Object.keys(r.extras ?? {}).length && !Object.keys(r.hours ?? {}).length && !/in type|on type|sur type|time in|instruct/.test(bare[2])) keep('total', Number(bare[1].replace(/\D/g, '')))
    }
  }
  const total = found.get('total')
  return [...found].filter(([of, n]) => of === 'total' || total === undefined || n <= total).sort(([a], [b]) => Number(b === 'total') - Number(a === 'total')).map(([of, min]) => ({ of, min }))
}

/** Dans un titre d'annonce, « 777 » tout court est un Boeing. */
const planeIn = (title: string) => findAircraft(title) ?? findAircraft(title.replace(/\b(7[1-8]7)\b/g, 'B$1'))
/** Heures demandées sur un avion précis, nommé dans la ligne ou dans le titre (« on type »). */
function typeHours(lines: string[], title: string): { name: string; min: number } | null {
  let best: { name: string; min: number } | null = null
  for (const l of lines) {
    const m = l.match(/(\d{1,2}[,.]?\d{3}|\d{2,4})\s*\+?\s*(?:flight |block |flying |pic |sic )?(?:hours?|hrs?|h|fh|heures)\b[^\d\n]{0,45}?(?:\b(?:on|in|sur)\b (?:the |an? )?|as [^\d\n]{0,20} on )(type\b|[^\n]{2,30})/); if (!m) continue
    const plane = findAircraft(/^type/.test(m[2]) ? '' : m[2]) ?? (/^type/.test(m[2]) ? planeIn(title) : null), min = Number(m[1].replace(/\D/g, ''))
    if (plane?.typed && min >= 50 && min <= 5000 && (!best || min < best.min)) best = { name: plane.name, min }
  }
  return best
}

const US = { t: 'rightToWork', any: ['US'], label: 'Droit de travailler aux États-Unis' } satisfies Criterion
const WORK: Record<string, Criterion> = { US, CA: { t: 'rightToWork', any: ['CA'], label: 'Droit de travailler au Canada' }, GB: { t: 'rightToWork', any: ['GB'], label: 'Droit de travailler au Royaume-Uni' }, AU: { t: 'rightToWork', any: ['AU'], label: 'Droit de travailler en Australie' }, NZ: { t: 'rightToWork', any: ['NZ'], label: 'Droit de travailler en Nouvelle-Zélande' } }
const EU_WORK: Criterion = { t: 'rightToWork', any: ['EU', ...EEA], label: "Droit de travailler dans l'Union européenne" }
/** ATP américain, ou les heures pour le passer. */
const atp = (min: number): Criterion => ({ t: 'anyOf', label: 'ATP FAA, ou les heures pour le passer (1 500 h, ou R-ATP)', options: [
  [{ t: 'licence', types: ['ATPL'], authorities: ['FAA'] }], [{ t: 'licence', types: ['CPL'], authorities: ['FAA'] }, { t: 'ir', me: true }, { t: 'hours', min }],
  [{ t: 'licence', types: ['CPL'], authorities: ['FAA'] }, { t: 'ir', me: true }, { t: 'hours', min: 750 }, { t: 'declared', key: 'ratp', question: 'Remplis-tu les conditions du R-ATP (militaire, ou diplôme aéronautique agréé) ?', expect: true }]] })

/** Libellés que la lecture d'une annonce peut produire. */
export const LABELS = [...NATIONAL.map(n => n[2]), ...Object.values(WORK).concat(EU_WORK).map(c => (c.t === 'rightToWork' ? c.label : ''))]

/** Critères lus dans le texte de l'annonce. « sure » : l'annonce en dit assez pour comparer avec un profil. */
export function readCriteria(title: string, text: string, country: string): { criteria: Criterion[]; sure: boolean; guess: boolean } {
  const seat = seatOf(title), head = low(title), body = required(text, seat), lines = [head, ...body], all = lines.join('\n'), has = (r: RegExp) => r.test(all), line = (r: RegExp) => lines.find(l => r.test(l)) ?? ''
  const out: Criterion[] = []
  const said = [...new Set(SAID.filter(([r]) => has(r)).map(([, a]) => a))].filter(a => a !== 'FAA' || country === 'US' || /\bfaa\b/.test(all))
  const icao = has(/icao (?:atpl|cpl|commercial|airline|licen[cs]e)|(?:icao|ics)[- ]compliant|any icao/), authorities = icao ? undefined : said.length ? (said.includes('DGCA (Inde)') && country !== 'IN' ? undefined : said) : AUTHORITY[country] ? [AUTHORITY[country]] : EEA.includes(country) ? ['EASA'] : undefined
  const faa = authorities?.length === 1 && authorities[0] === 'FAA'
  // Théorie ATPL (« frozen ») et licence ATPL se ressemblent à un mot près.
  const theory = has(/frozen|atpl? ?\(?(?:theor|ground|credit|written|exam)|(?:theor\w*|credits?|exams?|subjects?)[^.\n]{0,25}atpl|f-?atpl/), atplLine = lines.filter(l => /\batpl?s?\b|airline transport|linienpilot|pilote de ligne/.test(l)).filter(l => !/frozen|theor|credit|written|exam|f-?atpl|subjects/.test(l))
  const cpl = has(/\bcpl\b|commercial (?:pilot|multi|airplane|licen[cs]e|certificate|single|aeroplane|with)|\bcommercial\b.{0,40}(?:certificate|licen[cs]e|rating)|licence commerciale|berufspilot/)
  const alt = atplLine.some(l => /\bcpl\b|commercial|minimums|ability|able to|eligible|qualify|obtain|\bor\b.{0,40}(?:cpl|commercial)|restricted|r-?atp/.test(l))
  if (faa && atplLine.length && (alt || seat === 'fo') && !cpl) out.push(atp(has(/r-?atp|restricted/) ? 1000 : 1500))
  else if (atplLine.length && !cpl && !alt) out.push({ t: 'licence', types: ['ATPL'], ...(authorities && { authorities }) })
  else if (cpl || atplLine.length || theory) out.push({ t: 'licence', types: ['CPL', 'ATPL'], ...(authorities && { authorities }) })
  if (theory && !faa) out.push({ t: 'flag', field: 'atplTheory' })
  const ir = line(/instrument (?:rating|rated|(?:and|&|\/) ?(?:multi|mel))|multi[- ]?engine[^.\n]{0,15}instrument|instrument[^.\n]{0,20}multi[- ]?engine|\bme ?\/? ?ir\b|\bmeir\b|\bir\b|\bifr rat|\bir ?\(a\)|ir\/me|qualification (?:ifr|ir)|cpl ?[/ ] ?ir|group ?1/)
  if (ir && out.every(c => c.t !== 'anyOf')) out.push({ t: 'ir', me: /multi|\bme\b|\bmeir\b|meir|ir\/me|group ?1/.test(ir) })
  if (has(/class[- ]?(?:1|i|one)\b|(?:1st|first)[- ]class|medical class 1|classe? ?1\b|klasse 1\b|(?:category|categorie) 1\b.{0,20}medic/)) out.push({ t: 'medical' }); else if (has(/(?:2nd|second)[- ]class medical|class (?:2|ii) medical/)) out.push({ t: 'medical', cls: '2' })
  if (has(/\bmcc\b|multi.?crew co-?op/) && !faa) out.push({ t: 'mcc' })
  if (has(/\ba?-?uprt\b/) && !faa) out.push({ t: 'flag', field: 'uprt' })
  const hours = hoursIn(body, seat), already = out.some(c => c.t === 'anyOf')
  for (const { of, min } of hours) if (!(already && of === 'total' && min <= 1500)) out.push(of === 'total' ? { t: 'hours', min } : { t: 'hours', min, of })
  // Qualification de type : demandée, pas « fournie » ni « financée ».
  const open = /non[- ]?(?:type)?[- ]?rated|type rat\w+ (?:is |will be |are )?(?:provided|included|sponsored|offered|paid|funded|not required|training)|(?:provide|sponsor|offer|fund|pay for|obtain)\w* .{0,30}type rat|sans qt|no type rat/, typed = lines.filter(l => /type[- ]?rat|rated (?:on|in)|qualification de type|\bqt\b|current (?:and qualified )?(?:on|in)|typed in|musterberechtigung/.test(l))
  // « 500 h sur A320 » : des heures sur type supposent la qualification.
  const onType = hours.length || /\d/.test(all) ? typeHours(lines, head) : null
  let rated = !!onType
  if (onType) out.push({ t: 'type', names: [onType.name], min: onType.min })
  else if (typed.length && !open.test(all)) {
    const planes = [...new Set([head, ...typed].map(l => planeIn(l)).filter(a => a?.typed).map(a => a!.name))]
    if (planes.length) { out.push({ t: 'type', names: planes.slice(0, 4) }); rated = true }
  }
  const level = all.match(/(?:english|icao|elp|language|anglais)[^.\n]{0,60}(?:level|niveau|stufe)[^\d\n]{0,12}([456])/)
  if (level && !(country === 'US')) out.push({ t: 'language', code: 'en', level: Number(level[1]) })
  for (const [code, r] of LANGS) { const l = line(new RegExp(`\\b(?:${r})\\b`)); if (l && new RegExp(`(?:fluen\\w*|native|proficien\\w*|excellent|good|strong|command|speak\\w*|sehr gut\\w*|gut\\w*|fliess\\w*|maitrise|courant|bilingu\\w*|level|niveau)[^.\\n]{0,40}\\b(?:${r})\\b|\\b(?:${r})\\b[^.\\n]{0,40}(?:fluen|native|proficien|level|speaking|skills|required|mandatory|courant|niveau|sprachkennt)`).test(l) && !/\bor\b/.test(l)) out.push({ t: 'language', code, level: 4 }) }
  const nat = NATIONAL.find(([r]) => r.test(head) || has(r)); if (nat) out.push({ t: 'nationality', any: [nat[1]], label: nat[2] })
  if (has(/authoriz\w+ to work|legal(?:ly)?[^.\n]{0,30}(?:right|authoriz|entitled|eligible|permitted|able)[^.\n]{0,20}work|right to (?:live and )?work|eligible to work|entitled to work|work (?:permit|authoriz)|(?:u\.?s\.?|american|canadian|australian|british|uk|eu) (?:citizen|passport)|permanent resident|citizenship|unrestricted (?:right|work)/)) {
    const eu = /(?:right|eligib\w+|entitled|authoriz\w+|permit|passport|citizen\w*)[^.\n]{0,60}\b(?:eu|europe\w*|schengen|eea)\b|\b(?:eu|european|eea)\b[^.\n]{0,25}(?:passport|citizen|work)/.test(all)
    const work = eu ? EU_WORK : WORK[country] ?? (EEA.includes(country) ? EU_WORK : null); if (work) out.push(work)
  }
  const age = all.match(/(?:minimum age|at least|minimum|must be)[^.\n\d]{0,20}(1[89]|2[0-5])[^.\n]{0,15}(?:years|ans|of age)|(?:minimum age)\D{0,10}(1[89]|2[0-5])/); if (age) out.push({ t: 'age', min: Number(age[1] ?? age[2]) })
  if (/bachelor|four[- ]year degree|university degree/.test(line(/bachelor|four[- ]year degree|university degree/)) && !/\bor\b|equivalent|high school/.test(line(/bachelor|four[- ]year degree|university degree/))) out.push({ t: 'education', min: 'bachelor' })
  let guess = false
  // Un poste de commandant sans heures écrites n'est jamais ouvert à un pilote qui débute.
  if (seat === 'captain' && !hours.length && !rated) { out.push({ t: 'hours', min: 1500 }); guess = true }
  const strong = hours.length > 0 || rated || already || out.some(c => c.t === 'licence')
  return { criteria: out, sure: strong, guess }
}

const TITLE_NOISE = /\s*[-–|,(]*\s*(?:\(?(?:m\/?w\/?d|m\/?f\/?d|f\/?m\/?d|m\/f|f\/h|h\/f|w\/m\/d|m\/f\/x|all genders?|x\/f\/m)\)?|full[- ]time|part[- ]time|req\.?\s*#?\s*\d+|#\s*\d+|job id:? ?\d+|r-?\d{4,})\s*\)?\s*$/i
/** Titre lisible. Un titre qui n'est qu'une adresse se lit dans la fin de cette adresse. */
export function cleanTitle(title: string, url = '') {
  let s = entities(entities(title)); if (/^https?:\/\//.test(s.trim())) s = (url || s).replace(/[?#].*$/, '').replace(/\/$/, '').split('/').at(-1)!.replace(/[-_]+/g, ' ').replace(/^./, c => c.toUpperCase())
  s = s.replace(/[»«›‹]|&raquo;/g, ' ').replace(/^\s*\[[A-Z]{2,5}\]\s*/, '').replace(/^(?:job offer|vacancy announcement for|vacancy|offre d'emploi|stellenangebot)\s*[-–:]?\s*/i, '').replace(/^.{2,40} is recruiting pilots? \((.+)\)$/i, '$1').replace(/^recruitment .* for the position of (?=\w)/i, '').replace(/[,;:\s]+$/, '')
  s = s.replace(/\s*[-–|,]?\s*\(?\bopens? in (?:a )?new (?:tab|window)\b\)?/gi, '').replace(/\s*\(?\b(?:m\/w\/d|w\/m\/d|m\/f\/d|f\/m\/d|m\/f\/x|m\/w\/x|x\/f\/m|all genders)(?:\/[a-z])?\b\)?/gi, '').replace(/(?<=\p{L})\/[a-z]\)/u, '').replace(/\s+/g, ' ').trim(); for (let i = 0; i < 3; i++) s = s.replace(TITLE_NOISE, '').trim(); if (!s.includes('(')) s = s.replace(/\)/g, '').trim(); return s === s.toUpperCase() && s.length > 8 ? s.toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(Atr|Crj|Erj|Pc|Cj\d|Sic|Pic|Be|Md|Dhc|Tri|Tre|Usa|Uk)\b/g, x => x.toUpperCase()) : s }
const iso = (s?: string) => { const d = s ? new Date(s) : null; return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : undefined }
const hash = (s: string) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 33) ^ c } return (a >>> 0).toString(36) + (b >>> 0).toString(36) }

/** Une annonce lue devient une offre du site. Rien du texte n'est gardé : seulement les critères et le lien. */
export function toOffer(raw: Raw, who: Employer, today: string): Offer | null {
  const title = cleanTitle(raw.title, raw.url), until = iso(raw.until)
  if (!isPilotJob(title) || !/^https:\/\//.test(raw.url) || (until && until < today)) return null
  const said = verdict({ title, url: raw.url, airline: who.name }); if (!said) return null
  const body = plainText(raw.text); if (/\bhelicopter (?:pilot|rating|hours)/.test(low(body)) && !/fixed[- ]wing|aeroplane|airplane/.test(low(body))) return null
  // Le texte tranche : une école vend une formation, une usine cherche un pilote de ligne de production.
  if (isFactory(title, body, raw.url) || (!raw.posted && !BOARD.test(raw.url) && isSchool(body))) return null
  const place = entities((raw.place ?? '').replace(/,\s*,/g, ',')).replace(/\s+/g, ' ').trim().slice(0, 80), country = (raw.country?.length === 2 ? raw.country.toUpperCase() : countryOf(raw.country ?? '')) || countryOf(place) || who.country || countryOf(title)
  const { criteria, sure, guess } = readCriteria(title, body, country), plane = planeIn(title), old = iso(raw.posted), stale = !!old && Date.parse(today) - Date.parse(old) > 365 * 86_400_000
  const offer: Offer = {
    id: `web-${hash(raw.url.replace(/#.*$|[?&]utm_\w+=[^&]*/g, '') + title)}`, code: who.code, airline: who.name, title, titleEn: title, place: place || '', country, url: raw.url, checkedAt: today, status: stale ? 'a_confirmer' : 'ouverte', criteria, documents: ['cv'],
    live: { seat: seatOf(title), posted: iso(raw.posted), sure, ...(guess && { guess }), ...(plane && { plane: plane.name }) },
  }
  return said === 'rubrique' ? opened(offer) : byTitle(offer)
}
