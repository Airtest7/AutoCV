import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { pilot } from './fixture'

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'autocv-'))
const { addDoc, claimRead, db, getProfile, getReads, listDocs, readDoc, requestRead, saveCv, saveDesign, setDocKind } = await import('../lib/db')
const { readPiece } = await import('../agent/read')
const { stopReaders } = await import('../lib/ocr')
const { rejoin } = await import('../lib/intake')
const { pdfPages, pdfText } = await import('../lib/extract')
const { cvPdf, letterPdf } = await import('../lib/pdf')
const { baseStyle, cleanStyle, MODELS, FONTS } = await import('../lib/style')
const { makeCv, makeLetter, pointsOf } = await import('../lib/make')
const { baseLetter, fillLetter } = await import('../lib/letter')
const { orientation, upright } = await import('../lib/photo')
const sent = await import('../lib/render')
const { PDFDocument } = await import('pdf-lib')
const { createCanvas } = await import('@napi-rs/canvas')

db().prepare('INSERT INTO users VALUES (?,?,?,?,?)').run('u', pilot.email, 'x', JSON.stringify({ ...pilot, medical: { cls: null, expires: '', expiresSingle: '', limits: [] }, mcc: '' }), '')
after(async () => { await stopReaders(); db().close(); rmSync(process.env.DATA_DIR!, { recursive: true }) })

const scan = (lines: string[], turn = false) => {
  const c = createCanvas(turn ? 900 : 1200, turn ? 1200 : 900), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 1200)
  if (turn) { g.translate(900, 0); g.rotate(Math.PI / 2) }
  g.fillStyle = '#111'; g.font = '32px sans-serif'; lines.forEach((l, i) => g.fillText(l, 60, 90 + i * 70)); return c.toBuffer('image/png')
}
const MEDICAL = ['MEDICAL CERTIFICATE', 'pertaining to a Part-FCL licence', 'Limitations: VDL', 'Class 1 expiry date 12/09/2030', 'Date of medical examination: 12/09/2026'], MCC = ['CERTIFICATE OF COMPLETION', 'This is to certify that Lea MARTIN', 'has completed the APS MCC course', 'Multi-Crew Cooperation, FCL.735.A']

