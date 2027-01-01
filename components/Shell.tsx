import Link from 'next/link'
import type { ReactNode } from 'react'
import { logout } from '../app/actions'
import { getProposals, listApplications } from '../lib/db'
import { getT } from '../lib/lang'
import { LangSwitch } from './Lang'
import { Logo } from './Logo'

type At = 'pieces' | 'profil' | 'cv' | 'lettre' | 'offres' | 'operateurs' | 'candidatures' | 'boite'
const ICONS: Record<At, string> = {
  pieces: 'M3 7.2A2.2 2.2 0 0 1 5.2 5h3l1.9 2.2h4.7A2.2 2.2 0 0 1 17 9.4v4.4a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 13.8z', profil: 'M10 10a3.1 3.1 0 1 0 0-6.2A3.1 3.1 0 0 0 10 10zM4 16.4c.5-2.6 2.9-4.1 6-4.1s5.5 1.5 6 4.1',
  cv: 'M5.5 3h6L15 6.5V17H5.5zM11.3 3.2v3.5h3.5M8 10.2h4.5M8 13.2h4.5', lettre: 'M4 16l.8-3.3 8.7-8.7a1.7 1.7 0 0 1 2.5 2.5l-8.7 8.7zM12.3 5.2l2.5 2.5',
  offres: 'M10.9 3.6c.9.9.9 2.7.5 4.1l5.1 3.7v1.7l-5.8-1.9-.5 3.3 1.6 1.3v1.2L10 16.4l-1.8.6v-1.2l1.6-1.3-.5-3.3-5.8 1.9v-1.7l5.1-3.7c-.4-1.4-.4-3.2.5-4.1a1.2 1.2 0 0 1 1.8 0z', operateurs: 'M3.5 16.5h13M5 16.5V6.8l5-3 5 3v9.7M8 9.3h.01M12 9.3h.01M8 12.5h.01M12 12.5h.01',
  candidatures: 'M4 5.5l1.3 1.3L7.6 4.5M4 11.2l1.3 1.3 2.3-2.3M10.5 5.8H16M10.5 11.5H16M10.5 16H16M5.8 16h.01', boite: 'M3.5 5.5h13v9.5h-13zM3.8 6l6.2 5 6.2-5',
}
const Icon = ({ at }: { at: At }) => <svg className="icone" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[at]} /></svg>

export async function Shell({ userId, at, wide, children }: { userId: string; at: At; /** Éditeur avec aperçu à côté. */ wide?: boolean; children: ReactNode }) {
  const t = await getT(), waiting = listApplications(userId).filter(a => a.status === 'needs_you' || a.status === 'drafted').length, toRead = Object.values(getProposals(userId)).filter(p => p.status === 'ready').length
  const badge = (n: number, what: string) => n > 0 && <span className="pastille" aria-label={`${n} ${what}`}>{n}</span>
  const link = (id: At, href: string, label: string, n = 0, what = '') => <Link href={href} aria-current={at === id ? 'page' : undefined}><Icon at={id} />{label}{badge(n, what)}</Link>
  const tab = (id: At, href: string, label: string, on: At[], n = 0, what = '') => <Link href={href} aria-current={on.includes(at) ? 'page' : undefined}><Icon at={id} /><span>{label}</span>{badge(n, what)}</Link>
  const review = t('à relire', 'to review'), yours = t('en attente de toi', 'waiting for you'), out = <form action={logout}><button className="lien">{t('Se déconnecter', 'Sign out')}</button></form>
  return (
    <div className="app">
      <aside className="menu">
        <Link className="marque" href="/dossier"><Logo size={32} /></Link>
        <nav aria-label={t('Principal', 'Main')}>
          <p>{t('Ton dossier', 'Your file')}</p>{link('pieces', '/dossier', t('Pièces', 'Documents'))}{link('profil', '/dossier/profil', t('Profil', 'Profile'))}{link('cv', '/dossier/cv', t('CV', 'Resume'))}{link('lettre', '/dossier/lettre', t('Lettre', 'Cover letter'))}
          <p>{t('Postuler', 'Apply')}</p>{link('offres', '/offres', t('Offres', 'Jobs'), toRead, review)}{link('operateurs', '/offres/operateurs', t('Compagnies', 'Operators'))}{link('boite', '/offres/boite', t('E-mails', 'E-mails'))}{link('candidatures', '/candidatures', t('Suivi', 'Tracking'), waiting, yours)}
        </nav>
        <div className="bas-menu"><LangSwitch />{out}</div>
      </aside>
      <header className="barre"><Link className="marque" href="/dossier"><Logo size={28} /></Link><div className="fin"><LangSwitch />{out}</div></header>
      <main className={wide ? 'large' : undefined}>{children}</main>
      <nav className="onglets-bas" aria-label={t('Principal', 'Main')}>{tab('pieces', '/dossier', t('Dossier', 'My file'), ['pieces', 'profil', 'cv', 'lettre'])}{tab('offres', '/offres', t('Offres', 'Jobs'), ['offres', 'operateurs', 'boite'], toRead, review)}{tab('candidatures', '/candidatures', t('Suivi', 'Tracking'), ['candidatures'], waiting, yours)}</nav>
    </div>
  )
}

