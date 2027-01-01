import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checklist, coverage } from '../lib/checklist'
import { OFFERS } from '../lib/offers'
import type { Doc } from '../lib/db'
import type { DocKind } from '../lib/types'

const doc = (kind: DocKind): Doc => ({ id: kind, kind, offerId: null, filename: kind, mime: 'application/pdf', size: 1, createdAt: '' })
const slots = checklist().flatMap(s => s.slots)

test('toute pièce demandée par une compagnie a sa place dans la liste', () => {
  for (const o of OFFERS) for (const k of o.documents) assert.ok(k === 'lettre' || slots.some(s => s.kind === k), `${o.id} : ${k}`)
})
test('la liste dit qui demande quoi', () => {
  assert.deepEqual(slots.find(s => s.kind === 'carnet')!.asked, ['Air France', 'Enter Air', 'Copa Airlines', 'HOP!'])
  assert.ok(slots.find(s => s.kind === 'uprt')!.proves.includes('Ryanair'))
  assert.ok(!slots.some(s => s.asked.includes('Binter')))
})
test('la couverture compte les compagnies servies', () => {
  assert.deepEqual(coverage([]), { total: 27, covered: 0 })
  assert.equal(coverage([doc('cv')]).covered, 21)
  assert.equal(coverage([doc('cv'), doc('carnet'), doc('ecole')]).covered, 24)
})
