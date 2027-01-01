import { datesIn, iso, looksLikeCv, nameKind, plain } from './extract'
import type { DocInfo } from './db'
import { MED_LIMITS, type DocKind, type Profile } from './types'

// Reconnaître une pièce : chaque type a ses indices, chacun vaut des points, et le total le plus haut l'emporte. Le contenu compte plus que le nom du fichier.
type Clue = [RegExp, number]
const CLUES: [DocKind, Clue[]][] = [
  ['lettre', [[/(madame|monsieur|dear (sir|madam|hiring|recruit|mr|ms))[\s\S]{100,}(sinceres|cordialement|sincerely|regards|disposition|faithfully)/, 10], [/motivation|candidature|apply(?:ing)? for|application for|je postule/, 2]]],
  ['recommandation', [[/\bi (?:\w+ )?recommend|je (?:vous )?(?:le |la )?recommande|lettre de recommandation|letter of recommendation|reference letter/, 14]]],
  ['medical', [[/medical certificate|certificat medical/, 5], [/class(?:e)? ?[123]\b|(?:first|second|third)[ -]class/, 2], [/expiry date of (?:this|previous)|electrocardiogra|audiogra|\bame\b|aeromedical|aero-?medical|part.?med|medecin examinateur/, 3], [/\b(?:vdl|vml|vnl|oml|tml)\b/, 1]]],
  ['licence', [[/flight crew licen[cs]e|licence de (?:pilote|membre)|pilot licen[cs]e|airman certificate|commercial pilot certificate/, 5], [/state of issue|etat de delivrance|title of licen[cs]e|titre de la licence|ratings? to be revalidated|ratings?,? certificates and privileges|licen[cs]e (?:no|number)\b|part.?fcl/, 3], [/\b[cam]t?pl ?\(a\)|has been found to be properly qualified|privileges/, 2]]],
  ['qualification', [[/type rating (?:certificate|course|training|completion)|(?:certificate|completion|completed)[\s\S]{0,140}type rating|attestation[\s\S]{0,80}qualification de type/, 8], [/skill test|proficiency check|\blpc\b|\bopc\b|epreuve d.aptitude/, 2]]],
  ['carnet', [[/log ?book|carnet de vol/, 4], [/total (?:this page|from previous|brought forward|carried forward)|total (?:de la|cette) page|report (?:de la )?page|a reporter|totals? to date/, 4], [/(?:departure|depart)[\s\S]{0,120}(?:arrival|arrivee)/, 3], [/landings?|atterrissages?/, 1], [/single.?pilot|multi.?pilot|monopilote|multipilote/, 1]]],
  ['heures', [[/(?:certif(?:y|ies|ie)|atteste|hereby confirm)[\s\S]{0,260}(?:flight (?:hours|time)|flying hours|heures de vol)/, 7]]],
  ['mcc', [[/\baps\b[\s-]{0,3}mcc|airline pilot standards/, 6], [/multi.?crew co.?operation|travail en equipage/, 4], [/(?:certificate|attestation|certif(?:y|ies|ie)|completed|suivi)[\s\S]{0,260}(?:\bmcc\b|multi.?crew)/, 3]]],
  ['uprt', [[/upset (?:prevention|recovery)|fcl.?745/, 6], [/(?:certificate|attestation|certif(?:y|ies|ie)|completed)[\s\S]{0,260}(?:uprt|upset)/, 3], [/\buprt\b/, 2]]],
  ['atpl', [[/airman knowledge test report/, 9], [/theoretical knowledge exam|examens? theoriques?|resultats? (?:aux|des) examens/, 4]]],
  ['anglais', [[/\btoeic\b|\btoefl\b|\bielts\b|linguaskill|cambridge english/, 8], [/language proficiency|competences? linguistiques?|fcl.?055/, 5], [/(?:level|niveau) ?[456]\b/, 2]]],
  ['passeport', [[/passeport|passport/, 5], [/place of birth|lieu de naissance/, 2], [/date of expiry|date d.expiration/, 1]]],
  ['travail', [[/titre de sejour|residence permit|\bvisa\b|work permit|permis de travail|employment authorization|permanent resident card/, 7]]],
  ['diplome', [[/\bdiplome\b|baccalaureat|bachelor of|master of|hereby confers|a confere|releve de notes du bac/, 6], [/universit|academie|ministere de l.enseignement/, 2]]],
  ['ecole', [[/head of training|responsable pedagogique|training report|rapport de (?:formation|fin)|end of course report|progress test/, 6]]],
  ['incident', [[/(?:no|without|aucun|free of|n.a pas)[^.]{0,80}(?:accident|incident)/, 7], [/accident[\s\S]{0,40}incident/, 2]]],
  ['casier', [[/casier judiciaire|criminal record|police (?:certificate|clearance|check)|disclosure and barring|background check/, 9]]],
]
/** Matières de l'ATPL théorique, en anglais puis en français : un relevé en cite presque toutes. */
const SUBJECTS = [/air law|droit aerien/, /meteorolog/, /mass and balance|masse et centrage/, /flight planning|preparation du vol/, /principles of flight|mecanique du vol/, /human performance|performances? humaines?/, /radio ?navigation/, /general navigation|navigation generale/, /instrumentation|instruments de bord/, /operational procedures|procedures operationnelles/, /communications?/]

