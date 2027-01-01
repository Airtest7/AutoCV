import { Letters } from '../../components/Letters'
import { Pieces } from '../../components/Pieces'
import { ProfileForm } from '../../components/ProfileForm'
import { Shell } from '../../components/Shell'
import { requireUser } from '../../lib/auth'
import { getLetters, getProfile, listDocs } from '../../lib/db'
import { COUNTRIES } from '../../lib/geo'
import { checklist, coverage } from '../../lib/checklist'
import { baseLetter } from '../../lib/letter'

export default async function Page() {
  const user = await requireUser(), profile = getProfile(user.id), letters = getLetters(user.id)
  const docs = listDocs(user.id).filter(d => !d.offerId)
  return (
    <Shell userId={user.id} at="dossier">
      <div className="tete"><h1>Ton dossier</h1><p>Dépose un maximum de pièces dès maintenant. Plus ton dossier est complet, moins les agents auront à te redemander.</p></div>
      <Pieces docs={docs} sections={checklist()} coverage={coverage(docs)} />
      <div className="tete suite"><h2>Ton profil</h2><p>Il sert à trouver les offres où tu es éligible et à remplir les formulaires.</p></div>
      <div className="profil">
        {/* Un nouveau CV complète le profil : on repart alors des valeurs du serveur. */}
        <ProfileForm key={docs.filter(d => d.kind === 'cv').map(d => d.id).join()} profile={profile} countries={COUNTRIES} />
        <Letters fr={baseLetter(letters, 'fr')} en={baseLetter(letters, 'en')} />
      </div>
    </Shell>
  )
}
