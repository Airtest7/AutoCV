import { Operators, type Operator } from '../../../components/Operators'
import { OffersHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { listContacts, listTracks } from '../../../lib/db'
import { countryName } from '../../../lib/geo'
import { getLang } from '../../../lib/lang'
import { OFFERS } from '../../../lib/offers'
import operators from '../../../lib/operators.json'

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
export default async function Page() {
  const user = await requireUser(), lang = await getLang(), mine = new Set(listContacts(user.id).map(o => key(o.airline))), sent = new Set(listTracks(user.id).map(o => key(o.airline)))
  // Le code seul ne suffit pas : des opérateurs sans code officiel partagent un sigle avec une compagnie d'un autre pays.
  const codes = new Set(OFFERS.map(o => `${o.code}${o.country}`)), names = new Set(OFFERS.map(o => key(o.airline)))
  const list: Operator[] = (operators as [string, string, string, string?, string?, number?][]).map(([name, code, country, url = '', email = '', ask = 0]) => ({
    name, code, country, url, email, ask: !!ask, countryName: country ? countryName(country, lang) : '', sent: sent.has(key(name)), known: (code && codes.has(code + country)) || names.has(key(name)) ? 'suivie' : mine.has(key(name)) ? 'liste' : null,
  }))
  // Ceux qu'on peut contacter tout de suite passent devant ; l'ordre alphabétique est gardé dans chaque groupe.
  list.sort((a, b) => Number(!!(b.url || b.email)) - Number(!!(a.url || a.email)))
  return <Shell userId={user.id} at="offres"><OffersHead at="operateurs" count={list.length} links={list.filter(o => o.url).length} /><Operators operators={list} /></Shell>
}
