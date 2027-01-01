import type { Offer, Profile } from './types'

const FR = `Madame, Monsieur,

Je vous adresse ma candidature au poste suivant : {poste}, chez {compagnie}.

Je suis titulaire d'une licence {licence} et je totalise {heures} heures de vol. J'ai suivi une formation {formation}, au cours de laquelle j'ai appris à travailler avec rigueur, à préparer chaque vol et à communiquer clairement en équipage.

Je souhaite aujourd'hui mettre ces acquis au service de {compagnie} et poursuivre ma progression au sein de vos équipages.

Je reste à votre disposition pour un entretien ou une sélection.

{prenom} {nom}`

const EN = `Dear Sir or Madam,

Please accept my application for the following position at {compagnie}: {poste}.

I hold a {licence} licence and have logged {heures} flight hours. My {formation} training taught me to work with discipline, to prepare every flight carefully and to communicate clearly as part of a crew.

I would now like to bring these skills to {compagnie} and continue to develop within your crews.

I am available for an interview or assessment at your convenience.

{prenom} {nom}`

export const baseLetter = (letters: Record<string, string>, lang: 'fr' | 'en') => letters[lang === 'fr' ? '' : 'en'] ?? (lang === 'fr' ? FR : EN)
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
  return fillLetter(baseLetter(letters, lang), p, lang, { compagnie: offer.airline, poste: lang === 'fr' ? offer.title : offer.titleEn })
}
