import { redirect } from 'next/navigation'
import { AuthForm } from '../components/AuthForm'
import { LangSwitch } from '../components/Lang'
import { Logo } from '../components/Logo'
import { Check, Tile } from '../components/ui'
import { currentUser } from '../lib/auth'
import { catalog } from '../lib/catalog'
import { directory } from '../lib/db'
import { getT } from '../lib/lang'

const Done = () => <span className="rond plein"><Check /></span>
const Paper = ({ c, band }: { c: string; band?: boolean }) => <svg viewBox="0 0 60 84" aria-hidden="true"><rect width="60" height="84" fill="#fff" />{band ? <rect width="60" height="20" fill={c} /> : <rect width="17" height="84" fill={c} />}{(band ? [28, 36, 41, 46, 56, 61, 66] : [10, 20, 25, 30, 42, 47, 52, 62, 67]).map((y, i) => <rect key={y} x={band ? 7 : 23} y={y} width={i % 3 ? 30 - (i % 4) * 4 : 20} height={i ? 2.2 : 4} rx="1" fill="#0b1a2c" opacity={i ? .22 : .8} />)}</svg>

export default async function Home() {
  if (await currentUser()) redirect('/dossier')
  const t = await getT(), jobs = catalog().filter(o => o.status !== 'fermee').length, all = directory(), mails = all.filter(c => c.email).length
  return (
    <div className="vitrine">
      <section className="hero">
        <header className="haut"><Logo size={36} /><LangSwitch /></header>
        <div className="duo-hero">
          <div><h1>{t('Un dossier. Toutes les compagnies.', 'One file. Every airline.')}</h1>
            <p className="intro">{t('Dépose tes pièces une fois. Des agents préparent et envoient tes candidatures partout où tu es éligible.', 'Upload your documents once. Agents prepare and send your applications everywhere you qualify.')}</p>
            <dl className="compte"><div><dt>{t('offres pilote', 'pilot jobs')}</dt><dd>{t.n(jobs)}</dd></div><div><dt>{t('compagnies', 'operators')}</dt><dd>{t.n(all.length)}</dd></div><div><dt>{t('adresses de recrutement', 'recruitment addresses')}</dt><dd>{t.n(mails)}</dd></div></dl></div>
          <AuthForm />
        </div>
        {/* Une aile et son winglet, vus du hublot. */}
        <svg className="aile" viewBox="0 0 1440 400" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><path d="M1440 214 760 262c-14 1-24-4-31-16l-40-74c-3-6-9-9-15-9l-13 0 44 96c8 17 20 25 38 26l697 74z" fill="#081422" /><path d="M1440 214 760 262c-14 1-24-4-31-16l-40-74" fill="none" stroke="#ffcf73" strokeWidth="2.5" opacity=".75" /></svg>
      </section>
      <section className="etapes"><h2>{t('Tu passes ton temps à voler, pas à remplir des formulaires.', 'Spend your time flying, not filling in forms.')}</h2>
        <ol>
          <li><div className="scene">{[[t('Certificat médical'), t('Classe 1', 'Class 1')], [t('Licence'), 'CPL(A) EASA'], [t('Carnet de vol'), '215 h']].map(([a, b]) => <div className="carte" key={a}><Done /><span>{a}<small>{b}</small></span></div>)}</div>
            <h3>{t('Tu déposes tout en vrac', 'Drop everything in')}</h3><p>{t('Scans, photos, PDF. Chaque pièce est lue et rangée, et ton profil se remplit avec.', 'Scans, photos, PDFs. Each document is read and sorted, and fills in your profile.')}</p></li>
          <li><div className="scene papier"><Paper c="#12233b" /><Paper c="#1456d9" band /><Paper c="#0b7285" /></div>
            <h3>{t('Ton CV et ta lettre se créent', 'Your resume and letter appear')}</h3><p>{t('Générés depuis ton profil, dans le modèle, la couleur et la police que tu veux. Ou dépose les tiens.', 'Built from your profile, in the template, colour and font you like. Or upload your own.')}</p></li>
          <li><div className="scene">{[['AFR', 'Air France', t('Envoyée'), 'ok'], ['SKW', 'SkyWest', t('Entretien'), 'actif'], ['CFG', 'Condor', t('À relire', 'To review'), 'attente']].map(([code, name, state, cls]) => <div className="carte" key={code}><Tile code={code} /><span>{name}</span><span className={`petit ${cls}`}>{state}</span></div>)}</div>
            <h3>{t('Ça part, et tu suis tout', 'It goes out, and you track it')}</h3><p>{t('Une seule page pour tes envois, tes réponses et tes entretiens. Exemple de suivi ci-dessus.', 'One page for what you sent, your replies and your interviews. Tracking example above.')}</p></li>
        </ol></section>
    </div>
  )
}
