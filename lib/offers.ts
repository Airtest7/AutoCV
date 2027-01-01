import { EEA } from './geo'
import type { Criterion, Offer } from './types'

// Critères relevés sur les pages carrière officielles (champ url) à la date checkedAt.
// Une page qui ne précise pas un point ne donne pas de critère : voir note.
const checkedAt = '2026-12-31'
const US_WORK = { t: 'rightToWork', any: ['US'], label: 'Droit de travailler aux États-Unis' } satisfies Criterion
const CA_WORK = { t: 'rightToWork', any: ['CA'], label: 'Droit de travailler au Canada' } satisfies Criterion
/** ATP américain, ou les heures pour le passer. Le R-ATP abaisse le total pour les militaires et certains diplômes. */
const FAA_ATP: Criterion = { t: 'anyOf', label: 'ATP FAA, ou les heures pour le passer (1 500 h, ou R-ATP)', options: [
  [{ t: 'licence', types: ['ATPL'], authorities: ['FAA'] }],
  [{ t: 'licence', types: ['CPL'], authorities: ['FAA'] }, { t: 'ir', me: true }, { t: 'hours', min: 1500 }],
  [{ t: 'licence', types: ['CPL'], authorities: ['FAA'] }, { t: 'ir', me: true }, { t: 'hours', min: 750 }, { t: 'declared', key: 'ratp', question: 'Remplis-tu les conditions du R-ATP (militaire, ou diplôme aéronautique agréé) ?', expect: true }]] }
const EN4 = { t: 'language', code: 'en', level: 4 } as const

