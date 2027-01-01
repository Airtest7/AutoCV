import { inflateRawSync } from 'node:zlib'

/** Un opérateur tel qu'une liste officielle le donne. */
export type Listed = { name: string; country: string; code?: string; site?: string; email?: string }

const LEGAL = /[\s,]+(?:l\.?l\.?c|inc(?:orporated)?|ltd|limited|corp(?:oration)?|co|company|l\.?p|l\.?l\.?p|plc|gmbh(?: ?& ?co\.? ?kg)?|mbh|ag|kg|s\.?a\.?r\.?l|s\.?a\.?s\.?u?|s\.?a|s\.?p\.?a|s\.?r\.?l|s\.?r\.?o|a\.?s|a\/s|aps|b\.?v|n\.?v|oy|ab|d\.?o\.?o|sp\.? ?z ?o\.?o|kft|zrt|jsc|pjsc|ojsc|pty|pte|sdn\.? ?bhd|bhd|tbk|pvt|private|llc\.?|e\.?k|s\.?l\.?u?|s\.?a\.? ?de ?c\.?v|ltda|eood|ood|uab|sia)\.?(?=$|[\s,)])/gi
const SMALL = new Set(['of', 'the', 'and', 'de', 'du', 'la', 'le', 'et', 'for'])
/** Nom d'usage d'un opérateur : sans forme juridique, et sous sa marque quand la liste la donne. */
export function brand(raw: string): string {
  let s = raw.replace(/\s+/g, ' ').trim()
  const other = s.match(/\b(?:d\/?b\/?a|o\/a|coba?|c\.o\.b\.?|trading as|t\/a)\b\.?:?\s*(.+)$/i)
  if (other) s = other[1].replace(/\)\s*$/, '')
  s = s.split(/\s\/\s/)[0].replace(/\((?:f\/?k\/?a|formerly|ex)\b[^)]*\)?.*$/i, '').replace(/\([^)]*\)?\s*$/, '').replace(/^["“]|["”]$/g, '')
  for (let old = ''; old !== s;) { old = s; s = s.replace(LEGAL, ' ').replace(/\([^)]*\)?\s*$/, '').replace(/[\s,.&-]+$/, '').replace(/\s+/g, ' ').trim() }
  if (!s.includes('(')) s = s.replace(/\)+$/, '').trim()
  // Tout en capitales : on revient à une écriture normale, sauf pour les sigles.
  if (!/[a-z]/.test(s)) s = s.split(' ').map((w, i) => (w.length <= 3 && (!/[AEIOUY]/.test(w) || /^(?:USA|UK|EU|ABX|AIS|ASI|IFL|AVA)$/.test(w)) ? w : /^\d+(?:ST|ND|RD|TH)$/.test(w) ? w.toLowerCase() : /\d/.test(w) ? w : i && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.toLowerCase().replace(/(^|[-'’./(])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/['’]S\b/, '’s'))).join(' ')
  return s || raw.trim()
}

