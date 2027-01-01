import type { DocKind, Profile } from '../lib/types'
import { countryName } from '../lib/geo'

export type Field = {
  id: string; label: string; type: string; required: boolean; value: string
  options?: { value: string; text: string }[]
}
export type Context = { profile: Profile; login: string; password: string; letter: string; answers: Record<string, string> }
export type Plan =
  | { do: 'fill'; value: string } | { do: 'choose'; value: string } | { do: 'check' }
  | { do: 'file'; kind: DocKind } | { do: 'skip' } | { do: 'ask'; key: string }

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[*:?]/g, ' ').replace(/\s+/g, ' ').trim()
export const questionKey = (label: string) => plain(label).replace(/[^a-z0-9]+/g, '-').slice(0, 80)

const FILES: [DocKind, RegExp][] = [
  ['lettre', /cover|motivation/], ['cv', /\bcv\b|curriculum|resume|lebenslauf/], ['medical', /medical/], ['carnet', /log ?book|carnet/], ['mcc', /\bmcc\b/], ['uprt', /uprt/],
  ['ecole', /school|ecole|training report/], ['atpl', /atpl/], ['passeport', /passport(?! photo)|passeport|reisepass|pasaporte/], ['anglais', /toeic|toefl|ielts|english|anglais/],
  ['incident', /incident|accident/], ['qualification', /type rating|qualification de type/], ['travail', /work permit|\bvisa\b|permis de travail/], ['casier', /criminal|casier/], ['photo', /photo/],
  ['recommandation', /recommend|recommand/], ['diplome', /diplom|degree/], ['licence', /licen[cs]e|lizenz|licencia/],
]
const yes = /^(oui|yes|ja|si|true|1)$/, no = /^(non|no|nein|false|0)$/

// Du plus précis au plus général : la première règle qui reconnaît le libellé gagne.
const RULES: [RegExp, (c: Context) => string | number | boolean | null | undefined][] = [
  [/first name|given name|prenom|vorname/, c => c.profile.firstName],
  [/last name|surname|family name|nom de famille|nachname|apellido|^nom$/, c => c.profile.lastName],
  [/^(full )?name$|nom complet|nom et prenom/, c => `${c.profile.firstName} ${c.profile.lastName}`.trim()],
  [/e-?mail|courriel/, c => c.login], [/phone|mobile|telephone|telefon/, c => c.profile.phone],
  [/birth|naissance|geburt|nacimiento/, c => c.profile.birthDate],
  [/nationalit|citizenship|nacionalidad/, c => c.profile.nationalities.map(countryName).join(', ')],
  [/\bcity\b|ville|stadt|ciudad/, c => c.profile.city], [/^country|country of residence|^pays|^land$|^pais$/, c => c.profile.country && countryName(c.profile.country)],
  [/\bpic\b|pilot.in.command|commandant de bord/, c => c.profile.picHours],
  [/total.*(hours|time|heures)|(hours|heures).*total|flight hours|heures de vol|flugstunden/, c => c.profile.totalHours],
  [/licen[cs]e.*(authority|autorite)|issuing authority|autorite.*(licence|delivr)/, c => c.profile.licences[0]?.authority],
  [/licen[cs]e type|type.*licen[cs]e|^licen[cs]e$|^licen[cs]e held/, c => c.profile.licences[0]?.type],
  [/instrument rating|\bir ?\/ ?me\b|\bme ?\/ ?ir\b/, c => c.profile.meIr], [/atpl/, c => c.profile.atplTheory], [/uprt/, c => c.profile.uprt],
  [/\bmcc\b/, c => c.profile.mcc === null ? null : c.profile.mcc !== 'none'], [/medical/, c => c.profile.medical1],
  [/(icao|oaci|english|anglais).*(level|niveau)|(level|niveau).*(english|anglais)/, c => c.profile.languages.en],
  [/height|taille/, c => c.profile.heightCm],
  [/cover letter|motivation/, c => c.letter],
]

/** Décide quoi faire d'un champ. Une case ou une question inconnue n'est jamais devinée. */
export function plan(f: Field, c: Context): Plan {
  const label = plain(f.label), key = questionKey(f.label)
  if (f.type === 'password') return { do: 'fill', value: c.password }
  if (f.type === 'file') {
    const kind = FILES.find(([, r]) => r.test(label))?.[0]
    return kind ? { do: 'file', kind } : f.required ? { do: 'file', kind: 'autre' } : { do: 'skip' }
  }
  if (f.type === 'checkbox') {
    // Le mandat du candidat couvre les conditions du site et l'exactitude du dossier, rien d'autre.
    if (f.required && /privacy|confidentialite|terms|conditions|data protection|datenschutz|certif|exact|accurate|rgpd|gdpr/.test(label)) return { do: 'check' }
    if (!f.required) return { do: 'skip' }
    const a = c.answers[key]
    return a === undefined ? { do: 'ask', key } : yes.test(plain(a)) ? { do: 'check' } : { do: 'skip' }
  }
  const known: string | number | boolean | null | undefined = (c.answers[key] as string | undefined) ?? RULES.find(([r]) => r.test(label))?.[1](c)
  const has = known !== undefined && known !== null && known !== ''
  if (f.options) {
    const real = f.options.filter(o => o.value !== '')
    if (has) {
      const v = plain(String(known))
      const hit = real.find(o => plain(o.text) === v || plain(o.value) === v)
        ?? (known === true ? real.find(o => yes.test(plain(o.text))) : known === false ? real.find(o => no.test(plain(o.text))) : undefined)
        ?? (typeof known === 'number' ? real.find(o => new RegExp(`\\b${known}\\b`).test(o.text)) : undefined)
      if (hit) return { do: 'choose', value: hit.value }
    }
    return f.required ? { do: 'ask', key } : { do: 'skip' }
  }
  if (!has) return f.required ? { do: 'ask', key } : { do: 'skip' }
  return { do: 'fill', value: typeof known === 'boolean' ? (known ? 'Oui' : 'Non') : String(known) }
}
