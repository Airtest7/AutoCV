// Lance la recherche d'offres tout de suite et écrit le détail dans un fichier. « npm run collect -- --only=ryanair » pour une seule source.
import { existsSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { collect } from '../agent/collect'
import { listPostings } from '../lib/db'
if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const arg = (k: string) => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1]
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
const report = await collect(browser, { limit: Number(arg('limit')) || undefined, only: arg('only') ? new RegExp(arg('only')!, 'i') : undefined, log: console.log })
await browser.close()
const out = arg('out'); if (out) writeFileSync(out, JSON.stringify({ report, offers: listPostings() }, null, 1))
console.log(`${report.offers} offres, ${report.sources} sources dont ${report.failed} muettes`)
