import { GeneralMail } from '../../../components/GeneralMail'
import { MailboxForm } from '../../../components/MailboxForm'
import { OffersHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { getMailbox, getMails, getProfile, listDocs } from '../../../lib/db'
import { extras, mailLines, modelMails } from '../../../lib/mail'
import { providerOf, SERVERS } from '../../../lib/providers'

export default async function Page() {
  const user = await requireUser(), box = getMailbox(user.id), mails = getMails(user.id), profile = getProfile(user.id), docs = listDocs(user.id).filter(d => !d.offerId)
  return <Shell userId={user.id} at="boite"><OffersHead at="boite" /><MailboxForm box={box && { address: box.address, live: box.live, web: SERVERS[providerOf(box.address) ?? 'autre']?.web ?? null }} suggested={profile.email} />
    <GeneralMail mails={modelMails(mails, profile)} lines={{ fr: mailLines(profile, 'fr'), en: mailLines(profile, 'en') }} extras={extras(docs)} have={[...new Set(docs.map(d => d.kind))]} /></Shell>
}
