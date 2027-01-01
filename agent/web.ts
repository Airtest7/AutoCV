import type { Browser } from 'playwright-core'
import type { Fetched, Get } from '../lib/ats'

// Le collecteur lit des pages publiques, sans compte, à un rythme lent, et respecte robots.txt.
const AGENT = 'Mozilla/5.0 (compatible; PilotJobReader/1.0)', MAX_BYTES = 6_000_000
export const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
/** Aucune lecture n'a le droit de bloquer les autres. */
export const within = <T>(ms: number, work: Promise<T>): Promise<T> => { let t: NodeJS.Timeout; return Promise.race([work, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('trop long')), ms) })]).finally(() => clearTimeout(t)) }

/** Une requête à la fois par site, avec une pause entre deux. */
const turns = new Map<string, Promise<unknown>>()
function inTurn<T>(host: string, work: () => Promise<T>, gap = 350): Promise<T> {
  const mine = (turns.get(host) ?? Promise.resolve()).then(work), next = mine.catch(() => {}).then(() => wait(gap)); turns.set(host, next); return mine
}
/** Fichier publié par une administration : classeur ou PDF. */
export async function file(url: string): Promise<Buffer> {
  if (!(await mayRead(url))) throw new Error('lecture refusée par le site (robots.txt)')
  const r = await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { 'user-agent': AGENT } }); if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return Buffer.from(await r.arrayBuffer())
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
export async function mayRead(url: string) {
  const u = new URL(url); if (!rules.has(u.origin)) rules.set(u.origin, raw(`${u.origin}/robots.txt`).then(r => (r.status < 400 && !/<html/i.test(r.body) ? parseRobots(r.body) : []), () => []))
  return allowed(await rules.get(u.origin)!, u.pathname + u.search)
}
export const get: Get = async (url, init = {}) => {
  // Les flux publics des systèmes de recrutement sont faits pour être lus par d'autres sites.
  if (!init.public && !(await mayRead(url))) throw new Error('lecture refusée par le site (robots.txt)')
  // Workday compte les visites pour tous ses clients ensemble : un seul tour, plus lent.
  const host = new URL(url).host, shared = /\.myworkdayjobs\.com$/.test(host)
  return inTurn(shared ? 'workday' : host, async () => { const r = await raw(url, init.json); if (r.status !== 429 && r.status !== 503) return r; await wait(shared ? 20_000 : 5000); return raw(url, init.json) }, shared ? 1500 : 350)
}

/** Certaines pages n'existent qu'une fois leur script exécuté : on les ouvre alors dans un vrai navigateur. */
const PAGES = Number(process.env.COLLECT_PAGES) || 4
let drawing = 0
export async function draw(browser: Browser | null, url: string): Promise<Fetched | null> {
  if (!browser || !(await mayRead(url))) return null
  while (drawing >= PAGES) await wait(200)
  drawing++
  const page = await within(10_000, browser.newPage({ userAgent: AGENT })).catch(() => null)
  try {
    if (!page) return null
    await page.route('**/*', r => (['image', 'media', 'font'].includes(r.request().resourceType()) ? r.abort() : r.continue()))
    const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20_000 }); await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})
    const frames = await Promise.all(page.frames().slice(0, 6).map(f => within(6000, f.content()).catch(() => '')))
    return { status: res?.status() ?? 200, url: page.url(), body: frames.join('\n').slice(0, MAX_BYTES) }
  } catch { return null } finally { if (page) await within(5000, page.close()).catch(() => {}); drawing-- }
}
