import { existsSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { claimJob, claimProposal, claimRead, importRecord, prunePostings, recoverJobs, rereadHours } from '../lib/db'
import { HOURS_READ } from '../lib/hours'
import { collectIfDue } from './collect'
import { processJob } from './process'
import { propose } from './propose'
import { readPiece } from './read'
import { recheckPages } from './recheck'

const loadEnv = () => { if (existsSync('.env.local')) process.loadEnvFile('.env.local') }
loadEnv()
const executablePath = process.env.CHROME_PATH || undefined
if (executablePath && !existsSync(executablePath)) throw new Error(`CHROME_PATH introuvable : ${executablePath}`)
const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })

const MAX = 3
let running = true, busy = 0, writing = 0, reading = 0
const stop = () => { running = false }
process.on('SIGINT', stop); process.on('SIGTERM', stop)
recoverJobs()
// Un relevé complet déjà fait évite d'attendre le premier passage.
if (existsSync('releve/releve.json')) { const n = importRecord(JSON.parse(readFileSync('releve/releve.json', 'utf8'))); if (n) console.log(`Relevé chargé : ${n} offres`) }
prunePostings()
rereadHours(HOURS_READ)
console.log('Agent prêt')
if (process.env.COLLECT !== '0') void recheckPages(browser, { log: console.log }).then(r => r.read && console.log(`${r.read} pages relues, ${r.dropped} retirées, ${r.revived} remises`))
while (running && browser.isConnected()) {
  collectIfDue(browser)
  // Une candidature qui attend le candidat libère sa place : les autres avancent.
  for (let job; busy < MAX && (job = claimJob());) { busy++; void processJob(browser, job, waiting => { busy += waiting ? -1 : 1 }).finally(() => { busy-- }) }
  for (let ask; writing < MAX && (ask = claimProposal());) { loadEnv(); writing++; void propose(ask).finally(() => { writing-- }) }
  for (let piece; reading < 2 && (piece = claimRead());) { loadEnv(); reading++; void readPiece(piece).finally(() => { reading-- }) }
  await new Promise(r => setTimeout(r, 700))
}
await browser.close()
process.exit(0)
