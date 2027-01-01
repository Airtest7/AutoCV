import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checklist, proofs } from '../lib/checklist'
import type { Doc } from '../lib/db'
import { OFFERS } from '../lib/offers'
import type { DocKind, Offer } from '../lib/types'

const doc = (kind: DocKind): Doc => ({ id: kind, kind, offerId: null, filename: kind, mime: 'application/pdf', size: 1, createdAt: '' })
const slots = checklist().flatMap(s => s.slots)

test('toute pièce demandée par une compagnie a sa place dans la liste', () => {
  for (const o of OFFERS) for (const k of o.documents) assert.ok(slots.some(s => s.kind === k), `${o.id} : ${k}`)
})
test('une offre dit quelles pièces prouvent ses critères et manquent encore', () => {
  const offer = { ...OFFERS[0], id: 'x', documents: ['cv'], criteria: [{ t: 'medical' }, { t: 'mcc' }, { t: 'anyOf', label: '', options: [[{ t: 'licence', types: ['CPL'] }]] }] } as Offer
  assert.deepEqual(proofs(offer, []).sort(), ['licence', 'mcc', 'medical'])
  assert.deepEqual(proofs(offer, [doc('mcc'), doc('licence')]), ['medical'])
})
