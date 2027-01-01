import Anthropic from '@anthropic-ai/sdk'
import { cvText, type Cv } from './cv'
import { cvLanguage } from './cv-read'
import { before, type Edit, type Proposal } from './edits'
import { letterLang } from './letter'
import type { Offer, Profile } from './types'

export const MODEL = 'claude-opus-5-6'
export const aiReady = () => !!process.env.ANTHROPIC_API_KEY

/** Échec dont le message peut être montré au candidat. */
export class TailorError extends Error {}

const SYSTEM = `Tu proposes des modifications du CV d'un pilote, et une lettre de motivation, pour une offre précise.

Le candidat part de son CV générique. Il verra chacune de tes modifications séparément, avec ta raison, et prendra ou refusera chacune. Une modification doit donc tenir seule : elle ne dépend pas des autres.

Il signera ces documents et la compagnie vérifiera chaque point : licences, heures, dates, qualifications. Une seule inexactitude peut l'écarter définitivement. Tu travailles donc uniquement avec les faits fournis : tu peux choisir, réordonner, raccourcir, reformuler et traduire, jamais ajouter, arrondir ni supposer. Recopie les nombres tels quels. Si l'offre demande quelque chose que le candidat n'a pas, n'en parle pas dans les documents.

Propose seulement ce qui rapproche vraiment le CV de cette offre, en général trois à six modifications. Un CV déjà bon pour cette offre en demande peu, et la liste peut être vide. Ne réécris pas une section pour la seule forme.

Chaque modification vise un endroit : « titre » (titre du CV), « presentation », ou « section » avec le numéro de la section. « title » est le titre de la section, « text » le nouveau contenu complet de cet endroit, « why » une phrase courte qui dit au candidat ce que ça lui apporte pour cette offre. Dans une section, une ligne qui commence par « - » est une puce, et « | » met la date à droite : garde ces signes. Garde toutes les expériences et formations avec leurs dates exactes. N'écris ni nom ni coordonnées, ils sont ajoutés ensuite.

« order » donne les numéros des sections dans l'ordre conseillé pour cette offre, et « order_why » la raison. Laisse « order » vide si l'ordre actuel convient.

Si le CV n'est pas dans la langue demandée, traduis-le : une modification par endroit, pour tous les endroits.

Lettre : une page au plus, ton direct et sobre, sans superlatifs ni flatterie. Pars de la lettre générale du candidat pour garder sa voix. N'affirme rien sur la compagnie au-delà de ce que l'offre contient. Termine par le nom du candidat. « letter_why » dit en une phrase ce que tu as changé.`

const text = { type: 'string' } as const, whole = { type: 'integer' } as const
const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['edits', 'order', 'order_why', 'letter', 'letter_why'],
  properties: {
    edits: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['at', 'section', 'title', 'text', 'why'], properties: { at: { type: 'string', enum: ['titre', 'presentation', 'section'] }, section: { ...whole, description: 'Numéro de la section, 0 pour le titre et la présentation' }, title: text, text, why: text } } },
    order: { type: 'array', items: whole }, order_why: text, letter: text, letter_why: text,
  },
}

const numbers = (s: string) => new Set((s.replace(/(\d)[ \u00a0\u202f.,](?=\d{3}(?!\d))/g, '$1').match(/\d+/g) ?? []).map(n => String(Number(n))))
/** Un nombre absent des sources est le signe le plus sûr d'une invention : heures, dates, niveaux. */
export function inventedNumbers(output: string, sources: string) {
  const known = numbers(sources)
  return [...numbers(output)].filter(n => !known.has(n))
}

