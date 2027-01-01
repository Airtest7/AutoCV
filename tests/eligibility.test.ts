import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ageOn, evaluate } from '../lib/eligibility'
import { offerById, OFFERS } from '../lib/offers'
import { emptyProfile, type Profile } from '../lib/types'
import { pilot } from './fixture'

const now = new Date(2026, 11, 31)
const state = (id: string, p: Partial<Profile> = {}) => evaluate(offerById(id)!, { ...pilot, ...p }, now).state

test('une jeune pilote européenne accède aux offres européennes seulement', () => {
  const ok = OFFERS.filter(o => evaluate(o, pilot, now).state === 'eligible').map(o => o.id)
  assert.deepEqual(ok, ['air-france-pilote', 'ryanair-cadet', 'wizz-cadet', 'enter-air-fo', 'corsair-pnt', 'zimex-atr'])
  assert.equal(state('virgin-australia-fo'), 'ineligible')
  assert.equal(state('condor-a32x'), 'ineligible')
})
test('un profil vide est à compléter, jamais éligible', () => {
  for (const o of OFFERS) assert.equal(evaluate(o, emptyProfile, now).state, 'incomplete', o.id)
})
test('le seuil commandant de bord dépend de la formation', () => {
  assert.equal(state('ryanair-cadet', { training: 'modular' }), 'ineligible')
  assert.equal(state('ryanair-cadet', { training: null }), 'incomplete')
  assert.equal(state('ryanair-cadet', { training: null, picHours: 60 }), 'ineligible')
  assert.equal(state('ryanair-cadet', { training: null, picHours: 100 }), 'eligible')
})
test('licence et droit de travail doivent aller ensemble', () => {
  assert.equal(state('wizz-cadet', { licences: [{ type: 'CPL', authority: 'UK CAA' }] }), 'ineligible')
  assert.equal(state('wizz-cadet', { licences: [{ type: 'CPL', authority: 'UK CAA' }], rightToWork: ['GB'] }), 'eligible')
})
test('une question propre à la compagnie est posée puis respectée', () => {
  const v = evaluate(offerById('air-france-pilote')!, { ...pilot, declared: {} }, now)
  assert.equal(v.state, 'incomplete'); assert.equal(v.checks.find(c => c.ask)?.ask?.key, 'echecAF')
  assert.equal(state('air-france-pilote', { declared: { echecAF: true } }), 'ineligible')
})
test('Copa : 250 h suffisent aux Panaméens', () => {
  assert.equal(state('copa-fo', { totalHours: 260 }), 'ineligible')
  assert.equal(state('copa-fo', { totalHours: 260, nationalities: ['PA'] }), 'eligible')
})
test('âge calculé au jour près', () => {
  assert.equal(ageOn('2005-12-31', now), 21); assert.equal(ageOn('2006-01-01', now), 20)
})
