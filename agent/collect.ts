import type { Browser } from 'playwright-core'
import { atsOf, boardsIn, detail, keyOf, links, READERS, structured, type Ats, type Fetched, type Found, type Get, type Lead, type Source } from '../lib/ats'
import { better, emailsIn, openCall, rootOf, type Address, type Company } from '../lib/contacts'
import { directory, lastCollect, listSources, noteSource, prunePostings, saveCompanies, savePostings } from '../lib/db'
import { JUDGED, isHiring, isOpening, verdict } from '../lib/judge'
import { isPilotJob, plainText, readCriteria, toOffer, type Employer, type Raw } from '../lib/posting'
import fixed from '../lib/sources.json'
import type { Offer } from '../lib/types'
import { refreshDirectory } from './directory'
import { draw, get, wait, within } from './web'

const EVERY = 12 * 3600_000
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

const AD = /requirement|qualification|minimum|licen[cs]e|hours|heures|experience|apply|profil|candidat|bewerb|voraussetz|requisito/i
// Pages de présentation : elles parlent de pilotes sans proposer de poste.
const TALK = /^(?:our |the |for |meet |become |why |life |being |all )|\b(?:login|portal|academy|training|stories|story|faq|benefits|pay|salary|news|blog|interview with|a day in|lounge|shop|resources|uniform|union|career path|pathway info|guide|how to|what|who|handbook|memory|retire|school|program overview|learn more|read more|requirements|mentor|application status)\b/i
const BARE = /^(?:pilots?|pilotes?|captains?|piloten|piloti|pilotos|pilot careers?|pilot jobs?|careers? pilots?|pilot (?:opportunities|recruitment|vacancies|positions|openings|hiring)|recrutement pilotes?|flight crew)$/i
/** Titre d'une page qui porte sur un seul poste : une fonction et un avion, ou une fonction seule bien nommée. */
const PRECISE = /^(?:type[- ]rated |non[- ]type[- ]rated |experienced |direct[- ]entry )*(?:first officers?|captains?|co-?pilots?|commandants?|copilotes?)\b/i
const SKIP_URL = /milesandbonus|loyalty|frequent-?fl[iy]er|\/(?:enroll?|membership)(?:[/?]|$)|\/(?:news|blog|press|media|article|stories|story|events?|investors?|privacy|cookie|terms|login|signin)(?:[/-]|$)|\.(?:pdf|docx?|jpe?g|png|zip)(?:$|\?)|facebook|twitter|instagram|linkedin|youtube|indeed|glassdoor|x\.com|whatsapp|t\.me/i
const MORE = /pilot|flight[- ]?(?:crew|deck|ops|operations)|vacanc|open(?:ing|[- ]position)|current (?:jobs|opportunit)|job (?:search|board|list|opening|offer)|search (?:jobs|all)|(?:see|view|all|our|open) (?:jobs|positions|roles|vacanc)|^jobs?$|^careers?$|offres|stellen|nos postes|join us|apply/i

// Liens qui mènent au recrutement ou aux adresses, dans les langues des compagnies.
const CAREERS = /career|\bjobs?\b|employ|vacanc|recruit|work (?:with|for|at) |join (?:us|our|the team)|hiring|karriere|stellen|emploi|recrutement|carri[eè]re|rejoi(?:gn|ndre)|empleo|trabaj[ae]|lavora|opportunit|vagas|trabalh|carreira|kariera|praca|kari[yj]er|rekry|ledig|\bjobb|werken bij|vacature|карьер|ваканс|採用|招聘|채용/i
const CONTACT = /contact|kontakt|contatt|contato|impressum|imprint|iletisim|контакт|联系|お問い合わせ/i

