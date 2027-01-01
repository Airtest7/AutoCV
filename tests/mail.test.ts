import assert from 'node:assert/strict'
import test from 'node:test'
import { baseMail, fillMail, mailFor, mailLines, modelMails } from '../lib/mail'
import { attachedLine, copyChoices, findLine, lineText, promised, refresh, setDocs, setLine, setPart, type Line, type Mail } from '../lib/mail-parts'
import { emptyProfile, type DocKind, type Offer, type Profile } from '../lib/types'

const p: Profile = { ...emptyProfile, firstName: 'Léa', lastName: 'Martin', phone: '06 12 34 56 78', licences: [{ type: 'CPL', authority: 'EASA' }], ir: 'me', atplTheory: true, mcc: 'aps', totalHours: 1212.5, picHours: 102, totals: { me: 32.25, se: 180 }, extras: { night: 12 }, ratings: ['night', 'fi'], types: [{ name: 'A320', cs: '25', pic: null, sic: 350, last: '', valid: true }], medical: { cls: '1', expires: '2027-09-14', expiresSingle: '', limits: ['OML', 'VDL'] }, languages: { en: 5, fr: 6 }, available: '2027-02-01', relocate: true, nationalities: ['FR'], city: 'Toulouse, Blagnac', country: 'FR' }
const fr = mailLines(p, 'fr'), en = mailLines(p, 'en'), at = (l: Line[], k: string) => l.find(x => x.key === k)!, start = () => fillMail(baseMail({}, 'fr'), p, 'Air Test')
const row = (m: Mail, head: string) => m.body.split('\n').find(r => r.startsWith(head))

