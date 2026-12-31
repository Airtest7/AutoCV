import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { claimJob, recoverJobs } from '../lib/db'
import { processJob } from './process'

const executablePath = process.env.CHROME_PATH || undefined
if (executablePath && !existsSync(executablePath)) throw new Error(`CHROME_PATH introuvable : ${executablePath}`)
const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
let running = true
const stop = () => { running = false }
process.on('SIGINT', stop); process.on('SIGTERM', stop)
recoverJobs()
console.log('Agent prêt')
while (running && browser.isConnected()) {
  const job = claimJob()
  if (job) await processJob(browser, job)
  else await new Promise(r => setTimeout(r, 1500))
}
await browser.close()
process.exit(0)
