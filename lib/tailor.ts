import Anthropic from '@anthropic-ai/sdk'
import { cleanCv, cvText, type Cv } from './cv'
import { letterLang } from './letter'
import type { Offer, Profile } from './types'

export const MODEL = 'claude-opus-5-6'
export const aiReady = () => !!process.env.ANTHROPIC_API_KEY

export type Proposal = { cv: Cv; letter: string; changes: string[]; warnings: string[] }
/** Échec dont le message peut être montré au candidat. */
export class TailorError extends Error {}

const SYSTEM = `Tu adaptes le CV et la lettre de motivation d'un jeune pilote à une offre précise.

Le candidat signera ces documents et la compagnie vérifiera chaque point : licences, heures, dates, qualifications. Une seule inexactitude peut l'écarter définitivement. Tu travailles donc uniquement avec les faits fournis : tu peux choisir, réordonner, raccourcir, reformuler et traduire, jamais ajouter, arrondir ni supposer. Si l'offre demande quelque chose que le candidat n'a pas, n'en parle pas dans les documents.

CV : mets en premier ce que cette offre demande. Garde toutes les expériences et formations, avec leurs dates exactes. Dans le corps d'une section, une ligne qui commence par « - » est une puce. N'y mets pas le nom ni les coordonnées, ils sont ajoutés ensuite.

Lettre : une page au plus, ton direct et sobre, sans superlatifs ni flatterie. Pars de la lettre générale du candidat pour garder sa voix. N'affirme rien sur la compagnie au-delà de ce que l'offre contient. Termine par le nom du candidat.

Dans « changes », résume en français, en deux à cinq phrases courtes, ce que tu as changé par rapport aux versions générales.`

const text = { type: 'string' } as const
const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['cv', 'letter', 'changes'],
  properties: {
    cv: {
      type: 'object', additionalProperties: false, required: ['headline', 'summary', 'sections'],
      properties: { headline: text, summary: text, sections: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title', 'body'], properties: { title: text, body: text } } } },
    },
    letter: text, changes: { type: 'array', items: text },
  },
}

const numbers = (s: string) => new Set((s.replace(/(\d)[ \u00a0\u202f.,](?=\d{3}(?!\d))/g, '$1').match(/\d+/g) ?? []).map(n => String(Number(n))))
/** Un nombre absent des sources est le signe le plus sûr d'une invention : heures, dates, niveaux. */
export function inventedNumbers(output: string, sources: string) {
  const known = numbers(sources)
  return [...numbers(output)].filter(n => !known.has(n))
}

export async function tailor(offer: Offer, p: Profile, cv: Cv, letter: string, criteria: string[]): Promise<Proposal> {
  // Ni coordonnées, ni numéro de licence, ni restrictions médicales : l'IA n'en a pas besoin.
  const { declared: _, sources: _s, email: _e, phone: _p, birthDate: _b, heightCm: _h, medical, licences, ...rest } = p
  const facts = { ...rest, licences: licences.map(l => `${l.type} ${l.authority}`), medicalClass: medical.cls }
  const source = [
    `<offre>\nCompagnie : ${offer.airline}\nPoste : ${letterLang(offer) === 'fr' ? offer.title : offer.titleEn}\nLieu : ${offer.place}\nCritères :\n${criteria.map(c => `- ${c}`).join('\n')}\n</offre>`,
    `<profil>\n${JSON.stringify(facts)}\n</profil>`, `<cv_general>\n${cvText(cv)}\n</cv_general>`, `<lettre_generale>\n${letter}\n</lettre_generale>`,
  ].join('\n\n')
  let res: Anthropic.Beta.BetaMessage
  try {
    res = await new Anthropic().beta.messages.create({
      model: MODEL, max_tokens: 16000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      system: SYSTEM, output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: `${source}\n\nRédige le CV et la lettre ${letterLang(offer) === 'fr' ? 'en français' : 'en anglais'}.` }],
    })
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new TailorError("La clé de l'IA est refusée.")
    if (e instanceof Anthropic.RateLimitError) throw new TailorError("L'IA est très demandée. Réessaie dans quelques minutes.")
    if (e instanceof Anthropic.APIError) throw new TailorError("L'IA n'a pas répondu. Réessaie.")
    throw e
  }
  if (res.stop_reason !== 'end_turn') throw new TailorError("L'IA n'a pas terminé sa proposition. Réessaie.")
  let out: { cv: unknown; letter: unknown; changes: unknown }
  try { out = JSON.parse(res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) } catch { throw new TailorError("La proposition de l'IA est illisible. Réessaie.") }
  const next = cleanCv(out.cv), body = typeof out.letter === 'string' ? out.letter.trim() : ''
  if (!next.sections.length || !body) throw new TailorError("La proposition de l'IA est incomplète. Réessaie.")
  const odd = inventedNumbers(`${cvText(next)}\n${body}`, source)
  return {
    cv: next, letter: body, changes: (Array.isArray(out.changes) ? out.changes : []).filter((c): c is string => typeof c === 'string').slice(0, 6),
    warnings: odd.length ? [`${odd.length > 1 ? 'Ces nombres ne figurent' : 'Ce nombre ne figure'} pas dans ton dossier : ${odd.join(', ')}. Vérifie avant de valider.`] : [],
  }
}