export const OFFERS: Offer[] = [
  {
    id: 'air-france-pilote', code: 'AFR', airline: 'Air France', title: 'Pilote de ligne', titleEn: 'Airline Pilot', place: 'Paris', country: 'FR', checkedAt, status: 'ouverte',
    url: 'https://recrutement.airfrance.com/offre-de-emploi/emploi-pilote-de-ligne-f-h_23622.aspx',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA'] }, { t: 'ir', me: true }, { t: 'flag', field: 'atplTheory' }, { t: 'medical' }, { t: 'mcc' },
      { t: 'anyOf', label: 'UPRT avancé et 70 h commandant de bord, ou qualification CS-25', options: [
        [{ t: 'flag', field: 'uprt' }, { t: 'pic', integrated: 70, modular: 70 }],
        [{ t: 'cs25' }]] },
      { t: 'anyOf', label: 'Anglais niveau 5, ou TOEIC de plus de 850 de moins de 2 ans', options: [
        [{ t: 'language', code: 'en', level: 5 }],
        [{ t: 'declared', key: 'toeic850', question: 'As-tu un TOEIC de plus de 850, de moins de 2 ans ?', expect: true }]] },
      { t: 'language', code: 'fr', level: 6 },
      { t: 'nationality', any: [...EEA, 'CH'], label: "Nationalité d'un pays de l'EEE ou suisse" }, { t: 'education', min: 'bac' },
      { t: 'declared', key: 'echecAF', question: 'As-tu déjà échoué à une formation Air France ou Transavia ?', expect: false },
    ],
    documents: ['cv', 'lettre', 'carnet'], note: 'Les deux dernières pages du carnet de vol doivent être certifiées. Une attestation d’heures de l’employeur est aussi demandée.',
  },
  {
    id: 'ryanair-cadet', code: 'RYR', airline: 'Ryanair', title: 'Cadet, copilote B737', titleEn: 'Cadet First Officer, B737', place: 'Europe', country: 'IE', checkedAt, status: 'a_confirmer',
    url: 'https://careers.ryanair.com/cadets/',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA', 'UK CAA'] }, { t: 'ir', me: true }, { t: 'flag', field: 'atplTheory' }, { t: 'medical' }, { t: 'mcc' }, { t: 'flag', field: 'uprt' },
      { t: 'pic', integrated: 70, modular: 100 }, EN4, { t: 'rightToWork', any: ['EU', 'GB'], label: "Droit de travailler dans l'UE ou au Royaume-Uni" }, { t: 'age', max: 65 },
    ],
    documents: ['cv', 'ecole'], note: 'Un MCC de type APS est prioritaire. Places limitées pour les licences UK CAA.',
  },
  {
    id: 'wizz-cadet', code: 'WZZ', airline: 'Wizz Air', title: 'Copilote cadet A320', titleEn: 'Cadet First Officer, A320', place: 'Europe', country: 'HU', checkedAt, status: 'ouverte',
    url: 'https://careers.wizzair.com/job/Wizz-Air-Group-Pilot-Application-Form-H-1103/1012257001/',
    criteria: [
      { t: 'anyOf', label: "Licence EASA et droit de travailler dans l'UE, ou licence UK CAA et droit de travailler au Royaume-Uni", options: [
        [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA'] }, { t: 'rightToWork', any: ['EU'], label: 'UE' }],
        [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['UK CAA'] }, { t: 'rightToWork', any: ['GB'], label: 'Royaume-Uni' }]] },
      { t: 'ir', me: true }, { t: 'flag', field: 'atplTheory' }, { t: 'medical' }, { t: 'flag', field: 'uprt' }, { t: 'hoursByTraining', integrated: 140, modular: 200 }, EN4,
    ],
    documents: ['cv'],
  },
  {
    id: 'condor-a32x', code: 'CFG', airline: 'Condor', title: 'Copilote A32X, sans qualification de type', titleEn: 'First Officer A32X, non type-rated', place: 'Allemagne', country: 'DE', checkedAt, status: 'ouverte',
    url: 'https://www.career.aero/condor/de/job/show/id/4229',
    criteria: [
      { t: 'anyOf', label: 'ATPL ou MPL EASA, ou CPL EASA avec IR, ATPL théorique et MCC', options: [
        [{ t: 'licence', types: ['ATPL', 'MPL'], authorities: ['EASA'] }],
        [{ t: 'licence', types: ['CPL'], authorities: ['EASA'] }, { t: 'ir', me: true }, { t: 'flag', field: 'atplTheory' }, { t: 'mcc' }]] },
      { t: 'flag', field: 'uprt' }, { t: 'medical' }, EN4, { t: 'language', code: 'de', level: 4 }, { t: 'education', min: 'bac' },
      { t: 'height', min: 158, max: 198 }, { t: 'rightToWork', any: ['DE'], label: 'Droit de travailler en Allemagne' },
    ],
    documents: ['cv'], note: 'Correction visuelle limitée à ±3 dioptries. Test de dépistage de drogues avant embauche.',
  },
  {
    id: 'sunexpress-fo', code: 'SXS', airline: 'SunExpress', title: 'Copilote B737, sans qualification de type', titleEn: 'First Officer B737, non type-rated', place: 'Turquie', country: 'TR', checkedAt, status: 'a_confirmer',
    url: 'https://hr.sunexpress.com/Pages/pgCockpitGeneralInformation',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'ir', me: true }, { t: 'flag', field: 'atplTheory' }, { t: 'flag', field: 'uprt' }, { t: 'medical' }, { t: 'mcc' },
      { t: 'age', min: 21, max: 39 }, { t: 'education', min: 'bachelor' }, EN4,
      { t: 'declared', key: 'testAnglais2ans', question: 'As-tu un TOEIC, TOEFL ou IELTS de moins de 2 ans ?', expect: true },
      { t: 'declared', key: 'sanctionAutorite', question: "As-tu déjà reçu une sanction d'une autorité de l'aviation civile ?", expect: false },
    ],
    documents: ['cv'], note: 'La compagnie ne précise ni la nationalité ni le permis de travail attendus. Le médical doit être PART-MED.',
  },
  {
    id: 'enter-air-fo', code: 'ENT', airline: 'Enter Air', title: 'Copilote B737', titleEn: 'First Officer, B737', place: 'Varsovie', country: 'PL', checkedAt, status: 'a_confirmer',
    url: 'https://fly.enterair.pl/en/about-us/career/cockpit-crew/',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'flag', field: 'atplTheory' }, { t: 'ir', me: true }, { t: 'mcc' }, { t: 'hours', min: 200 }, EN4, { t: 'medical' }],
    documents: ['cv', 'licence', 'medical', 'mcc', 'carnet'], note: 'Recrutement annoncé pour octobre 2026, avec un début de ligne de mars à mai 2027. La page ne précise pas le permis de travail.',
  },
  {
    id: 'virgin-australia-fo', code: 'VOZ', airline: 'Virgin Australia', title: 'Copilote B737', titleEn: 'First Officer, B737', place: 'Australie', country: 'AU', checkedAt, status: 'ouverte',
    url: 'https://www.virginaustralia.com/au/en/about-us/careers/pilot-jobs/',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['CASA'] }, { t: 'flag', field: 'atplTheory' }, { t: 'ir', me: true }, { t: 'medical' }, { t: 'mcc' }, { t: 'language', code: 'en', level: 6 }, { t: 'hours', min: 500 },
      { t: 'declared', key: 'experienceVOZ', question: 'As-tu 300 h commandant de bord (dont 200 en multimoteur, ou sur turbine), ou 500 h en équipage ?', expect: true },
      { t: 'anyOf', label: 'Citoyenneté australienne ou néo-zélandaise, ou résidence permanente en Australie', options: [
        [{ t: 'nationality', any: ['AU', 'NZ'], label: '' }], [{ t: 'declared', key: 'residentAU', question: 'As-tu la résidence permanente en Australie ?', expect: true }]] },
    ],
    documents: ['cv'],
  },
  {
    id: 'copa-fo', code: 'CMP', airline: 'Copa Airlines', title: 'Copilote', titleEn: 'First Officer', place: 'Panama', country: 'PA', checkedAt, status: 'a_confirmer',
    url: 'https://www.copaair.com/en/web/gs/human-resources-first-officer',
    criteria: [
      { t: 'age', min: 21 }, { t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'ir', me: true }, EN4,
      { t: 'anyOf', label: '1 000 h de vol, ou 250 h avec la nationalité panaméenne', options: [
        [{ t: 'hours', min: 1000 }], [{ t: 'nationality', any: ['PA'], label: '' }, { t: 'hours', min: 250 }]] },
    ],
    documents: ['cv', 'licence', 'medical', 'carnet', 'passeport', 'incident', 'recommandation'],
  },
  {
    id: 'binter-piloto', code: 'IBB', airline: 'Binter', title: 'Pilote', titleEn: 'Pilot', place: 'Îles Canaries', country: 'ES', checkedAt, status: 'fermee',
    url: 'https://trabajaconnosotros.bintercanarias.com/jobs/piloto',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'medical' }, EN4, { t: 'language', code: 'es', level: 4 }], documents: ['cv'],
  },
  {
    id: 'hop-opl', code: 'HOP', airline: 'HOP!', title: 'Officier pilote de ligne', titleEn: 'First Officer', place: 'France', country: 'FR', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.hop.fr/en/recrutement-pilote-hop/',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA'] }, { t: 'ir', me: true }, { t: 'flag', field: 'atplTheory' }, { t: 'medical' }, { t: 'mcc' },
      { t: 'nationality', any: [...EEA, 'CH'], label: "Nationalité d'un pays de l'UE ou suisse" }, { t: 'language', code: 'fr', level: 6 }, { t: 'language', code: 'en', level: 5 },
      { t: 'declared', key: 'toeic850', question: 'As-tu un TOEIC de plus de 850, de moins de 2 ans ?', expect: true },
      { t: 'anyOf', label: 'UPRT avancé, ou qualification CS-25', options: [[{ t: 'flag', field: 'uprt' }], [{ t: 'cs25' }]] },
      { t: 'declared', key: 'echecAF', question: 'As-tu déjà échoué à une formation Air France, HOP! ou Transavia ?', expect: false },
    ],
    documents: ['cv', 'carnet'], note: 'Une expérience sur CS-25 ou CS-23 est un plus. Les deux dernières pages du carnet sont certifiées sur l’honneur, avec une attestation d’heures de l’employeur.',
  },
  {
    id: 'st-barth-commuter', code: 'SBU', airline: 'St Barth Commuter', title: 'Pilote Cessna Caravan', titleEn: 'Cessna Caravan Pilot', place: 'Saint-Barthélemy', country: 'BL', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.stbarthcommuter.com/files/PNT_Conditions_embauche.pdf', email: 'emploi@stbarthcommuter.com',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'flag', field: 'atplTheory' }, { t: 'ir', me: false }, { t: 'rating', any: ['pbn'] }, { t: 'rating', any: ['night'] }, { t: 'medical' },
      { t: 'hours', min: 700 }, { t: 'hours', of: 'pic', min: 400 }, { t: 'hours', of: 'ifr', min: 20 }, { t: 'language', code: 'fr', level: 5 }, EN4,
    ],
    documents: ['cv', 'lettre'], note: 'Candidatures spontanées acceptées par e-mail. 20 à 50 h IFR attendues, 15 h de nuit souhaitées, qualification de classe SET appréciée.',
  },
  {
    id: 'corsair-pnt', code: 'CRL', airline: 'Corsair', title: 'Pilote', titleEn: 'Pilot', place: 'Paris', country: 'FR', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.flycorsair.com/en/recruitment', email: 'recrutementpn@corsair.fr',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL', 'MPL'] }], documents: ['cv', 'lettre'], note: 'Corsair donne cette adresse pour les candidatures de pilotes, en PDF, mais ne publie pas ses critères.',
  },
  {
    id: 'aston-jet-c510', code: 'AST', airline: 'Aston Jet', title: 'Copilote Citation Mustang', titleEn: 'First Officer, Citation Mustang', place: 'Paris-Le Bourget', country: 'FR', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://astonjet.recruitee.com/o/first-officer-cessna-citation-mustang-c510',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA'] }, { t: 'ir', me: true }, { t: 'hours', min: 300 }, { t: 'hours', of: 'pic', min: 150 }, { t: 'hours', of: 'ifr', min: 100 },
      { t: 'language', code: 'fr', level: 6 }, { t: 'language', code: 'en', level: 5 },
    ],
    documents: ['cv'], note: 'La qualification C510 est appréciée, sans être obligatoire.',
  },
  {
    id: 'globeair-c510', code: 'GAC', airline: 'GlobeAir', title: 'Copilote Citation Mustang', titleEn: 'First Officer, Citation Mustang', place: 'Europe', country: 'AT', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://globeair.com/j/1974610',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA'] }, { t: 'flag', field: 'atplTheory' }, { t: 'mcc' }, { t: 'medical' }, { t: 'hours', min: 250 }, { t: 'rightToWork', any: ['EU'], label: "Droit de travailler dans l'UE" },
      { t: 'anyOf', label: 'Qualification C510 ou C525, ou la payer toi-même', options: [[{ t: 'type', names: ['C510', 'C525'] }], [{ t: 'declared', key: 'paieQT', question: 'Accepterais-tu de payer toi-même ta qualification de type ?', expect: true }]] },
      { t: 'declared', key: 'domicileGAC', question: 'Habites-tu à moins de 60 minutes de Vienne, Linz, Salzbourg, Londres, Munich, Rome, Milan, Amsterdam, Zurich, Genève ou Barcelone ?', expect: true },
    ],
    documents: ['cv'], note: 'Plus de 250 h demandées, de préférence chez un transporteur. Permis de conduire exigé.',
  },
  {
    id: 'zimex-atr', code: 'IMX', airline: 'Zimex Aviation', title: 'Copilote ATR', titleEn: 'ATR First Officer', place: 'Suisse', country: 'CH', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://zimex.jobs.personio.com/job/1958201',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA'] }, { t: 'flag', field: 'atplTheory' }, { t: 'ir', me: true }, { t: 'medical' }, { t: 'hours', min: 200 }, { t: 'hours', of: 'pic', min: 70 }, EN4,
      { t: 'rightToWork', any: ['EU', 'CH'], label: 'Droit de travailler en Europe' },
    ],
    documents: ['cv'], note: 'Zimex annonçait ne pas avoir de besoin en 2026. Les candidatures sont gardées 6 mois. Certificat de vaccination COVID-19 demandé.',
  },
  {
    id: 'jet2-so', code: 'EXS', airline: 'Jet2.com', title: 'Second Officer A320 ou B737', titleEn: 'Second Officer, A320 or B737', place: 'Royaume-Uni', country: 'GB', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://jobs.aerosociety.com/job/non-type-rated-pilots-36360',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL', 'MPL'], authorities: ['UK CAA'] }, { t: 'flag', field: 'atplTheory' }, { t: 'medical' }, { t: 'hours', of: 'me', min: 100 }, { t: 'language', code: 'en', level: 5 }],
    documents: ['cv'], note: 'Critères relevés sur le site d’emploi de la Royal Aeronautical Society. Le droit de travailler au Royaume-Uni n’y est pas précisé.',
  },
  {
    id: 'emerald-belfast', code: 'EAI', airline: 'Emerald Airlines', title: 'Copilote ATR 72', titleEn: 'First Officer, ATR 72', place: 'Belfast', country: 'GB', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://emeraldairlines.com/job/first-officer---belfast',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['UK CAA'] }, { t: 'medical' }, { t: 'hours', min: 250 }, { t: 'rightToWork', any: ['GB'], label: 'Droit de travailler au Royaume-Uni' }],
    documents: ['cv'], note: 'Annonce publiée en juillet 2024, encore en ligne.',
  },
  {
    id: 'easyjet-fo', code: 'EZY', airline: 'easyJet', title: 'Copilote, sans qualification de type', titleEn: 'Co-Pilot, non type-rated', place: 'Europe', country: 'GB', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://careers.easyjet.com/en/career-areas/pilots',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL', 'MPL'] }, { t: 'hours', min: 1000 }, { t: 'declared', key: 'h500mtow10', question: 'As-tu au moins 500 h sur un avion de plus de 10 tonnes ?', expect: true }],
    documents: ['cv'], note: 'La page ne précise pas l’autorité de la licence attendue selon la base.',
  },
  {
    id: 'airtask-islander', code: 'ATK', airline: 'Airtask, Hebridean Air Services', title: 'Pilote Islander, monopilote', titleEn: 'BN2 Islander Pilot, single crew', place: 'Oban, Écosse', country: 'GB', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.hebrideanair.co.uk/careers', email: 'cfd.hq@airtask.com',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['UK CAA'] }, { t: 'ir', me: true }, { t: 'rating', any: ['pbn'] }, { t: 'medical', single: true }, { t: 'hours', min: 1500 }, { t: 'hours', of: 'me', min: 500 }],
    documents: ['cv', 'licence'], note: 'Aucun poste ouvert pour l’instant, mais les CV sont acceptés par e-mail. Critères de la dernière annonce, d’octobre 2024, qui demandait aussi tes prétentions salariales.',
  },
  {
    id: 'mack-air-copilot', code: 'MAC', airline: 'Mack Air', title: 'Copilote Grand Caravan', titleEn: 'Grand Caravan EX Junior Co-Pilot', place: 'Maun, Botswana', country: 'BW', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://mackair.co.bw/careers', email: 'chiefpilot@flymackair.com',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'declared', key: 'c208TwoCrew', question: 'As-tu suivi un programme cadet en équipage sur C208EX ?', expect: true }],
    documents: ['cv'], note: 'Priorité aux citoyens du Botswana. Une qualification C208 est un avantage.',
  },
  {
    id: 'westair-c208', code: 'WAA', airline: 'Westair Aviation', title: 'Pilote C208', titleEn: 'C208 Flight Crew', place: 'Namibie et Afrique', country: 'NA', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://westairgroupofcompanies.breezy.hr/p/a3b992ada3ae-flight-crew-c208-2026',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'type', names: ['C208'], pic: 25 }, { t: 'hours', min: 800 }, { t: 'hours', of: 'pic', min: 500 }],
    documents: ['cv'], note: 'Préférence aux citoyens namibiens. Missions de 6 à 12 semaines.',
  },
  {
    id: 'maf-pilot', code: 'MAF', airline: 'Mission Aviation Fellowship', title: 'Pilote humanitaire', titleEn: 'Pilot', place: 'Monde', country: 'AU', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://maf.org.au/work-with-us/what-does-it-take/',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'ir', me: false }, { t: 'medical' }, { t: 'hours', min: 500 }, { t: 'hours', of: 'pic', min: 300 }],
    documents: ['cv'], note: 'Organisation missionnaire chrétienne. Les pilotes réunissent eux-mêmes leur financement.',
  },
  {
    id: 'sounds-air', code: 'SDA', airline: 'Sounds Air', title: 'Pilote de ligne régionale', titleEn: 'Line Pilot', place: 'Wellington ou Blenheim', country: 'NZ', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://soundsair.com/about-us/pilot-employment',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'hours', min: 1200 }, { t: 'hours', of: 'ifr', min: 75 }, { t: 'hours', of: 'night', min: 50 }],
    documents: ['cv'], note: 'Jusqu’à 15 h de moins peuvent être acceptées en IFR et de nuit. CV avec photo. Le droit de travailler en Nouvelle-Zélande n’est pas précisé.',
  },
  {
    id: 'jazz-fo', code: 'JZA', airline: 'Jazz Aviation', title: 'Copilote', titleEn: 'First Officer', place: 'Canada', country: 'CA', checkedAt: '2027-01-01', status: 'ouverte',
    url: 'https://www.careerbeacon.com/en/job/2248949/jazz-aviation-lp/pilot-first-officer/toronto-on',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['Transports Canada'] }, { t: 'ir', me: true }, { t: 'medical' }, { t: 'hours', min: 500 },
      { t: 'declared', key: 'iatra', question: "As-tu réussi l'IATRA il y a moins de 24 mois, ou l'écrit de l'ATPL canadien ?", expect: true },
      { t: 'anyOf', label: 'Citoyenneté ou résidence permanente canadienne', options: [[{ t: 'nationality', any: ['CA'], label: '' }], [{ t: 'declared', key: 'residentCA', question: 'As-tu la résidence permanente au Canada ?', expect: true }]] },
    ],
    documents: ['cv'], note: 'Le CV doit détailler les heures (total, multimoteur, etc.).',
  },
  {
    id: 'perimeter-fo', code: 'PAG', airline: 'Perimeter Aviation', title: 'Copilote', titleEn: 'First Officer', place: 'Winnipeg, Canada', country: 'CA', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://perimeter.ca/?p=9595',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['Transports Canada'] }, { t: 'ir', me: true }, { t: 'medical' }, EN4],
    documents: ['cv', 'lettre'], note: 'Annonce permanente publiée en 2022. 1 000 h préférées, sans être exigées.',
  },
  {
    id: 'grand-canyon-dhc6', code: 'CVU', airline: 'Grand Canyon Airlines', title: 'Copilote Twin Otter', titleEn: 'Twin Otter First Officer', place: 'Boulder City, États-Unis', country: 'US', checkedAt: '2027-01-01', status: 'ouverte',
    url: 'https://ops.grandcanyonairlines.com/',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['FAA'] }, { t: 'ir', me: true }, { t: 'medical', cls: '2' }, { t: 'hours', of: 'night', min: 40 },
      { t: 'declared', key: 'navNuit25', question: 'As-tu au moins 25 h de navigation de nuit ?', expect: true },
    ],
    documents: ['cv'], note: 'La page ne précise pas le droit de travailler aux États-Unis.',
  },
  {
    id: 'planesense-pc12', code: 'CNS', airline: 'PlaneSense', title: 'Copilote PC-12', titleEn: 'PC-12 First Officer', place: 'États-Unis', country: 'US', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://planesense.com/careers/jobs/pc-12-first-officers/',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['FAA'] }, { t: 'ir', me: false }, { t: 'medical', cls: '2' }, { t: 'hours', min: 750 }],
    documents: ['cv'], note: 'Permis de conduire et passeport exigés. La page ne précise pas le droit de travailler aux États-Unis.',
  },
  {
    id: 'alaska-seaplanes', code: 'FGS', airline: 'Alaska Seaplanes', title: 'Pilote', titleEn: 'Pilot', place: 'Juneau, États-Unis', country: 'US', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.flyalaskaseaplanes.com/about-us/Careers/',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['FAA'] }, { t: 'medical', cls: '2' }, { t: 'hours', min: 1500 },
      { t: 'declared', key: 'nuitPart135', question: 'As-tu 25 h de nuit CDB en VFR, ou 100 h de nuit CDB en IFR ?', expect: true },
    ],
    documents: ['cv'], note: 'Une expérience en Alaska est appréciée.',
  },
  {
    id: 'tma-dhc6', code: 'TMW', airline: 'Trans Maldivian Airways', title: 'Copilote Twin Otter hydravion', titleEn: 'First Officer, DHC-6 floats', place: 'Malé, Maldives', country: 'MV', checkedAt: '2027-01-01', status: 'fermee',
    url: 'https://www.transmaldivian.com/jobs-pilot-first-officer/', email: 'pilotcareers@transmaldivian.com',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'rating', any: ['mepLand', 'mepSea'] }, { t: 'ir', me: false }, { t: 'flag', field: 'atplTheory' }, { t: 'medical' }, { t: 'hours', of: 'pic', min: 70 }, { t: 'hours', of: 'night', min: 5 }, { t: 'age', max: 65 }, EN4],
    documents: ['cv'],
  },
  {
    id: 'skywest-fo', code: 'SKW', airline: 'SkyWest Airlines', title: 'Copilote', titleEn: 'First Officer', place: 'États-Unis', country: 'US', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.skywest.com/skywest-airline-jobs/career-guides/pilot-jobs',
    criteria: [FAA_ATP, { t: 'hours', of: 'xc', min: 500 }, { t: 'hours', of: 'night', min: 100 }, { t: 'hours', of: 'ifr', min: 75 }, { t: 'hours', of: 'me', min: 25 }, { t: 'medical' }, { t: 'age', min: 21 }, US_WORK],
    documents: ['cv'], note: 'Seuils de l’ATP complet. Le R-ATP en demande moins en navigation selon le parcours.', noteEn: 'Full ATP minimums. R-ATP cross-country minimums can be lower.',
  },
  {
    id: 'piedmont-fo', code: 'PDT', airline: 'Piedmont Airlines', title: 'Copilote', titleEn: 'First Officer', place: 'États-Unis', country: 'US', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://piedmont-airlines.com/first-officer/',
    criteria: [FAA_ATP, { t: 'hours', of: 'me', min: 50 }, { t: 'hours', of: 'pic', min: 250 }, { t: 'medical' }, { t: 'education', min: 'bac' }, US_WORK],
    documents: ['cv'], note: 'Passeport et permis radio FCC exigés.', noteEn: 'Passport and FCC radio permit required.',
  },
  {
    id: 'commuteair-fo', code: 'UCA', airline: 'CommuteAir', title: 'Copilote ERJ 145', titleEn: 'First Officer, ERJ 145', place: 'États-Unis', country: 'US', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.commuteair.com/careers/pilots/', criteria: [FAA_ATP, { t: 'medical' }, US_WORK], documents: ['cv'],
  },
  {
    id: 'psa-fo', code: 'JIA', airline: 'PSA Airlines', title: 'Copilote CRJ', titleEn: 'First Officer, CRJ', place: 'États-Unis', country: 'US', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://psaairlines.com/first-officers/', criteria: [FAA_ATP, { t: 'medical' }], documents: ['cv'], note: 'La page ne précise pas le droit de travailler aux États-Unis.',
  },
  {
    id: 'southwest-fo', code: 'SWA', airline: 'Southwest Airlines', title: 'Copilote B737', titleEn: 'First Officer, B737', place: 'États-Unis', country: 'US', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://careers.southwestair.com/us/en/pilots/', criteria: [{ t: 'licence', types: ['ATPL'], authorities: ['FAA'] }, { t: 'rating', any: ['mepLand'] }, { t: 'medical' }],
    documents: ['cv'], note: '500 h sur turbine préférées, sans être exigées.', noteEn: '500 turbine hours preferred, not required.',
  },
  {
    id: 'csa-air-sic', code: 'IRO', airline: 'CSA Air', title: 'Copilote cargo, Caravan et ATR', titleEn: 'Second in Command, cargo', place: 'Michigan, États-Unis', country: 'US', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://csaair.com/pilot-careers/', criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['FAA'] }, { t: 'medical' }, { t: 'hours', min: 800 }, { t: 'hours', of: 'pic', min: 500 }, US_WORK], documents: ['cv'],
  },
  {
    id: 'airnet-sic', code: 'USC', airline: 'AirNet', title: 'Copilote cargo', titleEn: 'Second in Command, cargo', place: 'Columbus, États-Unis', country: 'US', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://airnet.com/careers/qualifications/', email: 'pilotjobs@AirNet.com',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['FAA'] }, { t: 'ir', me: true }, { t: 'medical' }, { t: 'hours', min: 1000 }, US_WORK], documents: ['cv'], note: 'AirNet accepte les CV par e-mail. Pour un poste de commandant : 2 500 h, dont 1 000 h ME et 500 h CDB.', noteEn: 'AirNet accepts resumes by e-mail. Captains need 2,500 hours, 1,000 ME and 500 PIC.',
  },
  {
    id: 'ameriflight-fo', code: 'AMF', airline: 'Ameriflight', title: 'Copilote cargo', titleEn: 'First Officer, cargo', place: 'États-Unis', country: 'US', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://w3.ameriflight.com/pilots/',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['FAA'] }, { t: 'ir', me: true }, { t: 'medical', cls: '2' }, { t: 'hours', min: 500 }, { t: 'hours', of: 'pic', min: 350 }, { t: 'hours', of: 'ifr', min: 75 }, US_WORK], documents: ['cv'],
  },
  {
    id: 'porter-fo', code: 'POE', airline: 'Porter Airlines', title: 'Copilote', titleEn: 'First Officer', place: 'Canada', country: 'CA', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.flyporter.com/en-ca/about-porter/careers/pilots', criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['Transports Canada'] }, { t: 'hours', min: 1000 }, CA_WORK],
    documents: ['cv'], note: 'Entre 200 et 1 000 h, Porter propose un programme de début de carrière. Licence et droit de travailler déduits du pays, à vérifier sur la page.', noteEn: 'Between 200 and 1,000 hours, Porter has an early connection program. Licence and work authorization are assumed from the country: check the page.',
  },
  {
    id: 'pacific-coastal-fo', code: 'PCO', airline: 'Pacific Coastal Airlines', title: 'Copilote', titleEn: 'First Officer', place: 'Vancouver, Canada', country: 'CA', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.pacificcoastal.com/pilot-careers/', criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['Transports Canada'] }, { t: 'hours', min: 500 }, CA_WORK], documents: ['cv'],
  },
  {
    id: 'canadian-north-atr', code: 'AKT', airline: 'Canadian North', title: 'Copilote ATR', titleEn: 'First Officer, ATR', place: 'Canada', country: 'CA', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://canadiannorth.com/pilot-jobs/',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['Transports Canada'] }, { t: 'ir', me: true }, { t: 'medical' }, { t: 'declared', key: 'iatra', question: "As-tu réussi l'IATRA il y a moins de 24 mois, ou l'écrit de l'ATPL canadien ?", expect: true },
      { t: 'anyOf', label: '750 h de vol, ou 250 h avec un diplôme de pilote', options: [[{ t: 'hours', min: 750 }], [{ t: 'hours', min: 250 }, { t: 'declared', key: 'diplomePiloteCA', question: 'As-tu un diplôme universitaire ou collégial de pilote ?', expect: true }]] }], documents: ['cv'],
  },
  {
    id: 'hk-airlines-fo', code: 'CRK', airline: 'Hong Kong Airlines', title: 'Copilote A320 ou A330, qualifié', titleEn: 'First Officer A320/A330, type-rated', place: 'Hong Kong', country: 'HK', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://careers.hongkongairlines.com/en/job/494002/a320a330-first-officer-type-rated',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'flag', field: 'atplTheory' }, { t: 'ir', me: true }, { t: 'medical' }, EN4, { t: 'type', names: ['A320', 'A330'] }, { t: 'hours', of: 'cs25', min: 1000 }], documents: ['cv'],
    note: 'La compagnie demande 1 000 h sur avion de plus de 10 tonnes, dont 200 h sur type en A320. Date de l’annonce inconnue.', noteEn: 'Requires 1,000 hours on aircraft above 10 tonnes, including 200 on type for the A320. Posting date unknown.',
  },
  {
    id: 'emirates-fo', code: 'UAE', airline: 'Emirates', title: 'Copilote', titleEn: 'First Officer', place: 'Dubaï', country: 'AE', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.emiratesgroupcareers.com/pilots/',
    criteria: [{ t: 'licence', types: ['ATPL'] }, { t: 'medical' }, EN4, { t: 'hours', min: 2000 }, { t: 'cs25' }, { t: 'declared', key: 'h150type12m', question: 'As-tu volé au moins 150 h sur ton Airbus ou Boeing ces 12 derniers mois ?', expect: true }], documents: ['cv'],
  },
  {
    id: 'airlink-fo', code: 'LNK', airline: 'Airlink', title: 'Copilote', titleEn: 'First Officer', place: 'Johannesburg', country: 'ZA', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.flyairlink.com/pilot-careers',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['SACAA'] }, { t: 'flag', field: 'atplTheory' }, { t: 'ir', me: true }, { t: 'hours', min: 1000 }, { t: 'hours', of: 'me', min: 200 }, { t: 'hours', of: 'turbine', min: 200 }], documents: ['cv'],
  },
  {
    id: 'airnorth-e120', code: 'ANO', airline: 'Airnorth', title: 'Copilote EMB-120', titleEn: 'First Officer, EMB-120', place: 'Darwin, Australie', country: 'AU', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.airnorth.com.au/about/careers/pilot-recruitment/',
    criteria: [{ t: 'flag', field: 'atplTheory' }, { t: 'hours', min: 1000 }, { t: 'hours', of: 'picMe', min: 250 }, { t: 'nationality', any: ['AU', 'NZ'], label: 'Passeport australien ou néo-zélandais' }], documents: ['cv'],
  },
  {
    id: 'swiftair-atr-fo', code: 'SWT', airline: 'Swiftair', title: 'Copilote ATR 42/72', titleEn: 'First Officer, ATR 42/72', place: 'Espagne', country: 'ES', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://www.swiftair.com/work-offers/', email: 'cbobadilla@swiftair.com',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA'] }, { t: 'ir', me: true }, { t: 'medical' }, EN4, { t: 'hours', min: 350 }, { t: 'rightToWork', any: ['EU'], label: "Droit de travailler dans l'UE" }], documents: ['cv'],
    note: 'Ouvert sans qualification de type. La page annonce une sélection ouverte, mais aussi qu’aucune offre n’est disponible en ce moment.', noteEn: 'Open to non type-rated pilots. The page mentions an open selection, but also says no offer is currently available.',
  },
  {
    id: 'aeroitalia-atr-fo', code: 'AEZ', airline: 'Aeroitalia', title: 'Copilote ATR 72-600, qualifié', titleEn: 'First Officer ATR 72-600, type-rated', place: 'Italie', country: 'IT', checkedAt: '2027-01-01', status: 'ouverte',
    url: 'https://www.aeroitalia.com/en/company/work-with-us', email: 'selezioni@aeroitalia.com',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA'] }, { t: 'type', names: ['ATR'] }, { t: 'medical' }, { t: 'hours', min: 1000 }, { t: 'declared', key: 'tp500', question: 'As-tu plus de 500 h sur ATR 72 ou turbopropulseur comparable ?', expect: true }],
    documents: ['cv', 'incident'], note: 'Joins aussi la fiche de renseignements à télécharger sur la page de la compagnie. Lettres de référence appréciées.', noteEn: 'Also attach the candidate information sheet available on the airline’s page. Reference letters are a plus.',
  },
  {
    id: 'aeroitalia-737-fo', code: 'AEZ', airline: 'Aeroitalia', title: 'Copilote B737, qualifié', titleEn: 'First Officer B737, type-rated', place: 'Italie', country: 'IT', checkedAt: '2027-01-01', status: 'ouverte',
    url: 'https://www.aeroitalia.com/en/company/work-with-us', email: 'selezioni@aeroitalia.com',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA'] }, { t: 'flag', field: 'atplTheory' }, { t: 'type', names: ['B737'] }, { t: 'medical' }, { t: 'hours', min: 1500 }, { t: 'declared', key: 'h500b737', question: 'As-tu plus de 500 h sur B737 ?', expect: true }],
    documents: ['cv', 'incident'], note: 'Joins aussi la fiche de renseignements à télécharger sur la page de la compagnie. Lettres de référence appréciées.', noteEn: 'Also attach the candidate information sheet available on the airline’s page. Reference letters are a plus.',
  },
  {
    id: 'dragonfly-be200-fo', code: 'DRG', airline: 'Dragonfly Aviation', title: 'Copilote King Air 200', titleEn: 'First Officer, King Air 200', place: 'Cardiff', country: 'GB', checkedAt: '2027-01-01', status: 'a_confirmer',
    url: 'https://dragonflyac.com/wp-content/uploads/Job-Ad-King-Air-200-FO.pdf', email: 'recruitment@dragonflyac.com',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'hours', min: 230 }], documents: ['cv'], note: 'Annonce sans date. Le type de licence accepté n’est pas relevé ici : vérifie-le dans l’annonce.', noteEn: 'Undated ad. Check in the ad which licences are accepted.',
  },
]
export const offerById = (id: string) => OFFERS.find(o => o.id === id)
