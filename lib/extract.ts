import { extractText, getDocumentProxy } from 'unpdf'
import type { DocKind, Profile } from './types'

export async function pdfText(data: Buffer) {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(data))
    return (await extractText(pdf, { mergePages: true })).text
  } catch { return '' }
}

/** Type réel du fichier d'après ses premiers octets, quel que soit son nom. */
export function sniff(d: Buffer) {
  if (d.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf'
  if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return 'image/jpeg'
  if (d.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  return null
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const NAME_RULES: [DocKind, RegExp][] = [
  ['incident', /incident|accident/], ['casier', /casier|criminal|police (check|certificate)/], ['travail', /\bvisa\b|permis de travail|work permit|titre de sejour/],
  ['qualification', /type rating|qualification de type/], ['heures', /attestation.*heures|hours? (certificate|statement)/], ['photo', /photo d ?identite|passport photo|\bportrait\b/],
  ['recommandation', /recommand|recommend|reference/], ['lettre', /motivation|cover|\blm\b|lettre/], ['ecole', /school|ecole|head of training|\bht\b.*report|rapport|training report/],
  ['cv', /\bcv\b|curriculum|resume/], ['medical', /medical|\bmed\b|classe? ?1|class ?1/], ['uprt', /uprt/], ['mcc', /\bmcc\b|\baps\b|\bjoc\b/],
  ['carnet', /carnet|log ?book/], ['atpl', /atpl/], ['anglais', /toeic|toefl|ielts|fcl ?055|english|anglais|\belp\b/], ['passeport', /passe?port/],
  ['diplome', /diplome|degree|\bbac\b|bachelor|master/], ['licence', /licen[cs]e|\bcpl\b|\bfcl\b/],
]
const TEXT_RULES: [DocKind, RegExp][] = [
  ['lettre', /(madame|monsieur|dear (sir|madam|hiring|recruit))[\s\S]{100,}(sinceres|cordialement|sincerely|regards|disposition)/],
  ['medical', /medical certificate|certificat medical/], ['uprt', /upset prevention/], ['mcc', /certificate[\s\S]{0,200}multi.?crew cooperation/],
  ['cv', /experience[\s\S]*(formation|education|competences|skills)|(formation|education)[\s\S]*experience/], ['passeport', /passport|passeport/],
  ['atpl', /air law[\s\S]*meteorology/], ['licence', /flight crew licen[cs]e|licence de pilote/],
]
export function classify(filename: string, text: string): DocKind {
  const name = plain(filename).replace(/\.\w+$/, '').replace(/[_\-.]+/g, ' ')
  return NAME_RULES.find(([, r]) => r.test(name))?.[0] ?? TEXT_RULES.find(([, r]) => r.test(plain(text)))?.[0] ?? 'autre'
}

/** Lit dans un CV ce qui est écrit noir sur blanc. Ne déduit jamais une réponse négative. */
export function readCv(raw: string): Partial<Profile> {
  const t = plain(raw).replace(/[ \t\u00a0\u202f]+/g, ' ')
  const out: Partial<Profile> = {}
  const num = (r: RegExp) => { const m = t.match(r); return m ? Number(m[1].replace(/[ .,](?=\d{3}\b)/g, '').replace(/[.,]\d+$/, '')) : null }
  const email = raw.match(/[\w.+-]+@[\w-]+\.[\w.-]+\w/)?.[0]; if (email) out.email = email
  const phone = raw.match(/\+\d[\d ().-]{7,17}\d|\b0\d(?:[ .-]?\d{2}){4}\b/)?.[0]; if (phone) out.phone = phone.trim()
  const N = String.raw`(\d{1,2}[ .,]\d{3}|\d{2,5})`, H = String.raw` ?(?:h\b|hrs?\b|heures?\b|hours?\b)`
  const total = num(new RegExp(String.raw`(?:total(?:es?)?(?: (?:time|flight time|flight hours|hours|heures|de vol))*|heures de vol|flight hours) ?:? ?${N}`)) ?? num(new RegExp(`${N}${H} (?:de vol|total|au total|of flight)`))
  if (total) out.totalHours = total
  const pic = num(new RegExp(String.raw`(?:\bpic\b|\bcdb\b|commandant de bord|pilot in command) ?(?:time|hours)? ?:? ?${N}`)) ?? num(new RegExp(`${N}${H} (?:de |en |as |of )?(?:pic|cdb|commandant de bord)`))
  if (pic) out.picHours = pic
  const type = /\batpl\b(?! ?\(?(?:a\))? ?(?:theor|frozen|gele))(?<!frozen atpl)/.test(t) && !/\bcpl\b/.test(t) ? 'ATPL' : /\bcpl\b/.test(t) ? 'CPL' : /\bmpl\b/.test(t) ? 'MPL' : null
  const authority = /\beasa\b/.test(t) ? 'EASA' : /\buk caa\b/.test(t) ? 'UK CAA' : /\bfaa\b/.test(t) ? 'FAA' : /\bcasa\b/.test(t) ? 'CASA' : null
  if (type && authority) out.licences = [{ type, authority }]
  if (/\b(me ?\/? ?ir|ir ?\/? ?me|ir ?\/? ?mep?)\b|multi.?engine instrument/.test(t)) out.meIr = true
  if (/atpl ?(\(a\) )?(theor|frozen|gele)|frozen atpl|atpl gele/.test(t)) out.atplTheory = true
  if (/\buprt\b/.test(t)) out.uprt = true
  if (/\baps\b/.test(t)) out.mcc = 'aps'; else if (/\bmcc\b/.test(t)) out.mcc = 'mcc'
  if (/(medical|medecin)[^\n]{0,20}class(e)? ?1|class(e)? ?1[^\n]{0,20}medical/.test(t)) out.medical1 = true
  if (/\b(integrated|integree?)\b/.test(t)) out.training = 'integrated'; else if (/\b(modular|modulaire)\b/.test(t)) out.training = 'modular'
  const languages: Record<string, number> = {}
  for (const [code, names] of [['en', 'anglais|english'], ['fr', 'francais|french'], ['de', 'allemand|german|deutsch'], ['es', 'espagnol|spanish|castellano']]) {
    const m = t.match(new RegExp(String.raw`(?:${names})[^\d\n]{0,25}(?:niveau|level|icao|oaci|fcl ?055)[^\d\n]{0,12}([4-6])\b`)); if (m) languages[code] = Number(m[1])
  }
  if (Object.keys(languages).length) out.languages = languages
  return out
}

/** Complète les cases vides sans jamais écraser ce que le candidat a saisi. */
export function mergeProfile(p: Profile, found: Partial<Profile>) {
  const next: Profile = { ...p }, filled: string[] = []
  for (const [k, v] of Object.entries(found) as [keyof Profile, any][]) {
    const cur = p[k] as any
    const empty = cur === null || cur === '' || (Array.isArray(cur) && !cur.length)
    if (empty) { (next as any)[k] = v; filled.push(k) }
    else if (k === 'languages') { next.languages = { ...v, ...cur }; if (Object.keys(v).some(c => !(c in cur))) filled.push(k) }
  }
  return { profile: next, filled }
}
