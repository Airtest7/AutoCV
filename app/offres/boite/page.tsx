import { MailboxForm } from '../../../components/MailboxForm'
import { OffersHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { getMailbox, getProfile } from '../../../lib/db'

export default async function Page() {
  const user = await requireUser(), box = getMailbox(user.id)
  return <Shell userId={user.id} at="offres"><OffersHead at="boite" /><MailboxForm box={box && { address: box.address, live: box.live }} suggested={getProfile(user.id).email} /></Shell>
}
