import { EN } from './en'

export type Lang = 'fr' | 'en'
/** t('texte français', 'English text'). Sans version anglaise, le libellé est cherché dans le dictionnaire commun. */
export type T = ((fr: string, en?: string) => string) & { lang: Lang; /** Deux-points : précédé d'une espace en français seulement. */ colon: string; n: (x: number, digits?: number) => string; date: (iso: string) => string }
export function translator(lang: Lang): T {
  const t = (fr: string, en?: string) => (lang === 'fr' ? fr : en ?? EN[fr] ?? phrase(fr))
  return Object.assign(t, {
    lang, colon: lang === 'fr' ? ' : ' : ': ', n: (x: number, digits = 2) => x.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: digits }),
    // En anglais le mois est écrit en lettres : 04/07 ne veut pas dire la même chose à Londres et à Dallas.
    date: (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', lang === 'fr' ? { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : iso),
  })
}
export const fr = translator('fr')

/** Messages enregistrés en français avec une partie variable. */
const PHRASES: [RegExp, string][] = [
  [/^E-mail prêt pour (.+), (\d+) pièces? jointes?$/, 'E-mail ready for $1, attachments: $2'], [/^Brouillon déposé dans (.+)$/, 'Draft placed in $1'], [/^E-mail envoyé depuis (.+)$/, 'E-mail sent from $1'],
  [/^Candidature confirmée, référence (.+)$/, 'Application confirmed, reference $1'], [/^Pièces déposées : (.+)$/, 'Documents uploaded: $1'], [/^(\d+) champs remplis$/, 'Fields filled: $1'],
  [/^Le site a refusé l'envoi : (.+)$/, 'The site refused the application: $1'], [/^Le site bloque cette étape : (.+)$/, 'The site blocks this step: $1'], [/^Le site refuse : (.+)$/, 'The site refuses: $1'], [/^Ce nombre ne figure pas dans ton dossier : (.+)\. Vérifie avant de valider\.$/, 'This number is not in your file: $1. Check before accepting.'], [/^Ces nombres ne figurent pas dans ton dossier : (.+)\. Vérifie avant de valider\.$/, 'These numbers are not in your file: $1. Check before accepting.'],
  [/^La boîte a refusé l'e-mail d'essai(.*)\.$/, 'The mailbox refused the trial e-mail$1.'],
  [/^L'e-mail n'est pas parti : refusé par le serveur \(code (\d+)\)$/, 'The e-mail was not sent: refused by the server (code $1)'],
]
const phrase = (s: string) => { for (const [r, to] of PHRASES) if (r.test(s)) return s.replace(r, to); return s }
