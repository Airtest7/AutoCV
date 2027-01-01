import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plan } from '../agent/fields'
import { check, evaluate } from '../lib/eligibility'
import { mergeProfile, readHours } from '../lib/extract'
import { baseMail, cleanMail, isEmail, mailFor, mailLines } from '../lib/mail'
import { lineText } from '../lib/mail-parts'
import { offerById, OFFERS } from '../lib/offers'
import operators from '../lib/operators.json'
import { hoursOf, hourWarnings, normalizeProfile } from '../lib/profile'
import { providerOf } from '../lib/providers'
import { serverProblem } from '../lib/smtp'
import { factsToProfile } from '../lib/read'
import { readMedical } from '../lib/recognize'
import { emptyProfile, type Criterion, type Profile } from '../lib/types'
import { pilot } from './fixture'

const now = new Date(2027, 0, 1), st = (c: Criterion, p: Partial<Profile>) => check(c, { ...pilot, ...p }, now).state
const grid: Partial<Profile> = { totalHours: 300, picHours: 120, hours: { sep: { pic: 100, dual: 60 }, mep: { pic: 20, dual: 30 }, jet25: { sic: 90 } } }

test('un ancien profil garde ses réponses', () => {
  const p = normalizeProfile({ firstName: 'A', meIr: true, medical1: true, totalHours: 200 })
  assert.equal(p.ir, 'me'); assert.equal(p.medical.cls, '1'); assert.equal(p.totalHours, 200); assert.ok(!('meIr' in p)); assert.deepEqual(emptyProfile.medical.limits, [])
})
test('les totaux SE, ME, turbine et CS-25 se déduisent de la répartition', () => {
  const p = { ...pilot, ...grid }, v = (m: Parameters<typeof hoursOf>[1]) => hoursOf(p, m)
  assert.deepEqual(v('se'), { min: 160, max: 160 }); assert.deepEqual(v('me'), { min: 140, max: 140 }); assert.deepEqual(v('picMe'), { min: 20, max: 20 })
  assert.deepEqual(v('cs25'), { min: 90, max: 90 }); assert.deepEqual(v('cs23'), { min: 210, max: 210 }); assert.deepEqual(v('turbine'), { min: 90, max: 90 })
})
test('des heures non réparties n’écartent jamais une offre à tort', () => {
  assert.equal(st({ t: 'hours', of: 'me', min: 100 }, { totalHours: 205, hours: {} }), 'unknown')
  assert.equal(st({ t: 'hours', of: 'me', min: 100 }, { totalHours: 205, hours: { sep: { pic: 150 } } }), 'ko')
  assert.equal(st({ t: 'hours', of: 'me', min: 500 }, { totalHours: 205, hours: {} }), 'ko')
  assert.equal(st({ t: 'hours', of: 'ifr', min: 20 }, { extras: { ifr: 50 } }), 'ok')
  assert.deepEqual(hoursOf({ ...emptyProfile, hours: { mep: { other: 40 } }, totalHours: 40 }, 'picMe'), { min: 0, max: 40 })
  assert.equal(hoursOf(emptyProfile, 'me'), null)
  assert.equal(hourWarnings({ ...pilot, totalHours: 100, picHours: 50, hours: { sep: { pic: 150 } } }).length, 2)
})
test('médical : OML écarte le monopilote seulement, une date passée écarte tout', () => {
  const m = (x: Partial<Profile['medical']>): Partial<Profile> => ({ medical: { ...pilot.medical, ...x } })
  assert.equal(st({ t: 'medical' }, m({ limits: ['OML'] })), 'ok'); assert.equal(st({ t: 'medical', single: true }, m({ limits: ['OML'] })), 'ko'); assert.equal(st({ t: 'medical', single: true }, m({ limits: ['TML', 'VDL'] })), 'ok')
  assert.equal(st({ t: 'medical' }, m({ expires: '2026-12-31' })), 'ko'); assert.equal(st({ t: 'medical' }, m({ expires: '2027-01-01' })), 'ok')
  assert.equal(st({ t: 'medical' }, m({ cls: '2' })), 'ko'); assert.equal(st({ t: 'medical', cls: '2' }, m({ cls: '2' })), 'ok')
  assert.equal(st({ t: 'medical', single: true }, m({ expires: '2027-06-01', expiresSingle: '2026-06-01' })), 'ko')
})
test('IR/SE, qualification de type et question posée une seule fois', () => {
  assert.equal(st({ t: 'ir', me: false }, { ir: 'se' }), 'ok'); assert.equal(st({ t: 'ir', me: true }, { ir: 'se' }), 'ko'); assert.equal(st({ t: 'ir', me: true }, { irExpires: '2026-01-01' }), 'ko')
  const c208: Criterion = { t: 'type', names: ['C208'], pic: 25 }, t = (pic: number | null) => ({ types: [{ name: 'Cessna C-208B', cs: '23' as const, pic, sic: null, last: '', valid: true }] })
  assert.equal(st(c208, t(30)), 'ok'); assert.equal(st(c208, t(10)), 'ko'); assert.equal(st(c208, t(null)), 'unknown'); assert.equal(st(c208, { types: [] }), 'ko')
  const ask = check({ t: 'rating', any: ['pbn'] }, pilot, now).ask!; assert.equal(st({ t: 'rating', any: ['pbn'] }, { declared: { [ask.key]: false } }), 'ko')
  assert.equal(evaluate(offerById('st-barth-commuter')!, { ...pilot, totalHours: 750, picHours: 420, ir: 'se', ratings: ['pbn', 'night'], extras: { ifr: 40 } }, now).state, 'eligible')
})
test('un carnet lisible remplit les heures, avec les minutes', () => {
  assert.deepEqual(readHours('Total flight time: 1 205:30\nPIC: 75:10\nSEP : 165:20\nMEP: 40h10\nIFR 52.5\n12 h de nuit\nFNPT II: 35:00\nIFR 2025 course'), { totalHours: 1205.5, picHours: 75.17, hours: { sep: { other: 165.33 }, mep: { other: 40.17 } }, extras: { ifr: 52.5, night: 12, sim: 35 } })
  assert.deepEqual(readHours('Single engine training 2024\nNight rating 12/05/2023'), {})
})
test('le certificat médical : classe, date et codes', () => {
  assert.deepEqual(readMedical('MEDICAL CERTIFICATE class 1\nLimitations: VDL, TML\nDate of expiry: 14.03.2027').medical, { cls: '1', expires: '2027-03-14', expiresSingle: '', limits: ['TML', 'VDL'] })
  assert.deepEqual(readMedical('class 1 locomotive'), {})
})
test('les lectures respectent la saisie, et le carnet passe avant le CV', () => {
  const cv = { name: 'cv.pdf', kind: 'cv' as const }, log = { name: 'carnet.pdf', kind: 'carnet' as const }
  const a = mergeProfile(emptyProfile, { totalHours: 200, hours: { mep: { other: 30 } } }, cv).profile
  const b = mergeProfile(a, { totalHours: 212, hours: { mep: { pic: 10, dual: 25 } } }, log)
  assert.equal(b.profile.totalHours, 212); assert.deepEqual(b.profile.hours.mep, { pic: 10, dual: 25 }); assert.equal(b.profile.sources['hours.mep.pic'].name, 'carnet.pdf')
  const c = mergeProfile(b.profile, { totalHours: 190, hours: { mep: { other: 5 } } }, cv); assert.equal(c.profile.totalHours, 212); assert.deepEqual(c.profile.hours.mep, { pic: 10, dual: 25 }); assert.deepEqual(c.filled, [])
  const typed = mergeProfile({ ...emptyProfile, totalHours: 300 }, { totalHours: 212 }, log); assert.equal(typed.profile.totalHours, 300)
})
test('les valeurs mal formées venues de l’IA sont ignorées', () => {
  const r = factsToProfile([{ key: 'hours.mep.pic', value: '12:30' }, { key: 'totalHours', value: 'environ 200' }, { key: 'medical.cls', value: '1' }, { key: 'medical.expires', value: '2027-13-40' }, { key: 'medical.limit', value: 'OML' }, { key: 'medical.limit', value: 'XYZ' }, { key: '__proto__.x', value: '1' }, { key: 'rating', value: 'pbn' }])
  assert.deepEqual(r, { hours: { mep: { pic: 12.5 } }, ratings: ['pbn'], medical: { cls: '1', expires: '', expiresSingle: '', limits: ['OML'] } })
})
test('l’agent distingue les heures dans un formulaire et demande quand il ne sait pas', () => {
  const c = { profile: { ...pilot, ...grid }, login: '', password: '', letter: '', answers: {} }, f = (label: string) => plan({ id: '', label, type: 'number', required: true, value: '' }, c)
  const want: Record<string, string> = { 'Total hours': '300', 'Command hours': '120', 'Total ME hours': '140', 'ME Command hours': '20', 'Turbine hours': '90', 'CS-25 hours': '90', 'Single engine time': '160' }
  for (const [l, value] of Object.entries(want)) assert.deepEqual(f(l), { do: 'fill', value }, l)
  assert.equal(f('Night hours').do, 'ask'); assert.equal(f('Hours on type').do, 'ask')
})
test('e-mail : modèle rempli, choix du candidat respecté, en-têtes protégés', () => {
  const o = offerById('corsair-pnt')!, m = mailFor({}, o, pilot)
  assert.equal(m.subject, 'Candidature pilote, Léa Martin'); assert.match(m.body, /chez Corsair/); assert.deepEqual(m.docs, ['cv', 'lettre'])
  assert.deepEqual(mailFor({ 'corsair-pnt': { subject: 'x', body: 'y', docs: [] } }, o, pilot), { subject: 'x', body: 'y', docs: [] })
  assert.match(mailFor({}, offerById('airtask-islander')!, pilot).body, /^Dear/)
  assert.deepEqual(cleanMail({ subject: 'a\r\nBcc: x@y.fr', body: 'b', docs: ['cv', 'cv', 'faux'] }, ['cv']), { subject: 'a Bcc: x@y.fr', body: 'b', docs: ['cv'] })
  assert.ok(baseMail({}, 'en').subject); for (const bad of ['a@b', 'a b@c.fr', 'a@b.fr,c@d.fr', '<a@b.fr>', 'a@b.fr\nx']) assert.ok(!isEmail(bad), bad); assert.ok(isEmail('recrutement@air-test.co.uk'))
  const lines = mailLines({ ...pilot, ...grid, medical: { ...pilot.medical, limits: ['OML'] } }, 'fr').map(lineText)
  assert.ok(lines.some(l => l.includes('300 h de vol au total') && l.includes('90 h sur CS-25'))); assert.ok(lines.some(l => l.includes('limitation OML'))); assert.deepEqual(mailLines(emptyProfile, 'fr'), [])
})
test('annuaire et offres bien formés', () => {
  assert.ok(operators.length > 800); const list = operators as [string, string, string, string?, string?][]; for (const [n, c, k, url, mail] of list) assert.ok(n && /^([A-Z0-9]{3})?$/.test(c) && /^[A-Z]{2}$/.test(k) && (!url || /^https?:\/\//.test(url)) && (!mail || isEmail(mail)), n)
  assert.ok(list.filter(o => o[3]).length > 300)
  assert.equal(new Set(OFFERS.map(o => o.id)).size, OFFERS.length); for (const o of OFFERS) { assert.match(o.url, /^https:/); if (o.email) assert.ok(isEmail(o.email)) }
})
test('heures et minutes : ni arrondi trompeur, ni décimales parasites', () => {
  const p = { ...pilot, ...readHours('Total flight time: 212:30\nPIC: 78:00\nMEP: 38:15\nFNPT Il: 40:00') }
  assert.equal(p.totalHours, 212.5); assert.deepEqual(p.hours.mep, { other: 38.25 }); assert.equal(p.extras.sim, 40)
  const full = { ...p, hours: { ...p.hours, sep: { pic: 70, dual: 104.25 } } }
  assert.deepEqual(hourWarnings(full), []); assert.ok(mailLines(full, 'fr').some(l => lineText(l).includes('212,5 h de vol au total')))
})
test('boîte du candidat : fournisseur reconnu, serveurs internes refusés', async () => {
  for (const [a, p] of [['a@gmail.com', 'gmail'], ['a@me.com', 'icloud'], ['a@yahoo.co.uk', 'yahoo'], ['a@hotmail.fr', 'outlook'], ['a@orange.fr', 'autre'], ['a@', null]] as const) assert.equal(providerOf(a), p)
  for (const [h, p] of [['127.0.0.1', 465], ['localhost', 465], ['10.0.0.1', 587], ['smtp.gmail.com', 25]] as const) assert.ok(await serverProblem(h, p), h)
})

test('une licence ATPL dit déjà la théorie, le MCC et l’IR', async () => {
  const { implied } = await import('../lib/profile')
  const of = (authority: string, more = {}) => { const p = implied({ ...emptyProfile, licences: [{ type: 'ATPL', authority }], ...more }).profile; return [p.atplTheory, p.mcc, p.ir] }
  assert.deepEqual(of('EASA'), [true, 'mcc', 'me'])
  assert.deepEqual(of('FAA'), [true, null, 'se'])
  assert.deepEqual(of('FAA', { ratings: ['mepLand'] }), [true, null, 'me'])
  assert.deepEqual(of('EASA', { ir: 'none' }), [true, 'mcc', 'none'])
})
