import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { refusal } from '../agent/recheck'
import { links } from '../lib/ats'
import { catalog } from '../lib/catalog'
import { openCall } from '../lib/contacts'
import { isFactory, isHiring, isOpening, isSchool, verdict } from '../lib/judge'
import { sift, toOffer } from '../lib/posting'
import type { Offer } from '../lib/types'

const SCHOOL = `PRIVATE PILOT LICENSE
Our PPL training is designed to be flexible, allowing students to progress at their own pace. Students who can commit to 4 lessons per week may complete the course in 10 weeks.
The national average flight time for a private pilot licence is 65 hours, although the required minimum is 45 hours.
Training includes ground school, flight simulator time in our certified AL-SIM simulator, and solo cross-country flights. Contact us to apply and enroll today. Class 3 medical required.`
const FACTORY = `Pilote de ligne IAA. Notre client, spécialisé dans l'agroalimentaire, recherche un pilote de ligne de conditionnement pour son usine. Mission d'intérim de 6 mois en 3x8.
Vous assurez les réglages de la machine, les changements de format et la maintenance de premier niveau. Salaire selon profil. Postulez avec votre CV.`
const SMALL = `King Air 200 Pilot. We are hiring a pilot to fly our King Air 200 on charter and medevac flights. Requirements: commercial pilot licence, multi-engine IFR, 500 hours total time. Full-time, based in Thunder Bay. Send your resume to apply.`
const AIRLINE = `Officier pilote de ligne ATR 72. La compagnie aérienne recherche des copilotes. Licence CPL ou ATPL, IR/ME, MCC, aptitude médicale classe 1. Poste en CDI basé à Lyon. Envoyez votre CV et lettre de motivation. Salaire selon grille.`
const TEACHER = `Flight instructor. Our flight school is hiring a full-time instructor. You will teach our students from private pilot to CPL, ground school included. Requirements: CFI, 300 hours. Salary and benefits package. Responsibilities: pre and post flight briefing. Submit your resume to apply. Equal opportunity employer. Students will enroll with you.`

