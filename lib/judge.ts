/** Est-ce vraiment une offre d'emploi de pilote d'avion ? Le mot « pilote » est aussi celui des écoles, des usines et des rubriques de site. */
const low = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").toLowerCase()
const count = (t: string, list: RegExp[]) => list.filter(r => r.test(t)).length

// Ce qu'écrit une école qui vend une formation.
const TEACHES = [
  /(?:lessons?|flights?|sessions?) (?:per|a|each) week|lecons? par semaine/, /\btuition\b|course (?:fees?|costs?|prices?)|cost of (?:the )?(?:course|training)|nos tarifs|pay as you go|financ(?:ing|ial aid)/, /\benrol(?:l|ling|ment|l?ed)?\b|s'inscrire|inscriptions? (?:ouverte|a la formation)|register for (?:the|this|our) course/,
  /\bour students?\b|\beach student\b|\bstudents? (?:will|can|may|must|progress|learn|complete|training)|student (?:commitment|pilots? (?:will|must|can|may|learn))|nos eleves/, /ground school|\bsyllabus\b|curriculum|cours theoriques/, /learn to fly|discovery flight|introductory flight|intro flight|become a (?:private |commercial |professional )?pilot|devenir pilote|apprendre a piloter|bapteme de l'air/,
  /(?:national )?average (?:flight )?(?:time|hours)|hours? (?:required|needed) to (?:obtain|earn|get)|(?:minimum|required) (?:of )?\d+ hours of (?:flight )?(?:training|instruction)/, /(?:course|program(?:me)?|training) (?:length|duration|overview|outline|includes?|consists|prerequisites?|covers?|is designed)|duree de la formation/,
  /(?:private|recreational|sport|commercial|instrument)(?: pilot)? (?:licen[cs]e|certificate|permit|rating) (?:course|training|program|allows|requires|is)|formation (?:ppl|cpl|lapl|atpl)|our (?:ppl|cpl|ir|atpl) /, /check ?ride|solo cross.?country|practical test|flight test with/,
]
// Ce qu'écrit un employeur.
const HIRES = [
  /\b(?:resum[e]s?|c\.?v\.?|curriculum vitae|lebenslauf|cover letter|lettre de motivation|motivation letter)\b/, /\b(?:we are|we're|is|are|currently|now|always) (?:now |currently |actively |always )?(?:hiring|recruiting|seeking|looking for)|nous rech?erchons|nous recrutons|wir suchen|cerchiamo|buscamos|join our (?:team|crew)|rejoi(?:gnez|ndre)/,
  /(?:job|position|role) (?:description|summary|type|title|details|requirements|purpose|overview|location|id|ref\w*)|description du poste|fiche de poste|descriptif du poste|stellenbeschreibung|descrizione|puesto/, /responsibilities|\bduties\b|\bvos missions\b|missions? principales?|aufgaben|reports? to\b|accountabilit/, /\b(?:candidates?|applicants?|candidats?|bewerber)\b/,
  /\bapply (?:now|online|today|here|for|by|via|at|through)\b|to apply\b|application (?:deadline|form|process|closes)|submit (?:your|an?)|postule[rz]|candidature|bewerb(?:en|ung)|closing date|date limite/, /\bsalary\b|remuneration|compensation|benefits? (?:package|include)|\b401\b|paid (?:time off|vacation|leave)|per diem|\bpto\b|gehalt|avantages/,
  /full.?time|part.?time|permanent|fixed.?term|contract (?:type|position|duration)|\bcd[id]\b|temps plein|vollzeit|employment type|(?:home|crew) ?base|based in|roster/, /equal (?:opportunity|employment)|right to (?:live|work)|authori[sz]ed to work|work permit|background check|drug (?:test|screen)|pre-?employment/, /\bvacanc(?:y|ies)\b|(?:open|available|current) (?:position|role|opening)s?|poste (?:a pourvoir|ouvert)|offre d'emploi|stellenangebot|requisition/,
]
// Une phrase qui dit à elle seule qu'on cherche des pilotes.
const WANTED = /\b(?:hiring|recruiting|seeking|looking for|nous rech?erchons|nous recrutons|wir suchen|buscamos|cerchiamo)\b[^.!?\n]{0,70}\b(?:pilot\w*|first officers?|captains?|flight instructors?|copilot\w*|flugzeugfuhrer\w*|kapitan\w*|comandantes?|commandants?)\b/
const AVIA = [/\bavions?\b|\baircraft\b|\b(?:aero|air)planes?\b|aeronefs?|flugzeug|aeromobil|aviones?/, /\batp?l\b|\bcpl\b|\bmpl\b|\batp\b|licence (?:de )?(?:pilote|vol)|commercial pilot|flight crew licen|fcl\b/, /flight (?:hours|time|deck|crew|operations)|heures de vol|flying hours|flugstunden|cockpit|equipage/, /\beasa\b|\bfaa\b|\bcaa\b|\bdgac\b|transport canada|part 1(?:35|21)|\bicao\b|\boaci\b/, /airlines?\b|compagnie aerienne|aviation|airport|aeroport|aerien|fluggesellschaft|luftfahrt/, /type.?rat|qualification de type|\bifr\b|instrument rating|multi.?engine|\bmcc\b|medical class|classe? 1|class 1/]
const FACTORY = [/conditionnement|emballage|palett|packaging line/, /agro-?alimentaire|laiterie|laitier|abattoir|haccp|\bufs\b/, /\b[235] ?x ?8\b|travail poste|en equipes? (?:successives|alternees)|travail de nuit/, /\busine\b|site de production|atelier|lignes? de (?:production|fabrication|conditionnement)|chaine de production|production industrielle/, /\binterim\b|interimaire|mission de \d/, /reglages? (?:de la |des )?machines?|conduite de (?:la )?ligne|premier niveau|changements? de format|bac pro|\bcap\b.*(?:conduc|maintenance)/]

/** À augmenter quand le tri sur le texte change : les pages déjà rangées sont alors relues une fois. */
export const JUDGED = 2
/** La page propose-t-elle un emploi ? Une école et un employeur n'écrivent pas les mêmes mots. */
export function isHiring(text: string): boolean { const t = low(text), hire = count(t, HIRES), teach = count(t, TEACHES); return teach < 3 ? hire >= 2 || WANTED.test(t) : hire >= 4 && hire > teach }
/** Un titre de poste précis suffit presque : il ne manque qu'un signe d'employeur, et pas de programme d'école. */
export const isOpening = (text: string) => !isSchool(text) && (count(low(text), HIRES) >= 1 || WANTED.test(low(text)))
/** Trois signes d'école ou plus, et trop peu de signes d'employeur. */
export const isSchool = (text: string) => count(low(text), TEACHES) >= 3 && !isHiring(text)
/** « Pilote de ligne » à l'usine et « pilote de ligne » en avion portent le même nom : c'est le texte qui tranche. */
export function isFactory(title: string, text: string, url = ''): boolean { const t = low(text), f = count(t, FACTORY), a = count(t, AVIA); return f >= 2 ? a < 3 : (f === 1 || BOARD.test(url)) && /pilotes? (?:de |d')?(?:lignes?|process|systeme|machine|installation)/.test(low(title)) && a < 2 }

/** Adresse d'une annonce sur un site de recrutement, où chaque page est un poste. */
export const BOARD = /greenhouse|lever\.co|workable|smartrecruiters|personio|recruitee|teamtailor|bamboohr|breezy|pinpoint|paylocity|myworkday|oraclecloud|rippling|applytojob|jobvite|zohorecruit|dayforce|adp\.com|icims|taleo|successfactors|ultipro|join\.com|traffit|intervieweb|clearcompany|workgr8|jobbank\.gc\.ca|europa\.eu|arbetsformedlingen|findajob|jsfirm|\/jobs?\/[^/]*\d{3,}|\/job-details?\//i
// Cours, tarifs, portraits, questions fréquentes : des pages qui parlent de pilotes sans poste derrière.
const COURSE_URL = /\/(?:flight-|pilot-|helicopter-)?training(?!-(?:captain|pilot|first|instructor|manager))(?:-[a-z]+)*(?:\/|$)|ground-?schools?|training-(?:academy|school|program|courses?)|flight-?school|-school(?:s)?\/|individual-programs|become-a-?n?-?(?:pilot|cfi|private|commercial)|pilot-licen[cs]es?|\/licen[cs]es?(?:-(?:and-)?ratings)?\/?$|\/(?:ppl|lapl|cpl|rpp|atpl|cfi-initial|new-pilot-intake)(?:\/|$)|financial-aid|financing|scholarship|web\.archive\.org|faqs?(?:-|\/|$)|interview-tips|compensation|-benefits|career-services|qualifications\/?$|celebrating|combien-d|designated-pilot-examiner|pilot-application-process/i
// L'équipe d'une école ou d'une compagnie, présentée sans poste à pourvoir.
const TEAM_URL = /\/(?:pilots-and-)?instructors\/?$|\/(?:meet-)?(?:our-|the-)?(?:team|staff|people)(?:\/|$)|\/(?:category|tag)\//i
const COURSE = /\b(?:private|recreational|sport|commercial|instrument|air(?:line)? transport\w*) pilot (?:licen[cs]\w*|certificate|permit|course|training|rating)|\bpilot licen[cs]es?\b|licen[cs]es? (?:&|and|et) ratings|\((?:ppl|cpl|rpp|lapl)\b|^(?:ppl|cpl|rpp|lapl|atpl)\b.*(?:licen|permit|course|training)|\bfaqs?\b|financing|scholarship|\bbourse\b|flying club|aero-?club|interview tips|compensation|wayback|celebrat|hairdresser|gagne(?:nt|r)?\b|career (?:services|(?:&|and) life)|qualifications$|licen[cs]e information|pilot intake|application routes|pilot examiners?|ground school|become (?:a|our)/i
/** Nom d'une licence autant que d'un métier : un poste seulement si l'adresse parle d'emploi. */
const LICENCE = /^(?:the |our )?(?:private|commercial|instrument|recreational|sport|professional|student|airline transport|air transport|multi.?engine) pilots?$/, JOB_URL = /career|jobs?\b|employ|vacanc|recruit|hiring|emploi|stellen|karriere|position|opening/i
/** Nom de rubrique, pas d'un poste : la page recrute, mais sans annonce précise. */
const RUBRIC = /^(?:link|back) to\b|^(?:interested|current|available|open)\b.*\bpilots?\b|\bpilots? (?:careers?|jobs?|opportunit\w*|recruitment|application form|career opportunities|openings?|vacanc\w*)\b(?!.*(?:captain|officer))|^careers?\b.*pilots?|^carrieres?\b.*pilotes?|^pilotes?(?: \(?h\/f\)?)?$|talent (?:community|pool|network)|^(?:fixed.?wing )?pilots?(?: (?:&|and|et) (?:crew|flight operations|instructors|flight crew))?$|^pilots? [-–] [a-z ]+(?:air|airlines?|airways)$|^flight crew(?: \(pilots?\))?$|^[a-z]{2} pilots?$/
const ROTOR = /helico|heli-?(?:net|stream|jet|copter)|\brotor|\bphi\b|petroleum heli|^stars$|shock trauma|windward aviation/
const NOBODY = /^(?:non renseigne|non communique|not (?:specified|provided|disclosed)|confidenti(?:al|el)|anonym\w*|unbekannt|n\/?a|-+)?$/
export const nameless = (airline: string | undefined) => NOBODY.test(low(airline ?? '').trim())

/** Ce que disent déjà le titre, l'adresse et l'employeur, sans relire la page. */
export function verdict(o: { title: string; url: string; airline: string }): 'poste' | 'rubrique' | null {
  const t = low(o.title), board = BOARD.test(o.url)
  if (nameless(o.airline)) return null
  if (/industriel|fin de ligne|\biaa\b|agro-?alimentaire|(?:systeme|ligne|unite) de production|lignes? automati/.test(t)) return null
  if (ROTOR.test(low(o.airline)) && !/fixed.?wing|airplane|aeroplane|avion\b|king air|pc-?12|citation|learjet/.test(t)) return null
  // Sur un site de recrutement, « Commercial pilot » est un poste. Sur le site d'une école, c'est un cours.
  if (!board && (COURSE_URL.test(o.url) || (TEAM_URL.test(o.url) && !JOB_URL.test(o.url)) || COURSE.test(t) || (LICENCE.test(t) && !JOB_URL.test(o.url)))) return null
  if (board && /\bfaqs?\b|scholarship|ground school|licen[cs]es? (?:&|and) ratings/.test(t)) return null
  return !board && RUBRIC.test(t) ? 'rubrique' : 'poste'
}
