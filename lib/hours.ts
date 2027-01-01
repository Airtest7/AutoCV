import { aircraftAt, type Aircraft } from './aircraft'
import type { Extra, HourCol, HourRow, Metric, Profile, TypeRating } from './types'

/** À augmenter quand la lecture des heures change : les pièces déjà déposées sont alors relues une fois. */
export const HOURS_READ = 2
/** Un morceau de texte et sa place sur la ligne : c'est ce qui permet de relire un tableau. */
export type Cell = { x: number; w: number; text: string; /** Hauteur sur la page, taille des lettres et page, quand la pièce les donne. */ y?: number; s?: number; p?: number }
export type Line = Cell[]

/** Texte sans coordonnées : les colonnes se devinent aux tabulations, barres et espaces multiples. */
export const textLines = (raw: string): Line[] => raw.replace(/\r/g, '').split('\n').map(l => {
  const out: Line = []
  for (const m of l.matchAll(/[^\t|\s](?:(?! {2,}|\t|\|).)*/g)) out.push({ x: m.index, w: m[0].trimEnd().length, text: m[0].trim() })
  return out
}).filter(l => l.length)

/** none : reconnu, mais aucune case ne lui correspond. */
type Cond = 'ifrSim' | 'ifrAct' | 'course' | 'none' | Extra
/** soft : « j'ai volé 850 h », un total dit en passant. air : avion. off : ce n'est pas une heure d'avion (atterrissages, planeur, hélicoptère…). vague : « instruction », donnée ou reçue. */
type Tags = { row?: HourRow; eng?: 'se' | 'me'; pw?: 'piston' | 'tp' | 'turbine' | 'jet'; cs?: '23' | '25'; fn?: Exclude<HourCol, 'other'>; cond?: Cond; total?: boolean; soft?: boolean; weak?: boolean; air?: boolean; off?: 'count' | 'craft'; vague?: boolean; ac?: Aircraft }
type Tok = { k: 'tag'; tags: Tags } | { k: 'num'; n: number; unit: boolean; year: boolean } | { k: 'open'; incl: boolean } | { k: 'sep' | 'colon' | 'close' | 'word' | 'noise' }

