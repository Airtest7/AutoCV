import { makeLetter, pointsOf } from './make'
import type { Offer, Profile } from './types'

/** Lettre générale : celle du candidat, sinon une lettre écrite avec les seuls faits de son profil. */
export const baseLetter = (letters: Record<string, string>, lang: 'fr' | 'en', p: Profile) => letters[lang === 'fr' ? '' : 'en'] ?? makeLetter(p, lang, { tone: 'sobre', points: pointsOf(p).slice(0, 5) })
export const letterLang = (o: Pick<Offer, 'country'>) => (['FR', 'BL', 'MF', 'GP', 'MQ', 'GF', 'RE', 'YT', 'PM', 'NC', 'PF', 'WF', 'MC'].includes(o.country) ? 'fr' : 'en')

/** Remplace les mots entre accolades par ceux du candidat et de l'offre. */
export function fillLetter(text: string, p: Profile, lang: 'fr' | 'en', own: { compagnie: string; poste: string }) {
  const fr = lang === 'fr', values: Record<string, string> = {
    ...own, prenom: p.firstName, nom: p.lastName,
    heures: p.totalHours === null ? '' : p.totalHours.toLocaleString(fr ? 'fr-FR' : 'en-GB', { maximumFractionDigits: 1 }),
    licence: p.licences.map(l => `${l.type} ${l.authority}`).join(fr ? ' et ' : ' and '),
    formation: p.training === 'integrated' ? (fr ? 'intégrée' : 'integrated') : p.training === 'modular' ? (fr ? 'modulaire' : 'modular') : (fr ? 'de pilote professionnel' : 'commercial pilot'),
  }
  return text.replace(/\{(\w+)\}/g, (all, k: string) => values[k] ?? all)
}
export function letterFor(letters: Record<string, string>, offer: Offer, p: Profile) {
  if (letters[offer.id] !== undefined) return letters[offer.id]
  const lang = letterLang(offer)
  return fillLetter(baseLetter(letters, lang, p), p, lang, { compagnie: offer.airline, poste: lang === 'fr' ? offer.title : offer.titleEn })
}