test('un scan qui réunit deux pièces est séparé, lu, puis remis en un seul fichier', async () => {
  const pdf = await PDFDocument.create(); for (const l of [MEDICAL, MCC]) { const img = await pdf.embedPng(scan(l)); pdf.addPage([600, 450]).drawImage(img, { x: 0, y: 0, width: 600, height: 450 }) }
  const id = addDoc('u', { kind: 'autre', filename: 'tout.pdf', mime: 'application/pdf' }, Buffer.from(await pdf.save()))
  requestRead('u', id, 'tri'); await readPiece(claimRead()!)
  const docs = listDocs('u'); assert.deepEqual(docs.map(d => [d.kind, d.part, d.filename]), [['medical', id, 'tout, p. 1.pdf'], ['mcc', id, 'tout, p. 2.pdf']])
  assert.equal(docs[0].info?.expires, '2030-09-12'); assert.deepEqual([docs[0].info?.cls, docs[0].info?.names], ['1', ['VDL']]); assert.ok(getReads('u')[docs[0].id].filled > 0)
  const p = getProfile('u'); assert.equal(p.medical.cls, '1'); assert.equal(p.medical.expires, '2030-09-12'); assert.equal(p.mcc, 'aps')
  await rejoin('intrus', id); assert.equal(listDocs('u').length, 2)
  await rejoin('u', id); const [one, ...rest] = listDocs('u'); assert.equal(rest.length, 0); assert.equal(one.filename, 'tout.pdf'); assert.equal((await pdfPages(readDoc('u', one.id)!.data)).length, 2)
})
test('une photo couchée est redressée, et le choix du candidat passe avant la lecture', async () => {
  const id = addDoc('u', { kind: 'autre', filename: 'IMG_1.png', mime: 'image/png' }, scan(MCC, true)); requestRead('u', id, 'tri'); await readPiece(claimRead()!)
  assert.equal(listDocs('u').find(d => d.id === id)!.kind, 'mcc')
  const other = addDoc('u', { kind: 'autre', filename: 'IMG_2.png', mime: 'image/png' }, scan(MCC)); requestRead('u', other, 'tri'); const run = readPiece(claimRead()!); setDocKind('u', other, 'diplome'); await run
  assert.equal(listDocs('u').find(d => d.id === other)!.kind, 'diplome')
})
test('chaque modèle et chaque police donnent un PDF lisible d’une page, en français et en anglais', async () => {
  const fonts = Object.keys(FONTS) as (keyof typeof FONTS)[]
  for (const [i, model] of (Object.keys(MODELS) as (keyof typeof MODELS)[]).entries()) for (const lang of ['fr', 'en'] as const) {
    const style = { ...baseStyle, model, font: fonts[(i + (lang === 'en' ? 3 : 0)) % fonts.length] }, cv = await cvPdf(makeCv(pilot, lang, null), pilot, style), text = await pdfText(cv)
    assert.match(text, /Martin/i, model); assert.match(text, /205/, model); assert.equal((await pdfPages(cv)).length, 1, model)
    assert.match(text, lang === 'fr' ? /Français( :)? *\n? *niveau 6/ : /French:? *\n? *ICAO level 6/, `${model} ${text}`)
    const letter = await pdfText(await letterPdf(fillLetter(baseLetter({}, lang, pilot), pilot, lang, { compagnie: 'Air Exemple', poste: 'Copilote' }), pilot, style)); assert.match(letter, /Air Exemple/); assert.doesNotMatch(letter, /[{}]/)
  }
})
test('un style abîmé revient à des valeurs sûres', () => {
  assert.deepEqual(cleanStyle({ model: 'x', font: '../..', color: 'red', size: 900, margin: -4, paper: 'a3' }), { ...baseStyle, size: 13, margin: 28 })
})
test('la lettre créée ne cite que des faits du profil', () => {
  const full = makeLetter(pilot, 'fr', { tone: 'sobre', points: pointsOf(pilot) }); assert.match(full, /205 heures/); assert.match(full, /APS MCC/)
  const bare = makeLetter({ ...pilot, licences: [], totalHours: null, picHours: null, mcc: '', training: '', languages: {}, atplTheory: null, uprt: null, ir: '' } as never, 'fr', { tone: 'direct', points: [] }); assert.doesNotMatch(bare, /acquis|heures|licence/); assert.match(bare, /\{compagnie\}/)
})
test('un CV créé ici suit le profil à chaque envoi', async () => {
  saveDesign('u', 'cv', { ...baseStyle, model: 'bandeau' }); const cv = makeCv(getProfile('u'), 'fr', null); saveCv('u', '', cv)
  const id = addDoc('u', { kind: 'cv', filename: 'CV.pdf', mime: 'application/pdf', made: true }, await sent.renderCv('u', cv)), p = getProfile('u')
  db().prepare('UPDATE users SET profile = ? WHERE id = ?').run(JSON.stringify({ ...p, totalHours: 1234 }), 'u')
  assert.match(await pdfText((await sent.readPiece('u', id))!.data), /1\s?234/)
})
test('l’orientation notée par un téléphone est respectée', async () => {
  const c = createCanvas(40, 20), jpg = c.toBuffer('image/jpeg'), exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex')
  const turned = Buffer.concat([jpg.subarray(0, 2), exif, jpg.subarray(2)]); assert.equal(orientation(jpg), 1); assert.equal(orientation(turned), 6)
  const { loadImage } = await import('@napi-rs/canvas'), out = await loadImage(await upright(turned, 6, 100)); assert.deepEqual([out.width, out.height], [20, 40])
})