export async function TestMode({ box }: { box: { address: string; live: boolean } | null }) {
  const t = await getT(), set = <Link href="/offres/boite">{t('Réglages', 'Settings')}</Link>, sites = t('Les candidatures sur les sites carrière restent en test.', 'Applications on career sites are still in test mode.')
  if (box) return <p className="note" style={{ marginBottom: 20 }}><span><b>{box.live ? t('Tes e-mails partent directement', 'Your e-mails are sent directly') : t('Tes e-mails arrivent dans tes brouillons', 'Your e-mails land in your drafts')}</b>{box.live ? t(`, depuis ${box.address}.`, `, from ${box.address}.`) : t(`, sur ${box.address}. Tu relis et tu appuies sur Envoyer.`, `, at ${box.address}. You read them and press Send.`)} {sites} {set}</span></p>
  return <p className="petit gris" style={{ margin: '-12px 4px 20px' }}>{t('Mode test : aucune compagnie ne reçoit ton dossier.', 'Test mode: no airline receives your file.')} <Link href="/offres/boite">{t('Relie ta boîte pour recevoir tes e-mails tout prêts', 'Link your mailbox to get your e-mails ready to send')}</Link></p>
}

export async function DossierHead({ at }: { at: 'pieces' | 'profil' | 'cv' | 'lettre' }) {
  const t = await getT(), tab = (id: typeof at, href: string, label: string) => <Link href={href} aria-current={at === id ? 'page' : undefined}>{label}</Link>
  const text = {
    pieces: [t('Tes pièces', 'Your documents'), t('Dépose tout d’un coup. Chaque pièce est lue, reconnue et rangée à sa place.', 'Drop everything at once. Each document is read, recognised and put in its place.')],
    profil: [t('Ton profil', 'Your profile'), t('Il sert à trouver les offres où tu es éligible et à remplir les formulaires.', 'It finds the jobs you qualify for and fills in the forms.')],
    cv: [t('Ton CV', 'Your resume'), t('Un seul CV générique, modifiable ici. Ensuite, chaque offre peut avoir sa propre version.', 'One general resume, edited here. Each job can then have its own version.')],
    lettre: [t('Ta lettre de motivation', 'Your cover letter'), t('Génère-la, écris-la ou dépose la tienne. Elle prend le style que tu veux.', 'Generate it, write it or upload your own. It takes any style you like.')],
  }[at]
  return <><div className="tete"><h1>{text[0]}</h1><p>{text[1]}</p></div><nav className="segments onglets" aria-label={t('Ton dossier', 'Your file')}>{tab('pieces', '/dossier', t('Pièces', 'Documents'))}{tab('profil', '/dossier/profil', t('Profil', 'Profile'))}{tab('cv', '/dossier/cv', t('CV', 'Resume'))}{tab('lettre', '/dossier/lettre', t('Lettre', 'Letter'))}</nav></>
}

export async function OffersHead({ at, count, mails }: { at: 'offres' | 'operateurs' | 'boite'; count?: number; mails?: number }) {
  const t = await getT()
  return <>{at === 'boite' && <div className="tete"><h1>{t('Tes e-mails', 'Your e-mails')}</h1><p>{t('Ils partent de ta propre adresse : un opérateur répond plus facilement à une vraie personne.', 'They come from your own address: operators answer real people more readily.')}</p></div>}{at === 'operateurs' && <div className="tete"><h1>{t('Compagnies sans offre en ligne', 'Operators with no job online')}</h1><p>{t(`${t.n(count ?? 0)} compagnies dans le monde, dont ${t.n(mails ?? 0)} à qui tu peux écrire directement. Toutes les offres sont dans l’onglet Offres.`, `${t.n(count ?? 0)} operators worldwide, ${t.n(mails ?? 0)} of which you can write to directly. Every job is under Jobs.`)}</p></div>}
    <nav className="segments onglets" aria-label={t('Offres', 'Jobs')}><Link href="/offres" aria-current={at === 'offres' ? 'page' : undefined}>{t('Offres', 'Jobs')}</Link><Link href="/offres/operateurs" aria-current={at === 'operateurs' ? 'page' : undefined}>{t('Compagnies', 'Operators')}</Link><Link href="/offres/boite" aria-current={at === 'boite' ? 'page' : undefined}>{t('E-mails', 'E-mails')}</Link></nav></>
}
