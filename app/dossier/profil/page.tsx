import { ProfileForm } from '../../../components/ProfileForm'
import { DossierHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { catalog } from '../../../lib/catalog'
import { needs } from '../../../lib/checklist'
import { getProfile, getReads, listDocs } from '../../../lib/db'
import { countries } from '../../../lib/geo'
import { getLang } from '../../../lib/lang'
import { READABLE } from '../../../lib/read'
import { aiReady } from '../../../lib/tailor'

export default async function Page() {
  const user = await requireUser(), reads = getReads(user.id)
  const pieces = listDocs(user.id).filter(d => !d.offerId && READABLE.includes(d.kind)).map(d => ({ id: d.id, name: d.filename, kind: d.kind, read: reads[d.id] ?? null }))
  return <Shell userId={user.id} at="dossier"><DossierHead at="profil" /><ProfileForm needs={needs(getProfile(user.id), catalog())} profile={getProfile(user.id)} countries={countries(await getLang())} pieces={pieces} ai={aiReady()} /></Shell>
}
