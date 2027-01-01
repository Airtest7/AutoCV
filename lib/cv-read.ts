import { parseCv, type Cv, type Section } from './cv'
import type { Cell, Line } from './hours'
import type { Profile } from './types'

/** Lit le contenu d'un CV d'après sa mise en page : colonnes, titres, puces, dates à droite, lignes coupées. */
const low = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").toLowerCase().trim()
const BULLET = /^[•●▪▫◦○■□➢➤►▸✓✔❖·∙\uf0a7\uf0b7\uf0d8\uf0fc\uf02d]\s*|^[-–—*]\s+/
const WORDS = "experiences?|parcours|carriere|employment|emplois?|career|work history|professional background|formations?|education|etudes|diplomes?|academic|training|cursus|scolarite|licen[cs]es?|certificates?|certifications?|qualifications?|ratings?|type ratings?|heures|hours|flight (?:time|hours|experience)|flying|logbook|competences?|skills|aptitudes|savoir.?(?:faire|etre)|atouts|qualites|informatique|logiciels|software|langues?|languages?|centres? d'interets?|interets|interests|hobbies|loisirs|activites|activities|sports?|benevolat|volunteer\\w*|engagements?|associations?|awards?|honou?rs|achievements|distinctions|projets?|projects?|references?|recommandations?|medical|aptitude medicale|disponibilites?|availability|mobilite|divers|autres?|others?|additional|informations?|permis|publications|stages?|simulateur|simulator|avions?|aircraft|summary of|personal (?:skills|information|details|data)|informations personnelles|etat civil|coordonnees|contacts?|profile?|a propos|about(?: me)?|objecti(?:f|ve)s?|resume|presentation|position|poste (?:vise|recherche)|qui suis-je|accroche"
const STRICT = new RegExp(`^(?:mes |my |key |main |relevant |other |autres |professional |work |aviation |aeronautical |flight |flying |language |computer )*(?:${WORDS})(?: (?:et|&|and|professionnelles?|aeronautiques?|academiques?|de vol|de pilote|aerienne|personnelles?|scolaires?|complementaires?|informatiques?|linguistiques?|en vol|time|hours|experience|training|work|ratings?|skills|qualifications?|diplomes?|licen[cs]es?|certificats?|certificates?|competences|heures|langues|languages|medical|interests|activities|details|information|summary|history|extra.?professionnelles?|vises?|principales?|cles|techniques?|me)){0,4} ?:?$`)
const SUMMARY = /^(?:mon |my )?(?:profile?|professional (?:profile|summary)|career (?:summary|objective)|a propos(?: de moi)?|about(?: me)?|objecti(?:f|ve)s?(?: professionnels?)?|resume|summary|presentation|qui suis-je.*|accroche|poste (?:vise|recherche)|position)$/
const PERSON = /^(?:contacts?(?: details| information)?|coordonnees|etat civil|personal (?:information|details|data)|informations? personnelles?)$/
const DATE = /^(?:(?:depuis|since|from|de|du|en|in) )?(?:[a-zéûôà.]{3,10} )?(?:\d{1,2}[/.])?(?:19|20)\d\d(?: ?(?:-|–|—|\/|à|a|to|au) ?(?:(?:[a-zéûôà.]{3,10} )?(?:\d{1,2}[/.])?(?:19|20)?\d\d|aujourd'hui|aujourd’hui|present|présent|now|current|ce jour|en cours|ongoing))?$/i
/** « 2024 - 2026 ATPL intégré » : la date passe à droite. */
const DATED = /^((?:\d{1,2}\/)?(?:19|20)\d\d(?: ?(?:-|–|—|\/|à|to) ?(?:(?:\d{1,2}\/)?(?:19|20)\d\d|aujourd[’']hui|present|présent|now))?)\s*:?\s+(?=\p{L})(.+)$/iu
const VALUE = /^\d[\d\s\u00a0\u202f.,:']*(?:h|hrs?|hours?|heures)?\.?$/i
const CONTACT = /@|\+?\d[\d ().-]{8,}|linkedin|https?:|www\.|\b\d{5}\b [\p{L}-]{3,}|\b\d{1,4},? (?:bis |ter )?(?:rue|avenue|av\.|bd|boulevard|chemin|place|allee|impasse|route|street|st\.|road|rd\.|lane)\b|^(?:via|calle|rua) |\b(?:tel|phone|mobile|e-?mail|mail|adresse|address)\b ?\.?:/iu
const caps = (s: string) => /\p{Lu}{3}/u.test(s) && s === s.toUpperCase()
const title = (s: string) => { const x = s.replace(/\s*:$/, '').trim(); return caps(x) ? x.toLowerCase().replace(/^./u, c => c.toUpperCase()).replace(/\b(?:cpl|atpl|ppl|mpl|ifr|vfr|mcc|cfi|faa|easa|qt|it)\b/g, w => w.toUpperCase()) : x }

const TITLES = ['Heures de vol', 'Expérience de vol', 'Licences et qualifications', 'Qualifications de type', "Centres d'intérêt", 'Expérience professionnelle', 'Expériences professionnelles', 'Formation aéronautique', 'Formation et diplômes', 'Compétences techniques', 'À propos', 'À propos de moi', 'Flight hours', 'Flight time', 'Flight experience', 'Work experience', 'Professional experience', 'Licences and ratings', 'Licenses and ratings', 'Licences & ratings', 'Certificates & ratings', 'Type ratings', 'About me', 'Education and training', 'Professional summary', 'Personal information']
/** « E X P É R I E N C E » : des lettres espacées par le graphisme forment un titre, dont les mots se retrouvent. */
const unspaced = (s: string) => { if (!/^\S(?: \S){3,}$/.test(s)) return s; const one = s.replace(/ /g, ''), k = (x: string) => low(x).replace(/[ ']/g, ''); return (TITLES.find(t => k(t) === k(one)) ?? one).toUpperCase() }
type Row = { cells: Cell[]; x: number; y: number; end: number; s: number; text: string; p: number }
const row = (cells: Cell[]): Row => { const c = cells.filter(c => c.text.trim()); return { cells: c, x: c[0].x, y: c[0].y ?? 0, end: Math.max(...c.map(k => k.x + k.w)), s: Math.max(...c.map(k => k.s ?? 10)), text: c.map(k => k.text).join(' ').replace(/\s+/g, ' ').trim(), p: c[0].p ?? 0 } }
const known = (s: string) => s.length < 52 && STRICT.test(low(s).replace(/[|/,]/g, ' & ').replace(/ +/g, ' ').replace(/\s*:$/, ''))

/** Deux colonnes, quand chacune a ses propres titres. Renvoie la principale et celle de côté. */
function split(lines: Line[]): { top: Line[]; main: Line[]; side: Line[] } | null {
  const cells = lines.flat(), left = Math.min(...cells.map(c => c.x)), right = Math.max(...cells.map(c => c.x + c.w)); let best: { g: number; y: number; n: number } | null = null
  for (const g of new Set(cells.filter(c => known(c.text)).map(c => c.x - 2))) {
    if (g < left + (right - left) * .18 || g > left + (right - left) * .78) continue
    const cross = cells.filter(c => c.x < g - 1 && c.x + c.w > g + 1), y = cross.length ? Math.min(...cross.map(c => c.y ?? 0)) : Infinity, under = cells.filter(c => (c.y ?? 0) < y), a = under.filter(c => c.x < g), b = under.filter(c => c.x >= g)
    const edge = Math.min(...b.map(c => c.x)), low = Math.min(...a.map(c => c.x)), size = (l: Cell[], x: number) => l.filter(c => known(c.text) && c.x < x + 30 && !l.some(o => o !== c && Math.abs((o.y ?? 0) - (c.y ?? 0)) < 2)).length
    if (a.length < 3 || b.length < 3 || !size(a, low) || !size(b, edge)) continue
    if (!best || under.length > best.n) best = { g, y, n: under.length }
  }
  if (!best) return null
  const { g, y } = best, part = (f: (c: Cell) => boolean) => lines.map(l => l.filter(f)).filter(l => l.length), a = part(c => (c.y ?? 0) < y && c.x < g), b = part(c => (c.y ?? 0) < y && c.x >= g), wide = (l: Line[]) => Math.max(...l.flat().map(c => c.x + c.w)) - Math.min(...l.flat().map(c => c.x))
  const [main, side] = wide(a) > wide(b) ? [a, b] : [b, a]
  return { top: part(c => (c.y ?? 0) >= y), main, side }
}

type Out = { head: string[]; sections: Section[] }
/** Une colonne, de haut en bas. */
function column(lines: Line[], side: boolean, first: boolean, colon: string): Out {
  const rows = lines.map(row), out: Out = { head: [], sections: [] }; if (!rows.length) return out
  const sizes = rows.map(r => Math.round(r.s * 2) / 2).sort((a, b) => a - b), body = sizes[Math.floor(sizes.length / 2)], right = new Map<number, number>()
  for (const r of rows) right.set(r.p, Math.max(right.get(r.p) ?? 0, r.end))
  const look = (r: Row) => `${caps(r.cells[0].text)}|${Math.round(r.cells[0].s ?? 10)}`, lead = (r: Row) => (r.cells.length > 1 && known(r.cells[0].text) && !known(r.text) && !/\d/.test(r.cells[0].text))
  // « Langues  Français, anglais » : un titre à gauche, son contenu sur la même ligne. Deux au moins, sinon c'est un tableau d'heures.
  const labels = rows.filter(lead).length > 1 || rows.filter(r => r.cells.length === 1 && known(r.text)).length < 2, edge = rows.find(lead)?.x ?? 0, tag = (r: Row) => labels && r.cells.length > 1 && Math.abs(r.x - edge) < 3 && !/\d/.test(r.cells[0].text) && /(?: et| &| and| de| d')$/i.test(r.cells[0].text.trim()), heads = rows.filter(r => known(r.text) && !/^\d/.test(r.text)), looks = new Set(heads.filter(r => caps(r.text) || r.s > body * 1.06).map(look))
  const marked = rows.some(r => BULLET.test(r.text)), isHead = (r: Row, i: number) => r.cells.length === 1 && !BULLET.test(r.text) && ((known(r.text) && (caps(r.text) || r.s > body * 1.06 || !looks.size)) || (looks.has(look(r)) && r.text.length < 42 && !/\d|@|,/.test(r.text) && (out.sections.length > 0 || !first) && i > 0))
  const mid = (r: Row) => (r.x + r.end) / 2, centred = (a: Row, b: Row) => Math.abs(mid(a) - mid(b)) < 3 && Math.abs(a.x - b.x) > 6, widest = (r: Row) => Math.max(...rows.filter(o => Math.abs(mid(o) - mid(r)) < 3).map(o => o.end - o.x))
  let cur: { title: string; lines: string[] } | null = null, prev: Row | null = null, listed = false, skip = false; const base = Math.min(...rows.map(r => r.x))
  const say = (s: string) => { (cur ? cur.lines : out.head).push(s) }, close = () => { if (cur) out.sections.push({ title: cur.title, body: cur.lines.join('\n'), ...(side && { side: true }) }); cur = null }
  const open = (s: string) => { close(); cur = { title: title(s), lines: [] }; prev = null; listed = false }
  for (const [i, r0] of rows.entries()) {
    let r = r0; if (skip) { skip = false; continue }
    const under = rows[i + 1]; if (under && r.cells.length === 1 && under.cells.length === 1 && / (?:et|&|and|de|of)$/i.test(r.text) && look(r) === look(under) && known(`${r.text} ${under.text}`)) { open(`${r.text} ${under.text}`); skip = true; continue }
    if (isHead(r, i)) { open(r.text); continue }
    if (labels && (lead(r) || tag(r))) {
      // Un titre de marge peut tenir sur deux lignes : « Licences et / qualifications ».
      const before = rows[i - 1]; if (before && tag(before) && cur) (cur as { title: string }).title += ` ${r.cells[0].text.trim()}`; else open(r.cells[0].text)
      r = row(r.cells.slice(1))
    }
    // Les chiffres au-dessus de leurs noms, ou l'inverse, case par case.
    const next = rows[i + 1], figures = (x: Row) => x.cells.every(c => VALUE.test(c.text.trim())), names = (x: Row) => x.cells.every(c => !/\d/.test(c.text) && c.text.length < 40)
    if (next && next.p === r.p && next.cells.length === r.cells.length && r.y - next.y < r.s * 2.2 && (r.cells.length > 1 || !known(next.text)) && ((figures(r) && names(next) && r.cells.length > 1) || (names(r) && figures(next) && !BULLET.test(r.text)))) {
      const [a, b] = figures(r) ? [next, r] : [r, next]; a.cells.forEach((c, k) => say(`${c.text.replace(/\s*:$/, '').trim()}${colon}${b.cells[k].text.trim()}`)); skip = true; prev = null; listed = false; continue
    }
    const cells = r.cells.map(c => c.text.trim()), date = cells.length > 1 ? cells.findIndex(c => DATE.test(c)) : -1, lone = cells.length > 1 && BULLET.test(`${cells[0]} `) && cells[0].length < 3
    // Une ligne qui s'arrête au bord de la colonne continue sur la suivante : le mot d'après n'y tenait pas.
    const word = r.text.split(' ')[0].length * (r.end - r.x) / Math.max(1, r.text.length), last: Row | null = prev
    if (last && cells.length === 1 && !BULLET.test(r.text) && last.p === r.p && Math.abs(last.s - r.s) < 1 && last.y - r.y < r.s * 1.9 && last.cells.length === 1 && (centred(r, last) ? last.end - last.x + word > widest(r) * .99 : last.end + word + r.s * .2 > right.get(r.p)! && r.x >= last.x - 4 && r.x <= last.x + (listed ? r.s * 2.5 : 4)) && !DATE.test(r.text) && last.text.length > 24) {
      const list = cur ? (cur as { lines: string[] }).lines : out.head; list[list.length - 1] += list.at(-1)!.endsWith('-') ? r.text : ` ${r.text}`; prev = r; continue
    }
    const inset = !marked && r.x > base + r.s * .8 && r.x < base + r.s * 4 && cells.length === 1
    listed = lone || BULLET.test(r.text) || inset
    if (lone) say(`- ${cells.slice(1).join(' ')}`)
    else if (listed) say(`- ${r.text.replace(BULLET, '')}`)
    else if (cells.length === 1 && !DATE.test(r.text) && DATED.test(r.text)) say(r.text.replace(DATED, '$2 | $1'))
    else if (date >= 0) say(`${cells.filter((_, k) => k !== date).join(', ')} | ${cells[date]}`)
    else if (cells.length === 2 && !/:/.test(cells[0]) && cells[0].length < 34) say(`${cells[0]}${colon}${cells[1]}`)
    else say(cells.length > 1 ? cells.join(/:$/.test(cells[0]) && cells.length === 2 ? ' ' : ', ') : r.text)
    prev = r
  }
  close(); return out
}

const FRENCH = /\b(?:le|la|les|des|une?|et|pour|avec|dans|heures|depuis|formation|pilote|anglais|dont)\b/g, ENGLISH = /\b(?:the|and|for|with|in|of|hours|since|training|pilot|english|including|flight)\b/g
export const cvLanguage = (text: string): 'fr' | 'en' => { const t = low(text); return (t.match(FRENCH)?.length ?? 0) >= (t.match(ENGLISH)?.length ?? 0) ? 'fr' : 'en' }

/** Contenu d'un CV déposé, prêt à être modifié. Les coordonnées n'y sont pas : elles viennent du profil. */
export function readCvLayout(raw: Line[], text: string, p: Pick<Profile, 'firstName' | 'lastName' | 'city'>): Cv {
  const lines = raw.map(l => l.map(c => ({ ...c, text: unspaced(c.text) }))), lang = cvLanguage(text), plainCv = (): Cv => ({ ...parseCv(text, p), lang }); if (lines.flat().filter(c => c.s).length < 8) return plainCv()
  const pages = [...new Set(lines.flat().map(c => c.p ?? 0))].map(n => lines.filter(l => (l[0].p ?? 0) === n)), parts: Out[] = [], sides: Out[] = []
  let main: Line[] = [], beside: Line[] = []
  for (const page of pages) { const two = split(page); if (two) { main.push(...two.top, ...two.main); beside.push(...two.side) } else main.push(...page) }
  // La colonne étroite garde son ordre, après la principale.
  parts.push(column(main, false, true, lang === 'fr' ? ' : ' : ': ')); if (beside.length) sides.push(column(beside, true, false, lang === 'fr' ? ' : ' : ': '))
  const all = [...parts, ...sides], name = low(`${p.firstName} ${p.lastName}`), sections: Section[] = [], cv: Cv = { headline: '', summary: '', sections, lang }, big = Math.max(...lines.flat().map(c => c.s ?? 0)), names = new Set(lines.flat().filter(c => (c.s ?? 0) >= big - .5 && !/\d/.test(c.text) && c.text.length < 42).map(c => low(c.text)))
  const mine = (l: string) => { const x = low(l); return CONTACT.test(l) || names.has(x) || (name.length > 3 && (x === name || x === name.split(' ').reverse().join(' '))) || (p.city && x.startsWith(low(p.city)) && x.length < 45) || /^(?:nee? le|date (?:de naissance|of birth)|born)\b/.test(x) || /^[\p{L} '-]+, (?:france|italia?|italy|spain|espagne|usa|uk|belgi\w+|suisse|switzerland|germany|allemagne|canada|[A-Z]{2})$/iu.test(l) }
  const head = all.flatMap(x => x.head).filter(l => !mine(l)), lost: string[] = []
  const at = head.findIndex(l => l.length < 110 && /pilot|captain|first officer|copilot|commandant|instruct|officier|cpl|atpl/i.test(l)), pick = at >= 0 ? at : head[0]?.length < 70 ? 0 : -1; if (pick >= 0) cv.headline = head.splice(pick, 1)[0]
  for (const l of head) if (l.length > 60 && !cv.summary) cv.summary = l; else lost.push(l)
  for (const s of all.flatMap(x => x.sections)) {
    const key = low(s.title); if (PERSON.test(key)) { lost.push(...s.body.split('\n').filter(l => l && !mine(l))); continue }
    if (SUMMARY.test(key) && !cv.summary && s.body) { if (/^position$|^poste/.test(key) && s.body.length < 90 && !cv.headline) cv.headline = s.body; else cv.summary = s.body.replace(/\n(?!- )/g, ' '); continue }
    const old = sections.find(x => low(x.title) === key); if (old) { old.body = [old.body, s.body].filter(Boolean).join('\n'); continue }
    sections.push(s)
  }
  // « Expérience » suivi de « Aéronautique » : un titre sans contenu s'attache au suivant.
  cv.sections = sections.filter(s => s.body.trim()); if (lost.length) cv.sections.push({ title: lang === 'fr' ? 'Informations' : 'Other information', body: lost.join('\n') })
  return cv.sections.length ? cv : plainCv()
}
