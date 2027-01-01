import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Cv } from '../lib/cv'
import { applyEdits, lineDiff } from '../lib/edits'
import { aimed, suggest } from '../lib/suggest'
import type { Offer, Profile } from '../lib/types'
import { pilot } from './fixture'

const offer: Offer = { id: 'x', code: 'ABC', airline: 'Air Exemple', title: 'Copilote ATR', titleEn: 'First Officer ATR', place: 'Lyon', country: 'FR', url: 'https://x.fr/jobs/1', checkedAt: '2027-01-01', status: 'ouverte', documents: ['cv'], criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'mcc' }, { t: 'hours', min: 200 }, { t: 'hours', min: 20, of: 'me' }, { t: 'language', code: 'en', level: 4 }, { t: 'hours', min: 5000, of: 'jet' }] }
const p: Profile = { ...pilot, licences: [{ type: 'CPL', authority: 'EASA' }], mcc: 'aps', totalHours: 230, picHours: 100, totals: { me: 32 }, hours: {}, extras: {}, languages: { en: 5 }, sources: {} }
const cv: Cv = { headline: 'Jeune pilote motivé', summary: 'Sérieux et rigoureux. Mon rêve est de rejoindre SkyWest Airlines.', lang: 'fr', sections: [{ title: 'Expérience', body: 'Agent d’escale | 2023' }, { title: 'Formation', body: 'ATPL intégré | 2024' }, { title: 'Heures de vol', body: 'Total : 205 h\nCDB : 100 h' }, { title: 'Licences', body: 'CPL(A) EASA' }] }

test('le site propose ce que l’offre demande et que le candidat a, sans rien inventer', () => {
  const s = suggest(offer, p, cv, ['SkyWest Airlines', 'Air Exemple', 'Autre']), by = (id: string) => s.edits.find(e => e.id === id)
  assert.match(by('titre')!.text!, /CPL\(A\) EASA/)
  assert.equal(by('presentation')!.text, 'Sérieux et rigoureux. Mon rêve est de rejoindre Air Exemple.'); assert.match(by('presentation')!.why, /SkyWest/)
  assert.equal(by('s2')!.text, 'Total : 230 h\nCDB : 100 h\nMultimoteur : 32 h'); assert.match(by('s2')!.why, /230 h.*205 h/)
  assert.match(by('s3')!.text!, /^CPL\(A\) EASA\nMCC : APS MCC$/); assert.match(by('n-languages')!.text!, /Anglais : niveau 5/)
  assert.deepEqual(by('ordre')!.order, [2, 3, 0, 1])
  assert.ok(!JSON.stringify(s.edits).includes('5000') && !/jet/i.test(JSON.stringify(s.edits)), 'un critère non rempli n’est jamais écrit')
  // Chaque modification se prend seule, et le CV générique reste intact.
  const before = JSON.stringify(cv), one = applyEdits(cv, [by('s3')!]); assert.equal(JSON.stringify(cv), before); assert.equal(one.headline, cv.headline); assert.equal(one.sections[2].body, cv.sections[2].body); assert.match(one.sections[3].body, /MCC/)
  const all = applyEdits(cv, s.edits); assert.deepEqual(all.sections.map(x => x.title), ['Heures de vol', 'Licences', 'Expérience', 'Formation', 'Langues'])
  // Une fois les modifications prises, il ne reste rien à proposer.
  assert.deepEqual(suggest(offer, p, all, ['SkyWest Airlines']).edits, [])
})
test('des heures lues dans ce même CV ne sont pas proposées en remplacement, et la langue est signalée', () => {
  const s = suggest({ ...offer, country: 'US' }, { ...p, sources: { totalHours: { name: 'cv.pdf', kind: 'cv' } } }, cv)
  assert.ok(!s.edits.some(e => e.text?.includes('230 h')) || !/Total : 230/.test(s.edits.find(e => e.id === 's2')?.text ?? '')); assert.match(s.note!, /anglais/)
  assert.deepEqual(lineDiff('a\nb\nc', 'a\nx\nc').map(d => d.k + d.s), ['=a', '-b', '+x', '=c'])
})

test('le total vieilli est corrigé jusque dans le titre et la présentation', () => {
  const s = suggest(offer, p, { ...cv, headline: 'Copilote CPL(A) IR/ME, 205 h de vol', summary: 'Pilote avec 205 h de vol, sérieux.' }), by = (id: string) => s.edits.find(e => e.id === id)?.text
  assert.equal(by('titre'), 'Copilote CPL(A) IR/ME, 230 h de vol'); assert.equal(by('presentation'), 'Pilote avec 230 h de vol, sérieux.')
})
test('une compagnie du parcours n’est pas prise pour la compagnie visée', () => {
  assert.equal(aimed('Copilote, deux étés en escale chez Air Exemple. Je cherche un premier poste.', ['Air Exemple']), null)
  assert.deepEqual(aimed('To obtain a First Officer position with SkyWest Airlines.', ['Autre', 'SkyWest Airlines']), { name: 'SkyWest Airlines', found: 'SkyWest Airlines' })
})
