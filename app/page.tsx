import { redirect } from 'next/navigation'
import { AuthForm } from '../components/AuthForm'
import { Tile } from '../components/ui'
import { currentUser } from '../lib/auth'

const SAMPLE = [['AFR', 'Air France', 'Pilote de ligne', 'Envoyée', 'ok'], ['WZZ', 'Wizz Air', 'Copilote cadet A320', 'Agent en cours', 'actif'], ['CFG', 'Condor', 'Copilote A32X', 'CV adapté, à relire', 'attente']]

export default async function Home() {
  if (await currentUser()) redirect('/dossier')
  return (
    <main className="accueil">
      <h1>Un dossier. Toutes les compagnies.</h1>
      <p className="intro">Dépose tes pièces une fois. Des agents postulent pour toi partout où tu es éligible.</p>
      <AuthForm />
      <section className="apercu" aria-label="Exemple de suivi"><p className="petit gris" style={{ margin: '0 0 10px 4px' }}>Exemple de suivi</p>
        <ul className="liste">{SAMPLE.map(([code, airline, title, state, cls]) => <li className="rang" key={code}><Tile code={code} /><div className="titre"><b>{airline}</b><span className="petit gris">{title}</span></div><span className={`petit ${cls}`}>{state}</span></li>)}</ul>
      </section>
    </main>
  )
}
