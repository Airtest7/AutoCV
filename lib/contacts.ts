import { plainText } from './posting'

/** ask : 0 reçoit les candidatures, 1 sert seulement aux questions, 2 adresse générale de la compagnie. */
export type Address = { email: string; ask: 0 | 1 | 2 }
/** Une compagnie de l'annuaire. site : accueil officiel. url : page de recrutement. */
export type Company = { name: string; code: string; country: string; site?: string; url?: string; email?: string; ask?: Address['ask']; /** Jour où son site a été cherché. */ tried?: string }

const low = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const keyOfName = (s: string) => low(s).replace(/\b(?:airlines?|airways|air lines|aviation|llc|inc|ltd|limited|group|the)\b/g, '').replace(/[^a-z0-9]/g, '') || low(s).replace(/[^a-z0-9]/g, '')
export const companyKey = (c: { name: string; country: string }) => `${keyOfName(c.name)}|${c.country ?? ''}`
const TWO = /^(?:co|com|org|net|gov|ac|edu|or|ne|go)$/
/** Domaine propre à la compagnie : « careers.exemple.co.uk » donne « exemple.co.uk ». */
export function rootOf(host: string) { const p = host.toLowerCase().replace(/^www\./, '').split('.'); return p.slice(p.length > 2 && TWO.test(p.at(-2)!) && p.at(-1)!.length === 2 ? -3 : -2).join('.') }

// Seules les adresses de service comptent. Une adresse au nom d'une personne n'est jamais relevée.
const HIRING = /^(?:(?:pilots?|flight-?crew|crew|cockpit|aircrew|first-?officers?|captains?|cadets?|fo)(?:[._-]?(?:jobs?|hiring|recruit\w*|careers?|applications?|apply|selection|cv|resumes?|employment))?|(?:our|my|all|flight|crew|pilot|aviation|air|talent|staff|job|work)?[._-]?(?:jobs?|careers?|career|recruit|recruiting|recruiter|recruitment|recruitments|recrutement|recrutements|hiring|employment|apply|applications?|applicants?|candidature?s?|candidatos?|vacanc(?:y|ies)|resumes?|cvs?|curriculum|curriculos?|hr|hrd|rh|rrhh|humanresources?|human[._-]resources?|ressources[._-]?humaines|recursos[._-]?humanos|people|talent|personnel|personal|personale|personalabteilung|bewerbung(?:en)?|karriere|stellen|emplois?|empleos?|trabajo|seleccion|selezion[ei]|lavoro|lavoraconnoi|risorseumane|vagas|rekrutacja|praca|rekrytering|rekrytointi|jobb|ansok|kariera|kariyer|ik|insankaynaklari|werk|vacatures?|joinus|join|workwithus)(?:[._-]?(?:jobs?|team|dept|department|office|flight|crew|pilots?|ops|[a-z]{2}))?)$/
const GENERAL = /^(?:info|infos|information|contact|contacts|contactus|contacto|contato|contatti|kontakt|office|hello|hi|mail|email|admin|administration|bureau|secretariat|secretary|reception|enquiries|enquiry|inquiries|inquiry|general|ops|operations|flight-?ops|flightops|flight[._-]?operations|dispatch|occ|aviation|chiefpilot|chief[._-]pilot|dov|fly|flights?)$/
const SAFE_HOST = /^(?:gmail|outlook|hotmail|yahoo|icloud|aol|live|msn|comcast|protonmail|gmx|web|orange|wanadoo|free|btconnect|btinternet)\.(?:com|net|fr|de|me|co\.uk)$/
const TOOL = /(?:example|domain|email|yourdomain|sentry|wixpress|godaddy|squarespace|wordpress|mysite|company)\.(?:com|io|net|org)$|\.(?:png|jpe?g|gif|svg|webp|css|js)$/
const MAIL = /[a-z0-9][a-z0-9._%+-]{0,63}@(?:[a-z0-9-]+\.)+[a-z]{2,10}/gi
// Ces adresses servent à signaler un handicap ou une fraude, pas à postuler.
const NOT_FOR_CV = /accommodat|disabilit|accessib|fraud|scam|phish|unsolicited|do not (?:send|accept|reply)|not accept|privacy|data protection|gdpr|rgpd|datenschutz/
const ONLINE = /(?:only|exclusively) (?:for|accept\w*) (?:questions|enquir|inquir|online)|applications? (?:must|should|can only|are only) (?:be )?(?:made|submitted|accepted) (?:online|through|via)|apply online only|do not (?:use|send) this (?:email|address)|technical (?:issue|problem|difficult|support|assistance)/
const QUESTIONS = /question|enquir|inquir|quer(?:y|ies)|assistance|need help|trouble|technical|pregunta|domande|fragen|renseignement/

