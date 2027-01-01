import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { evaluate } from '../lib/eligibility'
import { translator } from '../lib/i18n'
import { OFFERS } from '../lib/offers'
import type { Offer } from '../lib/types'
import { pilot } from './fixture'

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'autocv-'))
const { db, addDoc, dropOfferFile, listDocs, listTracks, pickLetter, removeTrack, saveTrack } = await import('../lib/db')
for (const u of ['a', 'b']) db().prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(u, `${u}@example.com`, 'x', '{}', '')
after(() => { db().close(); rmSync(process.env.DATA_DIR!, { recursive: true }) })

const base = { id: 't1', offerId: null, airline: 'Loganair', code: 'LOG', title: 'FO ATR', url: '', stage: 'sent' as const, next: '', note: '', sentOn: '2026-12-01' }
test('le suivi garde les étapes, les notes, et reste à son propriétaire', () => {
  saveTrack('a', base); saveTrack('a', { ...base, stage: 'interview', next: '2027-01-20', note: 'Appeler Zoé' }); saveTrack('a', { ...base, stage: 'interview', note: 'Appeler Zoé, 14 h' })
  const [t] = listTracks('a')
  assert.deepEqual(t.history.map(h => h.stage), ['sent', 'interview'])
  assert.equal(t.note, 'Appeler Zoé, 14 h')
  saveTrack('b', { ...base, airline: 'Pirate' }); removeTrack('b', 't1')
  assert.equal(listTracks('a')[0].airline, 'Loganair'); assert.equal(listTracks('b').length, 0)
  removeTrack('a', 't1'); assert.equal(listTracks('a').length, 0)
})
test('la lettre déposée part dans la bonne langue, et celle d’une offre passe avant', () => {
  const add = (filename: string, offerId: string | null, lang: 'fr' | 'en' | null) => addDoc('a', { kind: 'lettre', filename, mime: 'application/pdf', offerId, lang }, Buffer.from('x')), pick = (o: string, l: 'fr' | 'en', own = {}) => pickLetter(listDocs('a'), own, o, l)?.filename
  add('fr.pdf', null, 'fr')
  assert.equal(pick('o1', 'fr'), 'fr.pdf'); assert.equal(pick('o1', 'en'), undefined)
  assert.equal(pick('o1', 'fr', { o1: 'écrite pour elle' }), undefined)
  add('o1.pdf', 'o1', null)
  assert.equal(pick('o1', 'en'), 'o1.pdf')
  dropOfferFile('a', 'o1', 'lettre'); assert.equal(pick('o1', 'fr'), 'fr.pdf')
})
test('un critère non rempli dit combien il manque, dans la langue choisie', () => {
  const offer = { ...OFFERS[0], criteria: [{ t: 'hours', min: 500 }] } as Offer
  assert.equal(evaluate(offer, pilot).checks[0].gap, 'encore 295 h')
  assert.deepEqual([evaluate(offer, pilot, undefined, translator('en')).checks[0]].map(c => [c.label, c.gap]), [['500 h total time', '295 h short']])
})
