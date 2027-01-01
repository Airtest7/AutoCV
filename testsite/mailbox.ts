// Fausse boîte de réception : elle reçoit les e-mails des agents à la place des opérateurs, et les garde en mémoire.
import { SMTPServer } from 'smtp-server'

export function createMailbox() {
  const received: { to: string[]; raw: string }[] = []
  const server = new SMTPServer({
    authOptional: true, disabledCommands: ['STARTTLS', 'AUTH'], size: 30 * 1024 * 1024,
    onData(stream, session, done) { const parts: Buffer[] = []; stream.on('data', c => parts.push(c)); stream.on('end', () => { received.push({ to: session.envelope.rcptTo.map(r => r.address), raw: Buffer.concat(parts).toString() }); done() }) },
  })
  return { server, received }
}
