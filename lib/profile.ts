import { findAircraft } from './aircraft'
import { fr, type T } from './i18n'
import { emptyProfile, HOUR_ROWS, type HourCol, type HourRow, type Metric, type Profile, type TypeRating } from './types'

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
const r2 = (n: number) => Math.round(n * 100) / 100, add = (o: object | undefined) => r2(Object.values(o ?? {}).reduce((a: number, n) => a + (n ?? 0), 0))

/** Ligne d'heures d'une qualification de type : l'avion la donne, sinon la certification cochée. */
export const typeRow = (t: TypeRating): HourRow | null => findAircraft(t.name)?.row ?? (t.cs === '25' ? 'jet25' : t.cs === '23' ? 'jet23' : null)
/** Heures des qualifications de type, rangées par ligne. */
export function typeHours(p: Profile) {
  const out: Partial<Record<HourRow, { pic: number; sic: number; other: number; names: string[] }>> = {}
  for (const t of p.types ?? []) {
    const row = typeRow(t), pic = t.pic ?? 0, sic = t.sic ?? 0, other = Math.max(0, r2((t.total ?? 0) - pic - sic)); if (!row || !(pic + sic + other)) continue
    const to = (out[row] ??= { pic: 0, sic: 0, other: 0, names: [] }); to.pic = r2(to.pic + pic); to.sic = r2(to.sic + sic); to.other = r2(to.other + other); to.names.push(t.name)
  }
  return out
}
/**
 * Répartition complète : ce que le candidat a saisi, complété par ses heures sur type.
 * Les deux décrivent les mêmes vols : on garde le plus grand, on n'additionne jamais.
 */
export function grid(p: Profile): Profile['hours'] {
  const out = structuredClone(p.hours)
  for (const [row, t] of Object.entries(typeHours(p)) as [HourRow, { pic: number; sic: number; other: number }][]) {
    const mine = out[row] ?? {}, sum = add(mine), cells = { ...mine }
    // Des heures « autre » peuvent être celles qu'on précise ici.
    let spare = mine.other ?? 0
    for (const c of ['pic', 'sic'] as const) { const have = c === 'sic' ? r2((mine.sic ?? 0) + (mine.picus ?? 0)) : mine.pic ?? 0, more = r2(t[c] - have); if (more > 0) { cells[c] = r2((mine[c] ?? 0) + more); spare = Math.max(0, r2(spare - more)) } }
    const fn = add({ ...cells, other: 0 }); cells.other = Math.max(spare, r2(Math.max(sum, t.pic + t.sic + t.other) - fn))
    if (!cells.other) delete cells.other
    out[row] = cells
  }
  return out
}
const sum = (g: Profile['hours'], rows: (r: RowInfo) => boolean, cols: (c: HourCol) => boolean) =>
  r2(ROWS.filter(([, r]) => rows(r)).reduce((t, [k]) => t + Object.entries(g[k] ?? {}).reduce((a, [c, n]) => a + (cols(c as HourCol) ? n ?? 0 : 0), 0), 0))
const any = () => true
/** Heures placées dans la répartition. */
export const placed = (p: Profile) => sum(grid(p), any, any)
const WHAT: Record<string, [(r: RowInfo) => boolean, boolean]> = {
  se: [r => !r.me, false], me: [r => r.me, false], picMe: [r => r.me, true], turbine: [r => r.turbine, false], picTurbine: [r => r.turbine, true],
  jet: [r => r.jet, false], cs23: [r => !r.cs25, false], cs25: [r => r.cs25, false],
}
// Un total en contient d'autres : des heures sur jet sont aussi des heures sur turbine.
const INSIDE: Partial<Record<Metric, Metric[]>> = { me: ['picMe', 'cs25'], turbine: ['jet', 'picTurbine', 'cs25'] }
const REST: Partial<Record<Metric, Metric>> = { se: 'me', me: 'se', cs23: 'cs25', cs25: 'cs23' }

/**
 * Ce qu'on sait d'un total : au moins min, au plus max. Les heures pas encore réparties
 * peuvent être n'importe où, donc elles n'écartent jamais une offre à tort.
 */
