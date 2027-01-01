import { redirect } from 'next/navigation'
import { AuthForm } from '../components/AuthForm'
import { LangSwitch } from '../components/Lang'
import { Tile } from '../components/ui'
import { currentUser } from '../lib/auth'
import { getT } from '../lib/lang'

export default async function Home() {
  if (await currentUser()) redirect('/dossier')
  const t = await getT(), SAMPLE = [['AFR', 'Air France', t('Pilote de ligne', 'Airline pilot'), t('Envoyée'), 'ok'], ['SKW', 'SkyWest', t('Copilote', 'First Officer'), t('Entretien'), 'actif'], ['CFG', 'Condor', t('Copilote A32X', 'A32X First Officer'), t('CV adapté, à relire', 'Resume tailored, to review'), 'attente']]
  return (
    <main className="accueil">
      <div style={{ justifySelf: 'end', position: 'absolute', top: 12, right: 20 }}><LangSwitch /></div>
      <h1>{t('Un dossier. Toutes les compagnies.', 'One file. Every airline.')}</h1>
      <p className="intro">{t('Dépose tes pièces une fois. Des agents postulent pour toi partout où tu es éligible.', 'Upload your documents once. Agents apply for you everywhere you qualify.')}</p>
      <AuthForm />
      <section className="apercu" aria-label={t('Exemple de suivi', 'Tracking example')}><p className="petit gris" style={{ margin: '0 0 10px 4px' }}>{t('Exemple de suivi', 'Tracking example')}</p>
        <ul className="liste">{SAMPLE.map(([code, airline, title, state, cls]) => <li className="rang" key={code}><Tile code={code} /><div className="titre"><b>{airline}</b><span className="petit gris">{title}</span></div><span className={`petit ${cls}`}>{state}</span></li>)}</ul>
      </section>
    </main>
  )
}
