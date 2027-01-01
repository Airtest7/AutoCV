import { ProfileForm } from '../../../components/ProfileForm'
import { DossierHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { getProfile } from '../../../lib/db'
import { COUNTRIES } from '../../../lib/geo'

export default async function Page() {
  const user = await requireUser()
  return <Shell userId={user.id} at="dossier"><DossierHead at="profil" /><ProfileForm profile={getProfile(user.id)} countries={COUNTRIES} /></Shell>
}
