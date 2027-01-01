import { languageName, METRIC } from './eligibility'
import { countryName } from './geo'
import { translator } from './i18n'
import { attachedLine, langOf, LINES, nameIt, setDocs, type Lang, type Line, type Mail, type Part } from './mail-parts'
import { hoursOf } from './profile'
import { RATINGS, type DocKind, type Metric, type Offer, type Profile } from './types'

export type { Lang, Line, Mail } from './mail-parts'
export const MAIL_BYTES = 15 * 1024 * 1024
export const isEmail = (s: string) => /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[a-z]{2,}$/i.test(s) && s.length <= 200

const BOTH: DocKind[] = ['cv', 'lettre']
const MODELS: Record<Lang, Mail> = {
  fr: { subject: 'Candidature pilote, {prenom} {nom}', body: `Bonjour,\n\nJe vous adresse ma candidature comme pilote chez {compagnie}. ${attachedLine(BOTH, 0, 'fr')}\n\nJe reste à votre disposition pour tout échange.\n\n{prenom} {nom}`, docs: BOTH },
  en: { subject: 'Pilot application, {prenom} {nom}', body: `Dear Sir or Madam,\n\nPlease accept my application for a pilot position at {company}. ${attachedLine(BOTH, 0, 'en')}\n\nI am available for a call or an interview at your convenience.\n\n{prenom} {nom}`, docs: BOTH },
}
export const slotOf = (lang: Lang) => (lang === 'fr' ? '' : 'en')
export const baseMail = (mails: Record<string, Mail>, lang: Lang) => mails[slotOf(lang)] ?? MODELS[lang]
/** Met le nom du candidat, et celui de la compagnie quand elle est connue. Un mot entre accolades inconnu reste visible. */
export function fillMail(m: Mail, p: Profile, airline?: string): Mail {
  const names: Record<string, string> = { prenom: p.firstName, nom: p.lastName }, put = (s: string) => s.replace(/\{(\w+)\}/g, (all, k: string) => names[k] ?? all), named = { ...m, subject: put(m.subject), body: put(m.body) }, out = airline === undefined ? named : nameIt(named, airline)
  return { ...out, subject: out.subject.replace(/\s+/g, ' ').trim(), body: out.body.trim() }
}
/** Les deux modèles, au nom du candidat : seule la compagnie change d'un e-mail à l'autre. Sans nom dans le profil, les accolades restent. */
export function modelMails(mails: Record<string, Mail>, p: Profile): Record<Lang, Mail> {
  const named = (m: Mail) => (p.firstName && p.lastName ? fillMail(m, p) : m)
  return { fr: named(baseMail(mails, 'fr')), en: named(baseMail(mails, 'en')) }
}
export function mailFor(mails: Record<string, Mail>, offer: Offer, p: Profile): Mail {
  const own = mails[offer.id]
  if (own) return own
  const lang = langOf(offer.country), base = baseMail(mails, lang), m = fillMail(base, p, offer.airline), docs = [...new Set([...base.docs, ...offer.documents])]
  return docs.length === base.docs.length ? m : setDocs(m, docs, base.files ?? [], lang)
}
export function cleanMail(x: unknown, kinds: readonly string[]): Mail {
  const o = (x ?? {}) as Record<string, unknown>
  // Un retour à la ligne dans l'objet permettrait d'ajouter des en-têtes.
  return { subject: String(o.subject ?? '').replace(/[\r\n]+/g, ' ').slice(0, 200), body: String(o.body ?? '').slice(0, 20000), docs: [...new Set(Array.isArray(o.docs) ? o.docs : [])].filter((d): d is DocKind => kinds.includes(d)), ...(Array.isArray(o.files) && o.files.length && { files: [...new Set(o.files.filter((x): x is string => typeof x === 'string'))].slice(0, 20) }) }
}

/** Fichiers joints un par un : ceux du candidat, et les doubles d'une même pièce, dont seule la plus récente part d'office. */
export const extras = (docs: { id: string; offerId: string | null; kind: DocKind; filename: string; label?: string | null }[]) =>
  docs.filter((d, i) => !d.offerId && d.kind !== 'lettre' && d.kind !== 'cv' && (d.kind === 'perso' || d.kind === 'autre' || docs.slice(i + 1).some(x => !x.offerId && x.kind === d.kind))).map(d => ({ id: d.id, name: d.label || d.filename, kind: d.kind }))

