import { aircraftAt, type Aircraft } from './aircraft'
import type { Extra, HourCol, HourRow, Metric, Profile, TypeRating } from './types'

/** Un morceau de texte et sa place sur la ligne : c'est ce qui permet de relire un tableau. */
export type Cell = { x: number; w: number; text: string }
export type Line = Cell[]

/** Texte sans coordonnées : les colonnes se devinent aux tabulations, barres et espaces multiples. */
export const textLines = (raw: string): Line[] => raw.replace(/\r/g, '').split('\n').map(l => {
  const out: Line = []
  for (const m of l.matchAll(/[^\t|\s](?:(?! {2,}|\t|\|).)*/g)) out.push({ x: m.index, w: m[0].trimEnd().length, text: m[0].trim() })
  return out
}).filter(l => l.length)

type Cond = 'ifrSim' | 'ifrAct' | 'course' | Extra
type Tags = { row?: HourRow; eng?: 'se' | 'me'; pw?: 'piston' | 'tp' | 'turbine' | 'jet'; cs?: '23' | '25'; fn?: Exclude<HourCol, 'other'>; cond?: Cond; total?: boolean; weak?: boolean; ac?: Aircraft }
type Tok = { k: 'tag'; tags: Tags } | { k: 'num'; n: number; unit: boolean; year: boolean } | { k: 'sep' | 'colon' | 'open' | 'close' | 'word' }

