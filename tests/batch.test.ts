import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Cv } from '../lib/cv'
import type { Offer, Profile } from '../lib/types'
import { pilot } from './fixture'

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'lot-')); process.env.APP_KEY = '22'.repeat(32)
const { addDoc, createApplication, db, getCvs, getLetters, getPicks, isSecondCv, listDocs, pickCv, pickDoc, savePick, savePostings, saveCv, saveProfile, finishProposal, requestProposal, claimProposal } = await import('../lib/db')
const { readBatch, settlePick } = await import('../lib/batch')
const { cleanPatch, cvFor, newPick, unread, withPhrase } = await import('../lib/batch-parts')
const { fr } = await import('../lib/i18n')
after(() => { db().close(); rmSync(process.env.DATA_DIR!, { recursive: true }) })

const p: Profile = { ...pilot, totalHours: 230, totals: { me: 32 }, sources: {} }
const cv: Cv = { headline: 'Pilote, CPL(A)', summary: 'Sérieux.', lang: 'fr', sections: [{ title: 'Licences', body: 'CPL(A) EASA' }, { title: 'Langues', body: 'Français : langue maternelle' }] }
const job = (id: string, country: string, extra: Partial<Offer> = {}): Offer => ({ id, code: 'ABC', airline: `Air ${id.toUpperCase()}`, title: 'Copilote A320', titleEn: 'First Officer A320', place: 'Lyon', country, url: `https://${id}.example/jobs/1`, checkedAt: '2027-01-01', status: 'ouverte', documents: ['cv'], criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'mcc' }, { t: 'language', code: 'en', level: 4 }], live: { sure: true } as Offer['live'], ...extra })
const person = () => { const id = randomUUID(); db().prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(id, `${id}@example.com`, 'x', JSON.stringify(p), '2027-01-01'); saveProfile(id, p); addDoc(id, { kind: 'cv', filename: 'cv.pdf', mime: 'application/pdf' }, Buffer.from('%PDF-1.4')); saveCv(id, '', cv); return id }
savePostings('essai', 'essai', [job('un', 'FR'), job('deux', 'DE'), job('trois', 'FR')])

