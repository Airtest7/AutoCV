import type { HourRow } from './types'

/** Un avion connu : sa certification et sa ligne d'heures se déduisent du type, le candidat n'a pas à les chercher. */
export type Aircraft = { name: string; row: HourRow; cs: '23' | '25'; /** Exige une qualification de type ou de classe à part entière. */ typed: boolean }
const LIST: [HourRow, boolean, [string, string][]][] = [
  ['jet25', true, [
    ['A220', 'a ?220(?:-?[13]00)?|c ?series|bd-?500'], ['A300/310', 'a ?3[01]0(?:-?\\d00)?'], ['A320', 'a ?32[01](?:-?\\d00)?(?: ?neo|lr|xlr)?|a ?31[89]|a ?32x|a ?320 ?(?:family|famille)'], ['A330', 'a ?330(?:-?\\d00)?(?: ?neo)?'], ['A340', 'a ?340(?:-?\\d00)?'], ['A350', 'a ?350(?:-?\\d+)?'], ['A380', 'a ?380(?:-?800)?'],
    ['B717', '(?:b|boeing) ?-?717'], ['B737', '(?:b|boeing) ?-?737(?:-?(?:\\d00|ng|max|cl))*(?: ?(?:ng|max|classic))?|737 ?(?:ng|max|800|cl)'], ['B747', '(?:b|boeing) ?-?747(?:-?\\d00|-?8)?'], ['B757/767', '(?:b|boeing) ?-?7[56]7(?:-?\\d00)?(?: ?\\/ ?7?[56]7)?'], ['B777/787', '(?:b|boeing) ?-?7[78]7(?:-?\\d+|-?\\d?er)?(?: ?\\/ ?7?[78]7)?'],
    ['MD-80', 'md-?[89]\\d'], ['MD-11', 'md-?11'], ['CRJ', 'crj(?:-?\\d+)?|cl-?65'], ['E170/190', '(?:e|emb|erj|embraer) ?-?1[79][05](?:-?e2)?(?: ?\\/ ?1?[79][05])*|e-?jets?'], ['ERJ 135/145', '(?:e|emb|erj|embraer) ?-?1[34][05]'], ['BAe 146/RJ', 'bae ?146|avro ?rj|rj ?(?:85|100)'], ['F70/100', '(?:f|fokker) ?-?(?:70|100)'], ['SSJ100', 'ssj ?-?100|superjet'], ['ARJ21', 'arj ?-?21|c909'], ['C919', 'c ?919'],
    ['Falcon 900', 'falcon ?900\\w*'], ['Falcon 2000', 'falcon ?2000\\w*|f2000'], ['Falcon 7X/8X', 'falcon ?[678]x'], ['Falcon 50', 'falcon ?50'], ['Falcon 20', 'falcon ?20'], ['Global Express', 'global(?: express)? ?(?:\\d{4}|xrs|express)|bd-?700|gl[57]500'], ['Challenger 300', 'challenger ?3[05]0|cl-?3[05]0|bd-?100'], ['Challenger 600', 'challenger ?6\\d\\d|cl-?60[0145]'],
    ['Gulfstream', 'gulfstream ?\\w*|g-?(?:iv|v|450|500|550|600|650)(?:er)?'], ['C560XL', 'c ?-?560 ?-?xls?\\+?|citation (?:xls?|excel)\\+?|xls ?\\+'], ['C680', 'c ?-?680a?|citation (?:sovereign|latitude)'], ['C750', 'c ?-?750|citation x\\b'], ['C550/560', 'c ?-?5[56]0|citation (?:bravo|ultra|encore|v|ii)\\b'], ['Hawker 800', 'hawker ?\\d+\\w*|hs-?125'], ['EMB-550', 'emb ?-?55[05]|praetor ?\\d+|legacy ?\\d+'], ['LJ45/75', '(?:learjet|lj) ?-?[3-7][015]\\w?'], ['G150/G280', 'g-?(?:150|200|280)'],
  ]],
  ['tp25', true, [['ATR 42/72', 'atr ?-?(?:42|72)?(?: ?\\/ ?(?:42|72))?(?:-?[56]00)?'], ['DHC-8', 'dhc ?-?8(?:-?\\d00|-?q400)?|dash ?-?8(?:-?\\w?\\d00)?|q-?[234]00'], ['Saab 340/2000', 'saab ?-?(?:340|2000)\\w?|sf-?340\\w?'], ['EMB-120', 'emb ?-?120|brasilia'], ['F50', 'fokker ?-?50|f-?50|f-?27'], ['ATP/HS748', 'bae ?atp|hs-?748'], ['C-130', 'c ?-?130\\w?|hercules|l-?100'], ['CASA 235/295', '(?:casa ?)?c?n-?(?:235|295)'], ['MA60', 'ma-?60\\d?'], ['L-188', 'l-?188|electra'], ['J32/J41', 'jetstream ?\\d*|j-?[34][12]']]],
  ['jet23', true, [['C525', 'c ?-?525\\w?|citation ?jet|cj ?-?[1234]\\+?|citation cj\\d?\\+?'], ['C510', 'c ?-?510|mustang'], ['EMB-500', 'emb ?-?500|phenom ?-?100\\w*'], ['EMB-505', 'emb ?-?505|phenom ?-?300\\w*'], ['HA-420', 'ha ?-?420|honda ?jet'], ['PC-24', 'pc ?-?24'], ['Eclipse 500', 'eclipse ?5[05]0|ea-?50'], ['C500/501', 'c ?-?50[01]\\b|citation i\\b'], ['SF50', 'sf-?50|vision ?jet']]],
  ['tp23', true, [['BE90/200/300', '(?:be|b|c) ?-?(?:90|99|100|200|20|300|30|350|35)0?\\w?(?: ?\\/ ?\\d+)* king ?air|king ?air ?\\w?-?\\d*\\w*|be ?-?(?:9l|90|100|200|20|300|30|350)\\b|b-?(?:200|350)\\b'], ['B1900', '(?:b|be|beech) ?-?1900\\w?|beech ?1900\\w?'], ['DHC-6', 'dhc ?-?6(?:-?\\d00)?|twin ?otter'], ['Do 228', 'do(?:rnier)? ?-?228'], ['SW4 Metro', 'sw-?[34]|metro ?(?:liner|i+|\\d+)'], ['PA-31T/42', 'pa-?31t|cheyenne'], ['P180', 'p-?180|avanti'], ['L-410', 'l-?410|let ?410'], ['C425/441', 'c ?-?4(?:25|41)|conquest'], ['EMB-110', 'emb ?-?110|bandeirante'], ['P2012/BN2T', 'bn-?2t'], ['Short 330/360', 'shorts? ?(?:sd)?-?3[36]0|skyvan'], ['MU-2', 'mu-?2']]],
  ['set', true, [['PC-12', 'pc ?-?12(?:\\/\\d+|ngx?)?'], ['C208', 'c ?-?208\\w?|(?:cessna|grand)? ?caravan(?: ex)?|cessna ?-?208\\w?'], ['TBM', 'tbm ?-?\\d*'], ['PC-6', 'pc ?-?6|porter pc'], ['PC-7/9/21', 'pc ?-?(?:7|9|21)'], ['PA-46T', 'pa ?-?46t|meridian|m[56]00\\b'], ['Kodiak 100', 'kodiak(?: ?\\d00)?'], ['AT-802', 'at-?[58]02\\w?|air tractor'], ['DHC-3T', 'turbo otter|dhc-?3t']]],
  ['mep', false, [['DA42/62', 'da ?-?[46]2(?:-?\\w+)?'], ['PA-34', 'pa ?-?34|seneca'], ['PA-44', 'pa ?-?44|seminole'], ['PA-23/30/31', 'pa ?-?(?:23|30|31|39)|aztec|navajo|chieftain|twin comanche'], ['BE58/76', 'be ?-?(?:55|58|76|95)|baron|duchess'], ['P2006T', 'p ?-?2006t?|tecnam p2006\\w?'], ['P2012', 'p ?-?2012'], ['C310/402/421', 'c ?-?(?:3[0134][0-7]|40[124]|414|421)\\w?|cessna ?(?:310|402|404|414|421)'], ['BN-2', 'bn-?2[ab]?|islander|trislander'], ['P68', 'p-?68\\w?|partenavia'], ['DC-3', 'dc-?3']]],
  ['sep', false, [['C150/152', 'c ?-?15[02]|cessna ?15[02]'], ['C172', 'c ?-?172\\w*|cessna ?172\\w*|skyhawk'], ['C177/182/206/210', 'c ?-?(?:177|18[0-25]|20[67]|210)\\w?|cessna ?(?:177|18[0-25]|20[67]|210)\\w?'], ['DR400', 'dr ?-?[34][0-9]0|robin(?: dr\\d+)?'], ['DA40', 'da ?-?40\\w*'], ['DA20', 'da ?-?20\\w*|dv ?-?20'], ['PA-28', 'pa ?-?28\\w*|warrior|cherokee|archer|arrow\\b'], ['PA-32/38/46', 'pa ?-?(?:1[18]|2[24]|32|38)\\w?|tomahawk|super cub|saratoga'], ['SR20/22', 'sr ?-?2[02]\\w?|cirrus'], ['TB10/20', 'tb ?-?(?:9|10|20|21)|tobago|trinidad tb\\w+'], ['AT01', 'aquila|at-?01|a ?211'], ['P2002/2008/2010', 'p ?-?20(?:02|08|10)\\w*'], ['CAP 10', 'cap ?-?\\d+'], ['Extra', 'extra ?-?[23]\\d0\\w*'], ['G115/120', 'g ?-?1(?:15|20)\\w?|grob \\w+'], ['HR200/R2000', 'hr ?-?200|r ?-?2(?:000|160|120)'], ['BE33/36', 'be ?-?3[3-6]|bonanza'], ['M20', 'm ?-?20\\w|mooney'], ['DHC-2', 'dhc ?-?2|beaver']]],
]
const ALL = LIST.flatMap(([row, typed, l]) => l.map(([name, re]) => ({ name, row, typed, cs: row.endsWith('25') ? '25' as const : '23' as const, re })))
export const AIRCRAFT: Aircraft[] = ALL.map(({ re: _, ...a }) => a)
// Les noms les plus précis d'abord : « ATR 72 » avant « ATR », « PA-31T » avant « PA-31 ».
const START = ALL.map(a => ({ a, r: new RegExp(`(?:airbus |boeing |embraer |bombardier |beechcraft |beech |cessna |piper |diamond |tecnam |pilatus |dassault |de havilland |socata |daher )?(?:${a.re})(?![a-z0-9])`, 'y') }))

/** Avion écrit à cet endroit du texte (en minuscules, sans accents). Le nom le plus long l'emporte. */
export function aircraftAt(t: string, at: number): { a: Aircraft; end: number } | null {
  let best: { a: Aircraft; end: number } | null = null
  for (const { a, r } of START) { r.lastIndex = at; if (r.test(t) && r.lastIndex > (best?.end ?? at)) best = { a, end: r.lastIndex } }
  return best
}
/** Avion saisi par le candidat : « a320 », « Boeing 737-800 », « Cessna C-208B »… */
export function findAircraft(text: string): Aircraft | null {
  const t = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  const exact = ALL.find(a => a.name.toLowerCase() === t); if (exact) return exact
  for (let i = 0; i < t.length; i++) if (!i || /[^a-z0-9]/.test(t[i - 1])) { const hit = aircraftAt(t, i); if (hit) return hit.a }
  return null
}