test('une école qui vend un cursus n’est pas un employeur, une école qui recrute un instructeur si', () => {
  assert.ok(isSchool(SCHOOL)); assert.ok(!isHiring(SCHOOL))
  for (const t of [SMALL, AIRLINE, TEACHER]) { assert.ok(!isSchool(t), t.slice(0, 30)); assert.ok(isHiring(t), t.slice(0, 30)) }
  const who = { name: 'General Aviation', code: 'GAV', country: 'CA' }, at = '2027-01-01'
  assert.equal(toOffer({ title: 'Private Pilot', url: 'https://x.com/learn/private', text: SCHOOL }, who, at), null)
  assert.equal(toOffer({ title: 'Pilot programs', url: 'https://x.com/programs', text: SCHOOL }, who, at), null)
  assert.ok(toOffer({ title: 'King Air 200 Pilot', url: 'https://x.com/king-air-pilot', text: SMALL }, who, at))
  assert.ok(toOffer({ title: 'Flight Instructor', url: 'https://x.com/careers/flight-instructor', text: TEACHER }, who, at))
  assert.equal(openCall(`<h1>Pilots</h1><p>${SCHOOL} pilot pilot pilot</p>`, 'https://x.com/pilots'), null)
})
test('« pilote de ligne » à l’usine et en avion : le texte tranche', () => {
  assert.ok(isFactory('Pilote de ligne', FACTORY)); assert.ok(isFactory('Pilote de ligne IAA', 'Vous travaillez en laiterie.'))
  assert.ok(!isFactory('Officier pilote de ligne', AIRLINE)); assert.ok(!isFactory('King Air 200 Pilot', SMALL))
  const who = { name: 'Agence X', code: 'AGX', country: 'FR' }, url = 'https://europa.eu/eures/portal/jv-se/jv-details/1?lang=en'
  assert.equal(toOffer({ title: 'Pilote de ligne', url, text: FACTORY }, who, '2027-01-01'), null)
  assert.ok(toOffer({ title: 'Officier pilote de ligne', url, text: AIRLINE }, who, '2027-01-01'))
})
test('fausses offres relevées dans le site : aucune ne passe', () => {
  const bad: [string, string, string?][] = [
    ['Private Pilot License', 'https://www.generalleeaviation.com/ppl/'], ['Commercial Pilot License', 'https://www.generalleeaviation.com/cpl/'], ['Recreational Pilot Permit', 'https://www.generalleeaviation.com/rpp/'], ['New Pilot Intake', 'https://www.generalleeaviation.com/new-pilot-intake/'],
    ['Private Pilot', 'https://flysunrise.com/individual-programs/private-pilot'], ['Commercial Pilot', 'https://supertaviation.ca/flight-training/commercial-pilot/'], ['Airline Transport Pilot', 'https://x.com/training-academy/atpl'], ['Become a Pilot', 'https://highlandsaero.com/become-a-pilot/steps'], ['Instrument Pilot', 'https://x.com/programs/instrument-pilot'],
    ['Pilot Career Services', 'https://atpflightschool.com/pilot-career-services.html'], ['Link to Pilots page', 'https://abxair.com/pilots'], ['Pilot Qualifications', 'https://airnet.com/pilot-qualifications'], ['Combien Gagnent Nos Pilotes', 'https://airsprint.com/fr/combien-gagnent-nos-pilotes'], ['Back to Pilot Page', 'https://endeavorair.com/pilots/x'], ['Pilot interview tips', 'https://envoyair.com/pilots/interview-tips'], ['Pilots', 'https://web.archive.org/web/2020/https://x.com/pilots'], ['Pilot FAQs', 'https://careersuk.virgin-atlantic.com/pilot-faqs'], ['From hairdresser to pilot', 'https://norwegian.com/careers/story'],
    ['Pilote de ligne IAA', 'https://europa.eu/eures/portal/jv-se/jv-details/1?lang=en', 'Agence X'], ['Pilote de ligne', 'https://europa.eu/eures/portal/jv-se/jv-details/2?lang=en', 'Non renseigné'], ['Pilote De Lignes Industrielles', 'https://europa.eu/eures/portal/jv-se/jv-details/3?lang=en', 'Y'], ['Pilote fin de ligne', 'https://europa.eu/eures/portal/jv-se/jv-details/4?lang=en', 'Y'],
    ['[CPD] Chuyên viên Giá & Quản trị doanh thu', 'https://vietphoenix.vn/tuyen-dung/1', 'VietPhoenixAir'], ['Pilote H215', 'https://saf-helico.com/emploi/h215', 'SAF Hélicoptères'],
  ]
  const at = '2027-01-01', base = { id: 'a', code: 'X', place: '', country: 'US', checkedAt: at, status: 'ouverte' as const, criteria: [], documents: ['cv' as const], live: { seat: 'pilot' as const, sure: true } }
  const left = bad.filter(([title, url, airline = 'Acme Air']) => { const o = sift({ ...base, title, titleEn: title, url, airline }); return o && !o.live?.open }).map(b => b[0])
  assert.deepEqual(left.filter(t => t !== 'Link to Pilots page' && t !== 'Back to Pilot Page'), [])
  const good: [string, string, string?][] = [
    ['First Officer A320', 'https://job-boards.greenhouse.io/x/jobs/4455'], ['Commercial Pilot', 'https://www.jobbank.gc.ca/jobsearch/jobposting/40112233'], ['Commercial Pilot', 'https://smallair.ca/careers/commercial-pilot'], ['Training Captain B737', 'https://x.com/careers/training-captain-b737'], ['Training Captain', 'https://x.com/careers/training-captain/'], ['Trainee Pilot', 'https://drukair.com.bt/vacancy/trainee-pilot', 'Druk Air'], ['Flight Instructor', 'https://x.com/careers/flight-instructor'], ['TRI/TRE A320', 'https://x.com/jobs/tri'], ['Officier pilote de ligne ATR', 'https://europa.eu/eures/portal/jv-se/jv-details/9?lang=en', 'Chalair'], ['Pilot - Fixed Wing PC-12', 'https://ornge.ca/careers/pilot-pc12', 'Ornge'],
  ]
  for (const [title, url, airline = 'Acme Air'] of good) { const o = sift({ ...base, title, titleEn: title, url, airline }); assert.ok(o && !o.live?.open, title) }
  assert.equal(verdict({ title: 'Pilot Careers', url: 'https://x.com/careers/pilots', airline: 'X Air' }), 'rubrique')
  assert.equal(sift({ ...base, title: 'Pilot Careers', titleEn: 'Pilot Careers', url: 'https://x.com/careers/pilots', airline: 'X Air' })?.live?.open, true)
  assert.equal(sift({ ...base, title: 'https://corporate.airfrance.com/fr/pilote-de-ligne', titleEn: 'https://corporate.airfrance.com/fr/pilote-de-ligne', url: 'https://corporate.airfrance.com/fr/pilote-de-ligne', airline: 'Air France' })?.title, 'Pilote de ligne')
})
test('une vraie annonce au texte court, ou dans une autre langue, garde sa place', () => {
  const o = (title: string, url: string, open = false): Offer => ({ id: title, airline: 'X', code: '', title, titleEn: title, url, place: '', country: 'DE', checkedAt: '2027-01-01', status: 'ouverte', criteria: [], documents: ['cv'], live: { seat: 'fo', sure: true, ...(open && { open }) } })
  const page = (s: string) => `<p>${s}</p>`
  for (const s of ['First Officer A330. Kapitän, Cockpitcrew und Flugzeug. Werde Teil der Crew. Jetzt bewerben.', 'Flight Instructor, Amravati. 1000 hours on single engine aircraft. Apply now.']) assert.equal(refusal(o('First Officer A330', 'https://x.de/job/4494'), page(s)), null, s)
  assert.equal(refusal(o('Pilot, open application', 'https://x.net/careers/', true), page('West Air is now hiring caravan pilots for Fresno, Ontario and Oakland.')), null)
  assert.equal(refusal(o('Pilot, open application', 'https://x.net/people/', true), page('Meet our pilots. They fly all over the world and love it.')), 'ne recrute pas')
  assert.equal(refusal(o('First Officer', 'https://x.net/fo'), page(SCHOOL)), 'école'); assert.ok(!isOpening(SCHOOL))
  assert.ok(!isFactory('Officier Pilote de Ligne', 'Offres PNT. Lire la suite.')); assert.ok(isFactory('Pilote de ligne', 'Poste à pourvoir à Cholet.', 'https://europa.eu/eures/portal/jv-se/jv-details/1'))
  for (const url of ['https://supertaviation.ca/about/pilots-and-instructors/', 'https://www.hop.fr/en/category/pnt/', 'https://x.com/about/our-team/pilots']) assert.equal(verdict({ title: 'Pilots', url, airline: 'X' }), null, url)
  for (const url of ['https://careers.etihad.com/teams/pilots', 'https://x.com/careers/our-team/pilots', 'https://axol.jp/flypeach/job/category/d9']) assert.ok(verdict({ title: 'Pilots', url, airline: 'X' }), url)
  assert.equal(sift(o('First Officer A32X, A320-type-rated)', 'https://c.aero/job/show/id/4228'))!.title, 'First Officer A32X, A320-type-rated'); assert.equal(sift(o('erfahrene Co-Piloten/o) in Vollzeit', 'https://g.com/stellenausschreibung/co'))!.title, 'erfahrene Co-Piloten in Vollzeit')
  assert.equal(sift({ ...o('First Officer, long-haul', 'https://careers.ba.com/job/heathrow/first-officer/1/2'), airline: 'BA CityFlyer' })!.airline, 'British Airways')
})
test('une annonce relevée deux fois n’apparaît qu’une fois', () => {
  const at = '2027-01-01', o = (id: string, title: string, url: string, place = '') => ({ id, airline: 'AeroLogic', code: 'BOX', title, titleEn: title, url, place, country: 'DE', checkedAt: at, status: 'ouverte' as const, criteria: [], documents: ['cv' as const], live: { seat: 'fo' as const, sure: true } })
  const ids = catalog([o('1', 'First Officer B777', 'https://a.de/en/jobs/fo'), o('2', 'Erster Offizier B777', 'https://a.de/de/jobs/fo'), o('3', 'First Officer B777', 'https://a.de/other'), o('4', 'First Officer B777', 'https://a.de/lej', 'Leipzig'), o('5', 'First Officer A330', 'https://a.de/en/jobs/fo')], []).map(x => x.id)
  assert.deepEqual(ids, ['1', '4', '5'])
  const moved = catalog([o('1', 'First Officer', 'https://recruiting.paylocity.com/recruiting/jobs/Details/4334844/NATIONAL', 'USA'), o('2', 'First Officer', 'https://recruiting.paylocity.com/Recruiting/Jobs/Details/4334844', 'US')], []); assert.equal(moved.length, 1)
})
test('les pages rangées avant ce tri sont relues une fois, sans perdre celles qui ne répondent pas', async () => {
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'tri-'))
  const db = await import('../lib/db'), { recheckPages } = await import('../agent/recheck')
  const o = (id: string, open = true, posted?: string): Offer => ({ id, code: '', airline: `Air ${id}`, title: 'Pilote, candidature ouverte', titleEn: 'Pilot, open application', place: '', country: 'FR', url: `https://${id}.example/pilots`, checkedAt: '2027-01-01', status: 'ouverte', documents: ['cv'], criteria: [], live: { seat: 'pilot', sure: false, open, ...(posted && { posted }) } })
  const job = `<h1>Pilots</h1><p>${'We are currently hiring pilots for our aircraft fleet. Candidates must hold a CPL and 500 flight hours. Send your CV and cover letter. Salary and benefits package. Full-time, home base Lyon. '.repeat(4)}</p>`
  db.savePostings('s', 's', ['recrute', 'ecole', 'muette', 'partie'].map(id => o(id)).concat(o('datee', false, '2026-12-30')))
  const asked: string[] = [], read = async (url: string) => { asked.push(url); if (url.includes('muette')) throw new Error('bloqué'); return { url, status: url.includes('partie') ? 404 : 200, body: url.includes('ecole') ? `<p>${SCHOOL}</p>`.repeat(2) : job } }
  assert.deepEqual(await recheckPages(null, { read }), { read: 2, dropped: 2, revived: 0 }); assert.deepEqual(db.listPostings().map(x => x.id).sort(), ['datee', 'muette', 'recrute']); assert.equal(asked.length, 4)
  asked.length = 0; await recheckPages(null, { read }); assert.deepEqual(asked, ['https://muette.example/pilots'])
  // Une offre retirée à tort par un tri plus ancien revient ; celle d'une école, non.
  const old = { ...o('tort'), live: { ...o('tort').live!, judged: 1 } }; db.savePostings('t', 't', [old, { ...o('ecole2'), live: { ...o('ecole2').live!, judged: 1 } }]); db.dropPosting('tort'); db.dropPosting('ecole2')
  assert.equal((await recheckPages(null, { read })).revived, 1); assert.ok(db.listPostings().some(x => x.id === 'tort')); asked.length = 0; await recheckPages(null, { read }); assert.ok(!asked.some(u => /tort|ecole/.test(u)))
})
test('« Details » prend le titre du poste écrit au-dessus, et une page HOP ne compte qu’une fois', () => {
  const html = '<h3>A330 First Officer</h3><p>Cargo flying operation</p><a href="/careers-a330fo">Details</a><h3>Senior Quality Engineer</h3><a href="/careers-qa">Details</a><a href="/about">Learn more</a>'
  assert.deepEqual(links(html, 'https://x.hk/current-openings').map(l => l.text), ['A330 First Officer', 'Details', 'Learn more'])
  const base = { place: 'France', country: 'FR', checkedAt: '2027-01-01', criteria: [], documents: ['cv' as const], code: 'HOP' }, mine: Offer = { ...base, id: 'fiche', airline: 'HOP!', title: 'Officier pilote de ligne', titleEn: 'First Officer', url: 'https://www.hop.fr/en/recrutement-pilote-hop/', status: 'a_confirmer' }, found: Offer = { ...base, id: 'vue', airline: 'Air France HOP', title: 'HOP! Officier Pilote de Ligne', titleEn: 'HOP! Officier Pilote de Ligne', url: 'https://www.hop.fr/en/recrutement-pilote-hop/', status: 'ouverte', live: { seat: 'fo', sure: true } }
  assert.deepEqual(catalog([found], [mine]).map(o => [o.id, o.status]), [['fiche', 'ouverte']])
  const faq = `<h1>Pilots</h1><p>${'We are recruiting pilots. Apply now with your CV and licence. Full-time. '.repeat(6)} If the system shows full, there are no slots available.</p>`
  assert.equal(openCall(faq, 'https://x.com/pilot-jobs'), 'ouvert'); assert.equal(openCall(faq.replace('no slots', 'currently no open pilot positions'), 'https://x.com/pilot-jobs'), 'ferme')
})
