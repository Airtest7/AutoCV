import { lookup } from 'node:dns/promises'
import { BlockList, isIP, isIPv6 } from 'node:net'
import { createTransport } from 'nodemailer'

export type Attachment = { filename: string; contentType: string; content: Buffer }
export type Server = { host: string; port: number; login?: string; password?: string }
export type Letter = { from: { name: string; address: string }; to: string; replyTo?: string; subject: string; body: string; files?: Attachment[] }

/** Hors de cette machine, le chiffrement est obligatoire : le mot de passe ne voyage jamais en clair. */
export async function sendVia(s: Server, m: Letter) {
  const local = s.host === '127.0.0.1'
  const out = createTransport({ host: s.host, port: s.port, secure: !local && s.port === 465, ...(local ? { ignoreTLS: true } : { requireTLS: true }), ...(s.login ? { auth: { user: s.login, pass: s.password ?? '' } } : {}), connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 30000 })
  try { await out.sendMail({ from: m.from, to: { name: '', address: m.to }, ...(m.replyTo ? { replyTo: m.replyTo } : {}), subject: m.subject, text: m.body, attachments: m.files ?? [] }) } finally { out.close() }
}

const inside = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]] as [string, number][]) inside.addSubnet(net, bits)
for (const [net, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10]] as [string, number][]) inside.addSubnet(net, bits, 'ipv6')
/** Un serveur saisi à la main doit être public : sinon le site servirait à explorer le réseau où il tourne. */
export async function serverProblem(host: string, port: number): Promise<string | null> {
  if (process.env.SMTP_LOCAL === '1' && host === '127.0.0.1') return null
  if (isIP(host) || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host)) return "Le nom du serveur n'est pas valide."
  if (![465, 587, 993].includes(port)) return 'Le port doit être 465 ou 587.'
  const found = await lookup(host, { all: true }).catch(() => [])
  if (!found.length) return "Ce serveur est introuvable. Vérifie son nom."
  return found.some(a => inside.check(a.address, isIPv6(a.address) ? 'ipv6' : 'ipv4')) ? "Ce serveur n'est pas accessible." : null
}
export function smtpProblem(e: unknown): string {
  const { code, responseCode } = e as { code?: string; responseCode?: number }
  if (code === 'EAUTH' || responseCode === 535) return "La boîte a refusé l'adresse ou le mot de passe. Utilise un mot de passe d'application, pas ton mot de passe habituel."
  if (['ECONNECTION', 'ECONNREFUSED', 'EDNS', 'ESOCKET', 'ETIMEDOUT', 'ETLS'].includes(code ?? '')) return "Le serveur d'envoi ne répond pas. Vérifie ta connexion, puis réessaie."
  return `La boîte a refusé l'e-mail d'essai${responseCode ? ` (code ${responseCode})` : ''}.`
}
