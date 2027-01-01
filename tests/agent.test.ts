import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium, type Browser } from 'playwright-core'
import { createMailbox } from '../testsite/mailbox'
import { createImap } from '../testsite/imap'
import { createTestSite } from '../testsite/server'
import { pilot } from './fixture'

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'autocv-'))
const { db, draftsSent, dropDraft, getMails, removeDoc, setDocLabel, addContact, addDoc, claimRead, getProfile, getReads, getSent, offerFor, removeContact, requestRead, saveMail, claimJob, dropMailbox, getMailbox, saveMailbox, setMailboxLive, createApplication, listApplications, markSubmitStarted, pushInput, readFrame, recoverJobs, saveCv, takeInputs, requeue, requeueAnswered, saveAnswer, settleSubmission } = await import('../lib/db')
const { readPiece } = await import('../agent/read')
const { processJob } = await import('../agent/process')
const { runApplication } = await import('../agent/run')

const site = createTestSite(), box = createMailbox()
let browser: Browser
before(async () => {
  await new Promise<void>(r => site.server.listen(0, '127.0.0.1', r))
  process.env.TESTSITE_URL = `http://127.0.0.1:${(site.server.address() as AddressInfo).port}`
  await new Promise<void>(r => box.server.listen(0, '127.0.0.1', r)); process.env.TESTMAIL_PORT = String((box.server.server.address() as AddressInfo).port)
  const executablePath = process.env.CHROME_PATH
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
  db().prepare('INSERT INTO users VALUES (?,?,?,?,?)').run('u', pilot.email, 'x', JSON.stringify({ ...pilot, totalHours: 205.5 }), '')
})
after(async () => { await browser.close(); site.server.close(); box.server.close(); db().close(); rmSync(process.env.DATA_DIR!, { recursive: true }) })
/** Joue le rôle du candidat : touche la case « Je ne suis pas un robot » dès qu'une page lui est confiée. */
const candidate = async (id: string) => {
  const seen: string[] = []
  for (let i = 0; i < 60; i++) {
    const a = listApplications('u').find(x => x.id === id)!
    if (a.asks[0]?.type === 'live' && !seen.length) {
      assert.equal(readFrame('intrus', id), null); pushInput('intrus', id, { t: 'click', x: 0.5, y: 0.5 }); assert.equal(takeInputs(id).length, 0)
      seen.push(readFrame('u', id)!.subarray(0, 2).toString('hex'))
      for (let y = 0.1; y < 1; y += 0.05) pushInput('u', id, { t: 'click', x: 0.22, y })
    }
    if (seen.length && a.status === 'submitted') break
    await new Promise(r => setTimeout(r, 200))
  }
  return seen
}
const work = async () => { for (let j; (j = claimJob());) { const helper = candidate(j.id); await processJob(browser, j); await Promise.race([helper, Promise.resolve()]) } }
const get = (offer: string) => listApplications('u').find(a => a.offerId === offer)!

