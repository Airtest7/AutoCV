import Link from 'next/link'
import type { ReactNode } from 'react'
import { logout } from '../app/actions'
import { getProposals, listApplications } from '../lib/db'

type At = 'dossier' | 'offres' | 'candidatures'
export function Shell({ userId, at, children }: { userId: string; at: At; children: ReactNode }) {
  const waiting = listApplications(userId).filter(a => a.status === 'needs_you').length
  const toRead = Object.values(getProposals(userId)).filter(p => p.status === 'ready').length
  const link = (id: At, label: string, n = 0, what = '') => <Link href={`/${id}`} aria-current={at === id ? 'page' : undefined}>{label}{n > 0 && <span className="pastille" aria-label={`${n} ${what}`}>{n}</span>}</Link>
  return (
    <>
      <header className="barre"><div>
        <Link className="marque" href="/dossier">Auto CV pilote</Link>
        <nav className="nav" aria-label="Principal">{link('dossier', 'Dossier')}{link('offres', 'Offres', toRead, 'à relire')}{link('candidatures', 'Candidatures', waiting, 'en attente de ta réponse')}</nav>
        <form action={logout}><button className="lien">Se déconnecter</button></form>
      </div></header>
      <main>{children}</main>
    </>
  )
}

export const TestMode = ({ from }: { from?: string | null }) => from ? <p className="note" style={{ marginBottom: 20 }}><span><b>Les e-mails partent pour de vrai</b>, depuis {from}. Les candidatures sur les sites carrière restent en test. <Link href="/offres/boite">Réglages</Link></span></p> : <p className="petit gris" style={{ marginBottom: 20 }}><b>Mode test.</b> Les agents s'exercent sur un site carrière et une boîte e-mail fictifs. Aucune compagnie ne reçoit ton dossier.</p>

export function DossierHead({ at }: { at: 'pieces' | 'profil' | 'cv' }) {
  const tab = (id: typeof at, href: string, label: string) => <Link href={href} aria-current={at === id ? 'page' : undefined}>{label}</Link>
  const intro = { pieces: 'Dépose un maximum de pièces dès maintenant. Plus ton dossier est complet, moins les agents te redemanderont.', profil: 'Il sert à trouver les offres où tu es éligible et à remplir les formulaires.', cv: 'Ta version générale. Tu pourras ensuite l’adapter à chaque compagnie.' }
  return <><div className="tete"><h1>Ton dossier</h1><p>{intro[at]}</p></div><nav className="segments onglets" aria-label="Dossier">{tab('pieces', '/dossier', 'Pièces')}{tab('profil', '/dossier/profil', 'Profil')}{tab('cv', '/dossier/cv', 'CV et lettre')}</nav></>
}

export function OffersHead({ at, count }: { at: 'offres' | 'operateurs' | 'boite'; count?: number }) {
  return <>{at === 'boite' && <div className="tete"><h1>Ta boîte e-mail</h1><p>Un opérateur répond plus facilement à une vraie personne.</p></div>}{at === 'operateurs' && <div className="tete"><h1>Écris à qui tu veux</h1><p>{count} opérateurs dans le monde, et tous ceux que tu ajoutes. Une adresse e-mail suffit.</p></div>}
    <nav className="segments onglets" aria-label="Offres"><Link href="/offres" aria-current={at === 'offres' ? 'page' : undefined}>Offres</Link><Link href="/offres/operateurs" aria-current={at === 'operateurs' ? 'page' : undefined}>Opérateurs</Link><Link href="/offres/boite" aria-current={at === 'boite' ? 'page' : undefined}>Ma boîte</Link></nav></>
}
