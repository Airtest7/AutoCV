import { ImapFlow } from 'imapflow'
import { createTransport } from 'nodemailer'
import type { Mailbox } from './db'
import type { Letter } from './smtp'

/** L'e-mail complet, tel qu'une messagerie l'enregistre. */
async function compose(m: Letter): Promise<Buffer> {
  const out = createTransport({ streamTransport: true, buffer: true, newline: 'windows' })
  return (await out.sendMail({ from: m.from, to: { name: '', address: m.to }, subject: m.subject, text: m.body, attachments: m.files ?? [] })).message as Buffer
}
async function connect(b: Mailbox): Promise<ImapFlow> {
  const local = b.imap === '127.0.0.1', open = async (user: string) => {
    const c = new ImapFlow({ host: b.imap, port: local ? Number(process.env.TESTIMAP_PORT || 4143) : 993, secure: !local, ...(local && { doSTARTTLS: false }), auth: { user, pass: b.password }, logger: false, disableAutoIdle: true, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 60000 })
    // Une coupure arrive aussi par cet événement : sans écoute, elle arrêterait l'agent.
    c.on('error', () => {}); await c.connect(); return c
  }
  // Apple attend d'ordinaire le nom seul, sans « @icloud.com ».
  try { return await open(b.login) } catch (e) { const short = b.login.split('@')[0]; if (!refused(e) || !/(?:^|\.)me\.com$/.test(b.imap) || short === b.login) throw e; return open(short) }
}
const refused = (e: unknown) => !!(e as { authenticationFailed?: boolean }).authenticationFailed
/** Dossier « Brouillons » : son nom change selon la langue, la boîte dit elle-même lequel c'est. */
async function folder(c: ImapFlow): Promise<string> {
  const all = await c.list(), found = all.find(x => x.specialUse === '\\Drafts') ?? all.find(x => /^(?:drafts?|brouillons?|entw[uü]rfe|borradores|bozze|rascunhos|concepten)$/i.test(x.name)); if (!found) throw Object.assign(new Error('pas de dossier Brouillons'), { code: 'EDRAFTS' })
  return found.path
}
async function using<T>(b: Mailbox, work: (c: ImapFlow) => Promise<T>): Promise<T> { const c = await connect(b); try { return await work(c) } finally { await c.logout().catch(() => c.close()) } }

/** La boîte accepte-t-elle qu'on y range des brouillons ? Rien n'y est lu ni écrit. */
export const checkDrafts = (b: Mailbox) => using(b, folder)
/** Range l'e-mail dans les brouillons. Il ne part que si le candidat appuie lui-même sur Envoyer. */
export const saveDraft = async (b: Mailbox, m: Letter) => { const raw = await compose(m); return using(b, async c => { const r = await c.append(await folder(c), raw, ['\\Draft', '\\Seen']); if (!r) throw new Error('brouillon refusé') }) }

export function imapProblem(e: unknown): string {
  const { code } = e as { code?: string }
  if (refused(e)) return "La boîte a refusé l'adresse ou le mot de passe. Utilise un mot de passe d'application, pas ton mot de passe habituel."
  return code === 'EDRAFTS' ? "Cette boîte n'a pas de dossier Brouillons." : 'Ta boîte ne répond pas. Vérifie ta connexion, puis réessaie.'
}
