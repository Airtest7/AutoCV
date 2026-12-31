import Link from 'next/link'
import type { ReactNode } from 'react'
import { logout } from '../app/actions'
import { listApplications } from '../lib/db'

export function Shell({ userId, at, children }: { userId: string; at: 'dossier' | 'offres' | 'candidatures'; children: ReactNode }) {
  const waiting = listApplications(userId).filter(a => a.status === 'needs_you').length
  const link = (id: typeof at, label: string) => <Link href={`/${id}`} aria-current={at === id ? 'page' : undefined}>{label}{id === 'candidatures' && waiting > 0 && <b aria-label={`${waiting} en attente de ta réponse`}>{waiting}</b>}</Link>
  return (
    <>
      <header className="barre"><div>
        <Link className="marque" href="/dossier">Auto CV pilote</Link>
        <nav aria-label="Principal">{link('dossier', 'Dossier')}{link('offres', 'Offres')}{link('candidatures', 'Candidatures')}</nav>
        <form action={logout}><button className="lien">Se déconnecter</button></form>
      </div></header>
      <main>{children}</main>
    </>
  )
}

export const TestMode = () => <p className="test"><b>Mode test.</b> Les agents s'exercent sur un site carrière fictif. Aucune compagnie ne reçoit ton dossier.</p>
