import { Pieces } from '../../components/Pieces'
import { DossierHead, Shell } from '../../components/Shell'
import { requireUser } from '../../lib/auth'
import { catalog } from '../../lib/catalog'
import { checklist } from '../../lib/checklist'
import { getProfile, getReads, listContacts, listDocs } from '../../lib/db'

export default async function Page() {
  const user = await requireUser(), docs = listDocs(user.id).filter(d => !d.offerId)
  return <Shell userId={user.id} at="pieces"><DossierHead at="pieces" /><Pieces reads={getReads(user.id)} docs={docs} sections={checklist(getProfile(user.id), [...catalog(), ...listContacts(user.id)], docs)} /></Shell>
}