test('le lot dit ce que chaque annonce demande, ce que le CV dit déjà et ce qui l’ajoute', async () => {
  const u = person(); for (const id of ['un', 'deux']) savePick(u, id, { ...newPick, cv: 'adapte' })
  const { items, bases } = await readBatch(u, fr); assert.deepEqual(items.map(x => x.id).sort(), ['deux', 'un'])
  const un = items.find(x => x.id === 'un')!, state = Object.fromEntries(un.points.map(x => [x.label, x.said])), by = un.points.filter(x => !x.said).map(x => x.by)
  assert.equal(state['Licence CPL ou ATPL'], true); assert.equal(state.MCC, false); assert.ok(by.length >= 2 && by.every(id => un.edits.some(e => e.id === id)), 'chaque point absent est ajouté par une modification')
  // Le CV générique ne change pas ; celui de la compagnie porte seulement les modifications prises.
  assert.match(JSON.stringify(cvFor(un.base, un, un.edits)), /MCC/); assert.ok(!JSON.stringify(un.base).includes('MCC'))
  const off = { ...un, taken: Object.fromEntries(un.edits.map(e => [e.id, false])) }; assert.equal(cvFor(un.base, off, un.edits), null)
  assert.equal(cvFor(un.base, { ...un, cv: 'general' }, un.edits), null); assert.equal(bases.fr!.said, 'fr')
  // Une offre déjà partie, ou qui n'existe plus, sort du lot.
  createApplication(u, 'un'); savePick(u, 'partie', newPick); assert.deepEqual((await readBatch(u, fr)).items.map(x => x.id), ['deux'])
})
test('à l’envoi, chaque choix s’écrit : CV adapté, générique, ou version du candidat, et sa phrase dans la lettre', async () => {
  const u = person(); savePick(u, 'un', { ...newPick, cv: 'adapte', phrase: 'J’habite Lyon.' }); savePick(u, 'deux', { ...newPick, cv: 'general' }); saveCv(u, 'trois', { ...cv, headline: 'À la main' }); savePick(u, 'trois', { ...newPick, cv: 'main' })
  for (const x of (await readBatch(u, fr)).items) settlePick(u, x)
  const cvs = getCvs(u); assert.match(JSON.stringify(cvs.un), /MCC/); assert.equal(cvs.deux, undefined); assert.equal(cvs.trois.headline, 'À la main'); assert.deepEqual(cvs[''], cv)
  const letters = getLetters(u); assert.match(letters.un, /^Madame, Monsieur,\n\n[^\n]*Air UN[^\n]*\n\nJ’habite Lyon\.\n\n/); assert.equal(letters.deux, undefined, 'une lettre inchangée continue de suivre la lettre générale'); assert.deepEqual(getPicks(u), {})
})
test('la phrase du candidat se place après l’entrée en matière', () => {
  assert.equal(withPhrase('Bonjour,\n\nJe postule.\n\nMerci.', ' Oui. '), 'Bonjour,\n\nJe postule.\n\nOui.\n\nMerci.'); assert.equal(withPhrase('Je postule.\n\nMerci.', 'Oui.'), 'Je postule.\n\nOui.\n\nMerci.'); assert.equal(withPhrase('Je postule.', 'Oui.'), 'Je postule.\n\nOui.'); assert.equal(withPhrase('Je postule.', '  '), 'Je postule.')
})
test('ce que l’IA a écrit attend une relecture, et ne vaut plus rien si le CV a changé', async () => {
  const u = person(); savePick(u, 'un', { ...newPick, cv: 'adapte' }); requestProposal(u, 'un'); let x = (await readBatch(u, fr)).items[0]; assert.equal(x.ai, 'busy'); assert.ok(unread(x))
  const base = x.base!; claimProposal(); finishProposal(u, 'un', { by: 'ia', base, edits: [{ id: 's0', at: 'section', i: 0, title: 'Licences', text: 'CPL(A) EASA\nAPS MCC', why: 'x' }, { id: 'summary', at: 'summary', text: 'Pilote avec 900 h.', why: 'x', warn: ['900'] }], letter: { text: 'Lettre de l’IA', why: 'x' } }, null)
  x = (await readBatch(u, fr)).items[0]; assert.equal(x.by, 'ia'); assert.ok(unread(x)); assert.ok(!unread({ ...x, seen: true })); assert.equal(x.points.find(y => y.label === 'MCC')!.by, 's0')
  assert.equal(cvFor(x.base, x, x.edits)!.summary, 'Sérieux.', 'un nombre inconnu du dossier n’est jamais pris d’office')
  saveCv(u, '', { ...cv, headline: 'Autre titre' }); x = (await readBatch(u, fr)).items[0]; assert.equal(x.by, 'site'); assert.equal(x.ai, 'error'); assert.ok(!unread(x))
})
test('un second CV part seulement aux compagnies qui recrutent dans sa langue', async () => {
  const u = person(), id = addDoc(u, { kind: 'cv', filename: 'resume.pdf', mime: 'application/pdf', lang: 'en' }, Buffer.from('%PDF-1.4')); saveCv(u, 'en', { headline: 'Pilot', summary: '', lang: 'en', sections: [{ title: 'Licences', body: 'CPL(A) EASA' }] })
  const docs = listDocs(u); assert.ok(isSecondCv(docs.find(d => d.id === id)!)); assert.equal(pickDoc(docs, 'cv', 'un')!.filename, 'cv.pdf'); assert.equal(pickCv(docs, 'un', 'fr')!.filename, 'cv.pdf'); assert.equal(pickCv(docs, 'deux', 'en')!.filename, 'resume.pdf')
  savePick(u, 'un', { ...newPick, cv: 'adapte' }); savePick(u, 'deux', { ...newPick, cv: 'adapte' }); const { items, bases } = await readBatch(u, fr)
  assert.equal(bases.en!.said, 'en'); assert.ok(bases.en!.second && !bases.fr!.second); assert.match(JSON.stringify(items.find(x => x.id === 'deux')!.edits), /English: ICAO level 5/); assert.match(JSON.stringify(items.find(x => x.id === 'un')!.edits), /Anglais : niveau 5/)
})
test('un choix reçu du navigateur est nettoyé', () => {
  assert.deepEqual(cleanPatch({ cv: 'autre', taken: { s0: true, '__proto__x y': true, s1: 'oui' }, texts: { s0: 'a', s1: 3 }, phrase: 'x'.repeat(3000), seen: 'oui' }), { taken: { s0: true }, texts: { s0: 'a' }, phrase: 'x'.repeat(1500) }); assert.deepEqual(cleanPatch(null), {})
})
