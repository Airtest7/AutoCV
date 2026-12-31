import { EEA } from './geo'
import type { Offer } from './types'

// Critères relevés sur les pages carrière officielles (champ url) à la date checkedAt.
// Une page qui ne précise pas un point ne donne pas de critère : voir note.
const checkedAt = '2026-12-31'
const EN4 = { t: 'language', code: 'en', level: 4 } as const

export const OFFERS: Offer[] = [
  {
    id: 'air-france-pilote', code: 'AFR', airline: 'Air France', title: 'Pilote de ligne', titleEn: 'Airline Pilot', place: 'Paris', country: 'FR', checkedAt, status: 'ouverte',
    url: 'https://recrutement.airfrance.com/offre-de-emploi/emploi-pilote-de-ligne-f-h_23622.aspx',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA'] }, { t: 'flag', field: 'meIr' }, { t: 'flag', field: 'atplTheory' }, { t: 'flag', field: 'medical1' }, { t: 'mcc' },
      { t: 'anyOf', label: 'UPRT avancé et 70 h commandant de bord, ou qualification CS-25', options: [
        [{ t: 'flag', field: 'uprt' }, { t: 'pic', integrated: 70, modular: 70 }],
        [{ t: 'declared', key: 'cs25', question: 'As-tu une qualification sur un avion CS-25 ?', expect: true }]] },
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
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['EASA', 'UK CAA'] }, { t: 'flag', field: 'meIr' }, { t: 'flag', field: 'atplTheory' }, { t: 'flag', field: 'medical1' }, { t: 'mcc' }, { t: 'flag', field: 'uprt' },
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
      { t: 'flag', field: 'meIr' }, { t: 'flag', field: 'atplTheory' }, { t: 'flag', field: 'medical1' }, { t: 'flag', field: 'uprt' }, { t: 'hoursByTraining', integrated: 140, modular: 200 }, EN4,
    ],
    documents: ['cv'],
  },
  {
    id: 'condor-a32x', code: 'CFG', airline: 'Condor', title: 'Copilote A32X, sans qualification de type', titleEn: 'First Officer A32X, non type-rated', place: 'Allemagne', country: 'DE', checkedAt, status: 'ouverte',
    url: 'https://www.career.aero/condor/de/job/show/id/4229',
    criteria: [
      { t: 'anyOf', label: 'ATPL ou MPL EASA, ou CPL EASA avec IR, ATPL théorique et MCC', options: [
        [{ t: 'licence', types: ['ATPL', 'MPL'], authorities: ['EASA'] }],
        [{ t: 'licence', types: ['CPL'], authorities: ['EASA'] }, { t: 'flag', field: 'meIr' }, { t: 'flag', field: 'atplTheory' }, { t: 'mcc' }]] },
      { t: 'flag', field: 'uprt' }, { t: 'flag', field: 'medical1' }, EN4, { t: 'language', code: 'de', level: 4 }, { t: 'education', min: 'bac' },
      { t: 'height', min: 158, max: 198 }, { t: 'rightToWork', any: ['DE'], label: 'Droit de travailler en Allemagne' },
    ],
    documents: ['cv'], note: 'Correction visuelle limitée à ±3 dioptries. Test de dépistage de drogues avant embauche.',
  },
  {
    id: 'sunexpress-fo', code: 'SXS', airline: 'SunExpress', title: 'Copilote B737, sans qualification de type', titleEn: 'First Officer B737, non type-rated', place: 'Turquie', country: 'TR', checkedAt, status: 'a_confirmer',
    url: 'https://hr.sunexpress.com/Pages/pgCockpitGeneralInformation',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'flag', field: 'meIr' }, { t: 'flag', field: 'atplTheory' }, { t: 'flag', field: 'uprt' }, { t: 'flag', field: 'medical1' }, { t: 'mcc' },
      { t: 'age', min: 21, max: 39 }, { t: 'education', min: 'bachelor' }, EN4,
      { t: 'declared', key: 'testAnglais2ans', question: 'As-tu un TOEIC, TOEFL ou IELTS de moins de 2 ans ?', expect: true },
      { t: 'declared', key: 'sanctionAutorite', question: "As-tu déjà reçu une sanction d'une autorité de l'aviation civile ?", expect: false },
    ],
    documents: ['cv'], note: 'La compagnie ne précise ni la nationalité ni le permis de travail attendus. Le médical doit être PART-MED.',
  },
  {
    id: 'enter-air-fo', code: 'ENT', airline: 'Enter Air', title: 'Copilote B737', titleEn: 'First Officer, B737', place: 'Varsovie', country: 'PL', checkedAt, status: 'a_confirmer',
    url: 'https://fly.enterair.pl/en/about-us/career/cockpit-crew/',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'flag', field: 'atplTheory' }, { t: 'flag', field: 'meIr' }, { t: 'mcc' }, { t: 'hours', min: 200 }, EN4, { t: 'flag', field: 'medical1' }],
    documents: ['cv', 'licence', 'medical', 'mcc', 'carnet'], note: 'Recrutement annoncé pour octobre 2026, avec un début de ligne de mars à mai 2027. La page ne précise pas le permis de travail.',
  },
  {
    id: 'virgin-australia-fo', code: 'VOZ', airline: 'Virgin Australia', title: 'Copilote B737', titleEn: 'First Officer, B737', place: 'Australie', country: 'AU', checkedAt, status: 'ouverte',
    url: 'https://www.virginaustralia.com/au/en/about-us/careers/pilot-jobs/',
    criteria: [
      { t: 'licence', types: ['CPL', 'ATPL'], authorities: ['CASA'] }, { t: 'flag', field: 'atplTheory' }, { t: 'flag', field: 'meIr' }, { t: 'flag', field: 'medical1' }, { t: 'mcc' }, { t: 'language', code: 'en', level: 6 }, { t: 'hours', min: 500 },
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
      { t: 'age', min: 21 }, { t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'flag', field: 'meIr' }, EN4,
      { t: 'anyOf', label: '1 000 h de vol, ou 250 h avec la nationalité panaméenne', options: [
        [{ t: 'hours', min: 1000 }], [{ t: 'nationality', any: ['PA'], label: '' }, { t: 'hours', min: 250 }]] },
    ],
    documents: ['cv', 'licence', 'medical', 'carnet', 'passeport', 'recommandation'], note: 'Une attestation sans incident ni accident de ton autorité est aussi demandée.',
  },
  {
    id: 'binter-piloto', code: 'IBB', airline: 'Binter', title: 'Pilote', titleEn: 'Pilot', place: 'Îles Canaries', country: 'ES', checkedAt, status: 'fermee',
    url: 'https://trabajaconnosotros.bintercanarias.com/jobs/piloto',
    criteria: [{ t: 'licence', types: ['CPL', 'ATPL'] }, { t: 'flag', field: 'medical1' }, EN4, { t: 'language', code: 'es', level: 4 }], documents: ['cv'],
  },
]
export const offerById = (id: string) => OFFERS.find(o => o.id === id)
