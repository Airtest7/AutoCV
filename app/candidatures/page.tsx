import Link from 'next/link'
import { Tracking } from '../../components/Tracking'
import { Shell, TestMode } from '../../components/Shell'
import { requireUser } from '../../lib/auth'
import { listApplications } from '../../lib/db'
import { offerById } from '../../lib/offers'

export default async function Page() {
  const user = await requireUser()
  const apps = listApplications(user.id).flatMap(a => { const o = offerById(a.offerId); return o ? [{ ...a, code: o.code, airline: o.airline, title: o.title, url: o.url }] : [] })
  return (
    <Shell userId={user.id} at="candidatures">
      <div className="tete"><h1>Tes candidatures</h1>{!apps.length && <p>Rien pour l'instant. <Link href="/offres">Choisis tes offres</Link> et les agents s'en chargent.</p>}</div>
      {apps.length > 0 && <><TestMode /><Tracking apps={apps} /></>}
    </Shell>
  )
}
