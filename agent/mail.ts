import { sendVia, type Letter } from '../lib/smtp'
import type { Mailbox } from '../lib/db'

const GAP = () => Number(process.env.MAIL_GAP_MS || 10000)
const next = new Map<string, number>()
/** Un envoi en rafale fait passer une boîte personnelle pour du spam : les vrais e-mails partent un par un. */
export async function waitTurn(userId: string) {
  const at = Math.max(Date.now(), next.get(userId) ?? 0); next.set(userId, at + GAP())
  if (at > Date.now()) await new Promise(r => setTimeout(r, at - Date.now()))
}
/** Sans boîte donnée, tout arrive dans la boîte de test, sur cette machine. */
export const deliver = (m: Omit<Letter, 'from'> & { name: string }, box: Mailbox | null) => box
  ? sendVia(box, { ...m, from: { name: m.name, address: box.address }, replyTo: undefined })
  : sendVia({ host: '127.0.0.1', port: Number(process.env.TESTMAIL_PORT || 4125) }, { ...m, from: { name: m.name, address: 'candidature@autocv.test' } })
