import type { Cv } from './cv'
import { applyEdits, type Edit } from './edits'

/** Quel CV part à une compagnie. « main » : la version écrite par le candidat pour elle. Vide : pas encore choisi. */
export type CvChoice = '' | 'general' | 'adapte' | 'main'
/** Ce que le candidat a décidé pour une offre cochée. Gardé jusqu'à l'envoi : il peut partir et revenir. */
export type Pick = { cv: CvChoice; /** Modifications prises ou laissées, quand il a changé le choix de départ. */ taken: Record<string, boolean>; /** Modifications réécrites par lui. */ texts: Record<string, string>; /** Sa phrase pour cette compagnie, ajoutée à la lettre. */ phrase: string; /** Relue par lui. */ seen: boolean }
export const newPick: Pick = { cv: '', taken: {}, texts: {}, phrase: '', seen: false }
export const LETTER = 'lettre'

/** Prise d'office, sauf si elle contient un nombre que le dossier ne connaît pas. */
export const isOn = (p: Pick, e: { id: string; warn?: string[] }) => p.taken[e.id] ?? !e.warn?.length
export const chosen = (p: Pick, edits: Edit[]): Edit[] => (p.cv === 'adapte' ? edits.filter(e => isOn(p, e)).map(e => (p.texts[e.id] === undefined ? e : { ...e, text: p.texts[e.id] })) : [])
/** Le CV adapté. Null si rien ne change : le CV générique part tel quel. */
export const cvFor = (base: Cv | null, p: Pick, edits: Edit[]): Cv | null => { const list = chosen(p, edits); return base && list.length ? applyEdits(base, list) : null }

/** Ce que l'IA a écrit ne part jamais sans avoir été relu. */
export const unread = (x: Pick & { ai: string | null }) => x.cv === 'adapte' && (x.ai === 'busy' || (x.ai === 'ready' && !x.seen))

/** La phrase du candidat se place après l'entrée en matière, avant ce qui parle de lui. */
export function withPhrase(letter: string, phrase: string) {
  const s = phrase.trim(); if (!s) return letter
  const parts = letter.trim().split(/\n\s*\n/), hello = parts.length > 1 && parts[0].length < 80 && /[,:!]\s*$/.test(parts[0]) ? 1 : 0
  parts.splice(Math.min(hello + 1, parts.length), 0, s); return parts.join('\n\n')
}
/** Refuse tout ce qui n'a pas la forme d'un choix, et borne les tailles. */
export function cleanPatch(x: unknown): Partial<Pick> {
  const o = (x ?? {}) as Record<string, unknown>, map = <V>(v: unknown, f: (y: unknown) => V | null) => Object.fromEntries(Object.entries((v && typeof v === 'object' ? v : {}) as Record<string, unknown>).slice(0, 60).flatMap(([k, y]) => { const z = f(y); return /^[\w-]{1,40}$/.test(k) && k !== '__proto__' && z !== null ? [[k, z]] : [] })) as Record<string, V>
  return {
    ...(['general', 'adapte', 'main'].includes(o.cv as string) && { cv: o.cv as CvChoice }), ...(o.taken !== undefined && { taken: map(o.taken, y => (typeof y === 'boolean' ? y : null)) }),
    ...(o.texts !== undefined && { texts: map(o.texts, y => (typeof y === 'string' ? y.slice(0, 8000) : null)) }), ...(typeof o.phrase === 'string' && { phrase: o.phrase.slice(0, 1500) }), ...(typeof o.seen === 'boolean' && { seen: o.seen }),
  }
}