export function hoursOf(p: Profile, m: Metric): { min: number; max: number } | null {
  const g = grid(p), filled = sum(g, any, any), declared = p.totals ?? {}, sure0 = Math.max(filled, ...Object.values(declared).map(n => n ?? 0))
  const total = p.totalHours === null ? (sure0 || null) : Math.max(p.totalHours, filled)
  if (m === 'total') return total === null ? null : { min: total, max: total }
  const rest = total === null ? Infinity : r2(total - filled)
  if (m === 'pic') {
    const pic = sum(g, any, c => c === 'pic')
    if (p.picHours !== null) { const n = Math.max(p.picHours, pic); return { min: n, max: n } }
    return total === null ? null : { min: pic, max: r2(pic + sum(g, any, c => c === 'other') + rest) }
  }
  if (m === 'sic' || m === 'picus' || m === 'dual') {
    const sure = sum(g, any, c => c === m), said = declared[m]
    return said !== undefined ? { min: Math.max(said, sure), max: Math.max(said, sure) } : total === null ? null : { min: sure, max: r2(sure + sum(g, any, c => c === 'other') + rest) }
  }
  if (m in WHAT) {
    const [rows, onlyPic] = WHAT[m], inGrid = sum(g, rows, c => !onlyPic || c === 'pic'), said = declared[m]
    const sure = Math.max(inGrid, ...(INSIDE[m] ?? []).map(x => declared[x] ?? 0))
    if (said !== undefined) { const n = Math.max(said, sure); return { min: n, max: n } }
    if (total === null) return null
    // « 205 h au total dont 32 h ME » dit aussi 173 h SE.
    const other = REST[m] && declared[REST[m]]
    if (other !== undefined && p.totalHours !== null) { const n = Math.max(sure, r2(total - other)); return { min: n, max: n } }
    const maybe = onlyPic ? sum(g, rows, c => c === 'other') : 0, cap = onlyPic && p.picHours !== null ? Math.max(p.picHours, sure) : Infinity
    return { min: sure, max: Math.max(sure, Math.min(cap, r2(inGrid + maybe + rest))) }
  }
  const v = p.extras[m as keyof Profile['extras']]
  // Un avion CS-25 vole en équipage : ses heures comptent sans qu'on les ressaisisse.
  const crew = m === 'multiCrew' ? sum(g, r => r.cs25, any) : 0
  if (crew > (v ?? 0)) return { min: crew, max: v !== undefined ? crew : Math.max(crew, total ?? crew) }
  return v !== undefined ? { min: v, max: v } : m !== 'sim' && total !== null ? { min: 0, max: total } : null
}

const NATIVE: Record<string, string> = Object.fromEntries(Object.entries({ fr: 'FR MC', de: 'DE AT LI', es: 'ES MX AR CO CL PE VE EC UY PY BO CR PA DO GT HN SV NI CU', it: 'IT SM', pt: 'PT BR AO MZ CV', nl: 'NL', pl: 'PL', el: 'GR CY', tr: 'TR', ru: 'RU', zh: 'CN TW', ja: 'JP', en: 'US GB IE AU NZ', ar: 'SA AE EG JO KW QA OM BH LB MA DZ TN' }).flatMap(([l, c]) => c.split(' ').map(x => [x, l])))
/** Ce qu'une licence prouve déjà. Ne remplit que les réponses manquantes. */
export function implied(p: Profile): { profile: Profile; why: Partial<Record<'atplTheory' | 'mcc' | 'ir' | 'types', string>> } {
  const why: ReturnType<typeof implied>['why'] = {}, next = { ...p }, has = (t: string, not?: string) => p.licences.find(l => l.type === t && l.authority !== not)
  const atpl = has('ATPL'), mpl = has('MPL'), by = (l: { type: string; authority: string }) => `${l.type} ${l.authority}`
  if (p.atplTheory === null && (atpl ?? mpl)) { next.atplTheory = true; why.atplTheory = by((atpl ?? mpl)!) }
  // L'ATP américain s'obtient sans MCC : on ne le déduit pas.
  const mcc = has('ATPL', 'FAA') ?? mpl; if (p.mcc === null && mcc) { next.mcc = 'mcc'; why.mcc = by(mcc) }
  // L'ATPL exige une IR multimoteur ; l'ATP américain porte les privilèges IFR de la classe qu'il couvre.
  const ir = atpl ?? mpl; if (p.ir === null && ir) { next.ir = ir.authority !== 'FAA' || p.ratings.includes('mepLand') || p.types?.some(x => x.valid) ? 'me' : 'se'; why.ir = by(ir) }
  // La langue du pays dont on a la nationalité : inutile de la demander.
  const own = p.nationalities.map(n => NATIVE[n]).filter(c => c && p.languages[c] === undefined); if (own.length) next.languages = { ...Object.fromEntries(own.map(c => [c, 6])), ...p.languages }
  // Une qualification de type figure toujours sur un CV : si les heures y ont été lues sans elle, c'est qu'il n'y en a pas.
  if (p.types === null && p.totalHours !== null && p.totalHours < 1500) { next.types = []; why.types = 'CV' }
  return { profile: next, why }
}

/** Incohérences à signaler, sans rien bloquer. */
export function hourWarnings(p: Profile, t: T = fr) {
  const out: string[] = [], g = grid(p), filled = placed(p), n = t.n
  if (p.totalHours !== null && filled > p.totalHours) out.push(t(`La répartition fait ${n(filled)} h, plus que ton total de ${n(p.totalHours)} h.`, `The breakdown adds up to ${n(filled)} h, more than your total of ${n(p.totalHours)} h.`))
  const pic = sum(g, any, c => c === 'pic'), total = hoursOf(p, 'total')?.min
  if (p.picHours !== null && pic > p.picHours) out.push(t(`La répartition contient ${n(pic)} h CDB, plus que les ${n(p.picHours)} h indiquées.`, `The breakdown contains ${n(pic)} h PIC, more than the ${n(p.picHours)} h you entered.`))
  if (total !== undefined) {
    if (p.picHours !== null && p.picHours > total) out.push(t('Tes heures CDB dépassent ton total.', 'Your PIC hours exceed your total.'))
    for (const [k, v] of Object.entries(p.extras)) if (k !== 'sim' && v > total) { out.push(t('Une de tes heures en conditions dépasse ton total.', 'One of your condition hours exceeds your total.')); break }
  }
  return out
}
