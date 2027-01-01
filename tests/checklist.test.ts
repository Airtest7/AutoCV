import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalog, questions } from '../lib/catalog'
import { checklist, needs, proofs } from '../lib/checklist'
import type { Doc } from '../lib/db'
import { OFFERS } from '../lib/offers'
import { missingDocs } from '../lib/ready'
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
test('le rapport d’école ne figure jamais dans la liste générale, seulement sur l’offre qui le demande', () => {
  const ryanair = offer('r', { documents: ['cv', 'ecole'] }), many = Array.from({ length: 30 }, (_, i) => ({ ...ryanair, id: `r${i}` }))
  for (const totalHours of [210, 3000, null]) assert.ok(!kinds({ ...emptyProfile, totalHours }, many).includes('ecole'))
  assert.deepEqual(checklist(emptyProfile, [ryanair], [doc('ecole')]).kept.map(s => s.kind), ['ecole'])
  assert.deepEqual(missingDocs(ryanair, emptyProfile, [doc('cv')], {}), ['ecole'])
})
test('une pièce ou une case que peu d’offres demandent reste cachée', () => {
  assert.deepEqual(kinds(emptyProfile, []), ['cv', 'lettre', 'licence', 'medical', 'carnet'])
  const mcc = (n: number) => Array.from({ length: n }, (_, i) => offer(`m${i}`, { criteria: [{ t: 'mcc' }] }))
  assert.ok(!kinds(emptyProfile, mcc(2)).includes('mcc')); assert.ok(kinds(emptyProfile, mcc(6)).includes('mcc')); assert.ok(!kinds({ ...emptyProfile, mcc: 'none' }, mcc(6)).includes('mcc'))
  assert.deepEqual(needs(emptyProfile, [offer('t', { criteria: [{ t: 'height', min: 160, max: 190 }] })]), ['height']); assert.deepEqual(needs(emptyProfile, []), []); assert.deepEqual(needs(emptyProfile, [offer('h', { criteria: [{ t: 'hours', min: 100, of: 'xc' }, { t: 'hours', min: 200 }] })]), ['h.xc'])
})
test('catalogue : une annonce en ligne confirme la fiche de la compagnie, plusieurs la remplacent', () => {
  const fixed = offer('fiche', { airline: 'Acme Airlines', country: 'US', title: 'Copilote', titleEn: 'First Officer', status: 'a_confirmer' }), a = live('a', { airline: 'Acme', country: 'US', url: 'https://a' }), b = live('b', { airline: 'Acme', country: 'US', place: 'Denver', url: 'https://b' }), twin = live('a2', { airline: 'Acme', country: 'US', url: 'https://a2' }), other = live('c', { airline: 'Autre', country: 'FR' })
  const one = catalog([a, other], [fixed]); assert.deepEqual(one.map(o => [o.id, o.status, o.url]), [['fiche', 'ouverte', 'https://a'], ['c', 'ouverte', OFFERS[0].url]])
  assert.deepEqual(catalog([a, b], [fixed]).map(o => o.id), ['a', 'b']); assert.deepEqual(catalog([a, twin], [fixed]).map(o => o.id), ['fiche'], 'la même annonce relevée deux fois ne compte qu’une fois'); assert.deepEqual(catalog([], [fixed]).map(o => o.status), ['a_confirmer'])
})
test('la question qui débloque le plus d’offres passe en premier, sans compter les offres déjà perdues', () => {
  const p: Profile = { ...emptyProfile, totalHours: 250 }, mcc = { t: 'mcc' as const }, uprt = { t: 'flag' as const, field: 'uprt' as const }
  const list = questions([live('a', { criteria: [mcc] }), live('b', { criteria: [mcc, uprt] }), live('c', { criteria: [uprt, { t: 'hours', min: 3000 }] })], p)
  assert.deepEqual(list.map(q => [q.key, q.count]), [['mcc', 2], ['uprt', 1]]); assert.equal(list[0].kind, 'choix')
  assert.deepEqual(questions([live('a', { criteria: [mcc] })], { ...p, mcc: 'aps' }), [])
})