/** ui : langue des explications données au candidat. */
export async function tailor(offer: Offer, p: Profile, cv: Cv, letter: string, criteria: string[], ui: 'fr' | 'en' = 'fr'): Promise<Proposal> {
  // Ni coordonnées, ni numéro de licence, ni restrictions médicales : l'IA n'en a pas besoin.
  const { declared: _, sources: _s, email: _e, phone: _p, birthDate: _b, heightCm: _h, medical, licences, ...rest } = p
  const facts = { ...rest, licences: licences.map(l => `${l.type} ${l.authority}`), medicalClass: medical.cls }
  const source = [
    `<offre>\nCompagnie : ${offer.airline}\nPoste : ${letterLang(offer) === 'fr' ? offer.title : offer.titleEn}\nLieu : ${offer.place}\nCritères :\n${criteria.map(c => `- ${c}`).join('\n')}\n</offre>`,
    `<profil>\n${JSON.stringify(facts)}\n</profil>`, `<cv_generique>\nTitre : ${cv.headline}\n\nPrésentation : ${cv.summary}\n\n${cv.sections.map((s, i) => `Section ${i + 1} : ${s.title}\n${s.body}`).join('\n\n')}\n</cv_generique>`, `<lettre_generale>\n${letter}\n</lettre_generale>`,
  ].join('\n\n')
  let res: Anthropic.Beta.BetaMessage
  try {
    res = await new Anthropic().beta.messages.create({
      model: MODEL, max_tokens: 16000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      system: SYSTEM, output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: `${source}\n\nLe CV et la lettre doivent être ${letterLang(offer) === 'fr' ? 'en français' : 'en anglais'}. Écris « why », « order_why » et « letter_why » ${ui === 'fr' ? 'en français, en tutoyant le candidat' : 'en anglais'}.` }],
    })
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new TailorError("La clé de l'IA est refusée.")
    if (e instanceof Anthropic.RateLimitError) throw new TailorError("L'IA est très demandée. Réessaie dans quelques minutes.")
    if (e instanceof Anthropic.APIError) throw new TailorError("L'IA n'a pas répondu. Réessaie.")
    throw e
  }
  if (res.stop_reason !== 'end_turn') throw new TailorError("L'IA n'a pas terminé sa proposition. Réessaie.")
  let out: { edits?: unknown; order?: unknown; order_why?: unknown; letter?: unknown; letter_why?: unknown }
  try { out = JSON.parse(res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) } catch { throw new TailorError("La proposition de l'IA est illisible. Réessaie.") }
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : ''), body = str(out.letter, 20000); if (!body) throw new TailorError("La proposition de l'IA est incomplète. Réessaie.")
  const odd = (s: string) => { const w = inventedNumbers(s, source); return w.length ? { warn: w } : {} }, edits: Edit[] = []
  for (const x of (Array.isArray(out.edits) ? out.edits : []).slice(0, 24) as Record<string, unknown>[]) {
    const i = Number(x?.section) - 1, at = x?.at === 'titre' ? 'headline' : x?.at === 'presentation' ? 'summary' : x?.at === 'section' && cv.sections[i] ? 'section' : null, to = str(x?.text, 8000); if (!at || !to || edits.some(e => e.at === at && e.i === (at === 'section' ? i : undefined))) continue
    const e: Edit = { id: at === 'section' ? `s${i}` : at, at, ...(at === 'section' && { i, title: str(x.title, 120) || cv.sections[i].title }), text: to, why: str(x.why, 400) }
    // Une proposition qui ne change rien n'est pas montrée.
    if (before(cv, e) !== to || (at === 'section' && e.title !== cv.sections[i].title)) edits.push({ ...e, ...odd(`${e.title ?? ''}\n${to}`) })
  }
  const order = [...new Set((Array.isArray(out.order) ? out.order : []).map(n => Number(n) - 1).filter(n => cv.sections[n]))]
  if (order.length === cv.sections.length && order.some((n, i) => n !== i)) edits.push({ id: 'ordre', at: 'order', order, why: str(out.order_why, 400) })
  const was = cv.lang ?? cvLanguage(cvText(cv)), to = letterLang(offer)
  return { by: 'ia', base: cv, edits, letter: body === letter.trim() ? null : { text: body, why: str(out.letter_why, 400), ...odd(body) }, ...(was !== to && edits.length > 1 && { note: ui === 'fr' ? `Cette compagnie recrute ${to === 'en' ? 'en anglais' : 'en français'} : ton CV a été traduit. Prends toutes les modifications, sinon il mélangera deux langues.` : `This airline recruits in ${to === 'en' ? 'English' : 'French'}, so your resume was translated. Take every change, or it will mix two languages.` }) }
}
