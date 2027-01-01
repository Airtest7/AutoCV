import type { Cv, Section } from './cv'

/** Une modification proposée pour une compagnie. Le candidat prend, corrige ou refuse chacune. */
export type Edit = { id: string; at: 'headline' | 'summary' | 'section' | 'new' | 'order'; /** Section visée, d'après sa place dans le CV de départ. */ i?: number; title?: string; text?: string; order?: number[]; why: string; /** Nombres que le dossier ne contient pas : à relire avant d'accepter. */ warn?: string[] }
/** Point demandé par l'annonce et rempli par le candidat. « said » : son CV le dit déjà. « by » : la modification qui l'ajoute. */
export type Point = { label: string; said: boolean; by?: string }
/** base : le CV de départ. Il n'est jamais modifié. */
export type Proposal = { points?: Point[]; by: 'ia' | 'site'; base: Cv; edits: Edit[]; letter: { text: string; why: string; warn?: string[] } | null; /** À savoir avant de choisir. */ note?: string }

/** Le CV avec les seules modifications acceptées. */
export function applyEdits(base: Cv, edits: Edit[]): Cv {
  const cv: Cv = { ...base }, kept: (Section & { at: number })[] = base.sections.map((s, at) => ({ ...s, at })), added: Section[] = []
  for (const e of edits) {
    if ((e.at === 'headline' || e.at === 'summary') && e.text !== undefined) { cv[e.at] = e.text; if (cv.auto) cv.auto = cv.auto.filter(a => a !== e.at) }
    else if (e.at === 'section') { const s = kept.find(s => s.at === e.i); if (s) { if (e.title) s.title = e.title; if (e.text !== undefined) s.body = e.text; delete s.from } }
    else if (e.at === 'new' && e.text?.trim()) added.push({ title: e.title ?? '', body: e.text })
  }
  const order = edits.find(e => e.at === 'order')?.order; if (order) kept.sort((a, b) => rank(order, a.at) - rank(order, b.at))
  cv.sections = [...kept.map(({ at: _, ...s }) => s), ...added]
  return cv
}
const rank = (order: number[], i: number) => { const n = order.indexOf(i); return n < 0 ? order.length + i : n }
/** Texte actuel de l'endroit visé. */
export const before = (base: Cv, e: Edit) => (e.at === 'headline' || e.at === 'summary' ? base[e.at] : e.at === 'section' ? base.sections[e.i!]?.body ?? '' : '')

/** Lignes ajoutées, retirées ou gardées entre deux textes, pour voir d'un coup d'œil ce qui change. */
export function lineDiff(a: string, b: string): { k: '=' | '+' | '-'; s: string }[] {
  const x = a.split('\n').filter(Boolean), y = b.split('\n').filter(Boolean), n = x.length, m = y.length, t = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0)), out: { k: '=' | '+' | '-'; s: string }[] = []
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1])
  for (let i = 0, j = 0; i < n || j < m;) if (i < n && j < m && x[i] === y[j]) { out.push({ k: '=', s: x[i] }); i++; j++ } else if (i < n && (j >= m || t[i + 1][j] >= t[i][j + 1])) out.push({ k: '-', s: x[i++] }); else out.push({ k: '+', s: y[j++] })
  return out
}
