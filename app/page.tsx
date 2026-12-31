import { redirect } from 'next/navigation'
import { AuthForm } from '../components/AuthForm'
import { currentUser } from '../lib/auth'
import { OFFERS } from '../lib/offers'

export default async function Home() {
  if (await currentUser()) redirect('/dossier')
  return (
    <main className="accueil">
      <div>
        <h1>Dépose ton dossier une fois. Les agents postulent pour toi.</h1>
        <p className="intro">Ils créent les comptes, remplissent les formulaires et envoient tes pièces, uniquement là où tu es éligible.</p>
        <ul className="strips" aria-label="Exemples d'offres suivies">
          {OFFERS.filter(o => o.status === 'ouverte').map(o => (
            <li className="strip route" key={o.id}><div className="rang simple"><div className="code">{o.code}</div><div className="poste"><b>{o.airline}</b>{o.title}</div><div className="discret">{o.place}</div></div></li>
          ))}
        </ul>
      </div>
      <AuthForm />
    </main>
  )
}
