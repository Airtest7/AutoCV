import type { Profile } from './types'

/** Contenu d'un CV. Le corps d'une section est du texte ; une ligne qui commence par « - » est une puce. */
export type Cv = { headline: string; summary: string; sections: Section[]; lang?: 'fr' | 'en'; /** Titre et présentation tirés du profil, tant que le candidat ne les a pas réécrits. */ auto?: ('headline' | 'summary')[] }
/** side : rangée dans la colonne de côté. from : remplie depuis le profil, qu'elle suit tant que le candidat ne l'a pas réécrite. */
export type Section = { title: string; body: string; side?: boolean; from?: From }
export type From = 'hours' | 'licences' | 'types' | 'medical' | 'languages' | 'available'
const FROM: readonly string[] = ['hours', 'licences', 'types', 'medical', 'languages', 'available']
export const emptyCv: Cv = { headline: '', summary: '', sections: [] }

const HEADING = /^(profil|profile|summary|à propos|about|objectif|exp[ée]riences?( professionnelles?)?|(work |professional )?experience|formations?( et dipl[ôo]mes)?|education|training|licen[cs]es?.*|qualifications?|ratings?|flight (experience|hours|time)|exp[ée]rience (de vol|a[ée]ronautique)|heures de vol|comp[ée]tences|skills|langues|languages|centres? d.int[ée]r[êe]ts?|interests|hobbies|r[ée]f[ée]rences|certifi.*)\s*:?$/i
const CONTACT = /@|^\+?[\d ().-]{9,}$/

/** Découpe le texte d'un CV en sections d'après ses titres. Ce qui n'est pas reconnu est gardé tel quel. */
export function parseCv(text: string, p: Pick<Profile, 'firstName' | 'lastName'>): Cv {
  const lines = text.replace(/\r/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim().replace(/^[•●▪◦–]\s*/, '- ')).filter(Boolean)
  const cv: Cv = { headline: '', summary: '', sections: [] }, head: string[] = []
  let cur: { title: string; lines: string[] } | null = null
  const close = () => {
    if (!cur) return
    const body = cur.lines.join('\n')
    if (/^(profil|profile|summary|à propos|about|objectif)/i.test(cur.title)) cv.summary = body
    else cv.sections.push({ title: cur.title, body })
  }
  for (const line of lines) {
    if (HEADING.test(line) && line.length < 50) { close(); cur = { title: line.replace(/\s*:$/, ''), lines: [] } }
    else if (cur) cur.lines.push(line)
    else head.push(line)
  }
  close()
  const name = `${p.firstName} ${p.lastName}`.trim().toLowerCase()
  const rest = head.filter((l, i) => !CONTACT.test(l) && l.toLowerCase() !== name && !(i === 0 && /^[\p{L}' -]{3,40}$/u.test(l)))
  if (rest[0] && rest[0].length < 90) cv.headline = rest.shift()!
  if (rest.length) { if (cv.summary || !cv.sections.length) cv.sections.unshift({ title: 'Informations', body: rest.join('\n') }); else cv.summary = rest.join('\n') }
  return cv
}

export const cvText = (c: Cv) => [c.headline, c.summary, ...c.sections.map(s => `${s.title}\n${s.body}`)].filter(Boolean).join('\n\n')

/** Refuse tout ce qui n'a pas la forme d'un CV, et borne les tailles. */
export function cleanCv(x: unknown): Cv {
  const o = (x ?? {}) as Record<string, unknown>, str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '')
  return {
    headline: str(o.headline, 200), summary: str(o.summary, 3000), ...((o.lang === 'fr' || o.lang === 'en') && { lang: o.lang }), ...(Array.isArray(o.auto) && { auto: (['headline', 'summary'] as const).filter(k => (o.auto as unknown[]).includes(k)) }),
    sections: (Array.isArray(o.sections) ? o.sections : []).slice(0, 20).map(s => ({ title: str(s?.title, 120), body: str(s?.body, 8000), ...(typeof s?.side === 'boolean' && { side: s.side }), ...(FROM.includes(s?.from) && { from: s.from as From }) })).filter(s => s.title || s.body),
  }
}
