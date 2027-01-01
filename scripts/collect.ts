// Met l'annuaire à jour, puis cherche les offres et les adresses. « -- --only=ryanair » pour une seule compagnie, « -- --annuaire » pour l'annuaire seul.
// « --out=releve/releve.json » écrit un relevé que l'agent d'une autre installation charge à son démarrage.
import { existsSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { collect } from '../agent/collect'
import { refreshDirectory } from '../agent/directory'
import { directory, exportPostings, listSources } from '../lib/db'
if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const arg = (k: string) => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1]
// Le fichier est réécrit au fur et à mesure : un passage interrompu n'est pas perdu.
const out = arg('out'), save = (report?: object) => { if (out) writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), report, sources: listSources(), companies: directory(), postings: exportPostings() })) }
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
if (!arg('only')) { await refreshDirectory(console.log); save() }
if (process.argv.includes('--annuaire')) { await browser.close(); process.exit(0) }
const report = await collect(browser, { limit: Number(arg('limit')) || undefined, width: Number(arg('width')) || undefined, only: arg('only') ? new RegExp(arg('only')!, 'i') : undefined, log: m => { console.log(m); save() } })
await browser.close(); save(report)
console.log(`${report.offers} offres, ${report.emails} adresses, ${report.sources} sources dont ${report.failed} muettes`)
