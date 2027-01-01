import type { Browser } from 'playwright-core'
import { atsOf, boardsIn, detail, keyOf, links, READERS, structured, type Ats, type Fetched, type Found, type Get, type Lead, type Source } from '../lib/ats'
import { dropSeed, lastCollect, listSources, noteSource, savePostings } from '../lib/db'
import operators from '../lib/operators.json'
import { isPilotJob, plainText, readCriteria, toOffer, type Employer, type Raw } from '../lib/posting'
import fixed from '../lib/sources.json'
import type { Offer } from '../lib/types'

// Le collecteur lit des pages publiques, sans compte, à un rythme lent, et respecte robots.txt.
const AGENT = 'Mozilla/5.0 (compatible; PilotJobReader/1.0)', EVERY = 12 * 3600_000, MAX_BYTES = 6_000_000
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Une requête à la fois par site, avec une pause entre deux. */
const turns = new Map<string, Promise<unknown>>()
function inTurn<T>(host: string, work: () => Promise<T>, gap = 350): Promise<T> {
  const mine = (turns.get(host) ?? Promise.resolve()).then(work), next = mine.catch(() => {}).then(() => wait(gap)); turns.set(host, next); return mine
}
async function raw(url: string, json?: unknown): Promise<Fetched> {
  const r = await fetch(url, { method: json ? 'POST' : 'GET', redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'user-agent': AGENT, accept: json ? 'application/json' : 'text/html,application/json;q=0.9,*/*;q=0.8', 'accept-language': 'en,fr;q=0.8', ...(json ? { 'content-type': 'application/json' } : {}) }, ...(json ? { body: JSON.stringify(json) } : {}) })
  const type = r.headers.get('content-type') ?? ''; if (type && !/text|json|xml/.test(type)) { await r.body?.cancel(); throw new Error('pas une page') }
  const body = await r.text(); return { status: r.status, url: r.url || url, body: body.slice(0, MAX_BYTES) }
}
const rules = new Map<string, Promise<[boolean, string][]>>()
export function parseRobots(text: string): [boolean, string][] {
  const out: [boolean, string][] = []; let on = false, naming = false
  for (const line of text.split(/\r?\n/)) {
    const m = line.replace(/#.*/, '').match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i); if (!m) continue
    if (/^user/i.test(m[1])) { on = (naming && on) || m[2] === '*'; naming = true } else { naming = false; if (on && m[2]) out.push([/^allow/i.test(m[1]), m[2]]) }
  }
  return out
}
/** La règle la plus précise l'emporte ; à égalité, l'autorisation. */
export function allowed(list: [boolean, string][], path: string) {
  let best = -1, ok = true
  for (const [allow, rule] of list) { const r = new RegExp(`^${rule.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$$/, '(?![\\s\\S])')}`); if (r.test(path) && (rule.length > best || (rule.length === best && allow))) { best = rule.length; ok = allow } }
  return ok
}
async function mayRead(url: string) {
  const u = new URL(url); if (!rules.has(u.origin)) rules.set(u.origin, raw(`${u.origin}/robots.txt`).then(r => (r.status < 400 && !/<html/i.test(r.body) ? parseRobots(r.body) : []), () => []))
  return allowed(await rules.get(u.origin)!, u.pathname + u.search)
}
const get: Get = async (url, init = {}) => {
  // Les flux publics des systèmes de recrutement sont faits pour être lus par d'autres sites.
  if (!init.public && !(await mayRead(url))) throw new Error('lecture refusée par le site (robots.txt)')
  // Workday compte les visites pour tous ses clients ensemble : un seul tour, plus lent.
  const host = new URL(url).host, shared = /\.myworkdayjobs\.com$/.test(host)
  return inTurn(shared ? 'workday' : host, async () => { const r = await raw(url, init.json); if (r.status !== 429 && r.status !== 503) return r; await wait(shared ? 20_000 : 5000); return raw(url, init.json) }, shared ? 1500 : 350)
}

/** Certaines pages n'existent qu'une fois leur script exécuté : on les ouvre alors dans un vrai navigateur. */
let drawing = 0
async function draw(browser: Browser | null, url: string): Promise<Fetched | null> {
  if (!browser || !(await mayRead(url))) return null
  while (drawing >= 3) await wait(200)
  drawing++
  const page = await browser.newPage({ userAgent: AGENT }).catch(() => null)
  try {
    if (!page) return null
    await page.route('**/*', r => (['image', 'media', 'font'].includes(r.request().resourceType()) ? r.abort() : r.continue()))
    const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20_000 }); await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})
    const frames = await Promise.all(page.frames().slice(0, 6).map(f => f.content().catch(() => '')))
    return { status: res?.status() ?? 200, url: page.url(), body: frames.join('\n').slice(0, MAX_BYTES) }
  } catch { return null } finally { drawing--; await page?.close().catch(() => {}) }
}

