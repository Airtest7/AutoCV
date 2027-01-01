import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Offer } from '../lib/types'

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'accueil-')); process.env.APP_KEY = '33'.repeat(32)
const { db, savePostings } = await import('../lib/db')
const { readAnswers, START, writeAnswers } = await import('../lib/answers')
const { fr, translator } = await import('../lib/i18n'), en = translator('en')
const job = (id: string, criteria: Offer['criteria'], extra: Partial<Offer> = {}): Offer => ({ id, code: 'ABC', airline: `Air ${id}`, title: 'Copilote A320', titleEn: 'First Officer A320', place: 'Lyon', country: 'FR', url: `https://${id}.example/jobs/1`, checkedAt: '2027-01-01', status: 'ouverte', documents: ['cv'], criteria, live: { sure: true, posted: '2999-01-01' } as Offer['live'], ...extra })
savePostings('essai', 'essai', [job('ouvert', [{ t: 'licence', types: ['CPL'] }, { t: 'mcc' }]), job('presque', [{ t: 'hours', min: 210 }]), job('fermee', [], { status: 'fermee' }), job('aconfirmer', [], { status: 'a_confirmer' }), job('douteuse', [], { live: { sure: false, posted: '2999-01-01' } as Offer['live'] })])
const { demo, matches, nearest, profileFrom, stats } = await import('../lib/landing')
after(() => { db().close(); rmSync(process.env.DATA_DIR!, { recursive: true }) })

test('les réponses de la page d’accueil passent par l’adresse sans se déformer, et une adresse abîmée est refusée', () => {
  const q = new URLSearchParams(writeAnswers({ ...START, authority: 'FAA', hours: 1500, mcc: false })), get = (k: string) => q.get(k)
  assert.deepEqual(readAnswers(get), { ...START, authority: 'FAA', hours: 1500, mcc: false })
  for (const [k, v] of [['l', 'PPL'], ['a', 'Lune'], ['h', '-3'], ['h', 'beaucoup']]) assert.equal(readAnswers(x => (x === k ? v : q.get(x))), null, `${k}=${v}`)
  assert.equal(readAnswers(() => null), null)
})

test('le nombre d’offres suit les réponses, sans les offres fermées, à confirmer ni douteuses', () => {
  const a = matches(START, fr), ids = a.rows.map(r => r.id)
  assert.ok(ids.includes('ouvert')); for (const id of ['presque', 'fermee', 'aconfirmer', 'douteuse']) assert.ok(!ids.includes(id), id)
  assert.equal(new Set(a.rows.map(r => r.airline)).size, a.rows.length); assert.ok(a.rows.length <= 7 && a.total >= a.rows.length)
  assert.ok(!matches({ ...START, mcc: false }, fr).rows.some(r => r.id === 'ouvert')); assert.ok(matches({ ...START, hours: 260 }, fr).rows.some(r => r.id === 'presque'))
  assert.equal(stats().jobs >= 3, true)
})

test('l’offre presque atteinte est celle à qui il manque le moins d’heures', () => {
  assert.deepEqual(nearest(START, fr), { code: 'ABC', airline: 'Air presque', title: 'Copilote A320', gap: 'encore 10 h' }); assert.equal(nearest(START, en)!.gap, '10 h short')
})

test('la démonstration ajoute au CV seulement ce que le profil dit, et couvre plus de points', () => {
  for (const t of [fr, en]) for (const d of demo(t)) { assert.ok(d.points.some(p => p.said) && d.points.some(p => !p.said), d.airline); assert.ok(d.lines.some(l => l.added) && d.lines.some(l => !l.added), d.airline) }
  assert.equal(demo(fr).length, 3)
})

test('les réponses remplissent le profil sans rien y ajouter', () => {
  const p = profileFrom({ ...START, ir: false }); assert.deepEqual([p.licences, p.totalHours, p.ir, p.mcc, p.atplTheory, p.medical.cls], [[{ type: 'CPL', authority: 'EASA' }], 200, 'none', 'mcc', true, null])
})
