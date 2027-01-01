import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Cv } from '../lib/cv'
import { cvLanguage, readCvLayout } from '../lib/cv-read'
import { pdfRead, readCv } from '../lib/extract'
import { makeCv } from '../lib/make'
import { cvPdf } from '../lib/pdf'
import { MODELS, baseStyle, type Model } from '../lib/style'
import { emptyProfile } from '../lib/types'
import { pilot } from './fixture'

const read = async (name: string) => { const r = await pdfRead(readFileSync(`tests/cv/${name}.pdf`)); return readCvLayout(r.lines, r.text, emptyProfile) }
const body = (cv: Cv, t: RegExp) => cv.sections.find(s => t.test(s.title))?.body ?? ''

test('CV sur une colonne : titres, puces, lignes coupées et dates à droite', async () => {
  const cv = await read('mot')
  assert.equal(cv.headline, 'Pilote professionnel CPL(A) IR/ME'); assert.equal(cv.lang, 'fr'); assert.match(cv.summary, /^Jeune pilote.*commandants expérimentés\.$/)
  assert.deepEqual(cv.sections.map(s => s.title), ['Expérience professionnelle', 'Formation aéronautique', 'Heures de vol', 'Langues', "Centres d'intérêt"])
  assert.match(body(cv, /Exp/), /^Instructeur FI\(A\), Aéroclub du Midi, Toulouse \| 2025 - aujourd'hui\n- Formation de douze élèves .* progression de chacun\n- Préparation/); assert.match(body(cv, /Heures/), /^Total : 412 h\nCommandant de bord : 280 h/)
  assert.ok(!JSON.stringify(cv).includes('hugo.bernard'), 'les coordonnées viennent du profil')
})
test('CV à deux colonnes : chaque section garde son contenu, la colonne étroite est marquée', async () => {
  const cv = await read('canva')
  assert.equal(cv.headline, 'Copilote, CPL IR/ME'); assert.match(cv.summary, /^Passionnée/)
  assert.deepEqual(cv.sections.map(s => [s.title, !!s.side]), [['Expériences', false], ['Formation', false], ['Heures de vol', false], ['Licences', true], ['Langues', true], ['Loisirs', true]])
  assert.equal(body(cv, /Loisirs/), 'Escalade, piano'); assert.match(body(cv, /Exp/), /terrain court\nServeuse\n/)
})
test('CV américain et CV Europass', async () => {
  const us = await read('us'); assert.equal(us.lang, 'en'); assert.match(us.summary, /SkyWest/); assert.match(body(us, /Flight time/), /Total Time: 1,215/); assert.match(body(us, /Certificates/), /^- Commercial Pilot/); assert.ok(body(us, /Awards/))
  const eu = await read('europass'); assert.equal(eu.headline, 'First Officer ATR 72'); assert.match(body(eu, /Work/), /^First Officer ATR 72-600 \| 2023 - Present/); assert.equal(body(eu, /Education/), 'Integrated ATPL, Professional Aviation, Bologna | 2019 - 2021')
})
test('un CV créé par le site se relit sans rien perdre, dans ses cinq modèles', async () => {
  const cv = makeCv(pilot, 'fr', { headline: '', summary: '', sections: [{ title: 'Expérience', body: 'Instructeur, Aéroclub | 2025 à 2026\n- Accueil des élèves' }, { title: 'Formation', body: 'ATPL intégré, Lyon | 2023 à 2025' }] })
  for (const model of Object.keys(MODELS) as Model[]) {
    const r = await pdfRead(await cvPdf(cv, pilot, { ...baseStyle, model })), back = readCvLayout(r.lines, r.text, pilot), all = JSON.stringify(back)
    for (const s of cv.sections.filter(s => s.body)) assert.ok(back.sections.some(x => x.title.toLowerCase().replace(/[’']/g, '') === s.title.toLowerCase().replace(/[’']/g, '')), `${model} : ${s.title} absent de ${back.sections.map(x => x.title)}`)
    for (const w of ['Instructeur, Aéroclub', 'ATPL intégré, Lyon']) assert.ok(all.includes(w), `${model} : ${w}`)
  }
  assert.equal(cvLanguage('Pilot with 200 hours and the following training'), 'en')
})

test('le nom est trouvé où qu’il soit écrit sur la page', async () => {
  const name = async (f: string) => { const r = await pdfRead(readFileSync(`tests/cv/${f}.pdf`)), p = readCv(r.text, r.lines); return `${p.firstName} ${p.lastName}` }
  assert.deepEqual(await Promise.all(['mot', 'canva', 'us', 'europass'].map(name)), ['Hugo Bernard', 'Léa Petit', 'John Miller', 'Marco Rossi'])
  const cell = (text: string, s: number, y: number) => [{ x: 10, w: 80, text, s, y }], lines = [cell('C A M I L L E', 24, 800), cell('D U R A N D', 24, 770), cell('Pilote de ligne', 12, 750), ...Array.from({ length: 9 }, (_, i) => cell(`ligne ${i}`, 10, 700 - i * 12))]
  const p = readCv(lines.flat().map(c => c.text).join('\n'), lines); assert.equal(`${p.firstName} ${p.lastName}`, 'Camille Durand')
})