const tag = (tags: Tags) => tags
// Du plus précis au plus général. « MAJ » : l'abréviation ne compte qu'en majuscules, pour ne pas lire « set » ou « me » dans une phrase.
const LABELS: [RegExp, Tags, 'MAJ'?][] = ([
  ['(?:commandants?(?: de bord)?|cdb|pilot.?in.?command|pic) ?(?:\\(?u\\/?s\\)?|sous supervision|under supervision)|picus|p1 ?\\/?u\\/?s|spic|student pic', tag({ fn: 'picus' })],
  ['dual ?(?:instruction )?given|instruction (?:given|donnee)|(?:flight |ground )?instruct(?:or|ors|eurs?|rice)(?: de vol| time| hours)?|flight instruction|as (?:a )?(?:cfi|fi)|cfii?\\b|mei\\b', tag({ cond: 'instructor' })], ['fi(?:\\(a\\))?', tag({ cond: 'instructor' }), 'MAJ'],
  ['(?:simulated|sim\\.?) ?(?:ifr|instruments?)(?: time)?|(?:ifr|instruments?)(?: time)? ?(?:\\(?(?:simulated|simules?|hood|sous capote)\\)?)|hood|under the hood|sous capote', tag({ cond: 'ifrSim' })], ['actual ?(?:ifr|instruments?|imc)(?: time)?|(?:ifr|instruments?) ?\\(?(?:actual|reels?)\\)?|imc', tag({ cond: 'ifrAct' })],
  ['ifr(?: time| hours)?|instruments?(?: time| hours| flight(?: time)?)?|vol aux instruments', tag({ cond: 'ifr' })],
  ['(?:de )?(?:night|nuit|nocturnes?)(?: time| hours| flying| flight)?', tag({ cond: 'night' })], ['cross.?country(?: time| hours| flight)?|x\\/?c|navigations?|nav\\b', tag({ cond: 'xc' })],
  ['multi.?(?:crew|pilots?|pilotes?|equipages?)(?: time| hours| operations?| experience)?|(?:en )?equipages? ?(?:multiples?|a deux)|mp[ao]|two.?(?:crew|pilot)|crew time', tag({ cond: 'multiCrew' })],
  ['(?:(?:in |over |sur |les |the )*(?:last|past|previous|dernier(?:e|es|s)?) )?(?:12|twelve|douze) ?(?:last |derniers? )?(?:months?|mois|m\\b)(?: derniers)?', tag({ cond: 'recent12' })], ['(?:(?:in |over |sur |les |the )*(?:last|past|previous|dernier(?:s|es)?) )?(?:90|3) ?(?:last |derniers? )?(?:days?|jours?|j\\b|months|mois)(?: derniers)?', tag({ cond: 'recent90' })],
  ['mcc|joc|jet orientation|aps', tag({ cond: 'course' })],
  ['(?:flight |full flight )?simulat(?:or|ors|eurs?|ion)(?: time| hours)?|fstds?|fnpt(?: ?-?[i1l|]{1,2}\\b)?|ffs|ftd|[ab]{1,2}atd|synthetic(?: time| training)?', tag({ cond: 'sim' })],
  ['sep(?: ?\\(?(?:land|sea|terre|mer|l|s)\\)?)?(?! ?(?:19|20)\\d\\d)', tag({ row: 'sep' }), 'MAJ'], ['mep(?: ?\\(?(?:land|sea|terre|mer|l|s)\\)?)?', tag({ row: 'mep' })], ['set(?: ?\\(?(?:land|sea|l|s)\\)?)?', tag({ row: 'set' }), 'MAJ'], ['met', tag({ eng: 'me', pw: 'turbine' }), 'MAJ'],
  ['(?:airplane |aeroplane )?(?:single|mono).?(?:engines?|moteurs?)(?: (?:land|sea|terre|mer))?|ase[ls]', tag({ eng: 'se' })], ['se[ls]?', tag({ eng: 'se' }), 'MAJ'],
  ['(?:airplane |aeroplane )?(?:multi|twin|bi).?(?:engines?|moteurs?)(?: (?:land|sea|terre|mer))?|ame[ls]', tag({ eng: 'me' })], ['me[ls]?', tag({ eng: 'me' }), 'MAJ'],
  ['(?:bi.?|twin.?|multi.?)?turbo.?prop(?:s|eller|ulseurs?)?', tag({ pw: 'tp' })], ['(?:bi|tri|quadri).?reacteurs?|turbo.?jets?|turbo.?fans?|jets?|reacteurs?|tj\\b', tag({ pw: 'jet' })], ['turbines?', tag({ pw: 'turbine' })], ['pistons?', tag({ pw: 'piston' })],
  ['(?:cs|part|far|jar)[ -.]?25', tag({ cs: '25' })], ['(?:cs|part|far|jar)[ -.]?23', tag({ cs: '23' })],
  ['pilot.?in.?command(?: time| hours)?|pic(?: time| hours)?|commandants?(?: de bord)?|cdb|capt(?:ain)?s?|cpt|(?:in )?command(?: time| hours)|solo|p1', tag({ fn: 'pic' })],
  ['second.?in.?command|sic(?: time| hours)?|co.?pilot(?:e|es|s)?|(?:senior |junior )?first officers?|officier pilote(?: de ligne)?|opl|p2|p\\/?nf', tag({ fn: 'sic' })], ['f\\/?o', tag({ fn: 'sic' }), 'MAJ'],
  ['dual(?: (?:received|instruction|time|command|control|training|hours))*|doubles? ?-?commandes?|en double|en instruction|instruction recue|(?:training|instruction) received|eleve|student', tag({ fn: 'dual' })], ['dc', tag({ fn: 'dual' }), 'MAJ'],
  ["(?:grand |sub)?-?total(?:es?|s)?(?: (?:general|time|flight|flying|hours?|heures?|experience|de vol|of flight|d'heures?|aeronautical|airplane|aeroplane|avion))*|totaux|(?:experience|heures?|temps)(?: de vol)? ?total(?:es?|s)?|tt|ttl|ttaf|flight ?(?:time|hours|experience)|flying (?:time|hours|experience)|heures? de vol|temps de vol|block (?:time|hours)|all aircraft", tag({ total: true })],
  ['(?:de|of) (?:vol|flight)(?: time)?|flown', tag({ total: true })], ['hours?|heures?|hrs', tag({ weak: true })],
] as [string, Tags, 'MAJ'?][]).map(([s, t, m]) => [new RegExp(`(?:${s})(?![a-z0-9])`, 'y'), t, m])
// Ce qui contient des chiffres sans parler d'heures.
const NOISE = [
  /\d{1,2}[./ -]\d{1,2}[./ -]\d{2,4}(?!\d)/y, /\d{4}-\d{2}(?:-\d{2})?(?!\d)/y, /(?:19|20)\d\d ?[-–/] ?(?:(?:19|20)\d\d|\d{2}(?!\d)|present|today|now|aujourd)/y, /\+?\d{2,3}[ .-]?\(?\d{1,3}\)?(?:[ .-]?\d{2,4}){2,}/y, /0\d(?:[ .-]?\d{2}){4}/y,
  /(?:class|classe|part|level|niveau|icao|oaci|fcl|annex|cat|category|categorie|section|phase|promo|flight level|fl|age|toeic|toefl|ielts|average|moyenne|score)[ .:-]*\d+(?:[.,]\d+)*[a-z]?/y, /\d+(?:[.,]\d+)?(?:st|nd|rd|th|er|e|eme) (?=class|classe)/y,
  /\d[\d .,']* ?(?:%|\/\d|ft\b|feet|kg|lbs?|km|nm|kts?|€|\$|eur|usd|years?|ans\b|annees?|months?|mois|weeks?|semaines?|days?|jours?|landings?|atterrissages?|ldgs?|sectors?|legs?|etapes?|approach\w*|approches?|flights?\b|vols?\b|pax|passengers?|students?|eleves|points?|t\b|tonnes?)/y,
  /(?:jan|feb|fev|mar|apr|avr|may|mai|jun|juin|jul|juil|aug|aout|sep|sept|oct|nov|dec)[a-z]*\.? ?(?:19|20)\d\d/y,
]
const NUM = /(\d{1,3}(?:[.,']\d{3})+(?!\d)|\d{1,2} \d{3}(?!\d)|\d{1,5})(?:(?::| ?h ?)(\d{2})(?![\d])|[.,](\d{1,2})(?!\d))? ?\+?(hours?|heures?|hrs?|h|fh|hs)?(?![a-z0-9])\+?/y
const INCL = /(?:dont|including|incl\.?|of which|y compris|inclus|whose)(?![a-z])/y

function scan(text: string): Tok[] {
  const up = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u00a0\u202f\t]/g, ' ').replace(/[’`]/g, "'"), t = up.toLowerCase(), out: Tok[] = []
  let i = 0
  const eat = (r: RegExp) => { r.lastIndex = i; const m = r.exec(t); return m && m[0] ? m : null }
  while (i < t.length) {
    if (i && /[a-z0-9]/.test(t[i - 1]) && /[a-z0-9]/.test(t[i])) { i++; continue }
    const ac = aircraftAt(t, i); if (ac) { out.push({ k: 'tag', tags: { ac: ac.a } }); i = ac.end; continue }
    const lab = LABELS.find(([r, , maj]) => { r.lastIndex = i; return r.test(t) && (!maj || up.slice(i, r.lastIndex).replace(/\(.*/, '') === up.slice(i, r.lastIndex).replace(/\(.*/, '').toUpperCase()) })
    if (lab) { lab[0].lastIndex = i; lab[0].test(t); out.push({ k: 'tag', tags: lab[1] }); i = lab[0].lastIndex; continue }
    const noise = NOISE.map(eat).find(Boolean); if (noise) { out.push({ k: 'word' }); i += noise[0].length; continue }
    const num = eat(NUM)
    if (num) {
      const whole = Number(num[1].replace(/[ .,']/g, '')), n = Math.round((whole + (num[2] ? Number(num[2]) / 60 : num[3] ? Number(`0.${num[3]}`) : 0)) * 100) / 100
      out.push({ k: 'num', n, unit: !!num[4] || !!num[2], year: /^(19|20)\d\d$/.test(num[1]) && whole >= 1950 && whole <= 2040 && !num[2] && !num[3] && !num[4] }); i += num[0].length; continue
    }
    const incl = eat(INCL); if (incl) { out.push({ k: 'open' }); i += incl[0].length; continue }
    const c = t[i]
    if (c === '(' || c === '[') out.push({ k: 'open' }); else if (c === ')' || c === ']') out.push({ k: 'close' })
    else if (c === ':' || c === '=') out.push({ k: 'colon' }); else if (/[,;•●▪·►–—]/.test(c) || (c === '-' && t[i + 1] === ' ')) out.push({ k: 'sep' })
    else if (/[a-z0-9]/.test(c)) { out.push({ k: 'word' }); while (i < t.length && /[a-z0-9]/.test(t[i])) i++; continue }
    i++
  }
  return out
}

const join = (a: Tags, b: Tags): Tags => ({ ...a, ...b, total: a.total || b.total, weak: a.weak || b.weak })
const any = (t: Tags) => !!(t.row || t.eng || t.pw || t.cs || t.fn || t.cond || t.total || t.ac)
/** Ce qui nomme l'avion, sans dire à quel titre on volait. */
const what = ({ row, eng, pw, cs, ac }: Tags): Tags => Object.fromEntries(Object.entries({ row, eng, pw, cs, ac }).filter(([, v]) => v))
type Fact = { t: Tags; n: number }
type Parsed = { toks: Tok[]; tags: Tags; nums: number[]; only: boolean; words: number }
const DASH = /^[-–—]+$/
function parse(text: string): Parsed {
  const toks = scan(text), nums = toks.flatMap(x => (x.k === 'num' && !x.year ? [x.n] : [])), tags = toks.reduce<Tags>((a, x) => (x.k === 'tag' ? join(a, x.tags) : a), {})
  return { toks, tags, nums, words: toks.filter(x => x.k === 'word').length, only: nums.length === 1 && toks.every(x => x.k === 'num') }
}

/** Une phrase ou une ligne « nom : valeur ». Le sens (valeur avant ou après son nom) se lit sur le premier élément. */
function sentence(p: Parsed): Fact[] {
  const out: Fact[] = []; let ctx: Tags = {}, role: Tags = {}, depth: Tags | null = null, seg: Tok[] = []
  const flush = () => {
    const first = seg.find(x => x.k === 'num' || (x.k === 'tag' && !x.tags.weak)), nums = seg.filter(x => x.k === 'num').length
    if (first && nums) {
      const base = depth ?? ctx, emit = (t: Tags, n: Tok) => { if (n.k !== 'num' || !n.n || n.n > 40000) return; const full = any(t) || any(base) ? { ...base, ...t } : n.unit ? role : t; if (!any(full) && !t.weak) return; out.push({ t: full, n: n.n }) }
      let held: Tags = {}, last: Tok | null = null, colon: Tags | null = null
      if (first.k === 'tag') {
        for (const [i, x] of seg.entries()) {
          if (x.k === 'colon') { if (any(held) && seg[i + 1]?.k === 'tag') { colon = what(held); held = {} } }
          else if (x.k === 'tag') held = join(held, x.tags)
          // Un nombre qui ressemble à une année ne compte que juste après « total : ».
          else if (x.k === 'num' && !(x.year && !(held.total && seg[i - 1]?.k === 'colon'))) { if (colon) ctx = colon; emit(colon ? { ...colon, ...held } : held, x); last = x; held = {} }
        }
        if (last && any(held) && out.length) { const f = out.at(-1)!; f.t = join(f.t, held) } else if (!last && any(held)) ctx = what(held)
      } else {
        for (const x of seg) {
          if (x.k === 'tag') held = join(held, x.tags)
          else if (x.k === 'num' && !x.year) { if (last) emit(held, last); last = x; held = {} }
        }
        if (last) emit(held, last)
      }
      // « A320 : 500 h, 120 h CDB » : la suite de la même phrase parle toujours de l'A320.
      const f = out.at(-1); if (!depth && f?.t.ac) ctx = { ac: f.t.ac }
    } else if (first && !nums) { const t = seg.reduce<Tags>((a, x) => (x.k === 'tag' ? join(a, x.tags) : a), {}); if (any(t) && !t.total && !t.ac) role = t; if (t.ac) ctx = join(what(t), t.fn ?? role.fn ? { fn: t.fn ?? role.fn } : {}) }
    seg = []
  }
  for (const x of p.toks) {
    if (x.k === 'sep') flush()
    else if (x.k === 'open') { const before = seg.length; flush(); if (before && out.length) depth = what(out.at(-1)!.t) }
    else if (x.k === 'close') { flush(); depth = null }
    else seg.push(x)
  }
  flush()
  return out
}

const mid = (c: Cell) => c.x + c.w / 2, over = (a: Cell, b: Cell) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0
function collect(lines: Line[]): { facts: Fact[]; rated: Aircraft[] } {
  const facts: Fact[] = [], rated: Aircraft[] = []
  const all = lines.map(l => l.map(c => ({ c, p: parse(c.text), done: false }))); type Item = (typeof all)[number][number]
  const named = (i: Item) => any(i.p.tags) || !!i.p.tags.weak, head = (i: Item) => named(i) && !i.p.nums.length && i.c.text.length < 45
  const near = (to: Item, from: Item[]) => from.reduce<Item | null>((b, x) => (!b || Math.abs(mid(x.c) - mid(to.c)) < Math.abs(mid(b.c) - mid(to.c)) ? x : b), null)
  const add = (t: Tags, n: number) => { if (any(t) && n > 0 && n <= 40000) facts.push({ t, n }) }
  let cols: { item: Item; tags: Tags }[] = [], step = 0
  for (const [n, line] of all.entries()) {
    const values = line.filter(i => i.p.only), heads = line.filter(head)
    if (heads.length >= 2 && !values.length) {
      const up = n ? all[n - 1].filter(head) : []
      cols = line.filter(i => !i.p.nums.length).map(item => ({ item, tags: up.filter(u => up.length > 1 || u.p.tags.fn || u.p.tags.eng).reduce((a, u) => (over(u.c, item.c) ? join(u.p.tags, a) : a), item.p.tags) }))
      step = Math.min(...cols.slice(1).map((c, i) => mid(c.item.c) - mid(cols[i].item.c))); continue
    }
    if (cols.length && values.length) {
      const label = line.filter(i => !i.p.only && !DASH.test(i.c.text) && mid(i.c) < mid(values[0].c)).reduce<Tags>((a, i) => join(a, i.p.tags), {})
      let used = false
      for (const v of values) { const col = near(v, cols.map(c => c.item)), tags = cols.find(c => c.item === col)!.tags; if (Math.abs(mid(col!.c) - mid(v.c)) > Math.max(step * .6, 12) || !named({ ...v, p: { ...v.p, tags } })) continue; const t = join(label, tags); if (!any(t) && !t.weak) continue; add(any(t) ? t : { total: true }, v.p.nums[0]); v.done = used = true }
      if (used) { line.forEach(i => { if (!i.p.nums.length) i.done = true }); continue }
    } else if (!values.length && !line.some(i => DASH.test(i.c.text))) cols = []
    // Chiffres sur une ligne, noms juste en dessous.
    const below = all[n + 1]
    if (values.length >= 2 && values.length === line.length && below && below.filter(head).length >= 2) { for (const v of values) { const l = near(v, below.filter(head)); if (l) { add(l.p.tags, v.p.nums[0]); v.done = true } } if (line.every(i => i.done)) continue }
    for (const [i, it] of line.entries()) {
      if (it.done) continue
      const next = line[i + 1], prev = line[i - 1]
      // « Total time      1 205 h » : le nom et sa valeur, séparés par un blanc.
      if (it.p.only) { if (prev && head(prev) && !prev.done && !(next && head(next) && i === 0)) { add(any(prev.p.tags) ? prev.p.tags : { total: true }, it.p.nums[0]); it.done = prev.done = true } else if (next && head(next) && (i === 0 || prev?.p.only || prev?.done)) { add(next.p.tags, it.p.nums[0]); it.done = next.done = true } }
      else if (it.p.nums.length) { const before = i && head(line[i - 1]) && line[i - 1].p.tags.ac && !it.p.tags.ac ? what(line[i - 1].p.tags) : {}; for (const f of sentence(it.p)) add({ ...before, ...f.t }, f.n); it.done = true }
    }
  }
  // Colonne étroite : le nom est au-dessus ou en dessous de sa valeur, toujours du même côté.
  const alone = all.flatMap((l, n) => l.filter(i => i.p.only && !i.done).map(i => ({ i, up: n ? all[n - 1].find(x => head(x) && over(x.c, i.c)) : undefined, down: all[n + 1]?.find(x => head(x) && over(x.c, i.c)) })))
  const side = alone.length && alone.every(a => a.down) ? 'down' : 'up'
  for (const a of alone) { const l = a[side]; if (l) add(any(l.p.tags) ? l.p.tags : { total: true }, a.i.p.nums[0]) }
  for (const line of all) { const text = line.map(i => i.c.text).join(' ').toLowerCase(); if (/type.?rat|qualifications? de type|\bq\.?t\.?\b|\brated\b|\btype\b.*\brating/.test(text) && !/non.?type.?rated|sans qualification/.test(text)) rated.push(...line.flatMap(i => i.p.toks.flatMap(x => (x.k === 'tag' && x.tags.ac ? [x.tags.ac] : [])))) }
  return { facts, rated }
}

const r2 = (n: number) => Math.round(n * 100) / 100
const rowOf = (t: Tags): HourRow | undefined => t.row ?? t.ac?.row ?? (t.pw === 'piston' ? (t.eng === 'se' ? 'sep' : t.eng === 'me' ? 'mep' : undefined) : t.eng === 'se' && (t.pw === 'turbine' || t.pw === 'tp') ? 'set' : t.pw === 'jet' && t.cs ? `jet${t.cs}` : t.pw === 'tp' && t.cs ? `tp${t.cs}` : undefined)

/** Heures trouvées dans un CV, un carnet ou une attestation. Une heure dont le sens n'est pas clair est laissée de côté. */
export function hoursFrom(lines: Line[]): Pick<Partial<Profile>, 'totalHours' | 'picHours' | 'hours' | 'extras' | 'totals' | 'types'> {
  const { facts, rated } = collect(lines), out: ReturnType<typeof hoursFrom> = {}
  const extras: Partial<Record<Extra, number>> = {}, totals: Partial<Record<Metric, number>> = {}, rows: Partial<Record<HourRow, Partial<Record<HourCol | 'total', number>>>> = {}, planes = new Map<string, { a: Aircraft; v: Partial<Record<HourCol | 'total', number>> }>(), ifr: Partial<Record<'ifr' | 'ifrSim' | 'ifrAct', number>> = {}
  const top = <K extends string>(o: Partial<Record<K, number>>, k: K, n: number) => { o[k] = Math.max(o[k] ?? 0, n) }
  for (const { t, n } of facts) {
    const row = rowOf(t), cls = !!(t.row || t.eng || t.pw || t.cs || t.ac)
    // « MCC sur A320 : 40 h » parle d'un stage, pas d'heures sur A320.
    if (t.cond === 'course') continue
    if (t.cond === 'sim') top(extras, 'sim', n)
    else if (t.cond) {
      // « CDB de nuit » n'est ni le total de nuit, ni le total CDB. Les 12 derniers mois sur un type non plus.
      if (cls || (t.fn && t.cond !== 'instructor' && !(t.cond === 'multiCrew' && t.fn === 'sic'))) { if (t.cond === 'instructor' && !t.fn) top(extras, 'instructor', n); continue }
      if (t.cond === 'ifr' || t.cond === 'ifrSim' || t.cond === 'ifrAct') top(ifr, t.cond, n); else top(extras, t.cond, n)
    } else if (t.ac) { const p = planes.get(t.ac.name) ?? { a: t.ac, v: {} }; top(p.v, t.fn ?? 'total', n); planes.set(t.ac.name, p) }
    else if (row) top((rows[row] ??= {}), t.fn ?? 'total', n)
    else if (cls) {
      if (t.fn === 'pic') { if (t.pw === 'turbine' || t.pw === 'tp' || t.pw === 'jet') top(totals, 'picTurbine', n); else if (t.eng === 'me') top(totals, 'picMe', n) }
      else if (!t.fn) top(totals, t.cs ? `cs${t.cs}` as Metric : t.pw === 'jet' ? 'jet' : t.pw ? 'turbine' : t.eng!, n)
    } else if (t.fn === 'pic') out.picHours = Math.max(out.picHours ?? 0, n)
    else if (t.fn) top(totals, t.fn, n)
    else if (t.total) out.totalHours = Math.max(out.totalHours ?? 0, n)
  }
  const inst = ifr.ifr ?? ((ifr.ifrAct ?? 0) + (ifr.ifrSim ?? 0)); if (inst) extras.ifr = r2(Math.max(inst, ifr.ifrAct ?? 0))
  // Un avion à piston n'a pas de qualification de type : ses heures rejoignent sa ligne. Le total de la ligne, s'il est écrit, fait foi.
  const sums: typeof rows = {}
  for (const { a, v } of planes.values()) if (!a.typed) { const to = (sums[a.row] ??= {}); for (const [c, n] of Object.entries(v) as [HourCol, number][]) to[c] = r2((to[c] ?? 0) + n); if (!v.total) to.total = r2((to.total ?? 0) + Object.values(v).reduce((x, y) => x + y, 0)) }
  const hours: Profile['hours'] = {}
  for (const row of new Set([...Object.keys(rows), ...Object.keys(sums)]) as Set<HourRow>) {
    const cells: Partial<Record<HourCol | 'total', number>> = { ...sums[row], ...rows[row] }, { total, ...fn } = cells, known = Object.values(fn).reduce((a, b) => a + b, 0), rest = r2((total ?? 0) - known)
    hours[row] = rest > 0.05 ? { ...fn, other: rest } : fn
  }
  const types: TypeRating[] = [...planes.values()].filter(x => x.a.typed).map(({ a, v }) => ({ name: a.name, cs: a.cs, pic: v.pic ?? null, sic: v.sic !== undefined || v.picus !== undefined ? r2((v.sic ?? 0) + (v.picus ?? 0)) : null, total: v.total ?? null, last: '', valid: true }))
  for (const a of rated) if (a.typed && !types.some(t => t.name === a.name)) types.push({ name: a.name, cs: a.cs, pic: null, sic: null, total: null, last: '', valid: true })
  if (Object.keys(hours).length) out.hours = hours
  if (Object.keys(extras).length) out.extras = extras
  if (Object.keys(totals).length) out.totals = totals
  if (types.length) out.types = types
  return out
}
