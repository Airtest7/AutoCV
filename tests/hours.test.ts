import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findAircraft } from '../lib/aircraft'
import { mergeProfile, readCv, readHours } from '../lib/extract'
import { grid, hoursOf, implied } from '../lib/profile'
import { emptyProfile, type Profile } from '../lib/types'

const has = (text: string, want: Record<string, unknown>) => {
  const r = readHours(text) as Record<string, unknown>
  assert.deepEqual(r, want, text)
}
test('une ligne par valeur, en français et en anglais', () => {
  has('Total : 1 205 h\nCDB : 75 h\nDouble commande : 110 h\nPICUS : 20 h\nCopilote : 45 h', { totalHours: 1205, picHours: 75, totals: { dual: 110, picus: 20, sic: 45 } })
  has('Total Time: 2,010\nPIC: 1,450\nSIC 300\nDual Received: 210\nDual Given: 900', { totalHours: 2010, picHours: 1450, totals: { sic: 300, dual: 210 }, extras: { instructor: 900 } })
  has('Heures de vol : 205:30', { totalHours: 205.5 })
})
test('valeur avant le nom, plusieurs sur la même ligne', () => {
  has('205 h de vol, 75 h CDB, 32 h multimoteur, 50 h IFR, 12 h de nuit', { totalHours: 205, picHours: 75, totals: { me: 32 }, extras: { ifr: 50, night: 12 } })
  has('Total 205 h PIC 75 h SEP 165 h MEP 40 h', { totalHours: 205, picHours: 75, hours: { sep: { other: 165 }, mep: { other: 40 } } })
  has('1,500+ hours total time • 250 hours multi-engine • 100 hrs night', { totalHours: 1500, totals: { me: 250 }, extras: { night: 100 } })
})
test('catégories croisées : ME CDB, turbine CDB, MEP détaillé', () => {
  has('Multi-engine PIC: 120', { totals: { picMe: 120 } }); has('CDB multimoteur : 20 h', { totals: { picMe: 20 } }); has('Turbine PIC 400', { totals: { picTurbine: 400 } })
  has('MEP : 40 h (dont 10 h CDB)', { hours: { mep: { pic: 10, other: 30 } } }); has('SEP: PIC 100 h, dual 60 h', { hours: { sep: { pic: 100, dual: 60 } } })
  has('CS-25 : 900 h\nCS-23 : 205 h\nJet: 900', { totals: { cs25: 900, cs23: 205, jet: 900 } })
})
test('heures sur type, dans une ligne ou une expérience', () => {
  has('A320: 500 h', { types: [{ name: 'A320', cs: '25', pic: null, sic: null, total: 500, last: '', valid: true }] })
  has('2022 - 2024 First Officer A320, Volotea, 1 200 h', { types: [{ name: 'A320', cs: '25', pic: null, sic: 1200, total: null, last: '', valid: true }] })
  has('B737-800: 3200 hrs (including 1100 PIC)', { types: [{ name: 'B737', cs: '25', pic: 1100, sic: null, total: 3200, last: '', valid: true }] })
  has('Type ratings: A320, ATR 72', { types: ['A320', 'ATR 42/72'].map(name => ({ name, cs: '25', pic: null, sic: null, total: null, last: '', valid: true })) })
  has('C172: 120 h\nPA-28: 40 h\nDA42: 30 h', { hours: { sep: { other: 160 }, mep: { other: 30 } } })
  has('MCC A320 : 40 h', {})
})
test('tableaux, dans les deux sens', () => {
  has('Aircraft   PIC   SIC   Dual   Total\nC172       60    -     80     140\nDA42       10    -     25     35\nA320       -     500   -      500\nTotal      70    500   105    675', {
    totalHours: 675, picHours: 70, totals: { sic: 500, dual: 105 }, hours: { sep: { pic: 60, dual: 80 }, mep: { pic: 10, dual: 25 } }, types: [{ name: 'A320', cs: '25', pic: null, sic: 500, total: 500, last: '', valid: true }] })
  has('            SEP     MEP     Total\nPIC         70      12      82\nDual        95      28      123\nTotal       165     40      205', { totalHours: 205, picHours: 82, totals: { dual: 123 }, hours: { sep: { pic: 70, dual: 95 }, mep: { pic: 12, dual: 28 } } })
  has('Total     PIC     ME      IFR\n205       75      32      48', { totalHours: 205, picHours: 75, totals: { me: 32 }, extras: { ifr: 48 } })
  has('205     75     32\nTotal   PIC    Night', { totalHours: 205, picHours: 75, extras: { night: 32 } })
})
test('format américain : ASEL, AMEL, instrument réel et simulé', () => {
  has('Total Time: 1,512\nASEL: 1,380\nAMEL: 132\nActual Instrument: 48\nSimulated Instrument: 62\nCross-Country: 520\nNight: 140\nLast 90 days: 85\nLast 12 months: 610', { totalHours: 1512, totals: { se: 1380, me: 132 }, extras: { ifr: 110, xc: 520, night: 140, recent90: 85, recent12: 610 } })
  const p = readCv('John A. Smith\nAirline Transport Pilot, AMEL\nCFI, CFII, MEI\nFirst Class Medical\nU.S. citizen\nTotal Time: 1,512')
  assert.deepEqual([p.firstName, p.lastName, p.licences, p.medical?.cls, p.nationalities, p.ratings], ['John', 'Smith', [{ type: 'ATPL', authority: 'FAA' }], '1', ['US'], ['mepLand', 'fi', 'iri', 'cri']])
})
test('ce qui ne parle pas d’heures est ignoré', () => {
  has('ATPL 14 exams, average 92%\nClass 1 medical 12/05/2027\nEnglish level 5\nTel +33 6 12 34 56 78\nA320 simulator 20 landings\nJune 2023: first solo\nB777 window seat 2019', {})
  has('Flight Instructor, Aéroclub de Lyon, 2021 - 2023, 800 h', { extras: { instructor: 800 } })
})
test('une qualification CS-25 remplit sa ligne d’heures, sans compter deux fois', () => {
  const t = (x: object) => ({ name: 'A320', cs: '25' as const, pic: null, sic: null, last: '', valid: true, ...x }), p: Profile = { ...emptyProfile, totalHours: 705, hours: { sep: { pic: 70, dual: 135 } }, types: [t({ sic: 500 })] }
  assert.deepEqual(grid(p).jet25, { sic: 500 }); for (const m of ['cs25', 'jet', 'turbine', 'me'] as const) assert.deepEqual(hoursOf(p, m), { min: 500, max: 500 }, m)
  assert.deepEqual(hoursOf(p, 'total'), { min: 705, max: 705 }); assert.equal(hoursOf(p, 'multiCrew')!.min, 500)
  assert.deepEqual(grid({ ...p, hours: { ...p.hours, jet25: { other: 500 } } }).jet25, { sic: 500 }); assert.deepEqual(grid({ ...p, hours: { ...p.hours, jet25: { sic: 300, picus: 250 } } }).jet25, { sic: 300, picus: 250 })
  assert.deepEqual(hoursOf({ ...p, totalHours: null, types: [t({ total: 400 }), t({ name: 'ATR 72', total: 100 })] }, 'cs25'), { min: 400 + 100, max: 500 })
  assert.deepEqual(hoursOf({ ...emptyProfile, totalHours: 205, totals: { me: 32 } }, 'se'), { min: 173, max: 173 })
})
test('avions reconnus, quelle que soit l’écriture', () => {
  for (const [s, n, r] of [['Boeing 737-800', 'B737', 'jet25'], ['a320neo', 'A320', 'jet25'], ['ATR 72-600', 'ATR 42/72', 'tp25'], ['Q400', 'DHC-8', 'tp25'], ['Cessna C-208B', 'C208', 'set'], ['PC12', 'PC-12', 'set'], ['King Air B200', 'BE90/200/300', 'tp23'], ['CJ3', 'C525', 'jet23'], ['ERJ-175', 'E170/190', 'jet25'], ['CRJ900', 'CRJ', 'jet25'], ['B787-9', 'B777/787', 'jet25'], ['Seneca', 'PA-34', 'mep']] as const) { const a = findAircraft(s); assert.deepEqual([a?.name, a?.row], [n, r], s) }
  assert.equal(findAircraft('planeur'), null)
})
test('la licence répond à la place du candidat', () => {
  const p = (type: 'ATPL' | 'MPL', authority: string) => implied({ ...emptyProfile, licences: [{ type, authority }] }).profile
  assert.deepEqual([p('ATPL', 'EASA').atplTheory, p('ATPL', 'EASA').mcc, p('ATPL', 'FAA').mcc, p('MPL', 'EASA').ir], [true, 'mcc', null, 'me'])
})
test('une qualification lue complète la liste sans toucher à la saisie', () => {
  const mine = { name: 'A320', cs: '25' as const, pic: 50, sic: null, last: '2026-10-01', valid: true }, src = { name: 'cv.pdf', kind: 'cv' as const }
  const { profile } = mergeProfile({ ...emptyProfile, types: [mine] }, readHours('A320: 500 h (dont 120 h CDB)\nATR 72: 300 h'), src)
  assert.deepEqual(profile.types!.map(t => [t.name, t.pic, t.total]), [['A320', 50, 500], ['ATR 42/72', null, 300]])
  assert.equal(mergeProfile({ ...emptyProfile, types: [] }, readHours('A320: 500 h'), src).profile.types!.length, 0)
})
