import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findAircraft } from '../lib/aircraft'
import { mergeProfile, readCv, readHours } from '../lib/extract'
import { readHoursOf, textLines, type Line } from '../lib/hours'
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

const plane = (name: string, v: object) => ({ name, cs: '25', pic: null, sic: null, total: null, last: '', valid: true, ...v })
test('ce qui n’est pas une heure d’avion ne compte jamais comme telle', () => {
  has('Total time 420\nNight landings 120\nTotal landings 900\nNight 35', { totalHours: 420, extras: { night: 35 } })
  has('Helicopter 800 h PIC / Aeroplane 220 h total, 90 h PIC', { totalHours: 220, picHours: 90 })
  has('HELICOPTER\nTotal 800\nPIC 500\nAEROPLANE\nTotal 220\nPIC 90', { totalHours: 220, picHours: 90 })
  has('215h avion, 60h ULM, 120h planeur', { totalHours: 215 })
  has('Total hours: 265 (including 60 simulator)', { totalHours: 205, extras: { sim: 60 } })
  has('Total avion : 205h\nTotal (avion + simulateur) : 265h', { totalHours: 205 }); has('Total hors simulateur : 205 h', { totalHours: 205 })
  has('SPA: 350h MPA: 1750h', { extras: { multiCrew: 1750 } }); has('Last 6 months: 300h\nLast 12 months: 620h', { extras: { recent12: 620 } })
})
test('listes à barres, parenthèses et « dont »', () => {
  has('SE / ME : 180h / 45h\nPIC / SIC : 102h / 300h', { picHours: 102, totals: { se: 180, me: 45, sic: 300 } }); has('Total/PIC/ME/IFR: 215/102/28/52', { totalHours: 215, picHours: 102, totals: { me: 28 }, extras: { ifr: 52 } }); has('Jour / Nuit : 190h / 25h', { extras: { night: 25 } })
  has('PICUS 120h\nPIC (incl. PICUS) 340h', { picHours: 340, totals: { picus: 120 } }); has('CDB 1200 h (dont 300 h ME)\nTotal 1850', { totalHours: 1850, picHours: 1200, totals: { picMe: 300 } }); has('Nuit : 35 h (CDB 20 h)', { extras: { night: 35 } })
  has('215 h dont 102 CDB, dont 28 ME, dont 52 IFR', { totalHours: 215, picHours: 102, totals: { me: 28 }, extras: { ifr: 52 } }); has('I have logged 1,850 hours of which 1,200 as pilot in command', { totalHours: 1850, picHours: 1200 }); has('I am a commercial pilot with 250 hours, including 30 multi-engine and 100 PIC.', { totalHours: 250, picHours: 100, totals: { me: 30 } })
  has('A320 500 h, total 3500 h', { totalHours: 3500, types: [plane('A320', { total: 500 })] }); has('Copilote A320 (650h dont 30h PICUS)', { types: [plane('A320', { sic: 650 })] }); has('ATR 600 h, King Air 200 h', { types: [plane('ATR 42/72', { total: 600 }), plane('BE90/200/300', { cs: '23', total: 200 })] })
  has('SEP 165\n  PIC 70\n  Dual 95\nMEP 40\n  PIC 12\n  Dual 28\nTotal 205', { totalHours: 205, hours: { sep: { pic: 70, dual: 95 }, mep: { pic: 12, dual: 28 } } }); has('SEP      PIC 70h     DC 95h', { hours: { sep: { pic: 70, dual: 95 } } })
})
test('abréviations, autres langues, nombres qui ressemblent à des années', () => {
  has('215 HDV (102 CDB) / 28 ME / 52 IFR', { totalHours: 215, picHours: 102, totals: { me: 28 }, extras: { ifr: 52 } }); has('Gesamtflugzeit: 2.350 Std\nPIC 1.200 Std', { totalHours: 2350, picHours: 1200 })
  has('Horas totales: 215\nPiloto al mando: 102\nMultimotor: 28\nInstrumentos: 52', { totalHours: 215, picHours: 102, totals: { me: 28 }, extras: { ifr: 52 } }); has('Total flying hours: 2026\nPIC: 1990', { totalHours: 2026, picHours: 1990 }); has('Turboprop: 900h\nJet: 1450h\nPiston twin: 45h', { totals: { turbine: 2350, jet: 1450 }, hours: { mep: { other: 45 } } })
  has('Heures CS25 CDB : 500h\nHeures CS25 copilote : 1 200h', { totals: { cs25: 1700, picTurbine: 500 } }); has('85h 90 derniers jours', { extras: { recent90: 85 } })
})
test('poste écrit au-dessus de ses heures, tableaux de PDF', () => {
  has('First Officer ATR 72-600\nAir Exemple, 2021 - 2023, 1100 h\nFlight Instructor FI(A)\nAéroclub de Lyon\n2019 - 2021, 480 h', { types: [plane('ATR 42/72', { sic: 1100 })], extras: { instructor: 480 } })
  const at = (...rows: [number, string][][]): Line[] => rows.map(r => r.map(([x, text]) => ({ x, w: text.length * 5, text })))
  assert.deepEqual(readHoursOf(at([[140, 'Aeroplane'], [220, 'Helicopter'], [300, 'Total']], [[40, 'PIC'], [140, '90'], [220, '500'], [300, '590']], [[40, 'Total'], [140, '220'], [220, '800'], [300, '1020']])).found, { totalHours: 220, picHours: 90 })
  assert.deepEqual(readHoursOf(at([[40, 'Type'], [140, 'Hours'], [220, 'Landings'], [300, 'PIC']], [[40, 'PA-28'], [140, '120'], [220, '310'], [300, '70']], [[40, 'Total'], [140, '120'], [220, '310'], [300, '70']])).found, { totalHours: 120, picHours: 70, hours: { sep: { pic: 70, other: 50 } } })
})
test('dans le doute, le nombre est montré au candidat au lieu d’être rangé au hasard', () => {
  const ask = (s: string) => readHoursOf(textLines(s)).notes.filter(x => x.why).map(x => [x.n, x.path, x.why])
  assert.deepEqual(ask('Total 850 h\nHeures d’instruction : 480 h'), [[480, null, 'vague']]); assert.deepEqual(ask('Total 205 h\nVoltige : 30 h'), [[30, null, 'inconnu']]); assert.deepEqual(ask('CPL(A) ME IR – 215 h'), [[215, null, 'vague']])
  assert.deepEqual(ask('Total 205 h\nPIC 750 h'), [[750, null, 'trop']]); assert.equal(readHours('Total 205 h\nPIC 750 h').picHours, undefined); assert.deepEqual(ask('PIC 70 h\nPIC 102 h'), [[102, 'picHours', 'deux']])
  assert.deepEqual(readHoursOf(textLines('Total : 205 h\nCDB : 75 h')).notes, [{ line: 'CDB : 75 h', n: 75, path: 'picHours' }, { line: 'Total : 205 h', n: 205, path: 'totalHours' }])
})
test('une heure de bureau, de cours ou de stage MCC n’est ni comptée ni demandée', () => {
  const all = (s: string) => readHoursOf(textLines(`Hugo Bernard\n${s}`)).notes.map(x => [x.n, x.path])
  for (const s of ['Agent de piste, 35 h par semaine, 2023 à 2024', 'Serveur 39h/semaine', 'Part-time, 20 hours per week', 'Formation théorique ATPL 750 h', 'ATPL ground school: 650 hours', 'Instruction au sol 120 h', 'Ground instruction given 200 hours', 'PSC1 (7h)', 'Service client 24h/24', 'Travail de nuit, 200 h', 'MCC A320, 24 h, 2025', 'MCC course on B737, 20 hours', 'Advanced UPRT 3h Extra 300', 'Expérience professionnelle\nAccueil du public, 70 h']) assert.deepEqual(all(s), [], s)
  assert.deepEqual(all('QT A320 (48 h)'), [[48, null]]); assert.deepEqual(all('A320 type rating, 1200 h'), [[1200, 'types']]); assert.deepEqual(all('Link trainer 15 h'), [[15, 'extras.sim']])
  assert.deepEqual(all('Heures de vol\nSaison 2024, 70 h'), [[70, null]]); assert.deepEqual(all('CPL IR/ME, ATPL théorique, 205 h de vol'), [[205, 'totalHours']])
})
