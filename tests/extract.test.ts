import assert from 'node:assert/strict'
import { test } from 'node:test'
import { letterPdf } from '../lib/pdf'
import { mergeProfile, pdfText, readCv, sniff } from '../lib/extract'
import { groupPages, readMrz, recognize } from '../lib/recognize'
import { emptyProfile } from '../lib/types'

test('les pièces sont rangées par nom puis par contenu', () => {
  const names = { 'CV_Lea_Martin.pdf': 'cv', 'lettre-motivation.pdf': 'lettre', 'Class 1 medical.pdf': 'medical', 'APS_MCC_certificate.pdf': 'mcc', 'logbook-2026.pdf': 'carnet', 'Licence FCL.jpg': 'licence', 'passeport.png': 'passeport', 'type-rating-A320.pdf': 'qualification', 'casier_judiciaire.pdf': 'casier', 'attestation-heures.pdf': 'heures', 'IMG_2231.jpg': 'autre' }
  for (const [n, k] of Object.entries(names)) assert.equal(recognize(n, '').kind, k, n)
  const cv = 'JOHN DOE john@example.com\nFLIGHT TIME Total 1500\nCERTIFICATES ATP, First Class Medical Certificate\nEDUCATION\nLANGUAGES'
  assert.equal(recognize('john.pdf', cv).kind, 'cv')
  assert.equal(recognize('scan.pdf', 'MEDICAL CERTIFICATE CLASS 1').kind, 'medical')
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

const MEDICAL = `EUROPEAN UNION
Medical certificate pertaining to a Part-FCL licence
Class 1 / Class 2 / LAPL
IV Last and first name of holder: MARTIN Léa
XIII Limitations: VDL OML
Expiry date of this certificate: Class 1 single-pilot commercial operations carrying passengers 12/03/2027
Class 1 12/09/2027 Class 2 12/09/2031 LAPL 12/09/2031
Date of medical examination 12/09/2026`
const PASSPORT = `RÉPUBLIQUE FRANÇAISE PASSEPORT
P<FRAMARTIN<<LEA<MARIE<<<<<<<<<<<<<<<<<<<<<<
20AB123458FRA9807040F3005121<<<<<<<<<<<<<<04`
const LICENCE = 'FLIGHT CREW LICENCE Part-FCL\nI State of issue: FRANCE\nII CPL(A) EASA\nXII Ratings, certificates and privileges\nMEP land, IR(A) ME'
test('le contenu passe avant un nom trompeur', () => {
  assert.equal(recognize('scan licence.pdf', MEDICAL).kind, 'medical')
  assert.equal(recognize('IMG_0042.jpg', LICENCE).kind, 'licence')
  assert.equal(recognize('IMG_0042.jpg', PASSPORT).kind, 'passeport')
  assert.equal(recognize('doc.pdf', 'Certificate of completion. This is to certify that Léa Martin has completed the APS MCC course').kind, 'mcc')
  assert.equal(recognize('doc.pdf', 'Objet : candidature\nMadame, Monsieur, je suis titulaire d’une licence CPL(A) et d’un certificat médical de classe 1. Je souhaite rejoindre vos équipages et reste à votre disposition.').kind, 'lettre')
  assert.equal(recognize('doc.pdf', 'facture du garage, vidange et pneus').kind, 'autre')
})
test('un PDF qui réunit plusieurs pièces est découpé, un CV de deux pages reste entier', () => {
  assert.deepEqual(groupPages([MEDICAL, 'page verso sans titre', LICENCE, PASSPORT]), [{ kind: 'medical', pages: [1, 2] }, { kind: 'licence', pages: [3] }, { kind: 'passeport', pages: [4] }])
  const cv = ['LEA MARTIN lea@example.com\nProfile\nExperience\nFlight hours 210\nEducation\nLanguages', 'Licences: CPL(A), MEP IR. Medical class 1, OML. APS MCC completed 2026. Passport: French']
  assert.equal(groupPages(cv).length, 1)
})
test('la bande d’un passeport donne l’identité, et une lecture fausse ne donne rien', () => {
  assert.deepEqual(readMrz(PASSPORT), { passport: true, firstName: 'Lea Marie', lastName: 'Martin', birthDate: '1998-07-04', expires: '2030-05-12', nationality: 'FR' })
  assert.equal(readMrz(PASSPORT.replace('9807040', '9801040')), null)
})
test('les dates de validité d’un CV vont chacune à leur case', () => {
  const r = readCv('CPL(A) EASA\nIR/ME valide jusqu’au 30/06/2027\nATPL théorique, moyenne 91 %\nCertificat médical classe 1 valide jusqu’au 12/05/2027\nEnglish ICAO level 5, valid until 3 March 2029')
  assert.equal(r.irExpires, '2027-06-30'); assert.equal(r.medical?.expires, '2027-05-12'); assert.equal(r.atplAverage, 91); assert.equal(r.englishExpires, '2029-03-03')
  assert.equal(readCv('FAA Commercial Pilot\nFirst Class Medical, expires 04/07/2027').medical?.expires, '')
})