export const theoryDone = (text: string) => { const t = plain(text); return SUBJECTS.filter(r => r.test(t)).length >= 9 && !/\bfail|echec|ajourne|not passed/.test(t) }

/** Type d'une pièce d'après son nom et son texte, avec un niveau de certitude. 0 : rien de reconnu. */
export function recognize(filename: string, text: string): { kind: DocKind; score: number } {
  const t = plain(text).replace(/[ \t\u00a0\u202f]+/g, ' '), score: Partial<Record<DocKind, number>> = {}, add = (k: DocKind, n: number) => { score[k] = (score[k] ?? 0) + n }
  const named = nameKind(filename); if (named) add(named, 6)
  if (t.trim()) {
    for (const [kind, clues] of CLUES) for (const [r, n] of clues) if (r.test(t)) add(kind, n)
    const subjects = SUBJECTS.filter(r => r.test(t)).length; if (subjects >= 5) add('atpl', 6 + subjects)
    const id = readMrz(text); if (id) add(id.passport ? 'passeport' : 'perso', 20)
    else if (/^p[a-z<][a-z]{3}[a-z<]*<</m.test(t.replace(/ /g, ''))) add('passeport', 8)
    else if (/carte nationale d.identite|identity card/.test(t)) add('perso', 8)
    // Un CV cite sa licence, son médical, son MCC : sa forme l'emporte sur chacun d'eux.
    if (looksLikeCv(t)) add('cv', 9)
  }
  const [kind, best] = (Object.entries(score) as [DocKind, number][]).sort((a, b) => b[1] - a[1])[0] ?? ['autre', 0]
  return best >= 4 ? { kind, score: best } : { kind: 'autre', score: best }
}

/** Certitude demandée pour couper un PDF : une page de CV qui parle de médical n'est pas un certificat. */
const SURE = 7
/** Pièces réunies dans un même PDF. Chaque groupe commence à une page qui porte clairement une autre pièce. */
export function groupPages(pages: string[]): { kind: DocKind; pages: number[] }[] {
  const groups: { kind: DocKind; pages: number[] }[] = []
  pages.forEach((text, i) => {
    const { kind, score } = recognize('', text), last = groups.at(-1)
    if (score >= SURE && kind !== 'autre' && (!last || last.kind !== kind)) {
      // Les premières pages sans signe distinctif appartiennent à la première pièce reconnue.
      if (last && last.kind === 'autre') { last.kind = kind; last.pages.push(i + 1) } else groups.push({ kind, pages: [i + 1] })
    } else if (last) last.pages.push(i + 1); else groups.push({ kind: 'autre', pages: [i + 1] })
  })
  return groups
}

