import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { HINT } from '../lib/checklist'
import { LANG, METRIC } from '../lib/eligibility'
import { EN } from '../lib/en'
import { REGIONS } from '../lib/geo'
import { translator } from '../lib/i18n'
import { OFFERS } from '../lib/offers'
import { LABELS } from '../lib/posting'
import { DOC_KINDS, EXTRAS, HOUR_COLS, HOUR_ROWS, MED_LIMITS, RATINGS, STAGES, type Criterion } from '../lib/types'

const en = translator('en'), known = (s: string) => s in EN || en(s) !== s
// Sigles et noms propres s'écrivent pareil dans les deux langues.
const same = (s: string) => /^[A-Z0-9 ().,/+-]+$/.test(s) || /^(MCC|FI\(A\)|Notes)$/.test(s)
const missing = (list: string[]) => [...new Set(list)].filter(s => s && !same(s) && !known(s))

test('chaque libellé des listes a sa version anglaise', () => {
  const labels = [DOC_KINDS, EXTRAS, HOUR_COLS, MED_LIMITS, RATINGS, STAGES, LANG, METRIC].flatMap(o => Object.values(o) as string[])
  assert.deepEqual(missing([...labels, ...Object.values(HOUR_ROWS).map(r => r.label), ...REGIONS, ...Object.values(HINT), ...LABELS]), [])
})
test('les critères et les notes des offres ont leur version anglaise', () => {
  const texts = (c: Criterion): string[] => (c.t === 'anyOf' ? [c.label, ...c.options.flat().flatMap(texts)] : c.t === 'nationality' || c.t === 'rightToWork' ? [c.label] : c.t === 'declared' ? [c.question] : [])
  assert.deepEqual(missing([...OFFERS.flatMap(o => o.criteria.flatMap(texts)), ...OFFERS.filter(o => !o.noteEn).map(o => o.note ?? '')]), [])
})
test('chaque texte passé seul à t() est dans le dictionnaire', () => {
  const files = ['app', 'components', 'lib'].flatMap(d => readdirSync(d, { recursive: true }).map(f => join(d, String(f))).filter(f => /\.tsx?$/.test(f)))
  const alone = files.flatMap(f => [...readFileSync(f, 'utf8').matchAll(/\bt\((?:'([^'\n]+)'|"([^"\n]+)")\)/g)].map(m => m[1] ?? m[2]))
  assert.ok(alone.length > 5)
  assert.deepEqual(missing(alone), [])
})
test('aucun texte français en dur dans les écrans', () => {
  const files = ['app', 'components'].flatMap(d => readdirSync(d, { recursive: true }).map(f => join(d, String(f))).filter(f => f.endsWith('.tsx')))
  const hard = files.flatMap(f => [...readFileSync(f, 'utf8').matchAll(/(?:>|(?:aria-label|label|title|placeholder)=")([^<>{}"=;]*[a-zà-ÿ]{3,}[^<>{}"=;]*)(?:<|")/g)].map(m => m[1].trim()).filter(s => / |[à-ÿ]/.test(s) && !/[()&|?]/.test(s)).map(s => `${f} : ${s}`))
  assert.deepEqual(hard.filter(s => !/Auto CV pilote|: export /.test(s)), [])
})
