import { GeneralMail } from '../../../components/GeneralMail'
import { MailboxForm } from '../../../components/MailboxForm'
import { OffersHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { getMailbox, getMails, getProfile, listDocs } from '../../../lib/db'
import { baseMail, extras, mailLines } from '../../../lib/mail'
import { providerOf, SERVERS } from '../../../lib/providers'

export default async function Page() {
  const user = await requireUser(), box = getMailbox(user.id), mails = getMails(user.id), profile = getProfile(user.id), docs = listDocs(user.id).filter(d => !d.offerId)
  // Le modèle montre déjà le vrai nom du candidat. Seule la compagnie change d'un e-mail à l'autre.
  const named = (m: ReturnType<typeof baseMail>) => { const put = (x: string) => (profile.firstName && profile.lastName ? x.replaceAll('{prenom}', profile.firstName).replaceAll('{nom}', profile.lastName) : x); return { ...m, subject: put(m.subject), body: put(m.body) } }
  return <Shell userId={user.id} at="boite"><OffersHead at="boite" /><MailboxForm box={box && { address: box.address, live: box.live, web: SERVERS[providerOf(box.address) ?? 'autre']?.web ?? null }} suggested={profile.email} />
    <GeneralMail mails={{ fr: named(baseMail(mails, 'fr')), en: named(baseMail(mails, 'en')) }} lines={{ fr: mailLines(profile, 'fr'), en: mailLines(profile, 'en') }} extras={extras(docs)} have={[...new Set(docs.map(d => d.kind))]} /></Shell>
}