/** Une adresse au nom du recrutement reçoit les candidatures, sauf si la page dit de passer par son site. */
export const askOf = (email: string, near = ''): Address['ask'] => {
  const user = low(email).split('@')[0]; if (!HIRING.test(user)) return 2
  if (ONLINE.test(near)) return 1
  return !/pilot|recru|career|job|cv|resume|selezion|selecc|bewerb|hiring|apply|candidat/.test(user) && QUESTIONS.test(near) && !/\b(?:cv|resume|curriculum|apply|application|candidature|bewerb)/.test(near) ? 1 : 0
}
/** Adresse de service ou non, d'après ce qui précède l'arobase. */
export const isService = (email: string) => { const user = low(email).split('@')[0]; return HIRING.test(user) || GENERAL.test(user) }
/** Adresses de service publiées sur une page, la meilleure d'abord. */
export function emailsIn(html: string, url: string): Address[] {
  const site = rootOf(new URL(url).hostname), out = new Map<string, Address>()
  const links = [...html.matchAll(/href\s*=\s*["']mailto:([^"'?]+)/gi)].map(m => { try { return decodeURIComponent(m[1]) } catch { return m[1] } }).join(' ; ')
  const text = low(plainText(html.replace(/<\/(?:a|span|td|strong|b)>/gi, '$& ')))
  const add = (email: string, near: string) => {
    const [user, host] = email.split('@'); if (TOOL.test(host) || TOOL.test(email)) return
    const own = rootOf(host) === site || rootOf(host).split('.')[0] === site.split('.')[0], hiring = HIRING.test(user) || (SAFE_HOST.test(host) && /pilot|recruit|career|jobs|hiring|crewing/.test(user))
    if (!hiring && !(GENERAL.test(user) && own)) return
    // Une adresse d'un autre domaine n'est retenue que si elle sert clairement à recruter.
    if (!own && !hiring) return
    if (NOT_FOR_CV.test(near) || (!own && /cruise|hotel|resort/.test(host))) return
    const ask = hiring ? (HIRING.test(user) ? askOf(email, near) : 0) : 2, old = out.get(email)
    if (!old || ask < old.ask) out.set(email, { email, ask })
  }
  for (const m of text.matchAll(MAIL)) add(m[0].replace(/\.$/, ''), text.slice(Math.max(0, m.index - 160), m.index + m[0].length) + text.slice(m.index + m[0].length).split('\n')[0].slice(0, 80))
  for (const m of low(links).matchAll(MAIL)) if (!text.includes(m[0])) add(m[0], '')
  return [...out.values()].sort(better)
}
const score = (a: Address) => a.ask * 10 + (/pilot|crew|cockpit|flight/.test(a.email) ? 0 : 1)
export const better = (a: Address, b: Address) => score(a) - score(b)

const CREW = /\b(?:pilots?|first officers?|flight ?crew|cockpit|pilotes?|copilotes?|piloten|flugzeugfuhrer|pilotos?|copilotos?|piloti|piloot|piloter|flight deck)\b/
const INVITES = /\b(?:apply|application form|send (?:us )?(?:your|a|an updated) (?:cv|resume|curriculum)|submit (?:your|a)|e-?mail (?:your|us)|postule[rz]?|candidature|envoye[rz]|bewerb\w*|lebenslauf|curriculum vitae|invia\w*|enviar?|solicitud|recruiting|we are (?:looking|hiring|seeking)|join (?:us|our)|register your interest|expression of interest|talent pool)\b/
const SHUT = /no (?:current(?:ly)? |open |available |pilot |job )*(?:vacanc|opening|position|opportunit)|not (?:currently |presently )?(?:hiring|recruiting|accepting|looking|seeking)|currently (?:no|not|closed)|applications? (?:are |is )?(?:now |currently )?closed|recruitment (?:is )?(?:now |currently )?closed|there are no|pas de poste|aucun(?:e)? (?:offre|poste)|keine (?:offenen )?stellen|no hay vacantes|nessuna posizione/
/** La page recrute-t-elle des pilotes en continu, sans annonce datée ? « ferme » quand elle dit le contraire. */
export function openCall(html: string, url: string): 'ouvert' | 'ferme' | null {
  const body = low(plainText(html)), heads = low([...html.matchAll(/<(?:title|h[1-3])\b[^>]*>([\s\S]*?)<\/(?:title|h[1-3])>/gi)].map(m => plainText(m[1])).join('\n'))
  const path = low(new URL(url).pathname); if (path.length < 2 || /cabin-?crew|cabin-?attendant|helico|calc|enroll|academy|flight-?school|courses?\/|\/ft\/|pathway|flight-?path|pilot-program|career-path|become-an?-|drone|heli-?[kc]opter|marine-pilot|coordinator|training-chief|\/blank$|\/about-[^/]+$|(?:^|[-_/])news/.test(path)) return null
  const named = CREW.test(heads) || /pilot|flight-?crew|cockpit/.test(low(new URL(url).pathname)); if (!named || body.length < 250 || !INVITES.test(body)) return null
  // Le mot doit revenir dans le texte : un menu qui cite « Pilotes » ne suffit pas.
  if ((body.match(new RegExp(CREW, 'g')) ?? []).length < 3 || !/licen[cs]|hours|heures|stunden|horas|ore di volo|rating|qualification|medical|requirement|requisit|voraussetzung|experience/.test(body)) return null
  return SHUT.test(body) ? 'ferme' : 'ouvert'
}

const PARKED = /domain (?:is |name )?(?:may be )?for sale|buy this domain|hugedomains|sedoparking|parked (?:free|domain)|dan\.com|afternic|this domain|website coming soon|under construction/
const AIR = /\b(?:aircraft|aviation|charters?|airlines?|flights?|pilots?|jets?|aerial|air ambulance|medevac|part 135|airport|aeronef|avions?|flugzeug\w*|aeronaves?|aerei|hangar|air cargo|fleet)\b/g
const WEAK = new Set('air aviation airlines airline airways jet jets flight flights charter charters services service international group aero the of and de'.split(' '))
/** La page d'accueil est-elle bien celle de cet opérateur ? Son nom et le métier doivent s'y lire. */
export function isHome(html: string, name: string): boolean {
  const text = low(plainText(html)).slice(0, 60_000), head = low((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '') + ' ' + [...html.matchAll(/(?:og:site_name|og:title|description)["'][^>]*content=["']([^"']+)/gi)].map(m => m[1]).join(' ')), all = `${head} ${text}`
  if (PARKED.test(all.slice(0, 4000)) || new Set(all.match(AIR) ?? []).size < 3) return false
  const words = low(name).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean), strong = words.filter(w => !WEAK.has(w))
  return strong.length ? strong.every(w => all.includes(w)) && (strong.join('').length > 4 || all.includes(words.join(' '))) : all.includes(words.join(' '))
}
const CC: Record<string, string> = { GB: 'co.uk', AU: 'com.au', NZ: 'co.nz', ZA: 'co.za', BR: 'com.br', JP: 'co.jp', IN: 'in', KR: 'co.kr', ID: 'co.id', TH: 'co.th', MY: 'com.my', SG: 'com.sg', HK: 'com.hk', PH: 'com.ph', MX: 'com.mx', CO: 'com.co', PE: 'com.pe', AR: 'com.ar', EC: 'com.ec', TR: 'com.tr', NG: 'com.ng', KE: 'co.ke', TZ: 'co.tz', EG: 'com.eg', PK: 'com.pk', BD: 'com.bd', CN: 'com.cn', TW: 'com.tw', UA: 'com.ua' }
/** Adresses probables du site d'un opérateur dont on n'a que le nom. Chacune est ensuite vérifiée. */
export function guesses(name: string, country: string): string[] {
  const words = low(name).replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' '); if (!words[0] || words.length > 7) return []
  const joined = words.join(''), short = words.filter(w => !['and', 'the', 'of', 'services', 'service'].includes(w)).join(''), ends = ['com', ...(country && country !== 'US' ? [CC[country] ?? country.toLowerCase()] : ['aero', 'net']), ...(country !== 'US' ? ['aero'] : [])]
  if (joined.length < 5 || joined.length > 40) return []
  return [...new Set([...ends.map(e => `${joined}.${e}`), ...(words.length > 1 ? [`${words.join('-')}.com`] : []), ...(short !== joined && short.length > 5 ? [`${short}.com`] : []), ...(WEAK.has(words.at(-1)!) ? [] : [`fly${joined}.com`])])]
}
const strong = (s: string) => low(s).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !WEAK.has(w))
/** Un sigle commun ne suffit pas : il faut aussi un mot du nom en commun. */
const kin = (a: Company, b: Company) => { const w = strong(a.name); return strong(b.name).some(x => w.includes(x)) }
/** Complète l'annuaire sans doublon : même nom dans le même pays, même site, ou même sigle avec un nom proche. */
export function mergeCompanies(base: Company[], added: Company[]): Company[] {
  const out = base.map(c => ({ ...c })), by = new Map<string, Company>(), keys = (c: Company) => [companyKey(c), ...(c.code.length === 3 && c.country ? [`code:${c.code}${c.country}`] : []), ...(c.site ? [`site:${rootOf(new URL(c.site).hostname)}`] : [])]
  const index = (c: Company) => { for (const k of keys(c)) if (!by.has(k)) by.set(k, c) }; out.forEach(index)
  for (const a of added) {
    const old = keys(a).map(k => { const c = by.get(k); return c && (!k.startsWith('code:') || kin(c, a)) ? c : undefined }).find(Boolean) ?? (a.country ? undefined : by.get(`${keyOfName(a.name)}|`))
    if (!old) { const c = { ...a, country: a.country ?? '', code: a.code ?? '' }; out.push(c); index(c); continue }
    old.site ??= a.site; old.url ||= a.url; old.code ||= a.code; if (!old.email && a.email) { old.email = a.email; old.ask = a.ask } if (a.tried) old.tried = a.tried; index(old)
  }
  return out
}