const EN_METRIC: Partial<Record<Metric, string>> = { total: 'total', pic: 'PIC', picus: 'PICUS', sic: 'SIC', me: 'multi-engine', se: 'single-engine', turbine: 'turbine', jet: 'jet', cs25: 'CS-25', ifr: 'IFR', night: 'night', xc: 'cross-country', multiCrew: 'multi-crew', instructor: 'as instructor', recent12: 'in the last 12 months' }
/** Les heures mises d'office, puis celles que le candidat peut ajouter. */
const MAIN: Metric[] = ['total', 'pic', 'me', 'turbine', 'cs25', 'multiCrew', 'ifr', 'night'], MORE: Metric[] = ['se', 'jet', 'sic', 'picus', 'xc', 'instructor', 'recent12']
/** Lignes prêtes à insérer, tirées du profil. Une information absente ne donne pas de ligne. */
export function mailLines(p: Profile, lang: Lang): Line[] {
  const fr = lang === 'fr', t = translator(lang), out: Line[] = [], and = fr ? ' et ' : ' and '
  const add = (key: keyof typeof LINES, name: string, parts: (Part | '' | false | null)[], old?: string[]) => { const l = parts.filter((x): x is Part => !!x && !!x.text); if (l.length) out.push({ key, label: LINES[key], head: `${name}${fr ? ' : ' : ': '}`, parts: l, ...(old && { old }) }) }
  const plain = (key: string, text: string | false | undefined): Part | false => !!text && { key, text: text.replace(/\s*,\s*|\s+/g, ' ').trim() }
  add('licence', 'Licence', [...p.licences.map(l => plain(`lic-${l.type}-${l.authority}`, `${l.type}(A) ${l.authority}`)), plain('ir', p.ir === 'me' ? 'IR/ME' : p.ir === 'se' ? 'IR/SE' : ''), plain('atpl', !!p.atplTheory && !p.licences.some(l => l.type === 'ATPL') && (fr ? 'ATPL théorique' : 'ATPL theory')), plain('mcc', p.mcc === 'aps' ? 'APS MCC' : p.mcc === 'mcc' && 'MCC'), plain('uprt', !!p.uprt && 'UPRT')])
  const hour = (m: Metric, off: boolean): Part | null => { const v = hoursOf(p, m), end = ` h ${fr ? METRIC[m] : EN_METRIC[m]}`; return v && v.min === v.max && v.min > 0 ? { key: m, text: v.min.toLocaleString(fr ? 'fr-FR' : 'en-GB', { maximumFractionDigits: 2 }) + end, end, ...(off && { off }) } : null }
  add('hours', fr ? 'Expérience' : 'Experience', [...MAIN.map(m => hour(m, false)), ...MORE.map(m => hour(m, true))])
  add('ratings', fr ? 'Qualifications' : 'Ratings', [...(p.types ?? []).flatMap(x => { const h = x.total ?? (x.pic === null && x.sic === null ? 0 : (x.pic ?? 0) + (x.sic ?? 0)); return x.name ? [plain(`type-${x.name}`, x.name), h > 0 && { key: `type-${x.name}-h`, text: `${h.toLocaleString(fr ? 'fr-FR' : 'en-GB', { maximumFractionDigits: 2 })} h ${fr ? 'sur' : 'on'} ${x.name}`, end: ` h ${fr ? 'sur' : 'on'} ${x.name}` }] : [] }), ...p.ratings.map(r => plain(r, t(RATINGS[r])))])
  const m = p.medical, cls = fr ? 'classe ' : 'Class ', until = fr ? "valide jusqu'au " : 'valid until ', limits = 'limitation '
  if (m.cls === '1' || m.cls === '2') add('medical', fr ? 'Médical' : 'Medical', [{ key: 'cls', text: cls + m.cls, start: cls }, !!m.expires && { key: 'until', text: until + t.date(m.expires), start: until }, m.limits.length > 0 && { key: 'limits', text: limits + m.limits.join(and), start: limits }], fr ? ['Certificat médical classe '] : ['Class 1 medical certificate', 'Class 2 medical certificate'])
  add('languages', fr ? 'Langues' : 'Languages', Object.entries(p.languages).filter(([, n]) => n >= 4).map(([c, n]) => { const start = `${fr ? languageName(c).toLowerCase() : t(languageName(c))} ${fr ? 'niveau' : 'level'} `; return { key: c, text: start + n, start } }))
  const from = fr ? 'à partir du ' : 'from '
  add('available', fr ? 'Disponibilité' : 'Availability', [!!p.available && { key: 'from', text: from + t.date(p.available), start: from }, plain('anywhere', !!p.relocate && (fr ? 'mobile partout' : 'willing to relocate'))], fr ? ['Disponible à partir du '] : ['Available from '])
  add('nationality', fr ? 'Nationalité' : 'Nationality', p.nationalities.map(c => plain(c, countryName(c, lang))))
  add('base', fr ? 'Ville' : 'Based in', [plain('city', p.city), plain('country', !!p.country && countryName(p.country, lang))])
  add('phone', fr ? 'Téléphone' : 'Phone', [plain('phone', p.phone)])
  return out
}
