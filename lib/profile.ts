import { emptyProfile, HOUR_ROWS, type HourCol, type HourRow, type Metric, type Profile } from './types'

/** Un profil enregistré par une version précédente garde ses réponses. */
export function normalizeProfile(raw: Record<string, any>): Profile {
  const { meIr, medical1, ...rest } = raw
  const p: Profile = { ...emptyProfile, ...rest, medical: { ...emptyProfile.medical, ...rest.medical } }
  if (p.ir === null && meIr === true) p.ir = 'me'
  if (p.medical.cls === null && medical1 === true) p.medical.cls = '1'
  return p
}

const ROWS = Object.entries(HOUR_ROWS) as [HourRow, (typeof HOUR_ROWS)[HourRow]][]
type RowInfo = (typeof HOUR_ROWS)[HourRow]
const sum = (p: Profile, rows: (r: RowInfo) => boolean, cols: (c: HourCol) => boolean) =>
  Math.round(ROWS.filter(([, r]) => rows(r)).reduce((t, [k]) => t + Object.entries(p.hours[k] ?? {}).reduce((a, [c, n]) => a + (cols(c as HourCol) ? n ?? 0 : 0), 0), 0) * 100) / 100
const any = () => true
/** Heures placées dans la répartition. */
export const placed = (p: Profile) => sum(p, any, any)
const WHAT: Record<string, [(r: RowInfo) => boolean, boolean]> = {
  se: [r => !r.me, false], me: [r => r.me, false], picMe: [r => r.me, true], turbine: [r => r.turbine, false], picTurbine: [r => r.turbine, true],
  jet: [r => r.jet, false], cs23: [r => !r.cs25, false], cs25: [r => r.cs25, false],
}

/**
 * Ce qu'on sait d'un total : au moins min, au plus max. Les heures pas encore réparties
 * peuvent être n'importe où, donc elles n'écartent jamais une offre à tort.
 */
export function hoursOf(p: Profile, m: Metric): { min: number; max: number } | null {
  const grid = placed(p), total = p.totalHours === null ? (grid || null) : Math.max(p.totalHours, grid)
  if (m === 'total') return total === null ? null : { min: total, max: total }
  const rest = total === null ? Infinity : total - grid
  if (m === 'pic') {
    const pic = sum(p, any, c => c === 'pic')
    if (p.picHours !== null) { const n = Math.max(p.picHours, pic); return { min: n, max: n } }
    return total === null ? null : { min: pic, max: pic + sum(p, any, c => c === 'other') + rest }
  }
  if (m in WHAT) {
    if (total === null) return null
    const [rows, onlyPic] = WHAT[m], sure = sum(p, rows, c => !onlyPic || c === 'pic'), maybe = onlyPic ? sum(p, rows, c => c === 'other') : 0
    const cap = onlyPic && p.picHours !== null ? Math.max(p.picHours, sure) : Infinity
    return { min: sure, max: Math.min(cap, sure + maybe + rest) }
  }
  const v = p.extras[m as keyof Profile['extras']]
  return v !== undefined ? { min: v, max: v } : m !== 'sim' && total !== null ? { min: 0, max: total } : null
}

/** Incohérences à signaler, sans rien bloquer. */
export function hourWarnings(p: Profile) {
  const out: string[] = [], grid = placed(p), n = (x: number) => x.toLocaleString('fr-FR')
  if (p.totalHours !== null && grid > p.totalHours) out.push(`La répartition fait ${n(grid)} h, plus que ton total de ${n(p.totalHours)} h.`)
  const pic = sum(p, any, c => c === 'pic'), total = hoursOf(p, 'total')?.min
  if (p.picHours !== null && pic > p.picHours) out.push(`La répartition contient ${n(pic)} h CDB, plus que les ${n(p.picHours)} h indiquées.`)
  if (total !== undefined) {
    if (p.picHours !== null && p.picHours > total) out.push('Tes heures CDB dépassent ton total.')
    for (const [k, v] of Object.entries(p.extras)) if (k !== 'sim' && v > total) { out.push('Une de tes heures en conditions dépasse ton total.'); break }
  }
  return out
}
