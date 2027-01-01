import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalog, questions } from '../lib/catalog'
import { checklist, needs, proofs } from '../lib/checklist'
import type { Doc } from '../lib/db'
import { OFFERS } from '../lib/offers'
import { emptyProfile, type DocKind, type Offer, type Profile } from '../lib/types'

const doc = (kind: DocKind): Doc => ({ id: kind, kind, offerId: null, filename: kind, mime: 'application/pdf', size: 1, createdAt: '' })
const offer = (id: string, more: Partial<Offer> = {}): Offer => ({ ...OFFERS[0], id, documents: ['cv'], criteria: [], status: 'ouverte', ...more })
const kinds = (p: Profile, offers: Offer[], docs: Doc[] = []) => checklist(p, offers, docs).main.map(s => s.kind)
const live = (id: string, more: Partial<Offer> = {}): Offer => offer(id, { live: { seat: 'fo', sure: true }, ...more })

test('une offre dit quelles pièces prouvent ses critères et manquent encore', () => {
  const o = offer('x', { criteria: [{ t: 'medical' }, { t: 'mcc' }, { t: 'anyOf', label: '', options: [[{ t: 'licence', types: ['CPL'] }]] }] })
  assert.deepEqual(proofs(o, []).sort(), ['licence', 'mcc', 'medical'])
  assert.deepEqual(proofs(o, [doc('mcc'), doc('licence')]), ['medical'])
})
test('le rapport d’école n’apparaît que s’il sert : peu d’heures, et une offre ouverte qui le demande', () => {
  const ryanair = offer('r', { documents: ['cv', 'ecole'] }), closed = { ...ryanair, status: 'fermee' as const }
  assert.ok(kinds({ ...emptyProfile, totalHours: 210 }, [ryanair]).includes('ecole'))
  assert.ok(!kinds({ ...emptyProfile, totalHours: 3000 }, [ryanair]).includes('ecole')); assert.ok(!kinds(emptyProfile, [closed]).includes('ecole')); assert.ok(!kinds(emptyProfile, [offer('a')]).includes('ecole'))
  const own = checklist({ ...emptyProfile, totalHours: 3000 }, [ryanair], [doc('ecole')]); assert.deepEqual(own.kept.map(s => s.kind), ['ecole'])
})
test('une pièce ou une case que rien ne demande reste cachée', () => {
  assert.deepEqual(kinds(emptyProfile, []), ['cv', 'lettre', 'licence', 'medical', 'carnet'])
  const o = offer('t', { criteria: [{ t: 'mcc' }, { t: 'height', min: 160, max: 190 }] })
  assert.ok(kinds(emptyProfile, [o]).includes('mcc')); assert.deepEqual(needs(emptyProfile, [o]), ['height']); assert.deepEqual(needs(emptyProfile, []), [])
})
test('toute pièce demandée par une compagnie peut apparaître', () => {
  const all = kinds({ ...emptyProfile, types: [{ name: 'A320', cs: '25', pic: 1, sic: 1, last: '', valid: true }] }, OFFERS.map(o => ({ ...o, status: 'ouverte', criteria: [] })))
  for (const o of OFFERS) for (const k of o.documents) assert.ok(all.includes(k), `${o.id} : ${k}`)
})
test('catalogue : une annonce en ligne confirme la fiche de la compagnie, plusieurs la remplacent', () => {
  const fixed = offer('fiche', { airline: 'Acme Airlines', country: 'US', title: 'Copilote', titleEn: 'First Officer', status: 'a_confirmer' }), a = live('a', { airline: 'Acme', country: 'US', url: 'https://a' }), b = live('b', { airline: 'Acme', country: 'US' }), other = live('c', { airline: 'Autre', country: 'FR' })
  const one = catalog([a, other], [fixed]); assert.deepEqual(one.map(o => [o.id, o.status, o.url]), [['fiche', 'ouverte', 'https://a'], ['c', 'ouverte', OFFERS[0].url]])
  assert.deepEqual(catalog([a, b], [fixed]).map(o => o.id), ['a', 'b']); assert.deepEqual(catalog([], [fixed]).map(o => o.status), ['a_confirmer'])
})
test('la question qui débloque le plus d’offres passe en premier, sans compter les offres déjà perdues', () => {
  const p: Profile = { ...emptyProfile, totalHours: 250 }, mcc = { t: 'mcc' as const }, uprt = { t: 'flag' as const, field: 'uprt' as const }
  const list = questions([live('a', { criteria: [mcc] }), live('b', { criteria: [mcc, uprt] }), live('c', { criteria: [uprt, { t: 'hours', min: 3000 }] })], p)
  assert.deepEqual(list.map(q => [q.key, q.count]), [['mcc', 2], ['uprt', 1]]); assert.equal(list[0].kind, 'choix')
  assert.deepEqual(questions([live('a', { criteria: [mcc] })], { ...p, mcc: 'aps' }), [])
})