const AD = /requirement|qualification|minimum|licen[cs]e|hours|heures|experience|apply|profil|candidat|bewerb|voraussetz|requisito/i
// Pages de présentation : elles parlent de pilotes sans proposer de poste.
const TALK = /^(?:our |the |for |meet |become |why |life |being |all )|\b(?:login|portal|academy|training|stories|story|faq|benefits|pay|salary|news|blog|interview with|a day in|lounge|shop|resources|uniform|union|career path|pathway info|guide|how to|what|who|handbook|memory|retire|school|program overview|learn more|read more|requirements|mentor|application status)\b/i
const BARE = /^(?:pilots?|pilotes?|captains?|piloten|piloti|pilotos|pilot careers?|pilot jobs?|careers? pilots?|pilot (?:opportunities|recruitment|vacancies|positions|openings|hiring)|recrutement pilotes?|flight crew)$/i
const SKIP_URL = /\/(?:news|blog|press|media|article|stories|story|events?|investors?|privacy|cookie|terms|login|signin)(?:[/-]|$)|\.(?:pdf|docx?|jpe?g|png|zip)(?:$|\?)|facebook|twitter|instagram|linkedin|youtube|indeed|glassdoor|x\.com|whatsapp|t\.me/i
const MORE = /pilot|flight[- ]?(?:crew|deck|ops|operations)|vacanc|open(?:ing|[- ]position)|current (?:jobs|opportunit)|job (?:search|board|list|opening|offer)|search (?:jobs|all)|(?:see|view|all|our|open) (?:jobs|positions|roles|vacanc)|^jobs?$|^careers?$|offres|stellen|nos postes|join us|apply/i

type Who = Employer & { find?: string }
const known = new Map((operators as [string, string, string, ...unknown[]][]).map(([name, code, country]) => [plain(name), { name, code, country }]))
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
type Result = { offers: Offer[]; more: Source[] }
async function readBoard(s: Source, who: Who, browser: Browser | null, today: string): Promise<Result> {
  if (s.ats === 'page') return readPage(s.id, who, browser, today)
  // Certains sites n'ouvrent leur liste qu'à un navigateur, qui garde leurs cookies.
  const read: Get = s.ats !== 'icims' ? get : async url => (await draw(browser, url)) ?? { status: 503, url, body: '' }
  const leads = (await READERS[s.ats](s.id, read)).filter(l => l.title && l.url && isPilotJob(l.title)).slice(0, 120)
  const raws = await Promise.all(leads.map(l => open(l, browser)))
  return { offers: merge(raws.flatMap(r => { const o = r && toOffer(r, r.employer && PUBLIC.includes(s.ats) ? employer(r.employer, r.country?.length === 2 ? r.country : who.country) : who, today); return o && (!PUBLIC.includes(s.ats) || r!.employer) ? [o] : [] })), more: [] }
}

