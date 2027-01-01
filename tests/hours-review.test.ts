import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { forgetHours, hourAt, hourLabel, openNotes, placeNote } from '../lib/hour-paths'
import { readHoursOf, textLines } from '../lib/hours'
import { emptyProfile, type Profile } from '../lib/types'

test('un nombre mal rangé change de case, une heure saisie ailleurs reste', () => {
  const src = { name: 'cv.pdf', kind: 'cv' as const }, p: Profile = { ...emptyProfile, totalHours: 205, extras: { night: 120, ifr: 40 }, sources: { totalHours: src, 'extras.night': src } }
  const a = placeNote(p, { line: 'Nuit 120', n: 120, path: 'extras.night' }, 'extras.xc')
  assert.equal(a.profile.extras.night, undefined); assert.equal(a.profile.extras.xc, 120); assert.equal(a.profile.sources['extras.night'], undefined); assert.equal(a.note.ok, true)
  // La case contient autre chose que le nombre déplacé : on n'y touche pas.
  assert.equal(placeNote(p, { line: 'x', n: 50, path: 'extras.night' }, 'rien').profile.extras.night, 120)
  const row = placeNote(p, { line: 'SEP CDB 70', n: 70, path: null }, 'hours.sep.pic'); assert.equal(hourAt(row.profile, 'hours.sep.pic'), 70)
  assert.equal(placeNote(row.profile, { line: 'SEP CDB 70', n: 70, path: 'hours.sep.pic' }, 'rien').profile.hours.sep, undefined)
  // Relire une pièce efface sa lecture précédente, pas ce que le candidat a saisi ou confirmé.
  const f = forgetHours(p, src); assert.equal(f.totalHours, null); assert.equal(f.extras.night, undefined); assert.equal(f.extras.ifr, 40)
  assert.equal(hourLabel('extras.night', 'en'), 'Night'); assert.equal(hourLabel('hours.sep.pic', 'fr'), 'SEP, CDB')
})
test('ce qui est ambigu est demandé, avec la ligne du CV', () => {
  const { notes } = readHoursOf(textLines('Flight experience\nTotal time: 205 h\nTotal time: 210 h\nPIC 70 h\nFlying 45 h')), { asks, twice } = openNotes(notes)
  assert.equal(twice.length, 1); assert.equal(twice[0][0], 'totalHours'); assert.deepEqual(twice[0][1].map(x => x.note.n).sort(), [205, 210])
  assert.ok(asks.every(a => a.note.line.length > 0))
})
test('une pièce lue par une version précédente est relue une fois', async () => {
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'relu-'))
  const db = await import('../lib/db'), { learn } = await import('../lib/intake'), { HOURS_READ } = await import('../lib/hours')
  const u = 'u1'; db.db().prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(u, 'a@b.co', 'x', JSON.stringify(emptyProfile), '2027-01-01'); const id = db.addDoc(u, { kind: 'carnet', filename: 'c.pdf', mime: 'application/pdf' }, Buffer.from('x'))
  db.requestRead(u, id, 'local'); db.finishRead(id, 'done', 1)
  db.editProfile(u, p => ({ ...p, totalHours: 205, extras: { night: 120 }, sources: { totalHours: { name: 'c.pdf', kind: 'carnet' }, 'extras.night': { name: 'c.pdf', kind: 'carnet' } } }))
  db.rereadHours(HOURS_READ); assert.equal(db.getReads(u)[id].status, 'queued')
  const text = 'Total time 205 h\nNight landings 120\nPIC 70 h'; learn(u, db.listDocs(u)[0], 'carnet', text, textLines(text), false); db.finishRead(id, 'done', 1)
  const p = db.getProfile(u); assert.equal(p.extras.night, undefined); assert.equal(p.picHours, 70); assert.ok(db.listDocs(u)[0].info!.notes!.length >= 2)
  db.rereadHours(HOURS_READ); assert.equal(db.getReads(u)[id].status, 'done')
  // Le contenu d'un CV déjà lu est refait, sauf si le candidat l'a modifié dans le site.
  const old = { headline: 'Ancienne lecture', summary: '', sections: [] }, cv = db.addDoc(u, { kind: 'cv', filename: 'cv.pdf', mime: 'application/pdf' }, Buffer.from('x')); db.requestRead(u, cv, 'local'); db.finishRead(cv, 'done', 1)
  db.saveCv(u, '', old); db.rereadHours(HOURS_READ); assert.equal(db.getCvs(u)[''], undefined)
  db.addDoc(u, { kind: 'cv', filename: 'CV.pdf', mime: 'application/pdf', made: true }, Buffer.from('x')); db.saveCv(u, '', old); db.rereadHours(HOURS_READ); assert.equal(db.getCvs(u)[''].headline, 'Ancienne lecture')
})
