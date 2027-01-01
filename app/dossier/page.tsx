import { Pieces } from '../../components/Pieces'
import { DossierHead, Shell } from '../../components/Shell'
import { requireUser } from '../../lib/auth'
import { checklist, coverage } from '../../lib/checklist'
import { listDocs } from '../../lib/db'

export default async function Page() {
  const user = await requireUser(), docs = listDocs(user.id).filter(d => !d.offerId)
  return <Shell userId={user.id} at="dossier"><DossierHead at="pieces" /><Pieces docs={docs} sections={checklist()} coverage={coverage(docs)} /></Shell>
}
