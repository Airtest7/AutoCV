import Link from 'next/link'
import { Tracking } from '../../components/Tracking'
import { Shell, TestMode } from '../../components/Shell'
import { requireUser } from '../../lib/auth'
import { getMailbox, getSent, listApplications, offerFor } from '../../lib/db'

export default async function Page() {
  const user = await requireUser(), sent = getSent(user.id), box = getMailbox(user.id)
  const apps = listApplications(user.id).flatMap(a => { const o = offerFor(user.id, a.offerId); return o ? [{ ...a, mail: !!o.email, code: o.code, airline: o.airline, title: o.title, url: o.url, sent: sent[a.id] ?? null }] : [] })
  return (
    <Shell userId={user.id} at="candidatures">
      <div className="tete"><h1>Tes candidatures</h1>{!apps.length && <p>Rien pour l'instant. <Link href="/offres">Choisis tes offres</Link> et les agents s'en chargent.</p>}</div>
      {apps.length > 0 && <><TestMode from={box?.live ? box.address : null} /><Tracking apps={apps} /></>}
    </Shell>
  )
}