/** home : la source est l'accueil d'une compagnie, pas sa page de recrutement. */
type Who = Employer & { home?: boolean; /** Compagnie de l'annuaire, dont on note la page et l'adresse. */ listed?: Company }
/** L'annonce d'une page de groupe, rangée chez la compagnie que son titre nomme. */
export function named(o: Offer, group: { name: string; code: string }[]): Offer { const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), t = ` ${words(o.titleEn || o.title)} `, w = group.find(g => { const n = words(g.name), short = n.replace(/ (?:air ?lines?|airways|air|aviation)$/, ''); return t.includes(` ${n} `) || (short.length > 4 && t.includes(` ${short} `)) }); return w ? { ...o, airline: w.name, code: w.code } : o }
/** Ce qu'une lecture apprend sur une compagnie. Les initiales affichées faute de sigle officiel n'y entrent pas : deux compagnies les partagent souvent. */
export const learned = (c: Company, contact: NonNullable<Result['contact']>): Company => ({ name: c.name, code: c.code, country: c.country, ...contact })
const known = new Map<string, Employer>()
const initials = (name: string) => (name.replace(/\b(?:aviation|air|airlines?|the|of|jets?)\b/gi, '').trim() || name).replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase()
const employer = (name: string, country: string): Who => { const o = known.get(plain(name)); return { name, country: country || o?.country || '', code: o?.code || initials(name) } }

/** Le même poste publié pour plusieurs bases ne fait qu'une offre. */
export function merge(offers: Offer[]): Offer[] {
  const out = new Map<string, { o: Offer; places: string[] }>()
  for (const o of offers) {
    const key = `${plain(o.title)}|${o.country}|${JSON.stringify(o.criteria)}`, seen = out.get(key)
    if (seen) { if (o.place && !seen.places.includes(o.place)) seen.places.push(o.place); if ((o.live?.posted ?? '') > (seen.o.live?.posted ?? '')) seen.o.live!.posted = o.live!.posted } else out.set(key, { o, places: o.place ? [o.place] : [] })
  }
  return [...out.values()].map(({ o, places }) => (places.length > 1 ? { ...o, place: `${places[0]} +${places.length - 1}` } : o))
}

async function open(lead: Lead, browser: Browser | null): Promise<Found | null> {
  if (lead.text && lead.text.length > 200) return { ...lead, text: lead.text }
  try {
    const url = lead.from ?? lead.url; let r = await get(url).catch(() => null), raw = r && r.status < 400 ? detail(lead, r) : null
    if (!raw || plainText(raw.text).length < 400) { const d = await draw(browser, lead.url); if (d && d.status < 400) { const better = detail(lead, d); if (plainText(better.text).length > plainText(raw?.text ?? '').length) raw = better } }
    return raw
  } catch { return null }
}

/** Services publics de l'emploi : l'employeur vient de l'annonce. */
const PUBLIC: Ats[] = ['eures', 'jobtech', 'jobbank', 'findajob']
type Result = { offers: Offer[]; more: Source[]; /** Lecture arrêtée par le temps : les offres déjà connues ne sont pas effacées. */ partial?: boolean; contact?: { url?: string; email?: string; ask?: Address['ask'] } }
async function readBoard(s: Source, who: Who, browser: Browser | null, today: string): Promise<Result> {
  if (s.ats === 'page') return readPage(s.id, who, browser, today)
  // Certains sites n'ouvrent leur liste qu'à un navigateur, qui garde leurs cookies.
  const read: Get = s.ats !== 'icims' ? get : async url => (await draw(browser, url)) ?? { status: 503, url, body: '' }
  const leads = (await READERS[s.ats](s.id, read)).filter(l => l.title && l.url && isPilotJob(l.title)).slice(0, 120)
  const raws = await Promise.all(leads.map(l => open(l, browser)))
  return { offers: merge(raws.flatMap(r => { const o = r && toOffer(r, r.employer && PUBLIC.includes(s.ats) ? employer(r.employer, r.country?.length === 2 ? r.country : who.country) : who, today); return o && (!PUBLIC.includes(s.ats) || r!.employer) ? [o] : [] })), more: [] }
}

