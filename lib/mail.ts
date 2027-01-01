import { languageName, METRIC } from './eligibility'
import { letterLang } from './letter'
import { hoursOf } from './profile'
import { RATINGS, type DocKind, type Metric, type Offer, type Profile } from './types'

/** Ce que le candidat envoie : son texte, et seulement les pièces qu'il a cochées. */
export type Mail = { subject: string; body: string; docs: DocKind[]; /** Fichiers personnels joints, par leur identifiant. */ files?: string[] }
export type Lang = 'fr' | 'en'
export const MAIL_BYTES = 15 * 1024 * 1024
export const isEmail = (s: string) => /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[a-z]{2,}$/i.test(s) && s.length <= 200

const MODELS: Record<Lang, Mail> = {
  fr: { subject: 'Candidature pilote, {prenom} {nom}', body: 'Bonjour,\n\nJe vous adresse ma candidature comme pilote chez {compagnie}. Vous trouverez mon CV et ma lettre de motivation en pièces jointes.\n\nJe reste à votre disposition pour tout échange.\n\n{prenom} {nom}', docs: ['cv', 'lettre'] },
  en: { subject: 'Pilot application, {prenom} {nom}', body: 'Dear Sir or Madam,\n\nPlease accept my application for a pilot position at {compagnie}. My CV and cover letter are attached.\n\nI am available for a call or an interview at your convenience.\n\n{prenom} {nom}', docs: ['cv', 'lettre'] },
}
export const baseMail = (mails: Record<string, Mail>, lang: Lang) => mails[lang === 'fr' ? '' : 'en'] ?? MODELS[lang]
/** Les noms entre accolades restent visibles dans le modèle et sont remplacés pour chaque opérateur. */
export function mailFor(mails: Record<string, Mail>, offer: Offer, p: Profile): Mail {
  const own = mails[offer.id]
  if (own) return own
  const base = baseMail(mails, letterLang(offer)), values: Record<string, string> = { compagnie: offer.airline, prenom: p.firstName, nom: p.lastName }
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (all, k: string) => values[k] ?? all)
  return { subject: fill(base.subject).replace(/\s+/g, ' ').trim(), body: fill(base.body).trim(), docs: [...new Set([...base.docs, ...offer.documents])], ...(base.files?.length && { files: base.files }) }
}
export function cleanMail(x: unknown, kinds: readonly string[]): Mail {
  const o = (x ?? {}) as Record<string, unknown>
  // Un retour à la ligne dans l'objet permettrait d'ajouter des en-têtes.
  return { subject: String(o.subject ?? '').replace(/[\r\n]+/g, ' ').slice(0, 200), body: String(o.body ?? '').slice(0, 20000), docs: [...new Set(Array.isArray(o.docs) ? o.docs : [])].filter((d): d is DocKind => kinds.includes(d)), ...(Array.isArray(o.files) && o.files.length && { files: [...new Set(o.files.filter((x): x is string => typeof x === 'string'))].slice(0, 20) }) }
}

/** Fichiers joints un par un : ceux du candidat, et les doubles d'une même pièce, dont seule la plus récente part d'office. */
export const extras = (docs: { id: string; offerId: string | null; kind: DocKind; filename: string; label?: string | null }[]) =>
  docs.filter((d, i) => !d.offerId && d.kind !== 'lettre' && d.kind !== 'cv' && (d.kind === 'perso' || d.kind === 'autre' || docs.slice(i + 1).some(x => !x.offerId && x.kind === d.kind))).map(d => ({ id: d.id, name: d.label || d.filename, kind: d.kind }))

const EN_METRIC: Partial<Record<Metric, string>> = { total: 'total', pic: 'PIC', me: 'multi-engine', se: 'single-engine', turbine: 'turbine', cs25: 'CS-25', ifr: 'IFR', night: 'night', multiCrew: 'multi-crew' }
/** Lignes prêtes à insérer, tirées du profil. Une information absente ne donne pas de ligne. */
export function mailLines(p: Profile, lang: Lang): { label: string; text: string }[] {
  const fr = lang === 'fr', out: { label: string; text: string }[] = [], add = (label: string, text: string) => { if (text) out.push({ label, text }) }, date = (s: string) => s.split('-').reverse().join('/')
  const lic = p.licences.map(l => `${l.type}(A) ${l.authority}`), rat = [p.ir === 'me' ? 'IR/ME' : p.ir === 'se' ? 'IR/SE' : '', p.atplTheory ? (fr ? 'ATPL théorique' : 'ATPL theory') : '', p.mcc === 'aps' ? 'APS MCC' : p.mcc === 'mcc' ? 'MCC' : '', p.uprt ? 'UPRT' : ''].filter(Boolean)
  add('Licences', lic.length ? `${fr ? 'Licence : ' : 'Licence: '}${[...lic, ...rat].join(', ')}` : '')
  const h = (['total', 'pic', 'me', 'turbine', 'cs25', 'multiCrew', 'ifr', 'night'] as Metric[]).flatMap(m => { const v = hoursOf(p, m); return v && v.min === v.max && v.min > 0 ? [`${v.min.toLocaleString(fr ? 'fr-FR' : 'en-GB', { maximumFractionDigits: 2 })} h ${fr ? METRIC[m] : EN_METRIC[m]}`] : [] })
  add('Heures', h.length ? `${fr ? 'Expérience : ' : 'Experience: '}${h.join(', ')}` : '')
  add('Qualifications', [...(p.types ?? []).map(t => t.name).filter(Boolean), ...p.ratings.map(r => RATINGS[r])].length ? `${fr ? 'Qualifications : ' : 'Ratings: '}${[...(p.types ?? []).map(t => t.name).filter(Boolean), ...p.ratings.map(r => RATINGS[r])].join(', ')}` : '')
  const m = p.medical
  add('Médical', m.cls === '1' || m.cls === '2' ? `${fr ? `Certificat médical classe ${m.cls}` : `Class ${m.cls} medical certificate`}${m.expires ? (fr ? `, valide jusqu'au ${date(m.expires)}` : `, valid until ${date(m.expires)}`) : ''}${m.limits.length ? ` (${m.limits.join(', ')})` : ''}` : '')
  const EN: Record<string, string> = { en: 'English', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian', pt: 'Portuguese', nl: 'Dutch', el: 'Greek', pl: 'Polish', tr: 'Turkish', ar: 'Arabic', ru: 'Russian', zh: 'Chinese', ja: 'Japanese' }
  const langs = Object.entries(p.languages).filter(([, n]) => n >= 4).map(([c, n]) => `${fr ? languageName(c).toLowerCase() : EN[c]} ${fr ? 'niveau' : 'level'} ${n}`)
  add('Langues', langs.length ? `${fr ? 'Langues : ' : 'Languages: '}${langs.join(', ')}` : '')
  add('Disponibilité', p.available ? `${fr ? `Disponible à partir du ${date(p.available)}` : `Available from ${date(p.available)}`}${p.relocate ? (fr ? ', mobile partout' : ', willing to relocate') : ''}` : '')
  add('Téléphone', p.phone ? `${fr ? 'Téléphone : ' : 'Phone: '}${p.phone}` : '')
  return out
}
