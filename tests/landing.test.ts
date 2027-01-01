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
savePostings('essai', 'essai', [job('ouvert', [{ t: 'licence', types: ['CPL'] }, { t: 'mcc' }, { t: 'hours', min: 150 }]), job('presque', [{ t: 'hours', min: 210 }]), job('fermee', [], { status: 'fermee' }), job('aconfirmer', [], { status: 'a_confirmer' }), job('douteuse', [], { live: { sure: false, posted: '2999-01-01' } as Offer['live'] })])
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

test('un poste réservé aux pilotes qualifiés, une place d’instructeur ou une annonce d’un autre âge ne comptent pas sur l’accueil', async () => {
  const { sift, toOffer } = await import('../lib/posting'), { catalog } = await import('../lib/catalog'), { OFFERS } = await import('../lib/offers')
  const who = { code: 'EAV', name: 'E-Aviation', country: 'DE' }, ad = (title: string, url: string, posted = '2026-11-02') => toOffer({ title, url, posted, text: 'We are looking for a pilot to join our team. CPL(A) with ME/IR and ATPL theory required. Apply now with your CV and licences.' }, who as never, '2027-01-01')!
  const rated = ad('First Officer XLS+ - TYPE RATED ONLY - Stuttgart', 'https://eav.example/jobs/10'), odd = ad('First Officer Zorglub, type rated', 'https://eav.example/jobs/11'), plain = ad('First Officer XLS+, non type-rated', 'https://eav.example/jobs/12'), teach = ad('Multi Engine Flight Instructor', 'https://eav.example/jobs/13')
  assert.deepEqual(rated.criteria.at(-1), { t: 'type', names: ['C560XL'] }); assert.equal(odd.criteria.at(-1)!.t, 'declared'); assert.ok(!plain.criteria.some(c => c.t === 'type' || c.t === 'declared'))
  // Une annonce rangée avant cette règle la reçoit au passage suivant, une seule fois.
  const old = { ...rated, criteria: rated.criteria.slice(0, -1) }, again = sift(old)!; assert.equal(again.criteria.length, rated.criteria.length); assert.equal(sift(again), again)
  const zimex = OFFERS.find(o => o.id === 'zimex-atr')!, stale = { ...toOffer({ title: 'ATR First Officer', url: zimex.url, posted: '2025-02-07', text: 'CPL and ME/IR required, 200 hours total time. Apply now.' }, { code: 'IMX', name: 'Zimex Aviation', country: 'CH' } as never, '2027-01-01')!, country: 'CH' }
  assert.equal(stale.status, 'a_confirmer'); assert.equal(catalog([stale]).find(o => o.id === 'zimex-atr')!.status, 'a_confirmer'); assert.equal(catalog([{ ...stale, status: 'ouverte' }]).find(o => o.id === 'zimex-atr')!.status, 'ouverte')
  savePostings('essai2', 'essai2', [rated, odd, plain, teach]); const now = Date.now; Date.now = () => now() + 120_000
  try { const ids = matches({ ...START, hours: 1500 }, fr); assert.ok(ids.total > 0); const all = [START, { ...START, hours: 1500 }].flatMap(a => matches(a, fr).rows.map(r => r.id)); for (const o of [rated, odd, teach]) assert.ok(!all.includes(o.id), o.title); assert.ok(all.includes(plain.id)) } finally { Date.now = now }
})

test('le titre complète les critères : ATPL d’un commandant de ligne, chef pilote, expérience, titre ouvert aux non-qualifiés', async () => {
  const { sift, toOffer } = await import('../lib/posting'), ad = (title: string, path: string, text = '') => toOffer({ title, url: `https://air.example/${path}`, posted: '2026-12-20', text: `We are hiring. CPL or ATPL with ME/IR required. ${text} Apply now with your CV and licences.` }, { code: 'AIR', name: 'Air Exemple', country: 'FR' } as never, '2027-01-01')!
  const licence = (o: Offer) => o.criteria.flatMap(c => (c.t === 'licence' ? c.types : []))
  assert.deepEqual(licence(ad('Direct Entry Captain', 'a')), ['ATPL']); assert.deepEqual(licence(ad('Captain A320', 'b', 'Minimum 3000 hours total time.')), ['ATPL']); assert.ok(licence(ad('Captain PC-12', 'c')).includes('CPL')); assert.ok(licence(ad('Captains and First Officers A320', 'd')).includes('CPL'))
  const chief = ad('Assistant Chief Pilot', 'e'); assert.equal(chief.live!.seat, 'captain'); assert.ok(chief.live!.guess && chief.criteria.some(c => c.t === 'hours' && c.min === 1500))
  assert.equal(ad('First Officer A330, Airbus Widebody Experience', 'f').criteria.at(-1)!.t, 'declared'); assert.ok(!ad('First Officer A320, no experience required', 'g').criteria.some(c => c.t === 'declared'))
  assert.ok(ad('ATR Captains', 'jobs/atr-type-rated-captains').criteria.some(c => c.t === 'type')); assert.ok(!ad('B737 Type Rated and Non Type Rated Captains', 'h', 'Minimum 500 hours on type B737.').criteria.some(c => c.t === 'type'))
  for (const o of [chief, ad('Direct Entry Captain', 'a'), ad('First Officer A330, Airbus Widebody Experience', 'f')]) assert.equal(sift(o), o, o.title)
  // Sans minimum écrit, l'annonce est à vérifier ; un commandant n'est jamais proposé à un CPL.
  const quiet = ad('First Officer ATR', 'i'), clear = ad('First Officer Dash 8', 'j', 'Minimum 200 hours total time.'); savePostings('essai3', 'essai3', [{ ...quiet, airline: 'Air Muet' }, { ...clear, airline: 'Air Clair' }, { ...clear, id: 'sans-licence', url: 'https://air.example/l', airline: 'Air Flou', criteria: [{ t: 'hours', min: 200 }] }, { ...ad('Captain Dash 8', 'k', 'Minimum 1500 hours total time.'), airline: 'Air Chef' }])
  const now = Date.now; Date.now = () => now() + 240_000
  try { const m = matches({ ...START, hours: 1500 }, fr), row = (n: string, x = m) => x.rows.find(r => r.airline === n); assert.ok(m.maybe >= 1); assert.equal(row('Air Clair')?.sure, true); assert.ok(!row('Air Chef')); assert.notEqual(row('Air Flou')?.sure, true); assert.equal(m.rows.findLastIndex(r => r.sure) < m.rows.findIndex(r => !r.sure) || m.rows.every(r => r.sure), true); assert.ok(matches({ ...START, licence: 'ATPL', hours: 2000 }, fr).rows.some(r => r.airline === 'Air Chef')) } finally { Date.now = now }
})
