import Anthropic from '@anthropic-ai/sdk'
import { PDFDocument } from 'pdf-lib'
import { LANG } from './eligibility'
import { findAircraft } from './aircraft'
import { usefulPages } from './ocr'
import { MODEL, TailorError } from './tailor'
import { AUTHORITIES, EXTRAS, HOUR_COLS, HOUR_ROWS, MED_LIMITS, RATINGS, type DocKind, type Profile, type Rating } from './types'
import { iso, readCv } from './extract'
import { expiries, readMedical, readMrz, theoryDone } from './recognize'
import { hoursFrom, textLines, type Line } from './hours'

/** Pièces dont le contenu remplit le profil. */
export const READABLE: DocKind[] = ['cv', 'carnet', 'heures', 'licence', 'medical', 'anglais', 'qualification']

/** Pièces lues dès le dépôt. Les quatre dernières ne remplissent qu'une case, sans demander l'IA. */
export const LEARNED: DocKind[] = [...READABLE, 'passeport', 'mcc', 'uprt', 'atpl', 'lettre']
/** Lecture sans IA. Chaque pièce ne renseigne que ce qu'elle prouve. */
export function readLocally(kind: DocKind, text: string, lines: Line[] = textLines(text)): Partial<Profile> {
  const only = (p: Partial<Profile>, ...keys: (keyof Profile)[]) => Object.fromEntries(Object.entries(p).filter(([k]) => keys.includes(k as keyof Profile))) as Partial<Profile>
  switch (kind) {
    case 'cv': return readCv(text, lines)
    case 'carnet': case 'heures': return hoursFrom(lines)
    case 'qualification': return only(hoursFrom(textLines(`Type rating ${text.replace(/\s+/g, ' ')}`)), 'types')
    case 'medical': return readMedical(text)
    case 'licence': return only(readCv(text, lines), 'licences', 'ir', 'languages', 'ratings', 'types')
    case 'anglais': { const facts = only(readCv(text), 'languages'), level = facts.languages?.en ?? Number(text.match(/(?:level|niveau)\W{0,12}([456])\b/i)?.[1] ?? 0), until = expiries(text).map(e => e.date).sort().at(-1); return level ? { languages: { ...facts.languages, en: level }, ...(until ? { englishExpires: until } : {}) } : facts }
    case 'passeport': case 'perso': { const id = readMrz(text); return id ? { ...(id.lastName && id.firstName ? { firstName: id.firstName, lastName: id.lastName } : {}), ...(id.birthDate ? { birthDate: id.birthDate } : {}), ...(id.nationality ? { nationalities: [id.nationality] } : {}) } : {} }
    case 'mcc': return /\baps\b|airline pilot standards/i.test(text) ? { mcc: 'aps' } : /\bmcc\b|multi.?crew/i.test(text) ? { mcc: 'mcc' } : {}
    case 'uprt': return /uprt|upset/i.test(text) ? { uprt: true } : {}
    // Un relevé incomplet ou avec un échec ne prouve pas l'ATPL théorique.
    case 'atpl': return theoryDone(text) ? { atplTheory: true } : {}
    default: return {}
  }
}

const TOTALS = ['se', 'me', 'picMe', 'turbine', 'picTurbine', 'jet', 'cs23', 'cs25', 'sic', 'picus', 'dual'] as const
const KEYS = [
  'totalHours', 'picHours', ...Object.keys(HOUR_ROWS).flatMap(r => Object.keys(HOUR_COLS).map(c => `hours.${r}.${c}`)), ...Object.keys(EXTRAS).map(e => `extras.${e}`),
  'licence.type', 'licence.authority', 'licence.number', 'ir', 'irExpires', 'atplTheory', 'mcc', 'uprt', 'rating', 'type', ...TOTALS.map(m => `totals.${m}`),
  'medical.cls', 'medical.expires', 'medical.expiresSingle', 'medical.limit', ...Object.keys(LANG).map(l => `language.${l}`), 'englishExpires', 'phone', 'city', 'birthDate',
]
export type Fact = { key: string; value: string }

