import Link from 'next/link'
import type { ReactNode } from 'react'
import { logout } from '../app/actions'
import { getProposals, listApplications } from '../lib/db'
import { getT } from '../lib/lang'
import { LangSwitch } from './Lang'

type At = 'dossier' | 'offres' | 'candidatures'
export async function Shell({ userId, at, children }: { userId: string; at: At; children: ReactNode }) {
  const t = await getT(), waiting = listApplications(userId).filter(a => a.status === 'needs_you' || a.status === 'drafted').length
  const toRead = Object.values(getProposals(userId)).filter(p => p.status === 'ready').length
  const link = (id: At, label: string, n = 0, what = '') => <Link href={`/${id}`} aria-current={at === id ? 'page' : undefined}>{label}{n > 0 && <span className="pastille" aria-label={`${n} ${what}`}>{n}</span>}</Link>
  return (
    <>
      <header className="barre"><div>
        <Link className="marque" href="/dossier">Auto CV pilote</Link>
        <nav className="nav" aria-label={t('Principal', 'Main')}>{link('dossier', t('Dossier', 'My file'))}{link('offres', t('Offres', 'Jobs'), toRead, t('à relire', 'to review'))}{link('candidatures', t('Suivi', 'Tracking'), waiting, t('en attente de toi', 'waiting for you'))}</nav>
        <div className="fin"><LangSwitch /><form action={logout}><button className="lien">{t('Se déconnecter', 'Sign out')}</button></form></div>
      </div></header>
      <main>{children}</main>
    </>
  )
}

export async function TestMode({ box }: { box: { address: string; live: boolean } | null }) {
  const t = await getT(), set = <Link href="/offres/boite">{t('Réglages', 'Settings')}</Link>, sites = t('Les candidatures sur les sites carrière restent en test.', 'Applications on career sites are still in test mode.')
  if (box) return <p className="note" style={{ marginBottom: 20 }}><span><b>{box.live ? t('Tes e-mails partent directement', 'Your e-mails are sent directly') : t('Tes e-mails arrivent dans tes brouillons', 'Your e-mails land in your drafts')}</b>{box.live ? t(`, depuis ${box.address}.`, `, from ${box.address}.`) : t(`, sur ${box.address}. Tu relis et tu appuies sur Envoyer.`, `, at ${box.address}. You read them and press Send.`)} {sites} {set}</span></p>
  return <p className="petit gris" style={{ margin: '-12px 4px 20px' }}>{t('Mode test : aucune compagnie ne reçoit ton dossier.', 'Test mode: no airline receives your file.')} <Link href="/offres/boite">{t('Relie ta boîte pour recevoir tes e-mails tout prêts', 'Link your mailbox to get your e-mails ready to send')}</Link></p>
}

export async function DossierHead({ at }: { at: 'pieces' | 'profil' | 'cv' }) {
  const t = await getT(), tab = (id: typeof at, href: string, label: string) => <Link href={href} aria-current={at === id ? 'page' : undefined}>{label}</Link>
  const intro = {
    pieces: t('Dépose tout ce que tu as. Le site range les pièces et en remplit ton profil.', 'Drop everything you have. The site sorts your documents and fills in your profile from them.'), profil: t('Il sert à trouver les offres où tu es éligible et à remplir les formulaires.', 'It finds the jobs you qualify for and fills in the forms.'),
    cv: t('Ta version générale. Tu pourras ensuite l’adapter à chaque compagnie.', 'Your general version. You can then tailor it to each airline.'),
  }
  return <><div className="tete"><h1>{t('Ton dossier', 'Your file')}</h1><p>{intro[at]}</p></div><nav className="segments onglets" aria-label={t('Dossier', 'My file')}>{tab('pieces', '/dossier', t('Pièces', 'Documents'))}{tab('profil', '/dossier/profil', t('Profil', 'Profile'))}{tab('cv', '/dossier/cv', t('CV et lettre', 'Resume and letter'))}</nav></>
}

export async function OffersHead({ at, count, mails }: { at: 'offres' | 'operateurs' | 'boite'; count?: number; mails?: number }) {
  const t = await getT()
  return <>{at === 'boite' && <div className="tete"><h1>{t('Ta boîte e-mail', 'Your mailbox')}</h1><p>{t('Un opérateur répond plus facilement à une vraie personne.', 'Operators answer real people more readily.')}</p></div>}{at === 'operateurs' && <div className="tete"><h1>{t('Compagnies sans offre en ligne', 'Operators with no job online')}</h1><p>{t(`${t.n(count ?? 0)} compagnies à contacter quand même, dont ${t.n(mails ?? 0)} avec une adresse e-mail. Toutes les offres sont dans l’onglet Offres.`, `${t.n(count ?? 0)} operators you can still contact, ${t.n(mails ?? 0)} with an e-mail address. Every job is under Jobs.`)}</p></div>}
    <nav className="segments onglets" aria-label={t('Offres', 'Jobs')}><Link href="/offres" aria-current={at === 'offres' ? 'page' : undefined}>{t('Offres', 'Jobs')}</Link><Link href="/offres/operateurs" aria-current={at === 'operateurs' ? 'page' : undefined}>{t('Compagnies', 'Operators')}</Link><Link href="/offres/boite" aria-current={at === 'boite' ? 'page' : undefined}>{t('Ma boîte', 'My mailbox')}</Link></nav></>
}
