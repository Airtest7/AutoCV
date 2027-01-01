import { resolve4 } from 'node:dns/promises'
import { guesses, isHome, isService, mergeCompanies, type Company } from '../lib/contacts'
import { directory, listSources, noteSource, saveCompanies } from '../lib/db'
import { pdfRead } from '../lib/extract'
import { brand, caa, cato, dgac, faa, sheet, tco, WIKIDATA, wikidata, type Listed } from '../lib/lists'
import { links } from '../lib/ats'
import { file, get, within } from './web'

const MONTH = 30 * 24 * 3_600_000
const pdf = async (url: string) => (await pdfRead(await file(url))).lines.map(l => l.map(c => c.text))
// Listes publiées par les autorités, et Wikidata. On n'y prend que le nom, le pays, le sigle et le site.
const LISTS: [string, () => Promise<Listed[]>][] = [
  ['Wikidata', async () => wikidata((await get(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(WIKIDATA)}`, { public: true })).body)],
  ['FAA Part 135', async () => faa(sheet(await file('https://www.faa.gov/about/officeorg/headquartersoffices/avs/faa-certificated-aircraft-operators-legal-part-135-holders.xlsx')))],
  ['CAA britannique', async () => {
    const page = await get('https://www.caa.co.uk/data-and-analysis/approved-persons-and-organisations/approved-organisations/holders-of-air-operator-certificates/')
    const url = links(page.body, page.url).find(l => /aoc-holders-list[^/]*\.pdf/i.test(l.url))?.url; if (!url) throw new Error('liste introuvable'); return caa(await pdf(url))
  }],
  ['EASA, pays tiers', async () => tco(await pdf('https://www.easa.europa.eu/download/tco-lists/TCO%20Status%20Report.pdf'))],
  ['Canada', async () => cato(await pdf('https://www.transportation.gov/sites/dot.gov/files/2026-12/Canadian%20Air%20Taxi%20as%20of%2012-18-2026.pdf'))],
  ['DGAC', async () => dgac(await pdf('https://www.ecologie.gouv.fr/sites/default/files/documents/Liste%20des%20exploitants%20Avions%20ayant%20un%20certificat%20de%20transporteur%20a%C3%A9rien%20valide%20-%20version%2013%20janvier%202026.pdf'))],
]

/** Essaie les adresses les plus probables, et n'en retient une que si la page est bien celle de la compagnie. */
export async function findSite(c: Company): Promise<string | null> {
  for (const host of guesses(c.name, c.country)) {
    if (!(await within(4000, resolve4(host)).catch(() => []) as string[]).length) continue
    const r = await within(15_000, get(`https://${host}/`)).catch(() => null) ?? await within(15_000, get(`https://www.${host}/`)).catch(() => null)
    if (r && r.status < 400 && isHome(r.body, c.name)) return new URL(r.url).origin + '/'
  }
  return null
}

/** Met l'annuaire à jour : listes officielles une fois par mois, puis le site des compagnies qui n'en ont pas. */
export async function refreshDirectory(log: (s: string) => void = () => {}) {
  const seen = new Map(listSources().filter(s => s.key.startsWith('annuaire:') && !s.error).map(s => [s.key, s.at])), due = (at?: string) => !at || Date.now() - Date.parse(at) > MONTH
  await Promise.all(LISTS.map(async ([name, read]) => {
    const key = `annuaire:${name}`; if (!due(seen.get(key))) return
    try {
      const list = (await within(120_000, read())).filter(c => c.name.length > 1 && c.name.length < 80), before = directory(), known = new Set(before.map(c => JSON.stringify(c)))
      const fresh = mergeCompanies(before, list.map(c => ({ code: '', ...c, name: c.name === c.name.toUpperCase() ? brand(c.name) : c.name, email: c.email && isService(c.email) ? c.email.toLowerCase() : undefined, ...(c.email && { ask: 2 as const }) }))).filter(c => !known.has(JSON.stringify(c)))
      saveCompanies(fresh); noteSource(key, name, list.length, null); log(`${name} : ${list.length} compagnies, ${fresh.length} nouvelles ou complétées`)
    } catch (e) { noteSource(key, name, 0, (e as Error).message.slice(0, 120)); log(`${name} : ${(e as Error).message}`) }
  }))
  const todo = directory().filter(c => !c.site && !c.url && due(c.tried)); let at = 0, found = 0
  await Promise.all(Array.from({ length: 40 }, async () => {
    for (let c; (c = todo[at++]);) { const site = await findSite(c); saveCompanies([{ name: c.name, code: c.code, country: c.country, tried: new Date().toISOString().slice(0, 10), ...(site && { site }) }]); if (site) found++; if (at % 200 === 0) log(`${at}/${todo.length} sites cherchés, ${found} trouvés`) }
  }))
  log(`${directory().length} compagnies, ${found} sites trouvés sur ${todo.length} cherchés`)
}
