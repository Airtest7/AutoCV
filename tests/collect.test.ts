import assert from 'node:assert/strict'
import { test } from 'node:test'
import { merge, readPage } from '../agent/collect'
import { allowed, parseRobots } from '../agent/web'
import { atsOf, boardsIn, detail, links, READERS, structured, type Get } from '../lib/ats'
import { evaluate } from '../lib/eligibility'
import { cleanTitle, countryOf, isPilotJob, plainText, readCriteria, sift, toOffer } from '../lib/posting'
import { emptyProfile, type Criterion, type Profile } from '../lib/types'

const read = (title: string, text: string, country: string) => readCriteria(title, plainText(text), country)
const hours = (cs: Criterion[]) => Object.fromEntries(cs.flatMap(c => (c.t === 'hours' ? [[c.of ?? 'total', c.min]] : [])))
const has = (cs: Criterion[], t: Criterion['t']) => cs.find(c => c.t === t)

test('ne garde que les postes aux commandes d’un avion', () => {
  for (const t of ['First Officer', 'Copilote ATR 72 H/F', 'Flugkapitän', 'Pilot (m/w/d)', 'Direct Entry Captain - B737', 'Piloto Comercial', 'Flight Instructor', 'Chief Pilot', 'Ferry Pilot', 'Second in Command - PC-12', 'Pilote de ligne', 'Non Type Rated First Officers A320 & ATR 42/72', 'Experienced co-pilots in full-time and permanent positions']) assert.ok(isPilotJob(t), t)
  for (const t of ['Helicopter Pilot EMS', 'UAV Pilot', 'Pilot Plant Operator', 'Captain - Banquets', 'Pilot Recruiter', 'Copilot Studio Developer', 'Tugboat Captain', 'Pilot Scheduler', 'Fire Captain', 'Cabin Crew', 'Pilot Training Coordinator', 'Pilot Q&A', 'View pilot careers', 'Flight Instructor Certificate', 'Credit for Private Pilot', 'Envoy Pilot Minimum Qualifications', 'Pilots and Flying Operations', 'Pilot Pathways: Horizon to Alaska', 'Pilote de ligne de conditionnement automatisée', 'How Much Do Pilots Make?', 'where to train to become an airline pilot', 'Featured Crew – Captain Jane', 'More About Horizon Air Pilots', 'EASA AS355 Pilots', 'R44 Pilot', 'Devenez PILOTE']) assert.ok(!isPilotJob(t), t)
})
test('lit les critères d’une annonce américaine et ignore ce qui est seulement préféré', () => {
  const { criteria, sure } = read('First Officer', '<h3>Minimum Qualifications</h3><ul><li>FAA ATP certificate or ability to obtain, Restricted ATP accepted</li><li>1,500 hours total time (or R-ATP minimums)</li><li>50 hours multi-engine</li><li>FAA First Class Medical Certificate</li><li>Legal right to work in the United States</li></ul><h3>Preferred Qualifications</h3><ul><li>1,000 hours of turbine time</li><li>A320 type rating</li></ul>', 'US')
  assert.ok(sure); assert.ok(has(criteria, 'anyOf')); assert.ok(has(criteria, 'medical')); assert.ok(has(criteria, 'rightToWork')); assert.ok(!has(criteria, 'type')); assert.deepEqual(hours(criteria), { me: 50 })
})
test('lit les critères d’une annonce européenne : licence, théorie, MCC, type et heures sur type', () => {
  const { criteria } = read('First Officer B737', '<ul><li>Valid EASA CPL(A) or ATPL(A) with MEIR</li><li>Frozen ATPL with MCC course</li><li>Valid B737 300-900 type rating</li><li>Minimum 500 hours on type</li><li>EASA Class 1 medical</li><li>ICAO English Level 5 or higher</li><li>Right to live and work in the EU</li></ul>', 'BG')
  assert.deepEqual(has(criteria, 'licence'), { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA'] }); assert.deepEqual(has(criteria, 'ir'), { t: 'ir', me: true }); assert.ok(has(criteria, 'mcc')); assert.ok(has(criteria, 'flag'))
  assert.deepEqual(has(criteria, 'type'), { t: 'type', names: ['B737'], min: 500 }); assert.deepEqual(has(criteria, 'language'), { t: 'language', code: 'en', level: 5 }); assert.deepEqual(hours(criteria), {})
})
test('commandant de bord : garde le seuil le plus haut, et en suppose un si l’annonce n’en donne pas', () => {
  const a = read('Captain - King Air', 'Requirements:\n- Canadian ATPL with Group 1 instrument rating\n- 3000 hours total time, 1000 hours PIC\n- 500 hours on type is an asset\n- Category 1 medical', 'CA')
  assert.deepEqual(hours(a.criteria), { total: 3000, pic: 1000 }); assert.ok(!a.guess); assert.ok(!has(a.criteria, 'type'))
  const b = read('Captain PC-12', 'Commercial certificate and instrument rating.', 'US'); assert.ok(b.guess); assert.deepEqual(hours(b.criteria), { total: 1500 })
})
test('ne prend pas les congés, la paie ni les délais pour des heures de vol', () => {
  const { criteria } = read('Pilot', 'Commercial Pilot Certificate with Instrument and Multi-Engine rating\nMinimum 500 hours total time\nGuarantee of 75 hours per month\n80 hours vacation\nRespond within 24 hours\n$1,200 per day', 'US')
  assert.deepEqual(hours(criteria), { total: 500 }); assert.deepEqual(has(criteria, 'ir'), { t: 'ir', me: true })
})
test('une annonce sans conditions lisibles n’est pas dite compatible', () => assert.equal(read('Cadet Pilot Programme', 'Join our team and fly with us.', 'IE').sure, false))
test('devine le pays d’un lieu écrit en clair', () => {
  for (const [p, c] of [['Mississauga, Ontario, Canada', 'CA'], ['Dallas, TX', 'US'], ['Luton, United Kingdom', 'GB'], ['Wien, Österreich', 'AT'], ['US-MI-Ypsilanti', 'US'], ['Zürich, CH', 'CH'], ['Honolulu, HI 96819, US', 'US'], ['Köln', '']]) assert.equal(countryOf(p), c, p)
})
test('reconnaît les listes d’offres citées par une page de compagnie', () => {
  const html = '<a href="https://boards.greenhouse.io/embed/job_board?for=acme">x</a><iframe src="https://acme.bamboohr.com/careers"></iframe><script>var u="https:\\/\\/acme.wd5.myworkdayjobs.com\\/en-US\\/Pilots"</script><a href="https://acme.applytojob.com/apply">y</a>'
  assert.deepEqual(boardsIn(html).map(s => `${s.ats}:${s.id}`), ['greenhouse:acme', 'bamboohr:acme', 'workday:acme/wd5/Pilots', 'page:https://acme.applytojob.com/apply'])
  assert.equal(atsOf('https://www.acme.com/careers'), null)
})
test('lit liens et données structurées d’une page', () => {
  assert.deepEqual(links('<a href="/jobs/12?a=1&amp;b=2"><span>First Officer</span> ATR</a><a href="mailto:x@y.z">m</a>', 'https://acme.com/careers'), [{ url: 'https://acme.com/jobs/12?a=1&b=2', text: 'First Officer ATR' }])
  const ld = structured('<script type="application/ld+json">{"@graph":[{"@type":"JobPosting","title":"Captain","description":"<p>3000 hours total time</p>","datePosted":"2026-12-20","jobLocation":{"address":{"addressLocality":"Riga","addressCountry":"LV"}}}]}</script>', 'https://acme.com/j/1')
  assert.equal(ld[0].title, 'Captain'); assert.equal(ld[0].country, 'LV'); assert.equal(detail({ title: 'Captain', url: 'https://acme.com/j/1' }, { status: 200, url: '', body: '{"jobPostingInfo":{"jobDescription":"Minimum 3,000 hours total time and a valid licence required","country":{"descriptor":"Latvia"}}}' }).country, 'Latvia')
})
test('lecteurs : Workday et Paylocity rendent titre, lien et lieu', async () => {
  const get: Get = async url => ({ status: 200, url, body: url.includes('cxs') ? '{"jobPostings":[{"title":"First Officer","externalPath":"/job/X/First-Officer_1","locationsText":"Indianapolis, IN"}]}' : '<script>window.pageData = {"Jobs":[{"JobId":7,"JobTitle":"Captain","JobLocation":{"City":"Reno","State":"NV","Country":"USA"}}]};</script>' })
  assert.deepEqual((await READERS.workday('acme/wd5/Pilots', get)).map(l => [l.title, l.url, l.place]), [['First Officer', 'https://acme.wd5.myworkdayjobs.com/Pilots/job/X/First-Officer_1', 'Indianapolis, IN']])
  assert.deepEqual((await READERS.paylocity('3d150f3c-07b0-41cd-8577-9a90b874401e', get)).map(l => [l.title, l.place]), [['Captain', 'Reno, NV, USA']])
})
test('robots.txt : la règle la plus précise l’emporte', () => {
  const r = parseRobots('User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /private\nAllow: /private/jobs\nDisallow: /*?sort=')
  assert.ok(allowed(r, '/careers')); assert.ok(!allowed(r, '/private/x')); assert.ok(allowed(r, '/private/jobs/1')); assert.ok(!allowed(r, '/careers?sort=a')); assert.ok(!allowed(parseRobots('User-agent: *\nDisallow: /'), '/'))
})
test('un même poste sur plusieurs bases ne fait qu’une offre, et le profil se compare aux critères lus', () => {
  const who = { name: 'Acme', code: 'ACM', country: 'FR' }, one = (place: string) => toOffer({ title: 'First Officer ATR', url: `https://acme.com/${place}`, place, text: 'EASA CPL with MEIR, MCC, Class 1 medical. Minimum 200 hours total time.' }, who, '2027-01-01')!
  const [o, ...rest] = merge([one('Paris, France'), one('Lyon, France')]); assert.equal(rest.length, 0); assert.equal(o.place, 'Paris, France +1'); assert.equal(o.live?.seat, 'fo'); assert.equal(o.live?.plane, 'ATR 42/72')
  const p: Profile = { ...emptyProfile, licences: [{ type: 'CPL', authority: 'EASA' }], ir: 'me', mcc: 'aps', totalHours: 210, medical: { cls: '1', expires: '', expiresSingle: '', limits: [] } }
  assert.equal(evaluate(o, p).state, 'eligible'); assert.equal(evaluate(o, { ...p, totalHours: 150 }).state, 'ineligible')
  assert.equal(toOffer({ title: 'First Officer', url: 'https://acme.com/x', text: 'x', until: '2026-12-01' }, who, '2027-01-01'), null)
})

test('une annonce déjà rangée repasse au tri : titre nettoyé, fausse offre retirée', () => {
  const o = toOffer({ title: 'First Officer B747', url: 'https://x.aero/jobs/1', text: 'We need an ATPL.' }, { name: 'X', code: 'XX', country: 'US' }, '2027-01-01')!
  assert.equal(cleanTitle('First Officer B747 (opens in a new tab)'), 'First Officer B747')
  assert.equal(sift(o), o)
  assert.equal(sift({ ...o, title: 'First Officer B747 (opens in a new tab)' })?.title, 'First Officer B747')
  assert.equal(sift({ ...o, title: 'x', titleEn: 'More About Horizon Air Pilots' }), null)
  const open = { ...o, title: 'Pilote, candidature ouverte', live: { ...o.live!, open: true } }
  assert.equal(sift({ ...open, url: 'https://x.aero/careers/pilots' })?.url, 'https://x.aero/careers/pilots')
  assert.equal(sift({ ...open, url: 'https://x.aero/careers/University-Pilot-Program' }), null)
})