test('pièce manquante : l’agent la demande, puis termine avec le même compte', async () => {
  createApplication('u', 'air-france-pilote'); await work()
  assert.equal(get('air-france-pilote').status, 'needs_you')
  assert.deepEqual(get('air-france-pilote').asks, [{ type: 'document', kind: 'cv', label: 'CV' }])
  addDoc('u', { kind: 'cv', filename: 'cv.pdf', mime: 'application/pdf' }, Buffer.from('%PDF-1.4 dossier'))
  assert.ok(requeue('u', get('air-france-pilote').id)); await work()
  const a = get('air-france-pilote')
  assert.equal(a.status, 'submitted'); assert.match(a.reference!, /^TEST-/)
  assert.equal(site.accounts.size, 1)
  const { data } = site.received[0]
  assert.equal(data.a, 'Léa'); assert.equal(data.c, '2001-05-12'); assert.equal(data.l, 'CPL'); assert.equal(data.h, '205'); assert.equal(data.m, 'y')
  assert.match(data.cv, /^cv\.pdf/); assert.match(data.lm, /^lettre-de-motivation\.pdf/)
  assert.equal(data.trap, ''); assert.equal(data.news, undefined)
})
test('question inconnue : posée une fois, puis réutilisée ailleurs', async () => {
  createApplication('u', 'ryanair-cadet'); createApplication('u', 'condor-a32x'); await work()
  const [ask] = get('ryanair-cadet').asks
  assert.equal(ask.type === 'question' && ask.label, 'What is your notice period?')
  saveAnswer('u', ask.type === 'question' ? ask.key : '', '1 month'); requeueAnswered('u')
  createApplication('u', 'wizz-cadet'); await work()
  assert.equal(get('ryanair-cadet').status, 'submitted'); assert.equal(get('condor-a32x').status, 'submitted'); assert.equal(get('wizz-cadet').status, 'submitted')
  assert.equal(site.received.at(-1)!.data.notice, '1 month')
})
test('une version du CV propre à une offre passe avant celle du dossier', async () => {
  addDoc('u', { kind: 'cv', filename: 'cv-enter.pdf', mime: 'application/pdf', offerId: 'enter-air-fo' }, Buffer.from('%PDF-1.4 enter'))
  createApplication('u', 'enter-air-fo'); await work()
  assert.match(site.received.at(-1)!.data.cv, /^cv-enter\.pdf/)
})
test('une version de CV adaptée part en PDF à la place du CV général', async () => {
  const before = site.received.length
  saveCv('u', 'sunexpress-fo', { headline: 'First Officer', summary: '', sections: [{ title: 'Experience', body: '- 205 h' }] })
  createApplication('u', 'sunexpress-fo'); await work()
  assert.equal(site.received.length, before + 1); assert.match(site.received.at(-1)!.data.cv, /^cv\.pdf \((?!16\))\d{3,}\)/)
})
test('vérification en direct : image chiffrée, gestes rejoués, page refermée', async () => {
  const id = get('wizz-cadet').id, log = get('wizz-cadet').events.map(e => e.message)
  assert.ok(log.includes('Vérification demandée par le site')); assert.ok(log.includes('Vérification faite, reprise'))
  assert.equal(readFrame('u', id), null)
  assert.equal(site.received.find(r => r.offer === 'wizz-cadet')!.data['captcha-response'], 'humain')
})
test('jamais deux envois : doublon refusé, interruption signalée', () => {
  const n = listApplications('u').length
  createApplication('u', 'enter-air-fo'); assert.equal(listApplications('u').length, n)
  assert.equal(requeue('u', get('enter-air-fo').id), false, JSON.stringify(get('enter-air-fo')))
  createApplication('u', 'copa-fo'); const job = claimJob()!; markSubmitStarted(job.id, true); recoverJobs()
  assert.equal(get('copa-fo').status, 'needs_you'); assert.ok(get('copa-fo').uncertain)
  assert.equal(requeue('u', job.id), false)
  settleSubmission('u', job.id, true); assert.equal(get('copa-fo').status, 'submitted')
})
test('captcha et envoi sans confirmation reviennent au candidat', async () => {
  const pages: Record<string, string> = { '/captcha': '<div class="g-recaptcha" style="height:78px"></div><form><input name=x><button>Next</button></form>', '/muet': '<form action="/vide"><button>Submit application</button></form>', '/vide': '<p>Hello</p>' }
  const s = createServer((q, r) => r.setHeader('Content-Type', 'text/html').end(pages[q.url!.split('?')[0]] ?? '')); s.unref(); await new Promise<void>(r => s.listen(0, '127.0.0.1', r))
  const page = await browser.newPage(), marks: boolean[] = []
  const go = (path: string) => runApplication(page, `http://127.0.0.1:${(s.address() as AddressInfo).port}${path}`, { profile: pilot, login: '', password: '', letter: '', answers: {} }, { log() {}, file: () => null, accountReady: false, onAccountReady() {}, human: async () => false, onSubmit: b => marks.push(b) })
  const a = await go('/captcha'); assert.equal(a.status === 'needs_you' && a.asks[0].type, 'human'); assert.deepEqual(marks, [])
  const b = await go('/muet'); assert.equal(b.status === 'needs_you' && b.asks[0].type, 'human'); assert.deepEqual(marks, [true])
  await page.close(); s.close()
})
test('les pièces sont chiffrées sur le disque', () => {
  const dir = join(process.env.DATA_DIR!, 'pieces')
  for (const f of readdirSync(dir)) assert.ok(!readFileSync(join(dir, f)).includes('%PDF'))
})
test('e-mail : reçu par la boîte de test avec le texte et les seules pièces choisies', async () => {
  const id = addContact('u', { name: 'Petit Opérateur', code: '', country: 'FR', email: 'vol@petit.example' })
  addDoc('u', { kind: 'licence', filename: 'licence.pdf', mime: 'application/pdf' }, Buffer.from('%PDF-1.4 licence'))
  saveMail('u', id, { subject: 'Pilote à Lyon', body: 'Bonjour,\nJuste ce texte.', docs: ['licence'] })
  createApplication('u', id); await work()
  const a = get(id); assert.equal(a.status, 'submitted', JSON.stringify(a)); assert.equal(box.received.length, 1)
  const { to, raw } = box.received[0]
  assert.deepEqual(to, ['vol@petit.example']); assert.match(raw, /Reply-To: lea@example\.com/); assert.match(raw, /Juste ce texte\./); assert.match(raw, /filename=licence\.pdf/); assert.doesNotMatch(raw, /filename=cv/)
  assert.equal(getSent('u')[a.id].to, 'vol@petit.example'); assert.deepEqual(getSent('intrus'), {})
  removeContact('u', id); assert.ok(offerFor('u', id)); assert.equal(offerFor('intrus', id), undefined)
})
test('e-mail : pièce absente demandée, serveur injoignable sans risque de doublon', async () => {
  const id = addContact('u', { name: 'Autre', code: '', country: '', email: 'b@autre.example' }); saveMail('u', id, { subject: 's', body: 'b', docs: ['mcc'] })
  createApplication('u', id); await work(); assert.deepEqual(get(id).asks, [{ type: 'document', kind: 'mcc', label: 'Attestation MCC' }])
  saveMail('u', id, { subject: 's', body: 'b', docs: [] }); requeue('u', get(id).id)
  const port = process.env.TESTMAIL_PORT; process.env.TESTMAIL_PORT = '1'; await work(); assert.equal(get(id).status, 'failed')
  process.env.TESTMAIL_PORT = port; assert.ok(requeue('u', get(id).id)); await work(); assert.equal(get(id).status, 'submitted'); assert.equal(box.received.length, 2)
})
test('envoi réel : depuis la boîte du candidat, et seulement s’il l’a activé', async () => {
  const { SMTPServer } = await import('smtp-server'), got: { from: string; to: string[]; raw: string }[] = []
  const smtp = new SMTPServer({ allowInsecureAuth: true, disabledCommands: ['STARTTLS'],
    onAuth: (a, _, done) => (a.username === 'moi@boite.example' && a.password === 'secret-app' ? done(null, { user: 'u' }) : done(new Error('non'))),
    onData(stream, s, done) { let raw = ''; stream.on('data', c => { raw += c }); stream.on('end', () => { got.push({ from: s.envelope.mailFrom ? s.envelope.mailFrom.address : '', to: s.envelope.rcptTo.map(r => r.address), raw }); done() }) } })
  await new Promise<void>(r => smtp.listen(0, '127.0.0.1', r)); process.env.MAIL_GAP_MS = '1'
  const own = { address: 'moi@boite.example', host: '127.0.0.1', port: (smtp.server.address() as AddressInfo).port, login: 'moi@boite.example', password: 'secret-app', imap: '127.0.0.1' }, tested = box.received.length
  const id = addContact('u', { name: 'Réel', code: '', country: 'FR', email: 'vol@reel.example' }); saveMail('u', id, { subject: 's', body: 'b', docs: [] })
  // Un essai reste un essai, même si les envois réels sont activés avant que l'agent ne le traite.
  createApplication('u', id); saveMailbox('u', own); assert.equal(getMailbox('u')!.live, false); setMailboxLive('u', true); await work()
  assert.equal(get(id).status, 'submitted'); assert.equal(got.length, 0); assert.equal(box.received.length, tested + 1)
  // Un envoi réel dont la boîte est coupée s'arrête, sans partir en test.
  createApplication('u', id, 'send'); setMailboxLive('u', false); await work()
  assert.equal(get(id).status, 'needs_you'); assert.ok(get(id).real); assert.equal(got.length, 0); assert.equal(box.received.length, tested + 1)
  setMailboxLive('u', true); assert.ok(requeue('u', get(id).id)); await work()
  assert.equal(get(id).status, 'submitted', JSON.stringify(get(id))); assert.equal(got.length, 1); assert.equal(got[0].from, 'moi@boite.example'); assert.deepEqual(got[0].to, ['vol@reel.example']); assert.doesNotMatch(got[0].raw, /Reply-To/)
  createApplication('u', id, 'send'); await work(); assert.equal(got.length, 1)
  // Mot de passe refusé : les envois réels se coupent, pour ne pas insister.
  const other = addContact('u', { name: 'B', code: '', country: '', email: 'c@reel.example' }); saveMail('u', other, { subject: 's', body: 'b', docs: [] })
  saveMailbox('u', { ...own, password: 'faux' }); setMailboxLive('u', true); createApplication('u', other, 'send'); await work()
  assert.equal(get(other).status, 'needs_you'); assert.equal(get(other).uncertain, false); assert.equal(getMailbox('u')!.live, false); assert.equal(got.length, 1)
  assert.ok(!Buffer.from((db().prepare('SELECT secret FROM mailboxes').get() as { secret: Uint8Array }).secret).includes('faux'))
  dropMailbox('u'); assert.equal(getMailbox('u'), null); await new Promise<void>(r => smtp.close(() => r()))
})
test('brouillon : déposé dans la boîte du candidat, avec ses fichiers nommés comme il veut', async t => {
  const imap = createImap('moi@boite.example', 'secret-app'); t.after(() => { imap.close() }); const tested = box.received.length; await new Promise<void>(r => imap.server.listen(0, '127.0.0.1', r)); process.env.TESTIMAP_PORT = String((imap.server.address() as AddressInfo).port)
  const own = { address: 'moi@boite.example', host: '127.0.0.1', port: 1, login: 'moi@boite.example', password: 'secret-app', imap: '127.0.0.1' }
  const { checkDrafts, imapProblem } = await import('../lib/drafts')
  assert.equal(await checkDrafts({ ...own, live: false }), 'Brouillons'); assert.match(await checkDrafts({ ...own, password: 'faux', live: false }).then(() => '', imapProblem), /refusé l'adresse ou le mot de passe/)
  const file = addDoc('u', { kind: 'perso', filename: 'scan0042.pdf', mime: 'application/pdf', label: 'scan0042' }, Buffer.from('%PDF-1.4 à moi')); setDocLabel('u', file, 'Lettre de mon chef pilote'); setDocLabel('intrus', file, 'non')
  const id = addContact('u', { name: 'Brouillon Air', code: '', country: 'FR', email: 'jobs@brouillon.example' }); saveMail('u', id, { subject: 'Candidature été', body: 'Bonjour,\nVoici.', docs: ['licence'], files: [file] })
  addDoc('u', { kind: 'licence', filename: 'licence.pdf', mime: 'application/pdf' }, Buffer.from('%PDF-1.4 licence')); saveMailbox('u', own); createApplication('u', id, 'draft'); await work()
  const a = get(id); assert.equal(a.status, 'drafted', JSON.stringify(a)); assert.equal(imap.drafts.length, 1); assert.equal(box.received.length, tested)
  const d = imap.drafts[0]; assert.equal(d.folder, 'Brouillons'); assert.match(d.flags, /\\Draft/); assert.match(d.raw, /^To: jobs@brouillon\.example/m); assert.match(d.raw, /From: .*<moi@boite\.example>/); assert.match(d.raw, /filename="?Lettre de mon chef pilote\.pdf/); assert.match(d.raw, /filename=licence\.pdf/)
  // Le site ne lit rien dans la boîte : il s'identifie, cherche le dossier et y dépose l'e-mail.
  assert.deepEqual(imap.commands.filter(c => ['SELECT', 'EXAMINE', 'FETCH', 'SEARCH', 'STATUS', 'UID'].includes(c)), [])
  draftsSent('intrus', [a.id]); assert.equal(get(id).status, 'drafted'); draftsSent('u', [a.id]); assert.equal(get(id).status, 'submitted'); assert.ok(get(id).real); dropDraft('u', a.id); assert.ok(get(id))
  // Un fichier supprimé quitte les e-mails où il était coché.
  removeDoc('u', file); assert.deepEqual(getMails('u')[id].files, [])
  dropMailbox('u')
})
test('une photo de carnet est lue et remplit les cases vides', async () => {
  const { createCanvas } = await import('@napi-rs/canvas'), c = createCanvas(1200, 500), x = c.getContext('2d')
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1200, 500); x.fillStyle = '#111'; x.font = '36px sans-serif'; ['Total flight time: 812:00', 'MEP: 40:30', 'Night: 12:30'].forEach((l, i) => x.fillText(l, 80, 100 + i * 90))
  const id = addDoc('u', { kind: 'carnet', filename: 'IMG_1.png', mime: 'image/png' }, c.toBuffer('image/png')); requestRead('intrus', id, 'local'); assert.equal(claimRead(), null)
  requestRead('u', id, 'local'); await readPiece(claimRead()!)
  const p = getProfile('u'); assert.equal(getReads('u')[id].status, 'done', JSON.stringify(getReads('u')[id])); assert.equal(p.totalHours, 205.5); assert.deepEqual(p.hours.mep, { other: 40.5 }); assert.equal(p.extras.night, 12.5); assert.equal(p.sources['extras.night'].name, 'IMG_1.png')
})
