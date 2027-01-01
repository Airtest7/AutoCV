import type { HourNote } from './hours'
import { HOUR_COLS, HOUR_ROWS, type HourCol, type HourRow, type Profile } from './types'

/** Cases d'heures du profil où un nombre lu peut aller, avec leur nom dans les deux langues. */
export const HOUR_PATHS: [group: [string, string], [path: string, fr: string, en: string][]][] = [
  [['Totaux', 'Totals'], [['totalHours', 'Total', 'Total time'], ['picHours', 'Commandant de bord (CDB)', 'Pilot in command (PIC)'], ['totals.picus', 'PICUS', 'PICUS'], ['totals.sic', 'Copilote', 'Second in command (SIC)'], ['totals.dual', 'Double commande', 'Dual received'], ['extras.instructor', 'Instruction donnée', 'Instruction given']]],
  [['Par catégorie', 'By category'], [['totals.se', 'Monomoteur (SE)', 'Single-engine (SE)'], ['totals.me', 'Multimoteur (ME)', 'Multi-engine (ME)'], ['totals.picMe', 'Multimoteur, CDB', 'Multi-engine PIC'], ['totals.turbine', 'Turbine', 'Turbine'], ['totals.picTurbine', 'Turbine, CDB', 'Turbine PIC'], ['totals.jet', 'Jet', 'Jet'], ['totals.cs23', 'CS-23 et léger', 'CS-23 / Part 23'], ['totals.cs25', 'CS-25', 'CS-25 / Part 25']]],
  [['Conditions de vol', 'Flight conditions'], [['extras.ifr', 'IFR', 'IFR'], ['extras.night', 'Nuit', 'Night'], ['extras.xc', 'Navigation', 'Cross-country'], ['extras.multiCrew', 'Équipage multiple', 'Multi-crew'], ['extras.recent12', '12 derniers mois', 'Last 12 months'], ['extras.recent90', '90 derniers jours', 'Last 90 days'], ['extras.sim', 'Simulateur', 'Simulator']]],
  [['Avion et fonction', 'Aircraft and role'], (['sep', 'mep', 'set'] as HourRow[]).flatMap(r => (['pic', 'dual', 'sic'] as HourCol[]).map((c): [string, string, string] => [`hours.${r}.${c}`, `${HOUR_ROWS[r].short}, ${HOUR_COLS[c].toLowerCase().replace('cdb', 'CDB')}`, `${HOUR_ROWS[r].short}, ${{ pic: 'PIC', dual: 'dual', sic: 'SIC', picus: 'PICUS', other: 'other' }[c]}`]))],
]
const FLAT = new Map(HOUR_PATHS.flatMap(([, l]) => l).map(([p, ...names]) => [p, names] as const))
export const isHourPath = (p: string) => FLAT.has(p)
export function hourLabel(path: string, lang: 'fr' | 'en'): string {
  const known = FLAT.get(path); if (known) return known[lang === 'fr' ? 0 : 1]
  if (path === 'types') return lang === 'fr' ? 'Heures sur type' : 'Hours on type'
  const [, row, col] = path.split('.') as [string, HourRow, HourCol | undefined], r = HOUR_ROWS[row]
  return r ? `${r.short}${r.short.startsWith('CS') ? (r.jet ? ' jet' : ' turboprop') : ''}${col && col !== 'other' ? `, ${lang === 'fr' ? HOUR_COLS[col].toLowerCase().replace('cdb', 'CDB') : { pic: 'PIC', dual: 'dual', sic: 'SIC', picus: 'PICUS' }[col]}` : ''}` : path
}
/** Place d'un nombre dans sa ligne, quelle que soit la façon dont il est écrit. */
export function findNumber(line: string, n: number): [number, number] | null {
  const m = line.match(new RegExp(`(?<![\\d])${String(Math.floor(n)).replace(/\B(?=(\d{3})+$)/g, "[\\s\\u00a0\\u202f.,\u2019']?")}(?:[.,:hH’']\\d{1,2}(?!\\d))?(?!\\d)`))
  return m ? [m.index!, m.index! + m[0].length] : null
}
/** Valeur actuelle d'une case. */
export function hourAt(p: Profile, path: string): number | null { const v = path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], p); return typeof v === 'number' ? v : null }
/** Écrit ou vide une case, sans laisser de ligne vide derrière. */
export function setHour(p: Profile, path: string, n: number | null) {
  const keys = path.split('.'), last = keys.pop()!, to = keys.reduce<Record<string, any>>((o, k) => (o[k] ??= {}), p)
  if (n !== null) to[last] = n; else if (keys.length) delete to[last]; else to[last] = null
  if (keys[0] === 'hours' && !Object.keys(to).length) delete p.hours[keys[1] as HourRow]
  delete p.sources[path]
}
/** Le candidat dit à quoi correspond un nombre lu. « rien » : il ne compte pas. */
export function placeNote(p: Profile, note: HourNote, to: string): { profile: Profile; note: HourNote } {
  const next = structuredClone(p)
  // La case où ce nombre avait été rangé par erreur se vide, sauf si elle contient autre chose.
  if (note.path && note.path !== to && isHourPath(note.path) && hourAt(next, note.path) === note.n) setHour(next, note.path, null)
  if (to !== 'rien' && isHourPath(to)) setHour(next, to, note.n)
  return { profile: next, note: { line: note.line, n: note.n, path: to === 'rien' ? null : to, ok: true } }
}
/** Une pièce relue remplace sa lecture précédente : ce qu'elle avait mal compris ne reste pas. Une valeur confirmée par le candidat ne bouge pas. */
export function forgetHours(p: Profile, source: { name: string; kind: string }): Profile {
  const next = structuredClone(p)
  for (const [path, s] of Object.entries(p.sources)) if (s.name === source.name && s.kind === source.kind && /^(?:totalHours|picHours|(?:hours|totals|extras)\.)/.test(path)) setHour(next, path, null)
  return next
}
/** Nombres que le candidat doit préciser, et cases pour lesquelles la pièce donne deux valeurs. */
export function openNotes(notes: HourNote[]) {
  const asks = notes.map((note, i) => ({ note, i })).filter(x => !x.note.ok && x.note.path === null), twice = new Map<string, { note: HourNote; i: number }[]>()
  for (const [i, note] of notes.entries()) if (note.path && !note.ok && isHourPath(note.path) && notes.some(x => x.path === note.path && x.why === 'deux' && !x.ok) && note.why !== 'somme') { const l = twice.get(note.path) ?? []; if (!l.some(x => x.note.n === note.n)) l.push({ note, i }); twice.set(note.path, l) }
  return { asks, twice: [...twice].filter(([, l]) => l.length > 1) }
}