/** Fichiers d'une archive zip, le format des classeurs Excel. */
function unzip(b: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>(), end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); if (end < 0) throw new Error('classeur illisible')
  for (let i = 0, p = b.readUInt32LE(end + 16), n = b.readUInt16LE(end + 10); i < n; i++) {
    const size = b.readUInt32LE(p + 20), name = b.readUInt16LE(p + 28), at = b.readUInt32LE(p + 42), start = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), data = b.subarray(start, start + size)
    out.set(b.toString('utf8', p + 46, p + 46 + name), b.readUInt16LE(p + 10) ? inflateRawSync(data, { maxOutputLength: 80_000_000 }) : data)
    p += 46 + name + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32)
  }
  return out
}
const xml = (s: string) => s.replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const inner = (s: string) => xml([...s.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => m[1]).join(''))
/** Lignes de la première feuille d'un classeur. */
export function sheet(file: Buffer): string[][] {
  const z = unzip(file), words = [...(z.get('xl/sharedStrings.xml')?.toString() ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => inner(m[1])), first = [...z.keys()].filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0]
  return [...(z.get(first)?.toString() ?? '').matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map(r => {
    const line: string[] = []
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = [...(c[1].match(/r="([A-Z]+)/)?.[1] ?? 'A')].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1, v = c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? ''
      line[col] = (/t="s"/.test(c[1]) ? words[Number(v)] : /t="inlineStr"/.test(c[1]) ? inner(c[2] ?? '') : xml(v))?.trim() ?? ''
    }
    return Array.from(line, x => x ?? '')
  })
}
/** « Martin, Paul R » : un particulier inscrit sous son nom n'est pas une compagnie à démarcher. */
const isPerson = (n: string) => /^[\p{L}'’-]+(?: (?:Jr|Sr|I{2,3}))?\.?, \p{L}/u.test(n) && !/\b(?:air|avia\w*|flight\w*|fly\w*|jets?|charters?|wings?|aero\w*|services?)\b/i.test(n)
/** FAA, Part 135 : une ligne par avion. Ceux qui ne volent qu'en hélicoptère sont laissés de côté quand la liste le dit. */
export function faa(rows: string[][]): Listed[] {
  const head = rows.findIndex(r => r.some(c => /operator|certificate holder|air carrier|company|^name$/i.test(c)) && r.filter(Boolean).length > 1); if (head < 0) return []
  const col = (...r: RegExp[]) => { for (const x of r) { const i = rows[head].findIndex(c => x.test(c)); if (i >= 0) return i } return -1 }
  const name = col(/(?:operator|holder|carrier|company).*name/i, /^(?:operator|certificate holder|air carrier|company)/i, /operator|holder|name/i), dba = col(/dba|doing business/i), model = col(/make.*model|aircraft.*(?:model|type|m\/m)|model|^aircraft/i), planes = new Map<string, string[]>()
  for (const r of rows.slice(head + 1)) { const n = (dba >= 0 && r[dba]?.length > 2 && !/^n\/?a$/i.test(r[dba]) ? r[dba] : r[name]) ?? ''; if (n.length > 2) planes.set(n, [...(planes.get(n) ?? []), model >= 0 ? r[model] ?? '' : '']) }
  const rotor = /^(?:BHT|EC[- ]?1|EC\d{3}|AS[- ]?3|AS3\d\d|R-?(?:22|44|66)|ROBINSON|MD[- ]?(?:5|6|9)|MBB|BK[- ]?117|S-?(?:61|64|70|76|92)|AW[- ]?1|A-?1[01]9|H-?1[2-7]\d|HUGHES|BELL|SIKORSKY|EUROCOPTER|AIRBUS HELI|AGUSTA|LEONARDO|\d{3}[A-Z]?-?(?:B2|B3)|20[56][A-Z]|212|407|412|429|505)/i
  return [...planes].filter(([n, m]) => !/heli(?:copter)?s?\b|rotor/i.test(n) && (!m.some(Boolean) || m.some(x => x && !rotor.test(x)))).map(([n]) => ({ name: brand(n), country: 'US' })).filter(c => !isPerson(c.name))
}

const WEB = /(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|co\.uk|uk|aero|net|org|eu|ca|info|biz|fr|de|je|gg|im|scot|wales|cymru|flights|air)(?:\/\S*)?/i
/** CAA britannique : nom, nom commercial, site, avions, numéro. Une ligne de moins de quatre cases continue la précédente. */
export function caa(lines: string[][]): Listed[] {
  const rows: string[][] = []
  for (const raw of lines) { const cells = raw.map(c => c.replace(/^\d+B(?=\S)/, '').trim()).filter(Boolean); if (cells.length >= 4) rows.push(cells); else if (rows.length && cells.length) rows.at(-1)!.push(...cells) }
  return rows.flatMap(cells => {
    const [name, also, ...rest] = cells, all = rest.join(' '); if (!/^[A-Z0-9][A-Z0-9 .,&'’()/-]{2,}$/.test(name) || /^See:/i.test(also) || /^COMPANY/i.test(name)) return []
    const site = cells.find(c => /^(?:https?:\/\/|www\.)/i.test(c))?.match(WEB)?.[0]
    // La liste mêle avions et hélicoptères : on garde qui exploite au moins un avion.
    const rotor = /HELICOPTER|ROBINSON|AGUSTA|LEONARDO|SIKORSKY|EUROCOPTER|\bBELL \d/.test(all), wing = /AIRBUS A\d|BOEING|ATR|CESSNA|BEECH|EMBRAER|GULFSTREAM|BOMBARDIER|DASSAULT|PILATUS|DIAMOND|PIPER|SAAB|DORNIER|BRITTEN|DE HAVILLAND|LEARJET|HAWKER|HONDA|TECNAM|FOKKER|\bBAE\b|JETSTREAM/.test(all)
    return rotor && !wing ? [] : [{ name: brand(!/^N\/?A$/i.test(also) && !WEB.test(also) ? also : name), country: 'GB', ...(site && { site: `https://${site.replace(/^https?:\/\//i, '').toLowerCase()}` }) }]
  })
}
/** Transports aériens à la demande du Canada, liste tenue par le ministère américain des Transports. */
export function cato(lines: string[][]): Listed[] {
  const keep = (n: string) => (/heli/i.test(n) || n.length < 4 || n.length > 90 ? [] : [{ name: brand(n), country: 'CA' }])
  const rows = lines.flatMap(c => { const m = c.join(' ').match(/^\s*\d{1,4}(?:-[A-Z])?\s+(.+?)\s+(?:initial|amended)\b/i); return m ? [m[1]] : [] }); if (rows.length > 20) return rows.flatMap(keep)
  // Certaines versions sortent la colonne des noms d'un seul bloc : on coupe après une forme juridique ou une minuscule collée à une majuscule.
  return lines.flat().filter(c => c.length > 200 && /\b(?:Ltd|Inc)\b/.test(c)).flatMap(c => c.split(/(?<=(?:Ltd|Inc|Corp|Co|Ltee|Limited)\.?)(?=[A-Z0-9][A-Za-z0-9])|(?<=\bLP)(?=[A-Z][a-z])|(?<=[a-z)])(?<!\b(?:Mc|Mac|De|Le))(?=[A-Z0-9])/)).map(n => n.trim()).filter(n => /[a-z]{3}|[A-Z]{3}/.test(n)).flatMap(keep)
}
/** DGAC : une société par ligne, souvent suivie de son adresse ou de son numéro. */
export const dgac = (lines: string[][]): Listed[] => lines.flatMap(c => { const first = c.find(x => /\p{Lu}{3}/u.test(x))?.trim() ?? ''; return /^[\p{Lu}0-9][\p{Lu}0-9 .&'’/-]{3,60}$/u.test(first) && !/^(?:LISTE|DIRECTION|MINIST|EXPLOITANT|COMPAGNIE|NOM|ADRESSE|CERTIFICAT|PAGE|CTA|FR[ .]|AOC|TOTAL|AVIONS?$|R[ÉE]PUBLIQUE|LICENCE|NUM|TYPE|SIGLE|CODE|VILLE|DSAC|DTA|BP |\d+ (?:RUE|AV))/.test(first) ? [{ name: brand(first), country: 'FR' }] : [] })

/** Wikidata (CC0) : compagnies encore en activité, avec leur site officiel. */
export const WIKIDATA = `SELECT ?item ?itemLabel (SAMPLE(?c) AS ?icao) (SAMPLE(?a) AS ?cc) (SAMPLE(?s) AS ?site) (SAMPLE(?m) AS ?mail) WHERE {
  { ?item wdt:P31/wdt:P279* wd:Q46970. } UNION { ?item wdt:P230 []. }
  FILTER NOT EXISTS { ?item wdt:P576 []. }
  ?item wdt:P856 ?s. OPTIONAL { ?item wdt:P230 ?c. } OPTIONAL { ?item wdt:P17/wdt:P297 ?a. } OPTIONAL { ?item wdt:P968 ?m. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,fr,de,es,pt,it". }
} GROUP BY ?item ?itemLabel`
export function wikidata(json: string): Listed[] {
  return (JSON.parse(json).results.bindings as Record<string, { value: string } | undefined>[]).flatMap(b => {
    const name = b.itemLabel?.value ?? '', site = b.site?.value ?? ''; if (!name || /^Q\d+$/.test(name) || !/^https?:\/\//.test(site) || /web\.archive|facebook|wikipedia/.test(site) || /\b(?:air force|army|navy|museum|helicopter|police|alliance|holding)\b/i.test(name)) return []
    const code = b.icao?.value ?? '', email = b.mail?.value.replace(/^mailto:/, '')
    return [{ name, country: b.cc?.value ?? '', site: site.replace(/^http:/, 'https:'), ...(/^[A-Z]{3}$/.test(code) && { code }), ...(email && { email }) }]
  })
}