/** Page d'une compagnie : annonces sur place, listes connues qu'elle cite, et pages « offres » un clic plus loin. */
async function readPage(start: string, who: Who, browser: Browser | null, today: string): Promise<Result> {
  const more = new Map<string, Source>(), leads = new Map<string, Lead>(), offers: Offer[] = [], done = new Set<string>()
  const add = (r: Raw) => { const o = toOffer(r, who, today); if (o) offers.push(o) }
  const visit = async (url: string, depth: number): Promise<void> => {
    if (done.has(url) || done.size > 7) return; done.add(url)
    let r = await get(url).catch(e => { if (depth === 0 && /robots/.test(String(e))) throw e; return null })
    const look = (f: Fetched) => {
      for (const s of boardsIn(f.body)) if (s.id !== start) more.set(keyOf(s), s)
      for (const x of structured(f.body, f.url)) if (isPilotJob(x.title)) add(x)
      const all = links(f.body, f.url).filter(l => !SKIP_URL.test(l.url) && l.url.split('#')[0] !== f.url.split('#')[0])
      for (const l of all) { const board = atsOf(l.url); if (board && board.ats !== 'page') continue; if (isPilotJob(l.text) && !TALK.test(l.text) && !leads.has(l.url)) leads.set(l.url, { title: l.text, url: l.url }) }
      return all
    }
    let found = r && r.status < 400 ? look(r) : []
    const thin = !r || r.status >= 400 || (!leads.size && !more.size && !offers.length && (plainText(r.body).length < 1500 || /__NEXT_DATA__|id="(?:root|app|__nuxt)"|ng-app|data-reactroot|<iframe/i.test(r.body)))
    if (thin) { const d = await draw(browser, url); if (d && d.status < 400) { r = d; found = look(d) } else if (!r || r.status >= 400) { if (depth === 0) throw new Error(r ? `HTTP ${r.status}` : 'page inaccessible'); return } }
    if (depth < 1 && r) {
      const site = new URL(r.url).hostname.split('.').slice(-2).join('.')
      const next = found.filter(l => !leads.has(l.url) && !atsOf(l.url) && (MORE.test(l.text) || /\/(?:jobs?|careers?|vacanc\w*|openings?|pilots?|recruit\w*|carriere\w*|emplois?|stellen\w*)(?:\/|$|\?)/i.test(l.url)) && l.text.length < 70 && (l.url.includes(site) || /career|job|recruit|talent/i.test(l.url)))
      const rank = (l: { url: string; text: string }) => (/pilot|flight[- ]?(?:crew|deck)/i.test(l.text + l.url) ? 0 : /vacanc|opening|current|search|open/i.test(l.text) ? 1 : 2)
      for (const l of [...new Map(next.map(x => [x.url, x])).values()].sort((a, b) => rank(a) - rank(b)).slice(0, 4)) await visit(l.url, depth + 1)
    }
  }
  await visit(start, 0)
  const seen = new Set(offers.map(o => o.url))
  for (const raw of await Promise.all([...leads.values()].slice(0, 40).filter(l => !seen.has(l.url)).map(l => open(l, browser)))) {
    if (!raw) continue
    const text = plainText(raw.text); if (text.length < 300 || !AD.test(text)) continue
    // « Pilots » tout court est souvent une rubrique : on ne garde la page que si elle pose de vraies conditions d'heures ou de licence.
    const { sure, criteria } = readCriteria(raw.title, text, who.country); if (!sure || (BARE.test(raw.title.trim()) && !criteria.some(c => c.t === 'hours' || c.t === 'anyOf'))) { if (!raw.posted && !(sure || /\/(?:jobs?|vacanc\w*|careers?|o|position|opening|offre\w*)\//i.test(raw.url))) continue; if (BARE.test(raw.title.trim())) continue }
    add(raw)
  }
  return { offers: merge(offers), more: [...more.values()] }
}

const RESUME = 6 * 3_600_000
export type Report = { sources: number; failed: number; offers: number; found: { key: string; name: string; n: number; error?: string }[] }
/** Fait le tour de toutes les sources. Une source en panne garde ses offres précédentes. */
export async function collect(browser: Browser | null, opt: { limit?: number; only?: RegExp; log?: (s: string) => void } = {}): Promise<Report> {
  const today = new Date().toISOString().slice(0, 10), report: Report = { sources: 0, failed: 0, offers: 0, found: [] }, seen = new Set<string>()
  const queue: { s: Source; who: Who }[] = [], push = (s: Source, who: Who) => { const k = keyOf(s); if (!seen.has(k)) { seen.add(k); queue.push({ s, who }) } }
  for (const [ats, id, name, country] of fixed as [Ats, string, string, string][]) push({ ats, id }, employer(name, country))
  for (const [name, code, country, url] of operators as [string, string, string, string?][]) if (url) push(atsOf(url) ?? { ats: 'page', id: url }, { name, code: code || initials(name), country })
  // Un passage interrompu (ordinateur en veille) reprend là où il s'était arrêté.
  const read = new Set(opt.only ? [] : listSources().filter(x => !x.error && Date.now() - Date.parse(x.at) < RESUME).map(x => x.key))
  const work = queue.filter(q => !read.has(keyOf(q.s))).filter(q => !opt.only || opt.only.test(`${keyOf(q.s)} ${q.who.name}`)).slice(0, opt.limit); queue.length = 0; queue.push(...work)
  let at = 0, busy = 0
  const one = async () => {
    for (;;) {
      if (at >= queue.length) { if (!busy) return; await wait(150); continue }
      const { s, who } = queue[at++], key = keyOf(s); busy++
      try {
        const r = await Promise.race([readBoard(s, who, browser, today), wait(180_000).then(() => { throw new Error('trop long') })])
        savePostings(key, who.name, r.offers); if (r.more.length) { const end = queue.splice(at); for (const m of r.more) if (!read.has(keyOf(m))) push(m, who); queue.push(...end) }
        report.offers += r.offers.length; report.found.push({ key, name: who.name, n: r.offers.length })
      } catch (e) { const cause = ((e as Error).cause as { code?: string; message?: string } | undefined), error = `${(e as Error).message}${cause ? ` (${cause.code ?? cause.message})` : ''}`.slice(0, 120); noteSource(key, who.name, 0, error); report.failed++; report.found.push({ key, name: who.name, n: 0, error }) }
      busy--; report.sources++; if (opt.log && report.sources % 20 === 0) opt.log(`${report.sources}/${queue.length} sources, ${report.offers} offres`)
    }
  }
  await Promise.all(Array.from({ length: 10 }, one))
  if (!opt.only && !opt.limit && report.offers) { dropSeed(); noteSource('collecte', 'collecte', report.offers, null) }
  return report
}

let running = false
/** Lancé par l'agent : un passage au plus toutes les douze heures, sans gêner les candidatures. */
export function collectIfDue(browser: Browser) {
  const last = lastCollect(); if (running || process.env.COLLECT === '0' || (last && Date.now() - Date.parse(last) < EVERY)) return
  running = true; console.log('Recherche de nouvelles offres…')
  void collect(browser).then(r => console.log(`${r.offers} offres trouvées sur ${r.sources} sources, ${r.failed} sources muettes`), e => console.error('Recherche interrompue', e)).finally(() => { running = false })
}
