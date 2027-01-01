import { createServer, type Socket } from 'node:net'

/** Petite boîte IMAP de test : elle sait seulement accepter une connexion et ranger un brouillon. */
export function createImap(user: string, password: string, folder = 'Brouillons') {
  const open = new Set<Socket>(), drafts: { folder: string; flags: string; raw: string }[] = [], commands: string[] = []
  const server = createServer(socket => {
    let buf = Buffer.alloc(0), pending: { tag: string; folder: string; flags: string; size: number } | null = null, plain = ''
    const say = (s: string) => socket.write(s + '\r\n'), login = (tag: string, u: string, p: string) => say(u === user && p === password ? `${tag} OK connecté` : `${tag} NO [AUTHENTICATIONFAILED] refusé`)
    const line = (l: string): unknown => {
      if (plain) { const [, u, p] = Buffer.from(l, 'base64').toString().split('\0'), tag = plain; plain = ''; return login(tag, u, p) }
      const [tag, name = '', ...rest] = l.split(' '), cmd = name.toUpperCase(), args = rest.join(' '); if (!name) return
      commands.push(cmd)
      if (cmd === 'CAPABILITY') { say('* CAPABILITY IMAP4rev1 SPECIAL-USE AUTH=PLAIN'); return say(`${tag} OK`) }
      if (cmd === 'LOGIN') { const [u, p] = [...args.matchAll(/"([^"]*)"|(\S+)/g)].map(m => m[1] ?? m[2]); return login(tag, u, p) }
      if (cmd === 'AUTHENTICATE') { const first = rest[1]; plain = tag; return first ? line(first) : say('+ ') }
      // Première question d'un client : quel séparateur, quel préfixe ?
      if (cmd === 'LIST' && /^"" ""$/.test(args)) { say('* LIST (\\Noselect) "/" ""'); return say(`${tag} OK`) }
      if (cmd === 'LIST') { for (const [f, box] of [['\\HasNoChildren', 'INBOX'], ['\\HasNoChildren \\Drafts', folder], ['\\HasNoChildren \\Sent', 'Sent']]) say(`* LIST (${f}) "/" "${box}"`); return say(`${tag} OK`) }
      if (cmd === 'APPEND') { const m = args.match(/^("?)(.+?)\1 (?:\(([^)]*)\) )?(?:"[^"]*" )?\{(\d+)\+?\}$/)!; pending = { tag, folder: m[2], flags: m[3] ?? '', size: Number(m[4]) }; return say('+ vas-y') }
      if (cmd === 'LOGOUT') { say('* BYE'); say(`${tag} OK`); return socket.end() }
      say(`${tag} OK`)
    }
    open.add(socket); socket.on('close', () => open.delete(socket)); say('* OK prêt')
    socket.on('error', () => {})
    socket.on('data', d => {
      buf = Buffer.concat([buf, d])
      for (;;) {
        if (pending) { if (buf.length < pending.size) return; drafts.push({ folder: pending.folder, flags: pending.flags, raw: buf.subarray(0, pending.size).toString() }); buf = buf.subarray(pending.size); if (buf.subarray(0, 2).toString() === '\r\n') buf = buf.subarray(2); say(`${pending.tag} OK [APPENDUID 1 ${drafts.length}] rangé`); pending = null; continue }
        const at = buf.indexOf('\r\n'); if (at < 0) return
        const l = buf.subarray(0, at).toString(); buf = buf.subarray(at + 2); line(l)
      }
    })
  })
  return { server, drafts, commands, close: () => { for (const s of open) s.destroy(); server.close() } }
}
