import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Offer } from '../lib/types'
import { test } from 'node:test'
import { learned, named, readPage } from '../agent/collect'
import type { Get } from '../lib/ats'
import { companyKey, emailsIn, guesses, isHome, mergeCompanies, openCall } from '../lib/contacts'
import { brand, caa, cato, faa, wikidata } from '../lib/lists'

const page = (body: string, title = '') => `<html><head><title>${title}</title></head><body>${body}</body></html>`
test('noms des listes officielles', () => {
  assert.equal(brand('KENMORE AIR HARBOR, LLC'), 'Kenmore Air Harbor'); assert.equal(brand('SUMMIT AVIATION INC DBA BOZEMAN CHARTER'), 'Bozeman Charter'); assert.equal(brand('0869234 B.C. LTD. (DBA Streak Air)'), 'Streak Air')
  assert.equal(brand('2 EXCEL AVIATION LIMITED'), '2 Excel Aviation'); assert.equal(brand('NHV GROUP S.A.'), 'NHV Group'); assert.equal(brand('Binter Canarias, S.A.'), 'Binter Canarias')
})
test('listes FAA, CAA et Canada', () => {
  assert.deepEqual(faa([['Part 135'], ['CFR', 'Name', 'Aircraft M/M/S', 'Registration No.'], ['135', 'ACME AIR LLC', 'CE-208B', 'N1'], ['135', 'ACME AIR LLC', 'PC-12', 'N2'], ['135', 'ROTOR CO INC', 'BHT-407-407', 'N3'], ['135', 'SKY HELICOPTERS INC', 'CE-172', 'N4'], ['135', 'MARTIN, PAUL R', 'CE-172', 'N5']]), [{ name: 'Acme Air', country: 'US' }])
  assert.deepEqual(caa([['35BACROPOLIS AVIATION', '36BN/A', '37Bwww.acropolis-aviation.com', '38BAIRBUS A320-200', '39B2363'], ['LIMITED'], ['429BHELICENTRE LIVERPOOL', '430BSee: KINGMOOR', '431BN/A', '432BN/A'], ['424BALPHA', '425BN/A', '426BN/A', '427BROBINSON R44', '428B2236'], ['417BROBINSON R66']]), [{ name: 'Acropolis Aviation', country: 'GB', site: 'https://www.acropolis-aviation.com' }])
  const names = 'Jim Pattison Charters Ltd. dba Pattison AirwaysK.D. Air CorporationKasper Aviation Inc.Keewatin Air LPKenn Borek Air Ltd.Kingston Flying Club'
  assert.deepEqual(cato([[names + 'Zed Air Ltd.'.repeat(8)]]).slice(0, 6).map(c => c.name), ['Pattison Airways', 'K.D. Air', 'Kasper Aviation', 'Keewatin Air', 'Kenn Borek Air', 'Kingston Flying Club'])
  assert.deepEqual(wikidata(JSON.stringify({ results: { bindings: [{ itemLabel: { value: 'Aegean Airlines' }, icao: { value: 'AEE' }, cc: { value: 'GR' }, site: { value: 'http://aegeanair.com' } }, { itemLabel: { value: 'Q123' }, site: { value: 'https://x.y' } }] } })), [{ name: 'Aegean Airlines', country: 'GR', site: 'https://aegeanair.com', code: 'AEE' }])
})
test('adresses : le recrutement d’abord, jamais une personne ni une adresse d’assistance', () => {
  const at = 'https://www.exemple-air.com/careers'
  const html = page('<p>Send your CV to <a href="mailto:pilotjobs@exemple-air.com">pilotjobs@exemple-air.com</a></p><p>jean.dupont@exemple-air.com</p><p>Info: info@exemple-air.com</p><p>If you need an accommodation because of a disability, write to hr@exemple-air.com</p><p>press@exemple-air.com sales@exemple-air.com</p>')
  assert.deepEqual(emailsIn(html, at), [{ email: 'pilotjobs@exemple-air.com', ask: 0 }, { email: 'info@exemple-air.com', ask: 2 }])
  assert.deepEqual(emailsIn(page('<p>Questions? careers@exemple-air.com</p>'), at), [{ email: 'careers@exemple-air.com', ask: 0 }])
  assert.deepEqual(emailsIn(page('<p>Questions? hr@exemple-air.com</p>'), at), [{ email: 'hr@exemple-air.com', ask: 1 }])
  assert.deepEqual(emailsIn(page('<p>Applications must be submitted online. careers@exemple-air.com</p>'), at), [{ email: 'careers@exemple-air.com', ask: 1 }])
  assert.deepEqual(emailsIn(page('<p>contact@agence-web.com</p><a href="mailto:recrutement@groupe.fr">Postuler</a>'), at), [{ email: 'recrutement@groupe.fr', ask: 0 }])
})
const AEGEAN = page('<h1>Pilots</h1><p>Our pilots fly the Airbus A320 family. We are looking for First Officers. Pilots join our team in Athens.</p><ul><li>Valid EASA CPL licence with MEIR</li><li>ATPL theory</li><li>MCC</li><li>Class 1 medical</li><li>English level 4</li><li>Minimum 200 hours total flight time</li></ul><p>To apply, submit your application form online. Our pilots enjoy a modern fleet and many benefits across the network.</p>', 'Pilots')
test('page qui recrute des pilotes en continu', () => {
  assert.equal(openCall(AEGEAN, 'https://a.com/careers/pilots'), 'ouvert'); assert.equal(openCall(AEGEAN.replace('We are looking', 'Applications are currently closed. We were looking'), 'https://a.com/careers/pilots'), 'ferme')
  assert.equal(openCall(page('<h1>Careers</h1><p>Cabin crew and ground staff. Apply now.</p>'.repeat(20)), 'https://a.com/careers'), null)
})
test('site d’une compagnie : de l’accueil à la page pilote, avec l’adresse', async () => {
  const site: Record<string, string> = {
    'https://www.aegean.test/': page('<a href="/en/about">About</a><a href="/en/careers">Careers</a><a href="/en/contact">Contact us</a>' + 'Welcome on board. '.repeat(30)),
    'https://www.aegean.test/en/careers': page('<a href="/en/careers/cabin">Cabin crew</a><a href="/en/careers/pilots">Pilots</a>' + 'Work with us in Athens. '.repeat(80)),
    'https://www.aegean.test/en/careers/pilots': AEGEAN, 'https://www.aegean.test/en/contact': page('<p>info@aegean.test</p>' + 'Call us any time. '.repeat(20)),
  }
  const read: Get = async url => ({ status: site[url] ? 200 : 404, url, body: site[url] ?? '' })
  const r = await readPage('https://www.aegean.test/', { name: 'Aegean', code: 'AEE', country: 'GR', home: true }, null, '2027-01-01', read)
  assert.deepEqual(r.contact, { url: 'https://www.aegean.test/en/careers/pilots', email: 'info@aegean.test', ask: 2 })
  assert.equal(r.offers.length, 1); assert.equal(r.offers[0].title, 'Pilote, candidature ouverte'); assert.ok(r.offers[0].live!.open && r.offers[0].live!.sure); assert.ok(r.offers[0].criteria.some(c => c.t === 'hours' && c.min === 200)); assert.equal(r.offers[0].email, undefined)
})
test('annuaire : adresses probables, vérification et fusion sans doublon', () => {
  assert.deepEqual(guesses('Kenmore Air', 'US').slice(0, 2), ['kenmoreair.com', 'kenmoreair.aero']); assert.ok(guesses('Loganair', 'GB').includes('loganair.co.uk'))
  assert.ok(isHome(page('Kenmore Air flights, charters and our aircraft fleet of seaplanes', 'Kenmore Air'), 'Kenmore Air')); assert.ok(!isHome(page('This domain is for sale: aviation aircraft flights charter kenmore'), 'Kenmore Air')); assert.ok(!isHome(page('Kenmore washing machines'), 'Kenmore Air'))
  const all = mergeCompanies([{ name: 'Aegean Airlines', code: 'AEE', country: 'GR', url: 'https://a.test/jobs' }], [{ name: 'Aegean', code: '', country: 'GR', site: 'https://a.test/' }, { name: 'Aegean Air Services Hellas', code: 'AEE', country: 'GR', email: 'hr@a.test', ask: 0 }, { name: 'Nouvelle', code: '', country: 'FR' }])
  assert.equal(all.length, 2); assert.deepEqual(all[0], { name: 'Aegean Airlines', code: 'AEE', country: 'GR', url: 'https://a.test/jobs', site: 'https://a.test/', email: 'hr@a.test', ask: 0 }); assert.equal(companyKey(all[0]), 'aegean|GR')
})
test('un e-mail ne passe jamais d’une compagnie à une autre par des initiales communes', () => {
  const dale = learned({ name: 'Dale Aviation', code: '', country: 'US', site: 'https://dale-aviation.test/' }, { email: 'recruitment@dale-aviation.test', ask: 0 }); assert.equal(dale.code, '')
  const delta = { name: 'Delta Air Lines', code: 'DAL', country: 'US', site: 'https://delta.test/' }; assert.equal(mergeCompanies([delta], [{ ...dale, site: 'https://dale-aviation.test/' }])[0].email, undefined)
  // Même avec un sigle identique, deux noms sans rapport sont deux compagnies.
  const both = mergeCompanies([delta], [{ ...dale, code: 'DAL', site: 'https://dale-aviation.test/' }]); assert.equal(both.length, 2); assert.equal(both[0].email, undefined)
})
test('une page de groupe range chaque annonce chez la bonne compagnie', () => {
  const o = { airline: 'Hawaiian Airlines', code: 'HAL', title: 'Horizon Air First Officer', titleEn: 'Horizon Air First Officer' } as Offer, group = [{ name: 'Alaska Airlines', code: 'ASA' }, { name: 'Horizon Air', code: 'QXE' }]
  assert.equal(named(o, group).airline, 'Horizon Air'); assert.equal(named({ ...o, titleEn: 'Alaska Pilot' }, group).code, 'ASA'); assert.equal(named({ ...o, titleEn: 'First Officer' }, group).airline, 'Hawaiian Airlines')
})
test('relevé importé : les fausses annonces restent dehors, une annonce disparue s’efface, un relevé déjà chargé ne revient pas', async () => {
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'autocv-')); const { importRecord, listPostings, directory } = await import('../lib/db')
  const offer = (id: string, title: string): Offer => ({ id, code: 'AAA', airline: 'Exemple', title, titleEn: title, place: '', country: 'FR', url: 'https://a.test/' + id, checkedAt: '2027-01-01', status: 'ouverte', criteria: [], documents: [], live: { seat: 'fo', sure: true } }), put = (at: string, ids: [string, string][]) => importRecord({ at, companies: [{ name: 'Exemple', code: 'AAA', country: 'FR', site: 'https://a.test/' }], sources: [{ key: 's', name: 'Exemple', at, found: ids.length, error: null }], postings: ids.map(([i, t]) => ({ source: 's', offer: offer(i, t) })) })
  const now = Date.now(), at = (m: number) => new Date(now + m * 60_000).toISOString()
  assert.equal(put(at(-2), [['un', 'First Officer'], ['deux', 'Captain A320'], ['faux', 'Pilot Q&A']]), 2); assert.deepEqual(listPostings().map(o => o.id).sort(), ['deux', 'un'])
  assert.equal(put(at(-1), [['deux', 'Captain A320']]), 1); assert.deepEqual(listPostings().map(o => o.id), ['deux']); assert.equal(put(at(-1), [['un', 'First Officer']]), 0)
  assert.ok(directory().some(c => c.name === 'Exemple' && c.site === 'https://a.test/'))
})