test('une ligne cochée se met après l’introduction, dans le même ordre, et se retire sans trace', () => {
  const a = setLine(setLine(setLine(start(), at(fr, 'phone'), fr, true), at(fr, 'licence'), fr, true), at(fr, 'hours'), fr, true), rows = a.body.split('\n'), i = rows.findIndex(r => r.startsWith('Licence'))
  assert.match(rows[i], /^Licence : CPL\(A\) EASA, IR\/ME, ATPL théorique, APS MCC$/); assert.match(rows[i + 1], /^Expérience : 1\s212,5 h de vol au total, 102 h commandant de bord/); assert.match(rows[i + 2], /^Téléphone : 06/); assert.equal(rows[i - 1], ''); assert.match(rows[i - 2], /Air Test/)
  let b = a; for (const k of ['licence', 'hours', 'phone']) b = setLine(b, at(fr, k), fr, false)
  assert.equal(b.body, start().body)
})
test('le candidat choisit chaque type d’heures, et ses ajouts restent', () => {
  let m = setLine(start(), at(fr, 'hours'), fr, true); const l = at(fr, 'hours')
  assert.ok(!row(m, 'Expérience')!.includes('monomoteur')) // proposé, pas mis d'office
  m = setPart(m, l, fr, 'pic', false); m = setPart(m, l, fr, 'se', true); assert.match(row(m, 'Expérience')!, /au total, 350 h en multimoteur, 12 h de nuit, 180 h en monomoteur$/)
  m = { ...m, body: m.body.replace('de nuit', 'de nuit, dont 3 h au Cap') } // mot du candidat
  m = setPart(m, l, fr, 'total', false); assert.match(row(m, 'Expérience')!, /^Expérience : 350 h en multimoteur, 12 h de nuit, 180 h en monomoteur, dont 3 h au Cap$/)
  let only = setPart(start(), l, fr, 'me', true); assert.equal(row(only, 'Expérience'), 'Expérience : 350 h en multimoteur'); only = setPart(only, l, fr, 'me', false); assert.equal(only.body, start().body)
})
test('un profil qui a changé est signalé, et ne se met à jour que si on le demande', () => {
  const m = setLine(setLine(start(), at(fr, 'hours'), fr, true), at(fr, 'phone'), fr, true), next = mailLines({ ...p, totalHours: 1230, phone: '07 00 00 00 00' }, 'fr')
  assert.equal(findLine(m.body, at(fr, 'hours'))!.stale, false); assert.ok(findLine(m.body, at(next, 'hours'))!.stale); assert.ok(findLine(m.body, at(next, 'phone'))!.stale)
  const touched = setPart(m, at(next, 'hours'), next, 'night', false); assert.match(row(touched, 'Expérience')!, /1\s212,5 h/)
  const fixed = refresh(refresh(touched, at(next, 'hours'), next), at(next, 'phone'), next); assert.match(row(fixed, 'Expérience')!, /1\s230 h de vol au total/); assert.ok(!row(fixed, 'Expérience')!.includes('nuit')); assert.equal(row(fixed, 'Téléphone'), 'Téléphone : 07 00 00 00 00')
})
test('la phrase des pièces jointes suit les cases', () => {
  const m = start(), say = (docs: DocKind[], n = 0) => setDocs(m, docs, Array.from({ length: n }, (_, i) => `f${i}`), 'fr').body
  assert.match(say(['cv']), /Vous trouverez mon CV en pièce jointe\./); assert.match(say(['lettre', 'cv', 'licence']), /mon CV, ma lettre de motivation et ma licence en pièces jointes\./); assert.match(say(['cv'], 2), /mon CV et 2 autres documents en pièces jointes\./)
  const none = setDocs(m, [], [], 'fr'); assert.ok(!/pièce/.test(none.body)); assert.match(none.body, /chez Air Test\.\n\nJe reste/); assert.equal(setDocs(none, ['cv', 'lettre'], [], 'fr').body, m.body)
  // Toutes les combinaisons se reconnaissent, dans les deux langues.
  const kinds: DocKind[] = ['cv', 'lettre', 'licence', 'medical', 'carnet', 'mcc', 'uprt', 'atpl', 'passeport', 'ecole', 'anglais', 'diplome', 'heures', 'qualification', 'incident', 'recommandation', 'travail', 'casier', 'photo']
  for (const l of ['fr', 'en'] as const) for (const k of kinds) for (const list of [[k], ['cv', k], ['cv', 'lettre', 'licence', 'carnet', 'medical', k]] as DocKind[][]) for (const n of [0, 1, 3]) { const d = [...new Set(list)], x = setDocs({ subject: 's', body: 'A.\n\nB.\n\nC.', docs: [], files: [] }, d, Array(n).fill('f'), l); assert.ok(x.body.includes(attachedLine(d, n, l)), attachedLine(d, n, l)); assert.equal(setDocs(x, [], [], l).body, 'A.\n\nB.\n\nC.', x.body) }
  assert.equal(attachedLine(['cv', 'lettre'], 0, 'en'), 'My CV and cover letter are attached.'); assert.equal(attachedLine([], 1, 'en'), 'One document is attached.'); assert.equal(attachedLine(['cv'], 1, 'en'), 'My CV and another document are attached.')
  const own: Mail = { subject: 's', body: 'Bonjour,\n\nVous trouverez tout ce qu’il faut en pièces jointes, dont ma lettre de motivation.\n\nLéa', docs: ['cv', 'lettre'] }, less = setDocs(own, ['cv'], [], 'fr')
  assert.equal(less.body, own.body); assert.deepEqual(promised(less), ['lettre']); assert.deepEqual(promised(setDocs(m, ['lettre'], [], 'fr')), [])
})
test('les cases valent dans les deux langues, et les phrases du candidat restent', () => {
  let m = setLine(setLine(start(), at(fr, 'medical'), fr, true), at(fr, 'available'), fr, true); m = setPart(m, at(fr, 'medical'), fr, 'limits', false); m = setDocs(m, ['cv', 'licence'], ['x'], 'fr')
  const mine = { ...baseMail({}, 'en'), body: baseMail({}, 'en').body.replace('I am available', 'I love the islands. I am available') }, out = copyChoices(m, fr, mine, en, 'en')
  assert.match(out.body, /Medical: Class 1, valid until 14 Sept? 2027\n/); assert.match(out.body, /Availability: from 1 Feb 2027, willing to relocate/); assert.match(out.body, /My CV, licence and another document are attached\./); assert.match(out.body, /I love the islands/); assert.deepEqual(out.files, ['x'])
  assert.equal(copyChoices(baseMail({}, 'fr'), fr, out, en, 'en').body, mine.body)
})
test('en anglais, aucun mot français ne reste dans les lignes', () => {
  const all = en.map(lineText).join('\n'); assert.ok(!/[éèà]|vol |terre|niveau|valide/i.test(all), all); assert.match(all, /Ratings: A320, 350 h on A320, Night, FI/); assert.match(all, /Languages: English level 5, French level 6/); assert.match(all, /Nationality: France/)
  assert.equal(lineText(at(fr, 'base')), 'Ville : Toulouse Blagnac, France')
})
test('une pièce demandée par l’annonce est jointe et annoncée, un modèle garde la place du nom', () => {
  const o = { id: 'x', airline: 'Air $& Test', country: 'FR', documents: ['licence'] } as unknown as Offer, m = mailFor({}, o, p)
  assert.deepEqual(m.docs, ['cv', 'lettre', 'licence']); assert.match(m.body, /chez Air \$& Test\. Vous trouverez mon CV, ma lettre de motivation et ma licence en pièces jointes\./)
  const models = modelMails({}, p); assert.match(models.fr.body, /\{compagnie\}/); assert.match(models.en.body, /\{company\}[\s\S]*Léa Martin$/); assert.match(modelMails({}, emptyProfile).en.body, /\{prenom\}/)
  // Un modèle enregistré avant cette version, avec ses anciennes lignes, est encore reconnu.
  const old = { subject: 's', body: "Bonjour,\n\nVoici.\n\nCertificat médical classe 1, valide jusqu'au 14/09/2027 (OML, VDL)\nDisponible à partir du 01/02/2027, mobile partout\n\nLéa", docs: [] as DocKind[] }
  assert.ok(findLine(old.body, at(fr, 'medical')) && findLine(old.body, at(fr, 'available'))); assert.equal(setLine(setLine(old, at(fr, 'medical'), fr, false), at(fr, 'available'), fr, false).body, 'Bonjour,\n\nVoici.\n\nLéa')
})
