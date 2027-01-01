import Link from 'next/link'
import { Shell, TestMode } from '../../components/Shell'
import { Tracking, type Item, type View } from '../../components/Tracking'
import { requireUser } from '../../lib/auth'
import { getMailbox, getSent, listApplications, listTracks, offerFor } from '../../lib/db'
import { getT } from '../../lib/lang'
import { providerOf, SERVERS } from '../../lib/providers'

export default async function Page() {
  const t = await getT(), user = await requireUser(), sent = getSent(user.id), box = getMailbox(user.id), tracks = listTracks(user.id), today = new Date().toISOString().slice(0, 10)
  const name = (o: { title: string; titleEn: string }) => (t.lang === 'en' ? o.titleEn : o.title)
  const apps: View[] = listApplications(user.id).flatMap(a => { const o = offerFor(user.id, a.offerId); return o ? [{ ...a, mail: !!o.email, code: o.code, airline: o.airline, title: name(o), url: o.url, sent: sent[a.id] ?? null }] : [] })
  // Une candidature partie par un agent entre seule dans le suivi, sans rien à saisir.
  const items: Item[] = apps.filter(a => a.status === 'submitted').map(a => {
    const k = tracks.find(x => x.id === a.id), on = a.updatedAt.slice(0, 10)
    return { ...(k ?? { id: a.id, offerId: a.offerId, stage: 'sent', next: '', note: '', sentOn: on, history: [{ at: on, stage: 'sent' }] }), airline: a.airline, code: a.code, title: a.title, url: a.url, app: a }
  })
  const mine: Item[] = tracks.filter(k => !items.some(x => x.id === k.id)).map(k => { const o = k.offerId ? offerFor(user.id, k.offerId) : undefined; return { ...k, title: o ? name(o) : t(k.title), app: null } })
  const none = !apps.length && !mine.length
  return (
    <Shell userId={user.id} at="candidatures">
      <div className="tete"><h1>{t('Tes candidatures', 'Your applications')}</h1>{none ? <p>{t("Rien pour l'instant.", 'Nothing yet.')} <Link href="/offres">{t('Choisis tes offres', 'Choose your jobs')}</Link>{t(', ou ajoute une candidature faite ailleurs.', ', or add an application made elsewhere.')}</p> : <p>{t('Chaque envoi arrive ici tout seul. Change l’étape quand tu as une nouvelle.', 'Everything you send lands here by itself. Change the stage when you hear back.')}</p>}</div>
      {apps.length > 0 && <TestMode box={box} />}
      <Tracking apps={apps} items={[...items, ...mine]} today={today} box={box && { address: box.address, web: SERVERS[providerOf(box.address) ?? 'autre']?.web ?? null }} />
    </Shell>
  )
}
