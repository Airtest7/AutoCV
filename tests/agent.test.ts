import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium, type Browser } from 'playwright-core'
import { createTestSite } from '../testsite/server'
import { pilot } from './fixture'

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'autocv-'))
const { db, addDoc, claimJob, createApplication, listApplications, markSubmitStarted, recoverJobs, requeue, requeueAnswered, saveAnswer, settleSubmission } = await import('../lib/db')
const { processJob } = await import('../agent/process')
const { runApplication } = await import('../agent/run')

const site = createTestSite()
let browser: Browser
before(async () => {
  await new Promise<void>(r => site.server.listen(0, '127.0.0.1', r))
  process.env.TESTSITE_URL = `http://127.0.0.1:${(site.server.address() as AddressInfo).port}`
  const executablePath = process.env.CHROME_PATH
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
  db().prepare('INSERT INTO users VALUES (?,?,?,?,?)').run('u', pilot.email, 'x', JSON.stringify(pilot), '')
})
after(async () => { await browser.close(); site.server.close(); db().close(); rmSync(process.env.DATA_DIR!, { recursive: true }) })
const work = async () => { for (let j; (j = claimJob());) await processJob(browser, j) }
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
test('jamais deux envois : doublon refusé, interruption signalée', () => {
  const n = listApplications('u').length
  createApplication('u', 'enter-air-fo'); assert.equal(listApplications('u').length, n)
  assert.equal(requeue('u', get('enter-air-fo').id), false)
  createApplication('u', 'copa-fo'); const job = claimJob()!; markSubmitStarted(job.id, true); recoverJobs()
  assert.equal(get('copa-fo').status, 'needs_you'); assert.ok(get('copa-fo').uncertain)
  assert.equal(requeue('u', job.id), false)
  settleSubmission('u', job.id, true); assert.equal(get('copa-fo').status, 'submitted')
})
test('captcha et envoi sans confirmation reviennent au candidat', async () => {
  const pages: Record<string, string> = { '/captcha': '<div class="g-recaptcha"></div><form><input required name=x></form>', '/muet': '<form action="/vide"><button>Submit application</button></form>', '/vide': '<p>Hello</p>' }
  const s = createServer((q, r) => r.setHeader('Content-Type', 'text/html').end(pages[q.url!.split('?')[0]] ?? '')); await new Promise<void>(r => s.listen(0, '127.0.0.1', r))
  const page = await browser.newPage(), marks: boolean[] = []
  const go = (path: string) => runApplication(page, `http://127.0.0.1:${(s.address() as AddressInfo).port}${path}`, { profile: pilot, login: '', password: '', letter: '', answers: {} }, { log() {}, file: () => null, accountReady: false, onAccountReady() {}, onSubmit: b => marks.push(b) })
  const a = await go('/captcha'); assert.equal(a.status === 'needs_you' && a.asks[0].type, 'human'); assert.deepEqual(marks, [])
  const b = await go('/muet'); assert.equal(b.status === 'needs_you' && b.asks[0].type, 'human'); assert.deepEqual(marks, [true])
  await page.close(); s.close()
})
test('les pièces sont chiffrées sur le disque', () => {
  const dir = join(process.env.DATA_DIR!, 'pieces')
  for (const f of readdirSync(dir)) assert.ok(!readFileSync(join(dir, f)).includes('%PDF'))
})
