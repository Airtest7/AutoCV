import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { parseCv, type Cv } from '../lib/cv'
import { cvPdf } from '../lib/pdf'
import { pdfText } from '../lib/extract'
import { offerById } from '../lib/offers'
import { inventedNumbers, tailor, TailorError } from '../lib/tailor'
import { pilot } from './fixture'

const RAW = 'Léa Martin\nPilote professionnelle, CPL EASA\nlea@example.com\n+33 6 00 00 00 00\nProfil\nJeune pilote rigoureuse.\nExpérience\n• Instructrice assistante, 2025\n• 205 h de vol\nFormation\nATPL intégré, 2024'
const CV: Cv = parseCv(RAW, pilot)

test('un CV est découpé en sections sans perdre de texte', () => {
  assert.deepEqual(CV, { headline: 'Pilote professionnelle, CPL EASA', summary: 'Jeune pilote rigoureuse.', sections: [{ title: 'Expérience', body: '- Instructrice assistante, 2025\n- 205 h de vol' }, { title: 'Formation', body: 'ATPL intégré, 2024' }] })
})
test('un CV sans titre reconnu garde tout son contenu', () => {
  const c = parseCv('Jean Test\nBlabla long texte sur une ligne qui dépasse largement la limite des quatre-vingt-dix caractères autorisés.\nAutre ligne', pilot)
  assert.match(c.sections[0].body, /Blabla/); assert.match(c.sections[0].body, /Autre ligne/)
})
test('le PDF contient le nom, les sections et les puces', async () => {
  const t = await pdfText(await cvPdf(CV, pilot))
  for (const s of ['Léa Martin', 'Expérience', '205 h de vol', 'Lyon, France']) assert.ok(t.includes(s), s)
})
test('un nombre inventé est repéré, pas une autre écriture du même', () => {
  assert.deepEqual(inventedNumbers('1,205 hours, level 5, 300 h', '1 205 h, niveau 5'), ['300'])
})
test('proposition de l’IA : données envoyées, alerte et erreurs', async () => {
  let sent: any, reply: any = {}
  const s = createServer(async (q, r) => { const b: Buffer[] = []; for await (const c of q) b.push(c as Buffer); sent = JSON.parse(Buffer.concat(b).toString()); r.setHeader('Content-Type', 'application/json').end(JSON.stringify(reply)) })
  await new Promise<void>(r => s.listen(0, '127.0.0.1', r))
  Object.assign(process.env, { ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: `http://127.0.0.1:${(s.address() as AddressInfo).port}` })
  const say = (out: unknown, stop_reason = 'end_turn') => { reply = { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason, content: [{ type: 'text', text: JSON.stringify(out) }], usage: { input_tokens: 1, output_tokens: 1 } } }
  const run = () => tailor(offerById('condor-a32x')!, pilot, CV, 'Dear Sir', ['IR/ME'])
  say({ cv: { ...CV, summary: '205 hours and 450 landings' }, letter: 'Dear Condor', changes: ['Résumé raccourci.'] })
  const p = await run()
  assert.equal(p.letter, 'Dear Condor'); assert.match(p.warnings[0], /450/); assert.doesNotMatch(p.warnings[0], /205/)
  const body = JSON.stringify(sent)
  assert.ok(body.includes('Condor')); for (const secret of [pilot.email, pilot.phone, pilot.birthDate]) assert.ok(!body.includes(secret), secret)
  say({}, 'refusal'); await assert.rejects(run, TailorError)
  say({ cv: {}, letter: '', changes: [] }); await assert.rejects(run, TailorError)
  s.close()
})