const tag = (tags: Tags) => tags
// Du plus précis au plus général. « MAJ » : l'abréviation ne compte qu'en majuscules, pour ne pas lire « set » ou « me » dans une phrase.
const LABELS: [RegExp, Tags, 'MAJ'?][] = ([
  // Ce qui se compte mais n'est pas une heure d'avion. « Night landings 120 » n'est pas 120 h de nuit.
  ["(?:nombre (?:de |d')|number of )?(?:landings?|atterrissages?|ldgs?|sectors?|legs?|etapes?|cycles|take.?offs?|decollages?|approach(?:es)?|approches?|rotations?|jumps|sauts|largages|aterrizajes|atterraggi)|(?:nombre de|number of) (?:vols|flights)", tag({ off: 'count' })],
  ['helicopt(?:ers?|eres?)|helico(?:ptero|s)?|rotor.?(?:craft|wing)|rotary(?:.?wing)?|voilure tournante|planeurs?|gliders?|gliding|sailplanes?|vol a voile|u\\.?l\\.?m|ultra.?(?:light|leger)s?|micro.?lights?|paramoteur|parapente|montgolfieres?|ballo+ns?|drones?|u[ac][sv]s?|autogires?|gyrocopters?', tag({ off: 'craft' })],
  ['solo (?:supervise|sous supervision|under supervision)|supervised solo', tag({ cond: 'none' })], ['(?:sous|under) (?:supervision|surveillance)|supervised|supervise', tag({ weak: true })],
  ['(?:me|mep)[ /-]{0,3}ir(?: ?\\(a\\))?|ir(?: ?\\(a\\))?[ /(-]{1,3}(?:me|mep)\\)?', tag({ cond: 'ifr', eng: 'me' })], ['(?:se|sep)[ /-]{0,3}ir(?: ?\\(a\\))?|ir(?: ?\\(a\\))?[ /(-]{1,3}(?:se|sep)\\)?', tag({ cond: 'ifr', eng: 'se' })],
  ['total(?:es?|s)? (?:time |flight |hours |heures |de vol |sur |on |en |in )*(?:avions?|airplanes?|aeroplanes?|fixed.?wing)|(?:avions?|airplanes?|aeroplanes?|fixed.?wing)(?: (?:time|hours|flight time))? total', tag({ total: true, air: true })],
  ['(?:commandants?(?: de bord)?|cdb|pilot.?in.?command|pic) ?(?:\\(u\\/?s\\)|u\\/?s|sous supervision|under supervision)|picus|p1 ?\\/?u\\/?s|spic|student pic', tag({ fn: 'picus' })],
  ["dual ?(?:instruction )?given|(?:(?:heures?|hdv|hours) )?(?:d'|of )?(?:flight )?instructions? (?:given|donnees?|dispensees?|delivree?s?|provided)|(?:heures? )?(?:comme|as|en tant qu.?) ?(?:an? )?(?:flight )?instruct(?:or|eur|rice)|(?:flight |ground )?instruct(?:or|ors|eurs?|rice)(?: de vol| time| hours)?|as (?:a )?(?:cfi|fi)|instructed|cfii?\\b|mei\\b", tag({ cond: 'instructor' })],
  ['dual(?: (?:received|instruction|time|command|control|training|hours))*|doubles? ?-?commandes?|doble mando|doppio comando|duplo comando|en double|en instruction|instructions? (?:recue|received)|training received|(?:comme |as )?(?:an? )?(?:eleve|student)(?: pilote?)?', tag({ fn: 'dual' })], ["(?:heures? |hdv |hours )?(?:d'|of )?(?:flight )?(?:instruction|instructing)(?: time| hours)?", tag({ vague: true })], ['fi(?:\\(a\\))?', tag({ cond: 'instructor' }), 'MAJ'],
  ['(?:simulated|sim\\.?) ?(?:ifr|instruments?)(?: time)?|(?:ifr|instruments?)(?: time)? ?(?:\\(?(?:simulated|simules?|hood|sous capote)\\)?)|hood|under the hood|sous capote', tag({ cond: 'ifrSim' })], ['actual ?(?:ifr|instruments?|imc)(?: time)?|(?:ifr|instruments?) ?\\(?(?:actual|reels?)\\)?|imc', tag({ cond: 'ifrAct' })],
  ['ifr(?: time| hours)?|instruments?(?: time| hours| flight(?: time)?)?|vol aux instruments|instrument(?:al|os|ais|enflug)|strumental[ei]', tag({ cond: 'ifr' })],
  ['(?:de )?(?:night|nuit|nocturn[aeo]s?|notturn[aeio]|noturn[ao]s?|nacht(?:flug)?)(?: time| hours| flying| flight)?', tag({ cond: 'night' })], ['cross.?country(?: time| hours| flight)?|x\\/?c|navigations?|nav\\b', tag({ cond: 'xc' })],
  ['multi.?(?:crew|pilots?|pilotes?|equipages?)(?: time| hours| operations?| experience)?|(?:en )?equipages? ?(?:multiples?|a deux)|mp[ao]s?|two.?(?:crew|pilot)|crew time', tag({ cond: 'multiCrew' })],
  ['(?:(?:in |over |sur |les |the )*(?:last|past|previous|dernier(?:e|es|s)?) )?(?:12|twelve|douze) ?(?:last |derniers? )?(?:months?|mois|m\\b)(?: derniers)?', tag({ cond: 'recent12' })], ['(?:(?:in |over |sur |les |the )*(?:last|past|previous|dernier(?:s|es)?) )?(?:90|3) ?(?:last |derniers? )?(?:days?|jours?|j\\b|months|mois)(?: derniers)?', tag({ cond: 'recent90' })],
  ['jour(?= ?[:/])|day(?: ?time)?(?= ?[:/])', tag({ cond: 'none' })], ['(?:single|mono).?pilot(?:e|es|s)?|sp[ao]s?\\b|(?:(?:in |over |sur |les |the )*(?:last|past|previous|dernier(?:e|es|s)?) )\\d{1,2} (?:days?|months?|years?|jours?|mois|ans|annees)|\\d{1,2} derniers? (?:jours?|mois|annees)', tag({ cond: 'none' })], ['mcc|joc|jet orientation|aps', tag({ cond: 'course' })],
  ['(?:flight |full flight )?simulat(?:or|ors|eurs?|ion)(?: time| hours)?|fstds?|fnpt(?: ?-?[i1l|]{1,2}\\b)?|ffs|ftd|[ab]{1,2}atd|synthetic(?: time| training)?|link trainer', tag({ cond: 'sim' })],
  ['sep(?: ?\\(?(?:land|sea|terre|mer|l|s)\\)?)?(?! ?(?:19|20)\\d\\d)', tag({ row: 'sep' }), 'MAJ'], ['mep(?: ?\\(?(?:land|sea|terre|mer|l|s)\\)?)?', tag({ row: 'mep' })], ['set(?: ?\\(?(?:land|sea|l|s)\\)?)?', tag({ row: 'set' }), 'MAJ'], ['met', tag({ eng: 'me', pw: 'turbine' }), 'MAJ'],
  ['(?:airplane |aeroplane )?(?:single|mono).?(?:engines?|moteurs?|motor[ei]?s?)(?: (?:land|sea|terre|mer))?|ase[ls]', tag({ eng: 'se' })], ['se[ls]?', tag({ eng: 'se' }), 'MAJ'],
  ['(?:airplane |aeroplane )?(?:multi|twin|bi|pluri|mehr).?(?:engines?|moteurs?|motor(?:[ei]s?|ig)?)(?: (?:land|sea|terre|mer))?|ame[ls]', tag({ eng: 'me' })], ['me[ls]?', tag({ eng: 'me' }), 'MAJ'],
  ['pistons? (?:single|mono)|(?:single|mono)[ -]?(?:pistons?)', tag({ eng: 'se', pw: 'piston' })], ['pistons? (?:twin|multi|bi)|(?:twin|multi|bi)[ -]?(?:pistons?)', tag({ eng: 'me', pw: 'piston' })], ['(?:single|mono)[ -]?turbines?', tag({ eng: 'se', pw: 'turbine' })], ['multi(?![ -]?[a-z])', tag({ eng: 'me' })],
  ['(?:bi.?|twin.?|multi.?)?turbo.?prop(?:s|eller|ulseurs?)?', tag({ pw: 'tp' })], ['(?:bi|tri|quadri).?reacteurs?|turbo.?jets?|turbo.?fans?|jets?|reacteurs?|tj\\b', tag({ pw: 'jet' })], ['turbines?', tag({ pw: 'turbine' })], ['pistons?', tag({ pw: 'piston' })],
  ['(?:cs|part|far|jar)[ -.]?25', tag({ cs: '25' })], ['(?:cs|part|far|jar)[ -.]?23', tag({ cs: '23' })],
  ['pilot.?in.?command(?: time| hours)?|pic(?: time| hours)?|commandants?(?: de bord)?|cdb|piloto al mando|pilota in comando|piloto em comando|kommandant|capt(?:ain)?s?|cpt|(?:in )?command(?: time| hours)|solo|p1', tag({ fn: 'pic' })],
  ['second.?in.?command|sic(?: time| hours)?|co.?pilot(?:[eoa]s?|s)?|(?:senior |junior )?first officers?|officier pilote(?: de ligne)?|opl|p2|p\\/?nf', tag({ fn: 'sic' })], ['f\\/?o', tag({ fn: 'sic' }), 'MAJ'],
  ['dc', tag({ fn: 'dual' }), 'MAJ'],
  ['(?:horas?|ore) tota(?:l|les|li|is)|total de horas|horas? (?:de )?(?:vuelo|voo)(?: total(?:es)?)?|ore (?:di )?volo(?: totali)?|gesamt(?:e|flugzeit|flugstunden|stunden|zeit)?|flug(?:stunden|zeit)', tag({ total: true })],
  ["(?:grand |sub)?-?total(?:es?|s)?(?: (?:general|time|flight|flying|hours?|heures?|experience|de vol|of flight|d'heures?|aeronautical))*|totaux|(?:experience|heures?|temps)(?: de vol)? ?total(?:es?|s)?|tt|ttl|ttaf|flight ?(?:time|hours|experience)|flying (?:time|hours|experience)|heures? de vol|temps de vol|block (?:time|hours)|all aircraft|h\\.?d\\.?v\\.?(?: total(?:es)?)?", tag({ total: true })],
  ['(?:de|of) (?:vol|flight|flying)(?: time)?', tag({ total: true })], ["flown|logged|accumulated|accrued|totali[sz](?:e|ed|ing|ant)|cumule|volees", tag({ total: true, soft: true })],
  ['avions?|airplanes?|aeroplanes?|fixed.?wing', tag({ air: true })], ['hours?|heures?|hrs|horas?|ore|std|stunden', tag({ weak: true })],
] as [string, Tags, 'MAJ'?][]).map(([s, t, m]) => [new RegExp(`(?:${s})(?![a-z0-9])`, 'y'), t, m])
// Ce qui contient des chiffres sans parler d'heures.
const NOISE = [
  /\d{1,2}[./ -]\d{1,2}[./ -]\d{2,4}(?!\d)/y, /\d{4}-\d{2}(?:-\d{2})?(?!\d)/y, /(?:19|20)\d\d ?[-–/] ?(?:(?:19|20)\d\d|\d{2}(?!\d)|present|today|now|aujourd)/y, /\+?\d{2,3}[ .-]?\(?\d{1,3}\)?(?:[ .-]?\d{2,4}){2,}/y, /0\d(?:[ .-]?\d{2}){4}/y,
  /(?:class|classe|part|level|niveau|icao|oaci|fcl|annex|cat|category|categorie|section|phase|promo|flight level|fl|age|toeic|toefl|ielts|average|moyenne|score)[ .:-]*\d+(?:[.,]\d+)*[a-z]?/y, /\d+(?:[.,]\d+)?(?:st|nd|rd|th|er|e|eme) (?=class|classe)/y,
  /\d[\d .,']* ?(?:%|\/\d|ft\b|feet|kg|lbs?|km|nm|kts?|€|\$|eur|usd|years?|ans\b|annees?|months?|mois|weeks?|semaines?|days?|jours?|landings?|atterrissages?|ldgs?|sectors?|legs?|etapes?|approach\w*|approches?|flights?\b|vols?\b|pax|passengers?|students?|eleves|points?|t\b|tonnes?)/y,
  /(?:jan|feb|fev|mar|apr|avr|may|mai|jun|juin|jul|juil|aug|aout|sep|sept|oct|nov|dec)[a-z]*\.? ?(?:19|20)\d\d/y,
]
const NUM = /(\d{1,3}(?:[.,']\d{3})+(?!\d)|\d{1,2} \d{3}(?!\d)|\d{1,5})(?:(?::| ?h ?)([0-5]\d)(?! ?(?:\d|dernier|last|jours|days|mois|months))|[.,](\d{1,2})(?!\d))? ?\+?(hours?|heures?|hrs?|h|fh|hs|std|stunden|horas?|ore)?(?![a-z0-9])\+?/y
/** « Total hors simulateur » est bien un total. */
const WITHOUT = /(?:sauf|hors|excluding|excl\.?|without|except|sans|not including)(?: le| la| the)? (?:flight )?(?:simulat(?:or|eur|ion)s?|sim|fnpt|ffs|fstd)s?(?![a-z])/y
const INCL = /(?:dont|including|included|incl\.?|of which|y compris|inclus(?:es?)?|whose|davon|de las cuales|di cui)(?![a-z])/y

function scan(text: string): Tok[] {
  const up = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u00a0\u202f\t]/g, ' ').replace(/[’`]/g, "'").replace(/(\d+(?:[.,]\d)?) ?k(?=\+? ?(?:hours|hrs|h\b|heures))/gi, (_, n) => `${Number(n.replace(',', '.')) * 1000} `).replace(/[,;] *(?=(?:dont|including|incl|of which|y compris)\b)/gi, ' '), t = up.toLowerCase(), out: Tok[] = []
  let i = 0
  const eat = (r: RegExp) => { r.lastIndex = i; const m = r.exec(t); return m && m[0] ? m : null }
  while (i < t.length) {
    if (i && /[a-z0-9]/.test(t[i - 1]) && /[a-z0-9]/.test(t[i])) { i++; continue }
    const ac = aircraftAt(t, i); if (ac) {
      // « King Air 200 h », « ATR 600 h » : le nombre collé à l'unité est une durée, pas un modèle.
      const cut = t.slice(i, ac.end).match(/^(.*\D) \d{2,4}$/)?.[1]; if (cut && /^ ?(?:h|hrs?|hours?|heures?)(?![a-z])/.test(t.slice(ac.end)) && aircraftAt(cut, 0)?.end === cut.length) ac.end = i + cut.length
      out.push({ k: 'tag', tags: { ac: ac.a } }); i = ac.end; continue }
    const lab = LABELS.find(([r, , maj]) => { r.lastIndex = i; return r.test(t) && (!maj || up.slice(i, r.lastIndex).replace(/\(.*/, '') === up.slice(i, r.lastIndex).replace(/\(.*/, '').toUpperCase()) })
    if (lab) { lab[0].lastIndex = i; lab[0].test(t); out.push({ k: 'tag', tags: lab[1] }); i = lab[0].lastIndex; continue }
    const noise = NOISE.map(eat).find(Boolean) ?? eat(WITHOUT); if (noise) { out.push({ k: 'noise' }); i += noise[0].length; continue }
    const num = eat(NUM)
    if (num) {
      const whole = Number(num[1].replace(/[ .,']/g, '')), n = Math.round((whole + (num[2] ? Number(num[2]) / 60 : num[3] ? Number(`0.${num[3]}`) : 0)) * 100) / 100
      out.push({ k: 'num', n, unit: !!num[4] || !!num[2], year: /^(19|20)\d\d$/.test(num[1]) && whole >= 1950 && whole <= 2040 && !num[2] && !num[3] && !num[4] }); i += num[0].length; continue
    }
    const incl = eat(INCL); if (incl) { out.push({ k: 'open', incl: true }); i += incl[0].length; continue }
    const c = t[i]
    if (c === '(' || c === '[') out.push({ k: 'open', incl: false }); else if (c === ')' || c === ']') out.push({ k: 'close' })
    else if (c === ':' || c === '=') out.push({ k: 'colon' }); else if (/[,;•●▪·►–—|]/.test(c) || (/[-\/]/.test(c) && t[i + 1] === ' ' && t[i - 1] === ' ')) out.push({ k: 'sep' })
    else if (/[a-z0-9]/.test(c)) { out.push({ k: 'word' }); while (i < t.length && /[a-z0-9]/.test(t[i])) i++; continue }
    i++
  }
  return out
}

const join = (a: Tags, b: Tags): Tags => ({ ...a, ...b, total: a.total || b.total, weak: a.weak || b.weak })
const any = (t: Tags) => !!(t.row || t.eng || t.pw || t.cs || t.fn || t.cond || t.total || t.ac || t.air || t.off || t.vague)
const craft = (t: Tags) => !!(t.row || t.eng || t.pw || t.cs || t.ac || t.off === 'craft')
const pick = (t: Tags, keys: (keyof Tags)[]): Tags => Object.fromEntries(Object.entries(t).filter(([k, v]) => v && keys.includes(k as keyof Tags)))
/** Ce qui nomme l'avion, sans dire à quel titre on volait. */
const what = (t: Tags): Tags => (t.off === 'count' ? {} : pick(t, ['row', 'eng', 'pw', 'cs', 'ac', 'off', 'air']))
/** Ce dont une parenthèse donne le détail : « CDB 1 200 h (dont 300 h ME) » parle d'heures CDB sur ME. */
const scope = (t: Tags): Tags => (t.off === 'count' ? {} : pick(t, ['row', 'eng', 'pw', 'cs', 'ac', 'off', 'air', 'fn', 'cond']))
/** inside : ce nombre est compris dans un autre de la même ligne. less : simulateur compté dans ce total. */
type Fact = { t: Tags; n: number; inside?: boolean; less?: number; line?: string }
type Parsed = { toks: Tok[]; tags: Tags; nums: number[]; only: boolean; words: number; text: string }
const DASH = /^[-–—]+$/
/** « CDB (PICUS inclus) 340 h » : une parenthèse sans chiffre précise son voisin, elle ne le remplace pas. */
function tidy(toks: Tok[]): Tok[] {
  const out: Tok[] = []
  for (let i = 0; i < toks.length; i++) {
    const x = toks[i]; if (x.k !== 'open') { out.push(x); continue }
    let end = i + 1; while (end < toks.length && toks[end].k !== 'close' && !(x.incl && toks[end].k === 'sep')) end++
    const inner = toks.slice(i + 1, end)
    if (inner.some(y => y.k === 'num' && !y.year)) { out.push(x); continue }
    const prev = [...out].reverse().find(y => y.k === 'tag' || y.k === 'num'), has = prev?.k === 'tag' ? prev.tags : {}
    // « Pilot in command (PIC) » répète, « (PICUS inclus) » et « (sauf simulateur) » ne changent pas le sujet.
    if (has.total && inner.some(y => y.k === 'tag' && y.tags.cond === 'sim')) out.push({ k: 'tag', tags: { cond: 'sim', air: true } })
    else if (!x.incl && !inner.some(y => y.k === 'open')) for (const y of inner) if (y.k === 'tag' && !(has.fn && y.tags.fn) && !(has.cond && y.tags.cond)) out.push(y)
    i = toks[end]?.k === 'close' ? end : end - 1
  }
  return out
}
function parse(text: string): Parsed {
  const toks = tidy(scan(text)), nums = toks.flatMap(x => (x.k === 'num' && !x.year ? [x.n] : [])), tags = toks.reduce<Tags>((a, x) => (x.k === 'tag' ? join(a, x.tags) : a), {})
  return { toks, tags, nums, text, words: toks.filter(x => x.k === 'word').length, only: nums.length === 1 && toks.every(x => x.k === 'num') }
}
/** « SE / ME : 180 h / 45 h » : autant de noms que de nombres, dans le même ordre. */
function pairs(text: string): Fact[] | null {
  const m = text.match(/^(.*?[^\d\s:=/–-])\s*[:=–-]?\s*((?:\d[\d .,:']*(?:h\d{0,2}|hrs?|hours|heures)?\s*\/\s*)+\d[\d .,:']*(?:h\d{0,2}|hrs?|hours|heures)?)\s*$/i); if (!m) return null
  const names = m[1].split('/').map(x => parse(`${x.trim()} :`)), nums = m[2].split('/').map(x => parse(x.trim()))
  if (names.length < 2 || names.length !== nums.length || names.some(x => x.nums.length) || names.filter(x => any(x.tags)).length < 2 || nums.some(x => x.toks.length !== 1 || x.toks[0].k !== 'num')) return null
  return names.flatMap((x, i) => { const n = nums[i].toks[0]; return n.k === 'num' && n.n > 0 && any(x.tags) ? [{ t: x.tags, n: n.n }] : [] })
}

/** Une phrase ou une ligne « nom : valeur ». Le sens (valeur avant ou après son nom) se lit sur le premier élément. lost : nombres d'heures dont le nom est inconnu. */
function sentence(p: Parsed, lost: (n: number) => void): Fact[] {
  const out: Fact[] = []; let ctx: Tags = {}, role: Tags = {}, lead = false, depth: { t: Tags; of: Fact; incl: boolean } | null = null, seg: Tok[] = []
  const flush = () => {
    // « Voltige : 30 h » : un nom inconnu suivi de deux points garde son nombre pour lui.
    for (let i = 1; i < seg.length - 1; i++) if (seg[i].k === 'colon' && seg[i - 1].k === 'word' && seg[i + 1].k === 'num' && !(seg[i + 2]?.k === 'tag' && !['num', 'colon'].includes(seg[i + 3]?.k)) && !seg.slice(0, i).some(x => x.k === 'tag' && any(x.tags))) { const n = seg[i + 1]; if (n.k === 'num' && !n.year && n.unit) lost(n.n); seg.splice(0, i + 2); break }
    const first = seg.find(x => (x.k === 'num' && !x.year) || (x.k === 'tag' && !x.tags.weak)), nums = seg.filter(x => x.k === 'num' && !x.year).length
    const totalYear = !nums && seg.some((x, i) => x.k === 'num' && x.year && (seg[i - 1]?.k === 'colon' || seg[i - 1]?.k === 'tag') && seg.slice(0, i).some(y => y.k === 'tag' && y.tags.total && !y.tags.soft))
    if (first && (nums || totalYear)) {
      const base = depth?.t ?? ctx
      const emit = (t: Tags, n: Tok) => {
        if (n.k !== 'num' || !n.n || n.n > 40000) return
        // « 300 h de nuit dont 20 h IFR » : deux conditions à la fois, aucune case ne correspond.
        const mixed = !!(depth && depth.t.cond && t.cond && depth.t.cond !== t.cond)
        const own = any(t) && !(t.total && t.soft && any(role))
        // « A320 500 h, total 3 500 h » : un total sans avion ne parle plus de l'A320. « Avion » sort de l'hélicoptère.
        const under = (t.total && !t.soft && !depth && !lead) || t.off ? {} : t.air ? { ...base, off: undefined } : base
        const full = own || any(base) ? { ...under, ...t } : n.unit ? { ...role, ...(t.weak && { weak: true }) } : t
        if (mixed || (!any(full) && !t.weak)) { if (!mixed && n.unit) lost(n.n); return }
        if (!any(full)) { lost(n.n); return }
        const f: Fact = { t: full, n: n.n, ...(depth && { inside: true }) }; out.push(f)
        if (depth && t.cond === 'sim' && depth.of.t.total && !craft(depth.of.t)) depth.of.less = (depth.of.less ?? 0) + n.n
      }
      let held: Tags = {}, last: Tok | null = null, colon: Tags | null = null
      if (first.k === 'tag') {
        for (const [i, x] of seg.entries()) {
          if (x.k === 'colon') { if (any(held) && seg[i + 1]?.k === 'tag') { colon = what(held); held = {} } }
          else if (x.k === 'tag') held = join(held, x.tags)
          // Un nombre qui ressemble à une année ne compte que juste après « total ».
          else if (x.k === 'num' && !(x.year && !(held.total && !held.soft && (seg[i - 1]?.k === 'colon' || seg[i - 1]?.k === 'tag')))) { if (colon) { ctx = colon; lead = true } emit(colon ? { ...colon, ...held } : held, x); last = x; held = {} }
        }
        if (last && any(held) && out.length) { const f = out.at(-1)!; f.t = f.t.total && f.t.soft ? { ...held, ...what(f.t) } : join(f.t, held) } else if (!last && any(held)) ctx = what(held)
      } else {
        for (const x of seg) {
          if (x.k === 'tag') held = join(held, x.tags)
          else if (x.k === 'num' && !x.year) { if (last) emit(held, last); last = x; held = {} }
        }
        if (last) emit(held, last)
      }
      // « A320 : 500 h, 120 h CDB » : la suite de la même phrase parle toujours de l'A320.
      const f = out.at(-1); if (!depth && f) { if (f.t.ac || f.t.off === 'craft' || f.t.row) ctx = what(f.t); else if (f.t.air || f.t.total) { ctx = {}; lead = false } }
    } else if (first && !nums) { const t = seg.reduce<Tags>((a, x) => (x.k === 'tag' ? join(a, x.tags) : a), {}); if (any(t) && !t.total && !t.ac) role = t; if (t.ac || t.off === 'craft') ctx = join(what(t), t.fn ?? role.fn ? { fn: t.fn ?? role.fn } : {}) }
    seg = []
  }
  for (const x of p.toks) {
    if (x.k === 'sep') { flush(); if (depth?.incl && (depth.t.fn || depth.t.cond)) depth = null }
    else if (x.k === 'open') { const before = seg.length; if (x.incl && !depth && !any(ctx) && !any(role) && seg.filter(y => y.k === 'num').length === 1 && !seg.some(y => y.k === 'tag' && any(y.tags))) seg.push({ k: 'tag', tags: { total: true, soft: true } }); flush(); if (before && out.length && !depth) { const of = out.at(-1)!; depth = { t: scope(of.t), of, incl: x.incl } } }
    else if (x.k === 'close') { flush(); depth = null }
    else seg.push(x)
  }
  flush()
  return out
}

const mid = (c: Cell) => c.x + c.w / 2, over = (a: Cell, b: Cell) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0
/** Un nombre d'heures écrit dans la pièce : où il est rangé, ou pourquoi il ne l'est pas. */
export type HourNote = { /** La ligne telle qu'elle est écrite. */ line: string; n: number; /** Case du profil. Null : à préciser par le candidat. */ path: string | null; /** Le site hésite, ou a calculé. */ why?: 'inconnu' | 'vague' | 'deux' | 'trop' | 'simu' | 'somme'; /** Précisé par le candidat. */ ok?: boolean }
type Lost = { n: number; line: string; at: number; x: number }
function collect(lines: Line[]): { facts: Fact[]; rated: Aircraft[]; lost: Lost[] } {
  const facts: Fact[] = [], rated: Aircraft[] = [], lost: Lost[] = []
  const all = lines.map(l => l.map(c => ({ c, p: parse(c.text), done: false }))); type Item = (typeof all)[number][number]
  const named = (i: Item) => any(i.p.tags) || !!i.p.tags.weak, head = (i: Item) => named(i) && !i.p.nums.length && i.c.text.length < 45
  const near = (to: Item, from: Item[]) => from.reduce<Item | null>((b, x) => (!b || Math.abs(mid(x.c) - mid(to.c)) < Math.abs(mid(b.c) - mid(to.c)) ? x : b), null)
  const short = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 140)
  const add = (t: Tags, n: number, line: string, more: Partial<Fact> = {}) => { if (any(t) && n > 0 && n <= 40000) facts.push({ ...more, t, n, line: short(line) }) }
  // « 1990 » est une année, sauf au milieu d'une liste d'heures : « Total 2000 h / CDB 1990 ».
  const listed = (n: number) => !!all[n]?.length && all[n].every(i => i.p.words === 0) && all[n].some(i => i.p.nums.length) && all[n].some(named)
  const real = (i: Item) => { const ys = i.p.toks.filter(x => x.k === 'num' && x.year); if (ys.length === 1 && !i.p.nums.length) for (const y of ys) if (y.k === 'num') { y.year = false; i.p.nums.push(y.n); i.p.only = i.p.toks.length === 1 } }
  for (const line of all) for (const i of line) if (i.p.tags.total && !i.p.tags.soft && !i.p.words && i.p.toks.at(-1)?.k === 'num') real(i)
  for (const [n, line] of all.entries()) if ((listed(n - 1) || listed(n + 1)) && line.every(i => i.p.words === 0) && line.some(i => i.p.tags.fn || i.p.tags.total || i.p.tags.eng)) line.forEach(real)
  let cols: { item: Item; tags: Tags }[] = [], step = 0
  // Titre de bloc (« Hélicoptère », « MEP ») ou ligne parente d'une liste en retrait.
  let block: { t: Tags; x: number; seen: Set<string>; deep: boolean } | null = null
  for (const [n, line] of all.entries()) {
    const values = line.filter(i => i.p.only), heads = line.filter(head), whole = line.map(i => i.c.text).join('   ')
    const unit = line[0].c.w / Math.max(1, line[0].c.text.length)
    // Le bloc s'arrête dès qu'on sort du retrait, qu'un nouveau titre arrive ou qu'un même nom revient.
    if (block) { const t = line[0].p.tags, key = t.fn ?? t.cond ?? (t.total ? 'total' : ''), out = block.deep ? line[0].c.x < block.x + unit * 1.4 : !key || block.seen.has(key) || craft(t) || !line.some(i => i.p.nums.length); if (out) block = null; else if (key) block.seen.add(key) }
    const within = (t: Tags) => (block && !craft(t) && !t.air && t.off !== 'count' ? { ...block.t, ...t } : t)
    if (!block && line.length <= 2) {
      const t = line[0].p.tags, next = all[n + 1], own = what(t), nt = next?.[0].p.tags
      const kid = next && nt && (nt.fn || nt.cond || nt.total) && !craft(nt) && next.some(i => i.p.nums.length)
      if (craft(t) && !t.fn && !t.cond && kid) {
        if (next[0].c.x > line[0].c.x + unit * 1.4) block = { t: own, x: line[0].c.x, seen: new Set(), deep: true }
        else if (line.length === 1 && !line[0].p.nums.length && line[0].p.words <= 1 && line[0].c.text.length < 40) block = { t: own, x: line[0].c.x, seen: new Set(), deep: false }
      }
    }
    if (heads.length >= 2 && !values.length && !line.some(i => i.p.nums.length)) {
      const up = n ? all[n - 1].filter(head) : []
      cols = line.filter(i => !i.p.nums.length).map(item => ({ item, tags: up.filter(u => up.length > 1 || u.p.tags.fn || u.p.tags.eng).reduce((a, u) => (over(u.c, item.c) ? join(u.p.tags, a) : a), item.p.tags) }))
      // « MONOMOTEUR | MULTIMOTEUR » au-dessus de « CDB | DC | CDB | DC » : chaque groupe a ses colonnes, même quand le titre est calé à gauche.
      if (up.length > 1 && cols.length > up.length && cols.length % up.length === 0 && new Set(cols.map(c => JSON.stringify(c.item.p.tags))).size === cols.length / up.length) cols = cols.map((c, i) => ({ item: c.item, tags: join(up[Math.floor(i / (cols.length / up.length))].p.tags, c.item.p.tags) }))
      step = Math.min(...cols.slice(1).map((c, i) => mid(c.item.c) - mid(cols[i].item.c))); continue
    }
    // « SE / ME      180 / 45 », d'un seul tenant ou en deux morceaux.
    for (const [i, it] of line.entries()) { if (it.done) continue; const one = pairs(it.c.text), two = one ? null : line[i + 1] && it.c.text.includes('/') && !it.p.nums.length ? pairs(`${it.c.text} : ${line[i + 1].c.text}`) : null; for (const f of one ?? two ?? []) add(within(f.t), f.n, one ? it.c.text : `${it.c.text} ${line[i + 1].c.text}`); if (one || two) { it.done = true; if (two) line[i + 1].done = true } }
    if (cols.length && values.length) {
      const label = line.filter(i => !i.p.only && !DASH.test(i.c.text) && mid(i.c) < mid(values[0].c)).reduce<Tags>((a, i) => join(a, i.p.tags), {})
      let used = false
      for (const v of values) { if (v.done) continue; const col = near(v, cols.map(c => c.item)), tags = cols.find(c => c.item === col)!.tags; if (Math.abs(mid(col!.c) - mid(v.c)) > Math.max(step * .6, 12) || !named({ ...v, p: { ...v.p, tags } })) continue; const t = join(label, tags); if (!any(t) && !t.weak) continue; add(any(t) ? t : { total: true }, v.p.nums[0], `${line[0] === v ? '' : line[0].c.text} ${col!.c.text} ${v.c.text}`); v.done = used = true }
      if (used) { line.forEach(i => { if (!i.p.nums.length) i.done = true }); continue }
    } else if (!values.length && !line.some(i => DASH.test(i.c.text))) cols = []
    // Chiffres sur une ligne, noms juste en dessous.
    const below = all[n + 1]
    if (values.length >= 2 && values.length === line.length && below && below.filter(head).length >= 2) { for (const v of values) { const l = near(v, below.filter(head)); if (l) { add(l.p.tags, v.p.nums[0], `${l.c.text} ${v.c.text}`); v.done = true } } if (line.every(i => i.done)) continue }
    // « SEP    CDB 70 h    DC 95 h » : le premier morceau nomme l'avion de toute la ligne.
    const lead = line.length > 1 && head(line[0]) && craft(line[0].p.tags) && !line[0].p.tags.fn && line.slice(1).every(i => i.p.nums.length && any(i.p.tags) && !craft(i.p.tags)) ? what(line[0].p.tags) : null
    for (const [i, it] of line.entries()) {
      if (it.done) continue
      const next = line[i + 1], prev = line[i - 1]
      // « Total time      1 205 h » : le nom et sa valeur, séparés par un blanc.
      if (it.p.only) { if (prev && head(prev) && !prev.done && !(next && head(next) && i === 0)) { add(any(prev.p.tags) ? within(prev.p.tags) : { total: true }, it.p.nums[0], `${prev.c.text} ${it.c.text}`); it.done = prev.done = true } else if (next && head(next) && (i === 0 || prev?.p.only || prev?.done)) { add(within(next.p.tags), it.p.nums[0], `${it.c.text} ${next.c.text}`); it.done = next.done = true } }
      else if (it.p.nums.length) { const before = lead ?? (i && head(line[i - 1]) && (line[i - 1].p.tags.ac || line[i - 1].p.tags.off === 'craft') && !craft(it.p.tags) ? what(line[i - 1].p.tags) : {}), text = lead || any(before) ? `${line[i - (lead ? i : 1)].c.text} ${it.c.text}` : it.c.text; for (const f of sentence(it.p, x => lost.push({ n: x, line: short(it.c.text), at: n, x: it.c.x }))) add(within({ ...before, ...f.t }), f.n, text, { inside: f.inside, less: f.less }); it.done = true }
    }
  }
  // Colonne étroite : le nom est au-dessus ou en dessous de sa valeur, toujours du même côté.
  const alone = all.flatMap((l, n) => l.filter(i => i.p.only && !i.done).map(i => ({ i, up: n ? all[n - 1].find(x => head(x) && over(x.c, i.c)) : undefined, down: all[n + 1]?.find(x => head(x) && over(x.c, i.c)) })))
  const side = alone.length && alone.every(a => a.down) && !alone.every(a => a.up) ? 'down' : 'up'
  for (const a of alone) { const l = a[side]; if (l) add(any(l.p.tags) ? l.p.tags : { total: true }, a.i.p.nums[0], `${l.c.text} ${a.i.c.text}`) }
  for (const [at, l] of all.entries()) for (const i of l) if (i.p.only && !i.done && !alone.some(a => a.i === i && a[side]) && i.p.toks.some(x => x.k === 'num' && x.unit)) lost.push({ n: i.p.nums[0], line: short(l.map(x => x.c.text).join(' ')), at, x: (l[l.indexOf(i) - 1] ?? i).c.x })
  // « Copilote ATR 72 », puis « Air Exemple, 2021 à 2023, 1 100 h » : le poste est écrit une ou deux lignes plus haut, dans la même colonne.
  const orphans = lost.filter(o => {
    for (let k = o.at; k >= Math.max(0, o.at - 3); k--) {
      const up = all[k].find(i => Math.abs(i.c.x - o.x) < Math.max(2, i.c.w / i.c.text.length * 1.5)); if (!up || (k < o.at && up.p.nums.length)) return true
      const { ac, fn, cond } = up.p.tags; if (k < o.at && (ac || cond === 'instructor' || fn === 'sic')) { if (up.p.tags.off) return true; add(ac ? { ac, ...(fn && { fn }) } : cond === 'instructor' ? { cond } : { fn }, o.n, `${up.c.text}, ${o.line}`); return false }
      if (k < o.at && any(up.p.tags)) return true
    }
    return true
  })
  for (const line of all) { const text = line.map(i => i.c.text).join(' ').toLowerCase(); if (/type.?rat|qualifications? de type|\bq\.?t\.?\b|\brated\b|\btype\b.*\brating/.test(text) && !/non.?type.?rated|sans qualification/.test(text)) rated.push(...line.flatMap(i => i.p.toks.flatMap(x => (x.k === 'tag' && x.tags.ac ? [x.tags.ac] : [])))) }
  return { facts: facts.filter(f => !notFlown(f.line ?? '', f.n)), rated, lost: orphans.filter(o => !notFlown(o.line, o.n) && aboutFlying(all.map(l => l.map(i => i.c.text).join(' ')), o.at, o.line)) }
}

const bare = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const FLYING = /\bvols?\b|flight|flown|\bfly|pilot|instruct|largu|largage|aero(?!port)|avion|aircraft|\bcdb\b|\bpic\b|\bsic\b|capt|officer|\bhdv\b|simul|fnpt|\bffs\b|\b(?:cpl|ppl|atpl?|mep|sep|ifr|ir)\b/
/** Une heure de travail, de cours en salle ou de premiers secours n'est pas une heure de vol. */
function notFlown(line: string, n: number): boolean {
  const t = bare(line), all = t.split(/[,;|•]|\s[-–]\s/), at = all.findIndex(c => new RegExp(`(?<!\\d)${String(n).split('.')[0]}(?!\\d)`).test(c.replace(/(\d)[ .,\u00a0\u202f](?=\d{3})/g, '$1'))), one = all[Math.max(at, 0)] ?? t
  if (/(?:par|per|a|each|chaque|\/) ?(?:sem\b|semaine|week|mois|month|jour|day)|hebdo|weekly|\b24 ?h?\w* ?\/ ?(?:24|7)/.test(one)) return true
  if (/theori|theory|ground (?:school|instruct|training|lesson)|(?:instruction|cours|formation) au sol|en salle|classroom|e-?learning/.test(one) && !/flight (?:time|hours)|heures? de vol|\bhdv\b/.test(one)) return true
  if (n <= 12 && /\buprt\b|upset/.test(t)) return true
  return /secours|first aid|\bpsc ?1\b|\bsst\b|formation continue|benevol|volunteer|service client|customer service|\b(?:travail|equipe|garde|poste) de nuit|night shift|\bstage en\b|internship/.test(t) && !FLYING.test(t)
}
/** Un nombre sans nom n'est demandé que s'il parle de vol : par sa ligne, ou par le titre au-dessus. */
function aboutFlying(all: string[], at: number, line: string): boolean {
  if (FLYING.test(bare(line))) return true
  for (let k = at - 1; k >= 0; k--) {
    const t = bare(all[k]).trim(); if (/\d/.test(t) || t.length > 45) continue
    if (/heure|hours|flight|\bvol\b|log ?book|carnet|total time|aeronaut|\bhdv\b/.test(t)) return true
    if (/^(?:\W*)(?:experiences?|emplois?|parcours|work|employment|professional|formations?|education|training|diplom|etudes|loisirs|centres? d.interet|hobb|interests?|benevolat|volunteer|competences?|skills)/.test(t)) return false
  }
  return true
}
const r2 = (n: number) => Math.round(n * 100) / 100
const rowOf = (t: Tags): HourRow | undefined => t.row ?? t.ac?.row ?? (t.pw === 'piston' ? (t.eng === 'se' ? 'sep' : t.eng === 'me' ? 'mep' : undefined) : t.eng === 'se' && (t.pw === 'turbine' || t.pw === 'tp') ? 'set' : t.pw === 'jet' && t.cs ? `jet${t.cs}` : t.pw === 'tp' && t.cs ? `tp${t.cs}` : undefined)
type Found = Pick<Partial<Profile>, 'totalHours' | 'picHours' | 'hours' | 'extras' | 'totals' | 'types'>

/** Heures trouvées dans un CV, un carnet ou une attestation. Une heure dont le sens n'est pas clair est laissée de côté. */
export const hoursFrom = (lines: Line[]): Found => readHoursOf(lines).found
/** Les mêmes, avec la ligne d'où vient chaque nombre et ceux qui restent à préciser. */
export function readHoursOf(lines: Line[]): { found: Found; notes: HourNote[] } {
  const { facts, rated, lost } = collect(lines), out: Found = {}, notes: HourNote[] = []
  type Cells = Partial<Record<HourCol | 'total', number>>
  const extras: Partial<Record<Extra, number>> = {}, totals: Partial<Record<Metric, number>> = {}, rows: Partial<Record<HourRow, Cells>> = {}, planes = new Map<string, { a: Aircraft; v: Cells; inside?: boolean }>(), ifr: Partial<Record<'ifr' | 'ifrSim' | 'ifrAct', number>> = {}
  const note = (f: Fact, path: string | null, why?: HourNote['why']) => { const line = f.line ?? ''; if (why === 'deux' && f.inside) return; if (path === null && notes.some(x => x.line === line && x.n === f.n && x.path)) return; if (!notes.some(x => x.line === line && x.n === f.n && x.path === path)) notes.push({ line, n: f.n, path, ...(why && { why }) }) }
  // Deux valeurs différentes pour la même case : la plus grande est gardée, l'autre est montrée.
  const top = <K extends string>(o: Partial<Record<K, number>>, k: K, f: Fact, path: string) => { const old = o[k]; o[k] = Math.max(old ?? 0, f.n); note(f, path, old !== undefined && old !== f.n ? 'deux' : undefined) }
  const num = { total: undefined as number | undefined, soft: undefined as number | undefined, air: undefined as number | undefined, pic: undefined as number | undefined }, src: Partial<Record<'total' | 'soft' | 'air', Fact>> = {}, parts: Record<string, Map<string, Fact>> = {}, part = (k: string, by: string, f: Fact) => { const m = (parts[k] ??= new Map()); if ((m.get(by)?.n ?? 0) < f.n) m.set(by, f) }
  const other = facts.some(f => f.t.off === 'craft')
  // Un tableau « avion | hélicoptère | total » : seule la colonne avion compte.
  const plane = new Set(other ? facts.filter(f => f.t.air && f.t.fn && !f.t.off).map(f => f.t.fn) : [])
  for (const f of facts) {
    if (f.t.fn && plane.has(f.t.fn) && !f.t.air && !craft(f.t) && !f.t.cond) continue
    const { t, n } = f, row = rowOf(t), cls = !!(t.row || t.eng || t.pw || t.cs || t.ac)
    // Un atterrissage, une heure de planeur ou d'hélicoptère ne sont pas des heures d'avion. « MCC sur A320 : 40 h » parle d'un stage.
    if (t.off || t.cond === 'course' || t.cond === 'none') continue
    // « MCC A320, 24 h » est un stage. « Qualification A320, 48 h » a pu être faite au simulateur : le candidat le dit.
    if (t.ac?.typed && !t.cond && !t.fn && n <= 80) { const l = bare(f.line ?? ''); if (/\bmcc\b|\bjoc\b|\baps\b|jet orientation|multi.?crew co/.test(l)) continue; if (/type.?rating|qualification|\bq\.?t\b|\b(?:course|formation|stage)\b/.test(l)) { note(f, null, 'vague'); continue } }
    if (t.cond === 'sim') { if (t.air || (t.total && /\+|\bet\b|\band\b|&/.test(f.line ?? ''))) note(f, null, 'vague'); else top(extras, 'sim', f, 'extras.sim'); continue }
    if (t.cond) {
      // « CDB de nuit » n'est ni le total de nuit, ni le total CDB. Les 12 derniers mois sur un type non plus.
      if (cls || (t.fn && t.cond !== 'instructor' && !(t.cond === 'multiCrew' && t.fn === 'sic'))) {
        if (t.cond === 'instructor' && !t.fn) top(extras, 'instructor', f, 'extras.instructor')
        else if (t.cond === 'ifr' || t.cond === 'night') part(t.cond, `${t.eng ?? (row && ['sep', 'set'].includes(row) ? 'se' : row ? 'me' : '')}/${t.fn ?? ''}`, f)
        continue
      }
      if (t.cond === 'ifr' || t.cond === 'ifrSim' || t.cond === 'ifrAct') top(ifr, t.cond, f, 'extras.ifr'); else top(extras, t.cond, f, `extras.${t.cond}`)
    } else if (t.vague && !t.total) note(f, null, 'vague')
    else if (t.ac) { const p = planes.get(t.ac.name) ?? { a: t.ac, v: {} }; if (t.fn === 'picus' && f.inside) p.inside = true; top(p.v, t.fn ?? 'total', f, t.ac.typed ? 'types' : `hours.${t.ac.row}`); planes.set(t.ac.name, p) }
    else if (row) { const to = (rows[row] ??= {}); if (t.fn === 'picus' && f.inside && to.sic) to.sic = r2(Math.max(0, to.sic - n)); top(to, t.fn ?? 'total', f, `hours.${row}.${t.fn ?? 'other'}`) }
    else if (cls) {
      if (t.fn === 'pic') { if (t.pw === 'turbine' || t.pw === 'tp' || t.pw === 'jet') { if (t.pw === 'turbine') top(totals, 'picTurbine', f, 'totals.picTurbine'); else part('picTurbine', t.pw, f) } else if (t.eng === 'me') top(totals, 'picMe', f, 'totals.picMe'); else if (t.cs === '25') part('picTurbine', 'jet', f) }
      if (!t.fn) { if (t.pw === 'tp') part('turbine', 'tp', f); else { const m = t.cs ? `cs${t.cs}` as Metric : t.pw === 'jet' ? 'jet' : t.pw === 'turbine' ? 'turbine' : t.eng; if (m) top(totals, m, f, `totals.${m}`); else note(f, null, 'vague'); if (m === 'jet') part('turbine', 'jet', f) } }
      else if (t.cs) part(`cs${t.cs}`, t.fn, f)
      else if (t.eng) { part(t.eng, t.fn, f); part(t.fn, t.eng, f) }
    } else if (t.fn === 'pic') { const old = num.pic; num.pic = Math.max(old ?? 0, n); note(f, 'picHours', old !== undefined && old !== n ? 'deux' : undefined) }
    else if (t.fn) top(totals, t.fn, f, `totals.${t.fn}`)
    else { const k = t.total ? (t.air ? 'air' : t.soft ? 'soft' : 'total') : t.air ? 'air' : null; if (!k) continue; const net = r2(n - (f.less ?? 0)); if ((num[k] ?? 0) < net) { num[k] = net; src[k] = f } }
  }
  // Le total avion prime quand la pièce compte aussi des heures de planeur ou d'hélicoptère.
  const from = other && num.air ? 'air' : num.total !== undefined ? 'total' : num.air ? 'air' : num.soft ? 'soft' : null
  if (from) { out.totalHours = num[from]; note(src[from]!, 'totalHours', src[from]!.less ? 'simu' : undefined); for (const f of facts) if (f.t.total && !f.t.soft && !craft(f.t) && !f.t.fn && !f.t.cond && !f.t.off && f !== src[from] && r2(f.n - (f.less ?? 0)) !== num[from] && !(other && from === 'air')) note(f, 'totalHours', 'deux') }
  if (num.pic !== undefined) out.picHours = num.pic
  // « CS-25 : CDB 500 h, copilote 1 200 h » : sans total écrit, les parties s'additionnent. Une seule partie ne dit pas le total.
  for (const [k, m] of Object.entries(parts)) {
    // Des heures sur jet sont déjà comptées comme turbine.
    if (k === 'turbine' && !m.has('tp')) continue
    // « SE » et « SE/CDB » ne s'additionnent pas : on garde un seul découpage, le plus complet.
    const shape = (by: string) => by.split('/').map(x => (x ? 1 : 0)).join(''), cuts = [...new Set([...m.keys()].map(shape))].map(c => [...m].filter(([by]) => shape(by) === c).map(([, f]) => f)).sort((a, b) => b.reduce((x, f) => x + f.n, 0) - a.reduce((x, f) => x + f.n, 0))
    const list = cuts[0], all = r2(list.reduce((a, f) => a + f.n, 0)), first = list[0]
    if (k === 'ifr' || k === 'night') { if (extras[k] === undefined && !(k === 'ifr' && (ifr.ifr || ifr.ifrAct || ifr.ifrSim))) { if (list.length > 1) { extras[k] = all; list.forEach(f => note(f, `extras.${k}`, 'somme')) } else note(first, null, 'vague') } }
    else if (k === 'pic') { if (out.picHours === undefined && list.length > 1) { out.picHours = all; list.forEach(f => note(f, 'picHours', 'somme')) } }
    else if ((totals[k as Metric] ?? 0) < all && (list.length > 1 || k === 'picTurbine' || k === 'turbine')) { totals[k as Metric] = Math.max(totals[k as Metric] ?? 0, all); list.forEach(f => note(f, `totals.${k}`, list.length > 1 ? 'somme' : undefined)) }
    else if (list.length === 1 && totals[k as Metric] === undefined) note(first, null, 'vague')
  }
  const inst = ifr.ifr ?? ((ifr.ifrAct ?? 0) + (ifr.ifrSim ?? 0)); if (inst) extras.ifr = r2(Math.max(inst, ifr.ifrAct ?? 0))
  // Un avion à piston n'a pas de qualification de type : ses heures rejoignent sa ligne. Le total de la ligne, s'il est écrit, fait foi.
  const sums: typeof rows = {}
  for (const { a, v } of planes.values()) if (!a.typed) { const to = (sums[a.row] ??= {}); for (const [c, n] of Object.entries(v) as [HourCol, number][]) to[c] = r2((to[c] ?? 0) + n); if (!v.total) to.total = r2((to.total ?? 0) + Object.values(v).reduce((x, y) => x + y, 0)) }
  const hours: Profile['hours'] = {}
  for (const row of new Set([...Object.keys(rows), ...Object.keys(sums)]) as Set<HourRow>) {
    const cells: Cells = { ...sums[row], ...rows[row] }, { total, ...fn } = cells, known = Object.values(fn).reduce((a, b) => a + b, 0), rest = r2((total ?? 0) - known)
    hours[row] = rest > 0.05 ? { ...fn, other: rest } : fn
  }
  const types: TypeRating[] = [...planes.values()].filter(x => x.a.typed).map(({ a, v, inside }) => { const sic = v.sic ?? 0, sup = v.picus ?? 0; return { name: a.name, cs: a.cs, pic: v.pic ?? null, sic: v.sic !== undefined || v.picus !== undefined ? r2(inside && sic ? sic : sic + sup) : null, total: v.total ?? null, last: '', valid: true } })
  for (const a of rated) if (a.typed && !types.some(t => t.name === a.name)) types.push({ name: a.name, cs: a.cs, pic: null, sic: null, total: null, last: '', valid: true })
  // Un tableau sans colonne « total » : commandant, copilote et double commande couvrent tous les vols.
  if (out.totalHours === undefined && !num.soft) { const fns = facts.filter(f => f.t.total && f.t.fn && !craft(f.t) && !f.t.cond && !f.inside); if (new Set(fns.map(f => f.t.fn)).size > 1 && fns.length === new Set(fns.map(f => f.t.fn)).size) { out.totalHours = r2(fns.reduce((a, f) => a + f.n, 0)); notes.push({ line: fns.map(f => f.line).join(' + ').slice(0, 140), n: out.totalHours, path: 'totalHours', why: 'somme' }) } }
  if (out.totalHours === undefined && !num.soft && totals.se && totals.me && totals.se + totals.me >= Math.max(out.picHours ?? 0, ...Object.values(totals).map(n => n ?? 0))) { out.totalHours = r2(totals.se + totals.me); notes.push({ line: 'SE + ME', n: out.totalHours, path: 'totalHours', why: 'somme' }) }
  // Ce qui dépasse le total est mal lu, ou mal écrit : le candidat tranche, rien n'est rangé.
  const cap = out.totalHours
  if (cap != null) {
    const over = (n: number | null | undefined) => n != null && n > cap + 0.5, mark = (path: string) => { for (const x of notes) if (x.path === path) { x.path = null; x.why = 'trop' } }
    if (over(out.picHours)) { delete out.picHours; mark('picHours') }
    for (const k of Object.keys(totals) as Metric[]) if (over(totals[k])) { delete totals[k]; mark(`totals.${k}`) }
    for (const k of Object.keys(extras) as Extra[]) if (k !== 'sim' && over(extras[k])) { delete extras[k]; mark(`extras.${k}`) }
  }
  for (const { n, line } of lost) if (!notes.some(y => y.n === n)) notes.push({ n, line, path: null, why: 'inconnu' })
  if (Object.keys(hours).length) out.hours = hours
  if (Object.keys(extras).length) out.extras = extras
  if (Object.keys(totals).length) out.totals = totals
  if (types.length) out.types = types
  return { found: out, notes }
}
