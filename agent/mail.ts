import { createTransport } from 'nodemailer'

export type Attachment = { filename: string; contentType: string; content: Buffer }
/** Cette version n'écrit à aucun opérateur : tout arrive dans la boîte de test, sur cette machine. */
const port = () => Number(process.env.TESTMAIL_PORT || 4125)

export async function deliver(m: { name: string; to: string; replyTo: string; subject: string; body: string; files: Attachment[] }) {
  const out = createTransport({ host: '127.0.0.1', port: port(), secure: false, ignoreTLS: true, connectionTimeout: 10000, socketTimeout: 30000 })
  try {
    await out.sendMail({ from: { name: m.name, address: 'candidature@autocv.test' }, to: { name: '', address: m.to }, replyTo: m.replyTo, subject: m.subject, text: m.body, attachments: m.files })
  } finally { out.close() }
}
