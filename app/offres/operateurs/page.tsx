import { Operators, type Operator } from '../../../components/Operators'
import { OffersHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { catalog } from '../../../lib/catalog'
import { listContacts, listTracks } from '../../../lib/db'
import { countryName } from '../../../lib/geo'
import { getLang } from '../../../lib/lang'
import operators from '../../../lib/operators.json'

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
export default async function Page() {
  const user = await requireUser(), lang = await getLang(), mine = new Set(listContacts(user.id).map(o => key(o.airline))), sent = new Set(listTracks(user.id).map(o => key(o.airline)))
  // Le code seul ne suffit pas : des opérateurs sans code officiel partagent un sigle avec une compagnie d'un autre pays.
  const offers = catalog().filter(o => o.status !== 'fermee'), count = new Map<string, number>(); for (const o of offers) for (const k of new Set([`${o.code}${o.country}`, key(o.airline)])) count.set(k, (count.get(k) ?? 0) + 1)
  const list: Operator[] = (operators as [string, string, string, string?, string?, number?][]).map(([name, code, country, url = '', email = '', ask = 0]) => ({
    name, code, country, url, email, ask: !!ask, countryName: country ? countryName(country, lang) : '', sent: sent.has(key(name)), offers: count.get(key(name)) ?? (code ? count.get(code + country) : undefined) ?? 0, known: mine.has(key(name)) ? 'liste' : null,
  }))
  // Ceux qu'on peut contacter tout de suite passent devant ; l'ordre alphabétique est gardé dans chaque groupe.
  list.sort((a, b) => Number(b.offers > 0) - Number(a.offers > 0) || Number(!!(b.url || b.email)) - Number(!!(a.url || a.email)))
  return <Shell userId={user.id} at="offres"><OffersHead at="operateurs" count={list.length} links={list.filter(o => o.url).length} /><Operators operators={list} /></Shell>
}
