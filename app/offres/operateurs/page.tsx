import { Operators, type Operator } from '../../../components/Operators'
import { OffersHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { listContacts } from '../../../lib/db'
import { countryName } from '../../../lib/geo'
import { OFFERS } from '../../../lib/offers'
import operators from '../../../lib/operators.json'

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
export default async function Page() {
  const user = await requireUser(), mine = new Set(listContacts(user.id).map(o => key(o.airline))), codes = new Set(OFFERS.map(o => o.code)), names = new Set(OFFERS.map(o => key(o.airline)))
  const list: Operator[] = (operators as [string, string, string][]).map(([name, code, country]) => ({ name, code, country, countryName: country ? countryName(country) : '', known: (code && codes.has(code)) || names.has(key(name)) ? 'suivie' : mine.has(key(name)) ? 'liste' : null }))
  return <Shell userId={user.id} at="offres"><OffersHead at="operateurs" count={list.length} /><Operators operators={list} /></Shell>
}
