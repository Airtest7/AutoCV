// Faux site carrière : compte, connexion, formulaire en trois pages, dépôt de pièces, confirmation.
// Il sert à entraîner et tester les agents sans jamais toucher une vraie compagnie.
import { createServer, type IncomingMessage } from 'node:http'
import { randomBytes } from 'node:crypto'
import { offerById } from '../lib/offers'
import { createMailbox } from './mailbox'

type State = { offer: string; email: string; data: Record<string, string> }
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)

export function createTestSite() {
  const accounts = new Map<string, string>(), sessions = new Map<string, State>(), received: State[] = []
  const read = async (req: IncomingMessage) => { const parts: Buffer[] = []; for await (const c of req) parts.push(c as Buffer); return Buffer.concat(parts) }
  const page = (title: string, body: string, error = '') => `<!doctype html><meta charset=utf-8><title>${title}</title><style>body{font:16px sans-serif;max-width:560px;margin:40px auto}label,legend{display:block;margin:14px 0 4px}input:not([type=checkbox]):not([type=radio]),select{width:100%;padding:8px;box-sizing:border-box}button{margin-top:20px;padding:10px 18px}.trap{position:absolute;visibility:hidden}</style><p><b>SITE DE TEST</b></p><h1>${title}</h1>${error ? `<p role=alert>${error}</p>` : ''}${body}`
  const input = (label: string, name: string, type = 'text', extra = 'required') => `<label for=${name}>${label}${extra.includes('required') ? ' *' : ''}</label><input id=${name} name=${name} type=${type} ${extra}>`
  const robot = `<div data-captcha style="border:1px solid #999;padding:16px;margin:16px 0"><button type=button style="margin:0" onclick="this.nextElementSibling.value='humain';this.textContent='Vérifié';this.disabled=true">Je ne suis pas un robot</button><input type=hidden name=captcha-response></div>`
  const form = (fr: boolean, step: number, captcha: boolean) => {
    if (step === 1) return `<form method=post enctype=multipart/form-data>${input(fr ? 'Prénom' : 'First name', 'a')}${input(fr ? 'Nom' : 'Last name', 'b')}${input(fr ? 'Date de naissance' : 'Date of birth', 'c', 'date')}${input(fr ? 'Téléphone' : 'Phone number', 'd', 'tel')}${input(fr ? 'Nationalité' : 'Nationality', 'n')}<div class=trap>${input('Website', 'trap', 'text', '')}</div><button>${fr ? 'Suivant' : 'Next'}</button></form>`
    if (step === 2) return `<form method=post enctype=multipart/form-data><label for=l>${fr ? 'Type de licence' : 'Licence type'} *</label><select id=l name=l required><option value="">-</option><option>CPL</option><option>ATPL</option><option>MPL</option></select>${input(fr ? 'Heures de vol au total' : 'Total flight hours', 'h', 'number')}${input(fr ? 'Heures commandant de bord' : 'PIC hours', 'p', 'number')}<fieldset><legend>MCC *</legend><label><input type=radio name=m value=y required>${fr ? 'Oui' : 'Yes'}</label><label><input type=radio name=m value=n>${fr ? 'Non' : 'No'}</label></fieldset><button>${fr ? 'Suivant' : 'Next'}</button></form>`
    return `<form method=post enctype=multipart/form-data>${input('CV', 'cv', 'file')}${input(fr ? 'Lettre de motivation' : 'Cover letter', 'lm', 'file')}${fr ? '' : input('What is your notice period?', 'notice')}<p><input type=checkbox id=ok name=ok required><label for=ok>${fr ? "J'accepte la politique de confidentialité" : 'I accept the privacy policy'} *</label></p><p><input type=checkbox id=news name=news><label for=news>Newsletter</label></p>${captcha ? robot : ''}<button>${fr ? 'Envoyer ma candidature' : 'Submit application'}</button></form>`
  }
  const server = createServer(async (req, res) => {
    const [, id, view = ''] = new URL(req.url!, 'http://x').pathname.split('/'), offer = offerById(id)
    if (!offer) { res.writeHead(404).end(); return }
    const fr = offer.country === 'FR', captcha = ['HU', 'PL'].includes(offer.country), sid = req.headers.cookie?.match(/ts=(\w+)/)?.[1] ?? '', s = sessions.get(sid)
    const html = (b: string, headers = {}) => res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...headers }).end(b)
    const go = (to: string, headers = {}) => res.writeHead(303, { Location: `/${id}${to}`, ...headers }).end()
    const register = view === 'register', title = `${esc(offer.airline)}, ${esc(offer.title)}`
    const auth = (error = '') => html(page(title, `<form method=post enctype=multipart/form-data>${input('E-mail', 'e', 'email')}${input(fr ? 'Mot de passe' : 'Password', 'p1', 'password')}${register ? input(fr ? 'Confirmer le mot de passe' : 'Confirm password', 'p2', 'password') : ''}<button>${register ? (fr ? 'Créer mon compte' : 'Create account') : (fr ? 'Se connecter' : 'Log in')}</button></form><a href="/${id}/${register ? '' : 'register'}">${register ? (fr ? 'Déjà un compte' : 'Log in instead') : (fr ? 'Créer un compte' : 'Create an account')}</a>`, error))
    let data: Record<string, string> = {}
    if (req.method === 'POST') {
      const fd = await new Response(new Uint8Array(await read(req)), { headers: { 'Content-Type': req.headers['content-type'] ?? '' } }).formData()
      for (const [k, v] of fd) data[k] = typeof v === 'string' ? v : `${v.name} (${v.size})`
    }
    if (view === '' || register) {
      if (req.method !== 'POST') return void auth()
      const key = `${id}|${data.e}`
      if (register && accounts.has(key)) return void auth(fr ? 'Ce compte existe déjà' : 'Account already exists')
      if (register && data.p1 !== data.p2) return void auth('Password mismatch')
      if (register) accounts.set(key, data.p1)
      if (accounts.get(key) !== data.p1) return void auth(fr ? 'Identifiants incorrects' : 'Wrong credentials')
      const n = randomBytes(12).toString('hex'); sessions.set(n, { offer: id, email: data.e, data: {} })
      return void go('/1', { 'Set-Cookie': `ts=${n}; Path=/${id}; HttpOnly` })
    }
    if (!s || s.offer !== id) return void go('')
    const step = Number(view)
    if (view === 'done') return void html(page(fr ? 'Merci' : 'Thank you', `<p>${fr ? 'Votre candidature a bien été reçue. Référence' : 'Your application has been received. Reference'} : TEST-${sid.slice(0, 6).toUpperCase()}</p>`))
    if (req.method !== 'POST') return void html(page(title, form(fr, step, captcha)))
    if (step === 3 && captcha && data['captcha-response'] !== 'humain') return void html(page(title, form(fr, step, captcha), 'Robot check failed'))
    Object.assign(s.data, data)
    if (step < 3) return void go(`/${step + 1}`)
    received.push(s); go('/done')
  })
  return { server, received, accounts }
}

if (process.argv[1]?.endsWith('server.ts')) {
  const port = Number(new URL(process.env.TESTSITE_URL || 'http://localhost:4100').port || 80)
  createTestSite().server.listen(port, '127.0.0.1', () => console.log(`Site carrière de test sur http://localhost:${port}`))
  const box = Number(process.env.TESTMAIL_PORT || 4125)
  createMailbox().server.listen(box, '127.0.0.1', () => console.log(`Boîte e-mail de test sur le port ${box}`))
}
