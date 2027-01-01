import { Operators, type Operator } from '../../../components/Operators'
import { OffersHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { catalog } from '../../../lib/catalog'
import { companyKey, keyOfName } from '../../../lib/contacts'
import { directory, lastCollect, listContacts, listTracks } from '../../../lib/db'
import { countryName } from '../../../lib/geo'
import { getLang } from '../../../lib/lang'

export default async function Page() {
  const user = await requireUser(), lang = await getLang(), contacts = listContacts(user.id), mine = new Set(contacts.flatMap(o => [keyOfName(o.airline), o.email!.toLowerCase()])), sent = new Set(listTracks(user.id).map(o => keyOfName(o.airline)))
  // Le code seul ne suffit pas : des opérateurs sans code officiel partagent un sigle avec une compagnie d'un autre pays.
  const count = new Map<string, number>(); for (const o of catalog()) if (o.status !== 'fermee') for (const k of new Set([`${o.code}${o.country}`, `${keyOfName(o.airline)}|`, companyKey({ name: o.airline, country: o.country })])) count.set(k, (count.get(k) ?? 0) + 1)
  const list: Operator[] = directory().map(c => {
    const name = keyOfName(c.name), offers = count.get(companyKey(c)) ?? (c.code.length === 3 && c.country ? count.get(c.code + c.country) : undefined) ?? (c.country ? undefined : count.get(`${name}|`))
    return { key: companyKey(c), name: c.name, code: c.code, country: c.country, ...(c.url && { url: c.url }), ...(c.site && { site: c.site }), ...(c.email && { email: c.email, ask: c.ask ?? 0 }), ...(offers && { offers }), ...(mine.has(name) || (c.email && mine.has(c.email.toLowerCase())) ? { listed: true } : {}), ...(sent.has(name) && { sent: true }) }
  })
  // Ceux qu'on peut contacter tout de suite passent devant : adresse de recrutement, adresse générale, page de recrutement.
  const rank = (o: Operator) => (o.email ? (o.ask === 0 ? 0 : o.ask === 2 ? 1 : 2) : o.url ? 3 : o.site ? 4 : 5)
  list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, lang))
  const free = list.filter(o => !o.offers), names = Object.fromEntries([...new Set(list.map(o => o.country).filter(Boolean))].map(c => [c, countryName(c, lang)]))
  return <Shell userId={user.id} at="offres"><OffersHead at="operateurs" count={free.length} mails={free.filter(o => o.email).length} /><Operators operators={list} names={names} checked={lastCollect()} waiting={contacts.length} /></Shell>
}
