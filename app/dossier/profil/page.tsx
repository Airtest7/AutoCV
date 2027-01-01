import { ProfileForm } from '../../../components/ProfileForm'
import { DossierHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { getProfile, getReads, listDocs } from '../../../lib/db'
import { COUNTRIES } from '../../../lib/geo'
import { READABLE } from '../../../lib/read'
import { aiReady } from '../../../lib/tailor'

export default async function Page() {
  const user = await requireUser(), reads = getReads(user.id)
  const pieces = listDocs(user.id).filter(d => !d.offerId && READABLE.includes(d.kind)).map(d => ({ id: d.id, name: d.filename, kind: d.kind, read: reads[d.id] ?? null }))
  return <Shell userId={user.id} at="dossier"><DossierHead at="profil" /><ProfileForm profile={getProfile(user.id)} countries={COUNTRIES} pieces={pieces} ai={aiReady()} /></Shell>
}