/** Ne garde que les valeurs bien formées ; tout le reste est ignoré. */
export function factsToProfile(facts: Fact[]): Partial<Profile> {
  const out: Partial<Profile> = {}, hours: Record<string, Record<string, number>> = {}, extras: Record<string, number> = {}, languages: Record<string, number> = {}, ratings: Rating[] = []
  const medical: Profile['medical'] = { cls: null, expires: '', expiresSingle: '', limits: [] }, licence: Record<string, string> = {}, types: NonNullable<Profile['types']> = []
  const num = (s: string) => { const m = s.trim().match(/^(\d{1,5})(?::(\d{2}))?(?:[.,](\d+))?$/); if (!m) return null; const n = Math.round((Number(m[1]) + Number(m[2] ?? 0) / 60 + Number(`0.${m[3] ?? 0}`)) * 100) / 100; return n > 0 && n <= 40000 ? n : null }
  for (const { key, value } of facts) {
    const v = value.trim(), [a, b, c] = key.split('.'), n = num(v)
    if (!KEYS.includes(key) || !v) continue
    if (key === 'totalHours' || key === 'picHours') { if (n) out[key] = n }
    else if (a === 'hours') { if (n) (hours[b] ??= {})[c] = n }
    else if (a === 'totals') { if (n) (out.totals ??= {})[b as 'me'] = n }
    else if (a === 'extras') { if (n) extras[b] = n }
    else if (a === 'licence') licence[b] = v.slice(0, 40)
    else if (key === 'ir') { if (['none', 'se', 'me'].includes(v)) out.ir = v as Profile['ir'] }
    else if (key === 'mcc') { if (v === 'mcc' || v === 'aps') out.mcc = v }
    else if (key === 'atplTheory' || key === 'uprt') { if (v === 'yes') out[key] = true }
    else if (key === 'irExpires' || key === 'englishExpires' || key === 'birthDate') { if (iso(v)) out[key] = iso(v) }
    else if (key === 'phone' || key === 'city') out[key] = v.slice(0, 60)
    else if (key === 'medical.cls') { if (['1', '2', '3', 'lapl'].includes(v)) medical.cls = v as Profile['medical']['cls'] }
    else if (key === 'medical.expires' || key === 'medical.expiresSingle') medical[b as 'expires'] = iso(v)
    else if (key === 'medical.limit') { if (v in MED_LIMITS && !medical.limits.includes(v)) medical.limits.push(v) }
    else if (a === 'language') { if (/^[1-6]$/.test(v)) languages[b] = Number(v) }
    else if (key === 'rating') { if (v in RATINGS && !ratings.includes(v as Rating)) ratings.push(v as Rating) }
    else if (key === 'type') { const a = findAircraft(v); types.push({ name: a?.name ?? v.slice(0, 30), cs: a?.cs ?? '', pic: null, sic: null, last: '', valid: true }) }
  }
  if (['CPL', 'ATPL', 'MPL', 'PPL'].includes(licence.type) && AUTHORITIES.includes(licence.authority)) out.licences = [{ type: licence.type as 'CPL', authority: licence.authority, ...(licence.number ? { number: licence.number } : {}) }]
  if (Object.keys(hours).length) out.hours = hours
  if (Object.keys(extras).length) out.extras = extras
  if (Object.keys(languages).length) out.languages = languages
  if (ratings.length) out.ratings = ratings
  if (types.length) out.types = types.slice(0, 20)
  if (medical.cls) out.medical = medical
  return out
}

const SYSTEM = `Tu relèves des informations dans une pièce de dossier de pilote (carnet de vol, licence, certificat médical, CV), parfois manuscrite ou photographiée de travers.

Ces valeurs vont remplir un dossier que des compagnies vérifient. Relève seulement ce qui est lisible sur la pièce, sans rien déduire ni estimer. Si un chiffre est douteux, laisse-le de côté : une case vide vaut mieux qu'une erreur.

Carnet de vol : utilise les totaux cumulés les plus récents (ligne « total time » ou « total à reporter » de la dernière page), jamais le total d'une seule page. Recopie les durées telles quelles, par exemple 205:30.
Les clés hours.<classe>.<fonction> servent uniquement si la pièce donne ce croisement exact. Classes : ${Object.entries(HOUR_ROWS).map(([k, r]) => `${k} = ${r.label} ${r.short}`).join(', ')}. Fonctions : pic, picus, sic (copilote), dual (double commande), other (total de la classe sans la fonction). Ne compte pas deux fois les mêmes heures.
Les clés totals.<catégorie> servent quand la pièce donne un total sans détail : se, me, picMe (CDB en multimoteur), turbine, picTurbine, jet, cs23, cs25, sic (copilote), picus, dual (double commande reçue).
extras : ${Object.entries(EXTRAS).map(([k, l]) => `${k} = ${l}`).join(', ')}.

Formats : dates AAAA-MM-JJ ; ir = none, se ou me ; mcc = mcc ou aps ; atplTheory et uprt = yes si la pièce l'atteste ; medical.cls = 1, 2, 3 ou lapl ; medical.expires = fin de validité de la classe la plus haute, medical.expiresSingle = fin de validité pour le transport commercial monopilote avec passagers ; medical.limit = un code par entrée parmi ${Object.keys(MED_LIMITS).join(', ')} ; language.<code> = niveau OACI ; licence.authority parmi ${AUTHORITIES.join(', ')} ; rating parmi ${Object.entries(RATINGS).map(([k, l]) => `${k} (${l})`).join(', ')} ; type = désignation du type d'avion, une entrée par qualification. Termes américains : ASEL = sepLand, AMEL = mepLand, First Class = 1, ATP = ATPL, Commercial = CPL, instrument réel et simulé s'additionnent dans extras.ifr.`

const SCHEMA = { type: 'object', additionalProperties: false, required: ['facts'], properties: { facts: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['key', 'value'], properties: { key: { type: 'string', enum: KEYS }, value: { type: 'string' } } } } } }

/** Lecture par l'IA, à la demande du candidat : tableaux, écriture manuscrite, photos. */
export async function readWithAi(data: Buffer, mime: string): Promise<Partial<Profile>> {
  let block: Anthropic.Beta.BetaContentBlockParam
  if (mime === 'application/pdf') {
    const all = await PDFDocument.load(data, { ignoreEncryption: true }), some = await PDFDocument.create()
    for (const page of await some.copyPages(all, usefulPages(all.getPageCount()).map(n => n - 1))) some.addPage(page)
    block = { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: Buffer.from(await some.save()).toString('base64') } }
  } else block = { type: 'image', source: { type: 'base64', media_type: mime as 'image/png', data: data.toString('base64') } }
  let res: Anthropic.Beta.BetaMessage
  try {
    res = await new Anthropic().beta.messages.create({
      model: MODEL, max_tokens: 16000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', system: SYSTEM,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: [block, { type: 'text', text: 'Relève les informations de cette pièce.' }] }],
    })
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new TailorError("La clé de l'IA est refusée.")
    if (e instanceof Anthropic.APIError) throw new TailorError("L'IA n'a pas pu lire cette pièce. Réessaie.")
    throw e
  }
  if (res.stop_reason !== 'end_turn') throw new TailorError("L'IA n'a pas terminé la lecture. Réessaie.")
  try { return factsToProfile((JSON.parse(res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as { facts: Fact[] }).facts) } catch { throw new TailorError("La lecture de l'IA est illisible. Réessaie.") }
}
