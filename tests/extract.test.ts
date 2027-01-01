import assert from 'node:assert/strict'
import { test } from 'node:test'
import { letterPdf } from '../lib/pdf'
import { classify, mergeProfile, pdfText, readCv, sniff } from '../lib/extract'
import { emptyProfile } from '../lib/types'

test('les pièces sont rangées par nom puis par contenu', () => {
  const names = { 'CV_Lea_Martin.pdf': 'cv', 'lettre-motivation.pdf': 'lettre', 'Class 1 medical.pdf': 'medical', 'APS_MCC_certificate.pdf': 'mcc', 'logbook-2026.pdf': 'carnet', 'Licence FCL.jpg': 'licence', 'passeport.png': 'passeport', 'type-rating-A320.pdf': 'qualification', 'casier_judiciaire.pdf': 'casier', 'attestation-heures.pdf': 'heures', 'IMG_2231.jpg': 'autre' }
  for (const [n, k] of Object.entries(names)) assert.equal(classify(n, ''), k, n)
  const cv = 'JOHN DOE john@example.com\nFLIGHT TIME Total 1500\nCERTIFICATES ATP, First Class Medical Certificate\nEDUCATION\nLANGUAGES'
  assert.equal(classify('john.pdf', cv), 'cv')
  assert.equal(classify('scan.pdf', 'MEDICAL CERTIFICATE CLASS 1'), 'medical')
})
test('un CV PDF remplit le profil', async () => {
  const pdf = await letterPdf('Léa Martin\nlea@example.com\n+33 6 12 34 56 78\nCPL(A) EASA, ME/IR, ATPL théorique\nAPS MCC, UPRT avancé\nFormation intégrée\nTotal : 1 205 h\nPIC : 75 h\nAnglais OACI niveau 5')
  assert.equal(sniff(pdf), 'application/pdf')
  const r = readCv(await pdfText(pdf))
  assert.deepEqual(r, { firstName: 'Léa', lastName: 'Martin', email: 'lea@example.com', phone: '+33 6 12 34 56 78', totalHours: 1205, picHours: 75, licences: [{ type: 'CPL', authority: 'EASA' }], ir: 'me', atplTheory: true, uprt: true, mcc: 'aps', training: 'integrated', languages: { en: 5 } })
})
test('une saisie du candidat n’est jamais écrasée', () => {
  const { profile, filled } = mergeProfile({ ...emptyProfile, totalHours: 210, ir: 'se' }, { totalHours: 180, ir: 'me', picHours: 80 })
  assert.equal(profile.totalHours, 210); assert.equal(profile.ir, 'se'); assert.deepEqual(filled, ['picHours'])
})
test('un faux PDF est refusé', () => assert.equal(sniff(Buffer.from('<html>')), null))