/** Site d'une compagnie : annonces sur place, listes connues qu'il cite, pages « offres » un clic plus loin, et adresse où écrire. */
export async function readPage(start: string, who: Who, browser: Browser | null, today: string, read: Get = get): Promise<Result> {
  const more = new Map<string, Source>(), leads = new Map<string, Lead>(), offers: Offer[] = [], done = new Set<string>(), mails: Address[] = [], calls: { url: string; body: string }[] = []
  // Un site lent rend ce qu'il a donné, au lieu de tout perdre.
  const began = Date.now(), late = (s: number) => Date.now() - began > s * 1000; let partial = false
  const careers: { url: string; rank: number }[] = []
  const add = (r: Raw) => { const o = toOffer(r, who, today); if (o) offers.push(o) }, hiring = () => mails.some(m => m.ask === 0)
  const visit = async (url: string, depth: number, role: 'home' | 'careers' | 'contact'): Promise<void> => {
    if (done.has(url) || done.size > 8) return; if (depth && late(90)) { partial = true; return } done.add(url)
    let r = await read(url).catch(e => { if (depth === 0 && /robots/.test(String(e))) throw e; return null })
    const look = (f: Fetched) => {
      mails.push(...emailsIn(f.body, f.url))
      if (role === 'contact') return []
      for (const s of boardsIn(f.body)) if (s.id !== start) more.set(keyOf(s), s)
      for (const x of structured(f.body, f.url)) if (isPilotJob(x.title)) add(x)
      const all = links(f.body, f.url).filter(l => !SKIP_URL.test(l.url) && l.url.split('#')[0] !== f.url.split('#')[0])
      if (role === 'careers') {
        const before = leads.size + more.size
        for (const l of all) { const board = atsOf(l.url); if (board && board.ats !== 'page') continue; if (isPilotJob(l.text) && !TALK.test(l.text) && !BARE.test(l.text.trim()) && !leads.has(l.url)) leads.set(l.url, { title: l.text, url: l.url }) }
        const call = openCall(f.body, f.url), rank = leads.size + more.size > before ? 4 : call === 'ouvert' ? 3 : call ? 2 : /pilot|flight-?crew|cockpit/i.test(f.url) ? 2 : 1
        if (call === 'ouvert') calls.push({ url: f.url, body: f.body })
        careers.push({ url: f.url, rank })
      }
      return all
    }
    let found = r && r.status < 400 ? look(r) : []
    const text = r && r.status < 400 ? plainText(r.body).length : 0, app = r ? /__NEXT_DATA__|id="(?:root|app|__nuxt)"|ng-app|data-reactroot|<iframe/i.test(r.body) : true
    const thin = role === 'contact' ? text < 200 : role === 'home' ? text < 300 || !found.length : !text || (!leads.size && !more.size && !offers.length && !calls.length && (text < 1500 || app))
    if (thin) { const d = await draw(browser, url); if (d && d.status < 400) { r = d; found = look(d) } else if (!r || r.status >= 400) { if (depth === 0) throw new Error(r ? `HTTP ${r.status}` : 'page inaccessible'); return } }
    if (!r || role === 'contact') return
    const site = new URL(r.url).hostname.split('.').slice(-2).join('.'), near = (l: { url: string }) => l.url.includes(site) || /career|job|recruit|talent/i.test(l.url), short = found.filter(l => l.text.length < 70 && !atsOf(l.url) && near(l))
    const paths = (r: RegExp, l: { url: string }) => { try { return r.test(new URL(l.url).pathname.replace(/[-_/]/g, ' ')) } catch { return false } }
    const unique = <T extends { url: string }>(l: T[]) => [...new Map(l.map(x => [x.url.split('#')[0], x])).values()]
    const rank = (l: { url: string; text: string }) => (/pilot|flight[- ]?(?:crew|deck)|cockpit/i.test(l.text + l.url) ? 0 : /vacanc|opening|current|search|open/i.test(l.text) ? 1 : 2)
    if (role === 'home') {
      for (const l of unique(short.filter(l => CAREERS.test(l.text) || paths(CAREERS, l))).sort((a, b) => rank(a) - rank(b)).slice(0, 2)) await visit(l.url, 1, 'careers')
    } else if (depth < (who.home ? 2 : 1)) {
      const next = short.filter(l => !leads.has(l.url) && (MORE.test(l.text) || /\/(?:jobs?|careers?|vacanc\w*|openings?|pilots?|recruit\w*|carriere\w*|emplois?|stellen\w*)(?:\/|$|\?)/i.test(l.url)))
      for (const l of unique(next).sort((a, b) => rank(a) - rank(b)).slice(0, 4)) await visit(l.url, depth + 1, 'careers')
    }
    if (depth === 0 && !hiring()) { const c = unique(short.filter(l => CONTACT.test(l.text) || paths(CONTACT, l)))[0]; if (c) await visit(c.url, 1, 'contact') }
  }
  await visit(start, 0, who.home ? 'home' : 'careers')
  const seen = new Set(offers.map(o => o.url))
  for (const raw of await Promise.all([...leads.values()].slice(0, 40).filter(l => !seen.has(l.url)).map(l => within(Math.max(1000, 160_000 - (Date.now() - began)), open(l, browser)).catch(() => { partial = true; return null })))) {
    if (!raw) continue
    const text = plainText(raw.text); if (text.length < 300 || !AD.test(text) || (!raw.posted && !(verdict({ title: raw.title, url: raw.url, airline: who.name }) === 'poste' && !BARE.test(raw.title.trim()) ? isOpening : isHiring)(text))) continue
    // « Pilots » tout court est souvent une rubrique : on ne garde la page que si elle pose de vraies conditions d'heures ou de licence.
    const { sure, criteria } = readCriteria(raw.title, text, who.country); if (!sure || (BARE.test(raw.title.trim()) && !criteria.some(c => c.t === 'hours' || c.t === 'anyOf'))) { if (!raw.posted && !(sure || /\/(?:jobs?|vacanc\w*|careers?|o|position|opening|offre\w*)\//i.test(raw.url))) continue; if (BARE.test(raw.title.trim())) continue }
    const before = offers.length; add(raw)
    // L'annonce demande d'écrire à une adresse de recrutement : la candidature partira par e-mail.
    const to = emailsIn(raw.text, raw.url).find(m => m.ask === 0); if (to && offers.length > before) offers.at(-1)!.email = to.email
  }
  mails.sort(better); careers.sort((a, b) => b.rank - a.rank)
  // Pas d'annonce datée, mais une page qui recrute des pilotes en continu : c'est une offre aussi.
  const call = !offers.length && calls.at(-1), named = call ? [...call.body.matchAll(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/gi)].map(m => plainText(m[1]).replace(/\n/g, ' ')).find(h => h.length < 90 && PRECISE.test(h) && isPilotJob(h) && !TALK.test(h)) : undefined, to = call ? emailsIn(call.body, call.url).find(m => m.ask === 0) : undefined, o = call && toOffer({ title: named ?? 'Pilot, open application', url: call.url, text: call.body }, who, today)
  if (o) offers.push({ ...o, country: who.country || o.country, ...(!named && { title: 'Pilote, candidature ouverte', live: { ...o.live!, seat: 'pilot' as const, open: true } }), ...(to && { email: to.email }) })
  return { offers: merge(offers).map(o => ({ ...o, live: { ...o.live!, judged: JUDGED } })), more: [...more.values()], partial: partial as boolean, contact: { ...(careers[0] && { url: careers[0].url }), ...(mails[0] && { email: mails[0].email, ask: mails[0].ask }) } }
}

// Une annonce change vite, l'accueil d'une compagnie presque jamais : il n'est relu qu'une fois par semaine.
const RESUME = 6 * 3_600_000, WEEK = 7 * 24 * 3_600_000, WIDTH = 24
export type Report = { sources: number; failed: number; offers: number; emails: number; found: { key: string; name: string; n: number; error?: string }[] }
/** Fait le tour de toutes les sources. Une source en panne garde ses offres précédentes. */
export async function collect(browser: Browser | null, opt: { limit?: number; only?: RegExp; width?: number; log?: (s: string) => void } = {}): Promise<Report> {
  const today = new Date().toISOString().slice(0, 10), report: Report = { sources: 0, failed: 0, offers: 0, emails: 0, found: [] }, seen = new Set<string>()
  // Un tri plus strict s'applique aussi à ce qui a été relevé avant lui.
  prunePostings()
  const queue: { s: Source; who: Who }[] = [], shared = new Map<string, Who[]>(), push = (s: Source, who: Who) => { const k = keyOf(s); shared.set(k, [...(shared.get(k) ?? []), who]); if (!seen.has(k)) { seen.add(k); queue.push({ s, who }) } }
  const companies = directory(), homes = new Set<string>(); known.clear(); for (const c of companies) known.set(plain(c.name), c)
  for (const [ats, id, name, country] of fixed as [Ats, string, string, string][]) push({ ats, id }, employer(name, country))
  for (const c of companies) {
    const who = { name: c.name, code: c.code || initials(c.name), country: c.country, listed: c }
    if (c.url) push(atsOf(c.url) ?? { ats: 'page', id: c.url }, who)
    if (c.site && (!c.url || !c.email)) { const s: Source = { ats: 'page', id: c.site }; homes.add(keyOf(s)); push(s, { ...who, home: true }) }
  }
  // Un passage interrompu (ordinateur en veille) reprend là où il s'était arrêté.
  const read = new Set(opt.only ? [] : listSources().filter(x => Date.now() - Date.parse(x.at) < (x.error ? (/robots|HTTP 40[134]/.test(x.error) ? 2 * EVERY : 0) : homes.has(x.key) ? WEEK : RESUME)).map(x => x.key))
  const work = queue.filter(q => !read.has(keyOf(q.s))).filter(q => !opt.only || opt.only.test(`${keyOf(q.s)} ${q.who.name}`)).slice(0, opt.limit); queue.length = 0; queue.push(...work)
  // Une page commune à un groupe revient à la compagnie dont elle porte le nom de domaine.
  for (const q of queue) if (q.s.ats === 'page') { const root = rootOf(new URL(q.s.id).hostname), owner = shared.get(keyOf(q.s))!.find(w => w.listed?.site && rootOf(new URL(w.listed.site).hostname) === root); if (owner) q.who = owner }
  let at = 0, busy = 0
  const one = async () => {
    for (;;) {
      if (at >= queue.length) { if (!busy) return; await wait(150); continue }
      const { s, who } = queue[at++], key = keyOf(s); busy++
      try {
        const r = await within(200_000, readBoard(s, who, browser, today))
        // Dans une page de groupe, l'annonce qui nomme une autre compagnie du groupe est rangée chez elle.
        const group = (shared.get(key) ?? []).filter(w => w.name !== who.name); if (group.length) r.offers = r.offers.map(o => named(o, group))
        savePostings(key, who.name, r.offers, r.partial); if (who.listed && r.contact) { saveCompanies([learned(who.listed, r.contact)]); if (r.contact.email) report.emails++ }
        if (r.more.length) { const end = queue.splice(at); for (const m of r.more) if (!read.has(keyOf(m))) push(m, who); queue.push(...end) }
        report.offers += r.offers.length; report.found.push({ key, name: who.name, n: r.offers.length })
      } catch (e) { const cause = ((e as Error).cause as { code?: string; message?: string } | undefined), error = `${(e as Error).message}${cause ? ` (${cause.code ?? cause.message})` : ''}`.slice(0, 120); noteSource(key, who.name, 0, error); report.failed++; report.found.push({ key, name: who.name, n: 0, error }) }
      busy--; report.sources++; if (opt.log && report.sources % 20 === 0) opt.log(`${report.sources}/${queue.length} sources, ${report.offers} offres`)
    }
  }
  await Promise.all(Array.from({ length: opt.width ?? WIDTH }, one))
  if (!opt.only && !opt.limit && report.offers) noteSource('collecte', 'collecte', report.offers, null)
  return report
}

let running = false
/** Lancé par l'agent : un passage au plus toutes les douze heures, à petite allure pour ne pas gêner les candidatures. */
export function collectIfDue(browser: Browser) {
  const last = lastCollect(); if (running || process.env.COLLECT === '0' || (last && Date.now() - Date.parse(last) < EVERY)) return
  running = true; console.log('Recherche de nouvelles offres…')
  void refreshDirectory(console.log).then(() => collect(browser, { width: 10 })).then(r => console.log(`${r.offers} offres et ${r.emails} adresses trouvées sur ${r.sources} sources, ${r.failed} sources muettes`), e => console.error('Recherche interrompue', e)).finally(() => { running = false })
}
