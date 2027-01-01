import { Batch } from '../../../components/Batch'
import { Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { readBatch } from '../../../lib/batch'
import { getMailbox, getPicks, getProfile, listDocs } from '../../../lib/db'
import { getT } from '../../../lib/lang'
import { extras, mailLines } from '../../../lib/mail'
import { styles } from '../../../lib/render'
import { aiReady } from '../../../lib/tailor'

/** Entre les offres cochées et l'envoi : le même CV partout, ou un CV adapté à chaque compagnie. */
export default async function Page() {
  const t = await getT(), user = await requireUser(), profile = getProfile(user.id), docs = listDocs(user.id), box = getMailbox(user.id), { items, bases } = await readBatch(user.id, t)
  return <Shell userId={user.id} at="offres" wide><Batch items={items} bases={bases} gone={Object.keys(getPicks(user.id)).length - items.length} ai={aiReady()} styles={styles(user.id)} photo={docs.some(d => d.kind === 'photo' && d.mime.startsWith('image/'))} mode={!box ? 'test' : box.live ? 'send' : 'draft'} lines={{ fr: mailLines(profile, 'fr'), en: mailLines(profile, 'en') }} have={[...new Set(docs.filter(d => !d.offerId).map(d => d.kind))]} extras={extras(docs)} /></Shell>
}