const ISO3: Record<string, string> = Object.fromEntries('FRA FR,GBR GB,USA US,DEU DE,D DE,BEL BE,CHE CH,ESP ES,ITA IT,PRT PT,NLD NL,IRL IE,LUX LU,AUT AT,POL PL,CZE CZ,SVK SK,SVN SI,HUN HU,ROU RO,BGR BG,GRC GR,CYP CY,MLT MT,HRV HR,SWE SE,NOR NO,DNK DK,FIN FI,ISL IS,EST EE,LVA LV,LTU LT,UKR UA,TUR TR,SRB RS,BIH BA,MKD MK,ALB AL,MNE ME,MDA MD,GEO GE,ARM AM,CAN CA,MEX MX,BRA BR,ARG AR,CHL CL,COL CO,PER PE,VEN VE,ECU EC,URY UY,BOL BO,PRY PY,CRI CR,PAN PA,DOM DO,HTI HT,AUS AU,NZL NZ,FJI FJ,IND IN,PAK PK,BGD BD,LKA LK,NPL NP,CHN CN,HKG HK,TWN TW,JPN JP,KOR KR,SGP SG,MYS MY,IDN ID,PHL PH,THA TH,VNM VN,KHM KH,LAO LA,MMR MM,MNG MN,KAZ KZ,UZB UZ,ARE AE,SAU SA,QAT QA,KWT KW,BHR BH,OMN OM,JOR JO,LBN LB,IRQ IQ,IRN IR,ISR IL,EGY EG,MAR MA,DZA DZ,TUN TN,LBY LY,SEN SN,CIV CI,CMR CM,GAB GA,MLI ML,BFA BF,NER NE,BEN BJ,TGO TG,COG CG,COD CD,MDG MG,MUS MU,GHA GH,NGA NG,KEN KE,ETH ET,TZA TZ,UGA UG,RWA RW,ZAF ZA,NAM NA,BWA BW,ZWE ZW,ZMB ZM,AGO AO,MOZ MZ,RUS RU,BLR BY'.split(',').map(s => s.split(' ')))
const digits = (s: string) => s.replace(/[OQD]/g, '0').replace(/[IL]/g, '1').replace(/Z/g, '2').replace(/S/g, '5').replace(/B/g, '8').replace(/G/g, '6')
/** Chiffre de contrôle des documents d'identité (OACI 9303) : une lecture fausse d'un seul caractère se voit. */
const check = (s: string) => [...s].reduce((n, c, i) => n + (c === '<' ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55) * [7, 3, 1][i % 3], 0) % 10
const day = (s: string, past: boolean) => { const y = +s.slice(0, 2), now = new Date().getFullYear() % 100; return iso(`${past && y > now ? 19 : 20}${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4)}`) }
const nice = (w: string) => w.toLowerCase().replace(/(^|[ '-])\p{L}/gu, c => c.toUpperCase())
export type Identity = { passport: boolean; firstName: string; lastName: string; birthDate: string; expires: string; nationality: string }
/** Bande lisible par machine d'un passeport ou d'une carte d'identité. Rien n'est gardé si les contrôles ne tombent pas juste. */
export function readMrz(text: string): Identity | null {
  const lines = text.toUpperCase().split('\n').map(l => l.replace(/\s+/g, '').replace(/[«‹]/g, '<').replace(/[^A-Z0-9<]/g, '')).filter(l => l.length >= 24 && (l.includes('<') || /\d{6}/.test(l)))
  const dates = (b: string, bc: string, e: string, ec: string) => { const B = digits(b), E = digits(e); return check(B) === +digits(bc) && check(E) === +digits(ec) ? { birthDate: day(B, true), expires: day(E, false) } : null }
  const names = (s: string) => { const [last = '', first = ''] = s.replace(/<+[KCSX<]*$/, '').split('<<'), say = (x: string) => nice(x.replace(/</g, ' ').trim()); return { lastName: say(last), firstName: say(first) } }
  for (const [i, l] of lines.entries()) {
    const two = l.match(/^[A-Z0-9<]{9,10}[0-9OIBSZ<]?([A-Z<]{3})([0-9OIBSZGQDL]{6})([0-9OIBSZGQDL])([MFX<])([0-9OIBSZGQDL]{6})([0-9OIBSZGQDL])/)
    if (two) { const d = dates(two[2], two[3], two[5], two[6]), up = lines.slice(0, i).reverse().find(x => /^P[A-Z<][A-Z<]{3}[A-Z]/.test(x) && x.includes('<<')); if (d) return { passport: true, ...d, nationality: ISO3[two[1].replace(/</g, '')] ?? '', ...(up ? names(up.slice(5)) : { firstName: '', lastName: '' }) } }
    const card = l.match(/^([0-9OIBSZGQDL]{6})([0-9OIBSZGQDL])([MFX<])([0-9OIBSZGQDL]{6})([0-9OIBSZGQDL])([A-Z<]{3})/)
    if (card) { const d = dates(card[1], card[2], card[4], card[5]), under = lines.slice(i + 1).find(x => /^[A-Z]+<<?[A-Z]/.test(x)); if (d) return { passport: false, ...d, nationality: ISO3[card[6].replace(/</g, '')] ?? '', ...(under ? names(under) : { firstName: '', lastName: '' }) } }
  }
  return null
}

const EXPIRY = /expir\w*|valid(?:ity)? (?:until|to|thru|through)|(?:valable|valide) jusqu.?au|fin de validite/g
/** Dates de fin de validité : celles qui suivent de près les mots qui l'annoncent. */
export function expiries(text: string, also?: RegExp): { date: string; before: string }[] {
  const t = plain(text).replace(/\s+/g, ' '), all = datesIn(t), marks = [...t.matchAll(EXPIRY)].map(m => m.index)
  return all.map(d => ({ ...d, before: t.slice(Math.max(0, d.at - 95), d.at) })).filter(d => marks.some(m => m < d.at && d.at - m < 220) || also?.test(d.before))
}
export function readMedical(text: string): Partial<Profile> {
  const word = text.match(/\b(first|second|third)[ -]class/i)?.[1].toLowerCase(), cls = (text.match(/(?:class|classe) ?([123])\b/i)?.[1] ?? { first: '1', second: '2', third: '3' }[word ?? '']) as '1' | '2' | '3' | undefined
  if (!cls || !/medical|m[ée]dical/i.test(text)) return {}
  let expires = '', expiresSingle = ''
  for (const { date, before } of expiries(text, /(?:class(?:e)? ?[123]|lapl)[^a-z\d]{0,8}$/)) {
    // Le certificat européen donne une date par classe, et une plus courte en monopilote avec passagers. La ligne « Class 1 » suffit quand le titre du tableau est illisible.
    const own = before.split(/\d{4}|\d{2}[./-]\d{2}/).at(-1) ?? before
    if (/single.?pilot|monopilote/.test(own)) expiresSingle ||= date
    else if (/lapl/.test(own) || (cls === '1' && /class(?:e)? ?2\b/.test(own)) || /examination|examen|birth|naissance|previous|precedent/.test(own.slice(-34))) continue
    else expires ||= date
  }
  return { medical: { cls, expires: expires || expiresSingle, expiresSingle, limits: Object.keys(MED_LIMITS).filter(c => new RegExp(`\\b${c}\\b`).test(text)) } }
}

/** Ce que la pièce dit d'important, montré au candidat pour qu'il vérifie d'un coup d'œil. */
export function describe(kind: DocKind, text: string, facts: Partial<Profile>, ocr = false): DocInfo {
  const info: DocInfo = ocr ? { ocr: true } : {}, last = () => expiries(text).filter(e => !/birth|naissance/.test(e.before.slice(-30))).map(e => e.date).sort().at(-1)
  if (kind === 'medical' && facts.medical) { info.cls = facts.medical.cls ?? undefined; if (facts.medical.limits.length) info.names = facts.medical.limits; if (facts.medical.expires) info.expires = facts.medical.expires }
  else if (kind === 'passeport') { const id = readMrz(text); if (id) { info.expires = id.expires; if (id.nationality) info.country = id.nationality } else { const d = last(); if (d) info.expires = d } }
  else if (kind === 'licence') { if (facts.licences?.length) info.names = facts.licences.map(l => `${l.type} ${l.authority}`) }
  else if (kind === 'anglais') { if (facts.languages?.en) info.level = facts.languages.en; const d = last(); if (d) info.expires = d }
  else if (kind === 'qualification') { const types = facts.types?.map(t => t.name) ?? []; if (types.length) info.names = types.slice(0, 3); const d = last(); if (d) info.expires = d }
  else if (kind === 'carnet' || kind === 'heures') { if (facts.totalHours) info.hours = facts.totalHours }
  else if (kind === 'mcc') { if (facts.mcc === 'aps') info.names = ['APS MCC'] }
  else if (kind === 'travail') { const d = last(); if (d) info.expires = d }
  return Object.fromEntries(Object.entries(info).filter(([, v]) => v !== undefined))
}
