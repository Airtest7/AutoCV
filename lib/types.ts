export type LicenceType = 'PPL' | 'CPL' | 'ATPL' | 'MPL'
/** Autorités proposées. « DGAC » et « LBA » délivrent des licences EASA. */
export const AUTHORITIES = ['EASA', 'UK CAA', 'FAA', 'Transports Canada', 'CASA', 'CAA NZ', 'GCAA', 'GACA', 'QCAA', 'SACAA', 'DGCA (Inde)', 'CAAS', 'HKCAD', 'CAAC', 'JCAB', 'KOCA', 'CAAT', 'CAAP', 'CAAM', 'CAAV', 'DGCA (Indonésie)', 'ANAC (Brésil)', 'AFAC', 'KCAA', 'Autre']
export type Licence = { type: LicenceType; authority: string; number?: string }
export type Flag = 'atplTheory' | 'uprt'

/** Répartition des heures, comme dans un carnet : chaque case ne se compte qu'une fois. */
export const HOUR_ROWS = {
  sep: { label: 'Monomoteur piston', short: 'SEP', me: false, turbine: false, jet: false, cs25: false },
  set: { label: 'Monomoteur turbine', short: 'SET', me: false, turbine: true, jet: false, cs25: false },
  mep: { label: 'Multimoteur piston', short: 'MEP', me: true, turbine: false, jet: false, cs25: false },
  tp23: { label: 'Bi-turbopropulseur', short: 'CS-23', me: true, turbine: true, jet: false, cs25: false },
  tp25: { label: 'Bi-turbopropulseur', short: 'CS-25', me: true, turbine: true, jet: false, cs25: true },
  jet23: { label: 'Jet', short: 'CS-23', me: true, turbine: true, jet: true, cs25: false },
  jet25: { label: 'Jet', short: 'CS-25', me: true, turbine: true, jet: true, cs25: true },
} as const
export type HourRow = keyof typeof HOUR_ROWS
export const HOUR_COLS = { pic: 'CDB', picus: 'PICUS', sic: 'Copilote', dual: 'Double', other: 'Autre' } as const
export type HourCol = keyof typeof HOUR_COLS
/** Conditions de vol : ces heures recoupent la répartition, elles ne s'y ajoutent pas. */
export const EXTRAS = {
  ifr: 'IFR', night: 'Nuit', xc: 'Navigation', multiCrew: 'Équipage multiple', instructor: 'Instructeur', recent12: '12 derniers mois', recent90: '90 derniers jours', sim: 'Simulateur (FNPT, FFS)',
} as const
export type Extra = keyof typeof EXTRAS

export const RATINGS = {
  sepLand: 'SEP terre', sepSea: 'SEP hydravion', mepLand: 'MEP terre', mepSea: 'MEP hydravion', set: 'SET', tmg: 'TMG', night: 'Vol de nuit', pbn: 'PBN',
  fi: 'FI(A)', cri: 'CRI', iri: 'IRI', tri: 'TRI', sfi: 'SFI', fe: 'Examinateur', aerobatic: 'Voltige', tow: 'Remorquage', mountain: 'Montagne', drop: 'Largage', tailwheel: 'Train classique',
} as const
export type Rating = keyof typeof RATINGS

/** Codes de MED.B.001 (règlement EASA Aircrew). */
export const MED_LIMITS: Record<string, string> = {
  TML: 'Durée de validité réduite', VDL: 'Correction pour la vision de loin', VML: 'Verres multifocaux', VNL: 'Correction pour la vision de près', CCL: 'Lentilles de contact',
  VCL: 'De jour seulement (vision des couleurs)', RXO: 'Examens ophtalmologiques spécialisés', SIC: 'Examens médicaux particuliers', HAL: 'Aides auditives', APL: 'Prothèse', AHL: 'Commandes manuelles',
  OML: 'Avec un copilote qualifié', OCL: 'Copilote uniquement', OSL: 'Avec un pilote de sécurité', OPL: 'Sans passagers', ORL: 'Pilote de sécurité si passagers', OAL: 'Type d’avion précisé', SSL: 'Restriction particulière',
}
export type Medical = { cls: '1' | '2' | '3' | 'lapl' | 'none' | null; expires: string; expiresSingle: string; limits: string[] }
export type TypeRating = { name: string; cs: '23' | '25' | ''; pic: number | null; sic: number | null; /** Total sur type, quand la part de chaque fonction n'est pas connue. */ total?: number | null; last: string; valid: boolean }

export type Profile = {
  firstName: string; lastName: string; email: string; phone: string
  birthDate: string; city: string; country: string
  nationalities: string[]; rightToWork: string[]
  licences: Licence[]; ratings: Rating[]
  ir: 'none' | 'se' | 'me' | null; irExpires: string
  atplTheory: boolean | null; atplAverage: number | null; uprt: boolean | null
  mcc: 'none' | 'mcc' | 'aps' | null
  medical: Medical
  training: 'integrated' | 'modular' | null
  totalHours: number | null; picHours: number | null
  hours: Partial<Record<HourRow, Partial<Record<HourCol, number>>>>
  extras: Partial<Record<Extra, number>>
  /** Totaux par catégorie donnés tels quels, sans détail par fonction. */
  totals: Partial<Record<Metric, number>>
  types: TypeRating[] | null
  languages: Record<string, number>; englishExpires: string
  education: 'none' | 'bac' | 'bachelor' | null
  heightCm: number | null
  available: string; relocate: boolean | null
  /** Réponses aux questions propres à une compagnie, réutilisées partout. */
  declared: Record<string, boolean>
  /** Champs remplis par une lecture automatique, avec la pièce d'où ils viennent. Une saisie du candidat retire la marque. */
  sources: Record<string, { name: string; kind: DocKind }>
}

export const emptyProfile: Profile = {
  firstName: '', lastName: '', email: '', phone: '', birthDate: '', city: '', country: '',
  nationalities: [], rightToWork: [], licences: [], ratings: [],
  ir: null, irExpires: '', atplTheory: null, atplAverage: null, uprt: null, mcc: null, medical: { cls: null, expires: '', expiresSingle: '', limits: [] }, training: null,
  totalHours: null, picHours: null, hours: {}, extras: {}, totals: {}, types: null,
  languages: {}, englishExpires: '', education: null, heightCm: null, available: '', relocate: null, declared: {}, sources: {},
}

export const DOC_KINDS = {
  cv: 'CV', lettre: 'Lettre de motivation', licence: 'Licence', medical: 'Certificat médical',
  carnet: 'Carnet de vol', mcc: 'Attestation MCC', uprt: 'Attestation UPRT', atpl: 'Résultats ATPL théorique',
  passeport: 'Passeport', ecole: "Rapport de l'école", anglais: "Niveau d'anglais", diplome: 'Diplôme',
  heures: "Attestation d'heures", qualification: 'Qualification de type', incident: 'Attestation sans accident ni incident',
  recommandation: 'Lettres de recommandation', travail: 'Visa ou permis de travail', casier: 'Casier judiciaire', photo: "Photo d'identité", perso: 'Pièce personnelle', autre: 'À classer',
} as const
export type DocKind = keyof typeof DOC_KINDS

export type Metric = 'total' | 'pic' | 'se' | 'me' | 'picMe' | 'turbine' | 'picTurbine' | 'jet' | 'cs23' | 'cs25' | 'sic' | 'picus' | 'dual' | Extra

export type Criterion =
  | { t: 'licence'; types: LicenceType[]; authorities?: string[] }
  | { t: 'flag'; field: Flag }
  | { t: 'mcc' }
  | { t: 'ir'; me: boolean }
  /** single : vol monopilote, donc incompatible avec OML et OCL. */
  | { t: 'medical'; cls?: '2'; single?: boolean }
  | { t: 'hours'; min: number; of?: Metric }
  | { t: 'type'; names: string[]; pic?: number; /** Heures demandées sur ce type, toutes fonctions confondues. */ min?: number }
  | { t: 'cs25' }
  | { t: 'rating'; any: Rating[] }
  | { t: 'hoursByTraining'; integrated: number; modular: number }
  | { t: 'pic'; integrated: number; modular: number }
  | { t: 'language'; code: string; level: number }
  | { t: 'nationality'; any: string[]; label: string }
  | { t: 'rightToWork'; any: string[]; label: string }
  | { t: 'age'; min?: number; max?: number }
  | { t: 'education'; min: 'bac' | 'bachelor' }
  | { t: 'height'; min: number; max: number }
  | { t: 'declared'; key: string; question: string; expect: boolean }
  | { t: 'anyOf'; label: string; options: Criterion[][] }

export type Offer = {
  id: string; code: string; airline: string; title: string; titleEn: string; place: string; country: string
  url: string; checkedAt: string
  status: 'ouverte' | 'a_confirmer' | 'fermee'
  criteria: Criterion[]; documents: DocKind[]; note?: string; noteEn?: string
  /** Adresse publiée par l'opérateur pour recevoir les candidatures : tout part alors par e-mail. */
  email?: string
  /** Opérateur ajouté par le candidat lui-même. */
  own?: boolean
  /** Annonce trouvée en ligne par le collecteur. « sure » : elle donne assez de critères pour la comparer au profil. « guess » : seuil d'heures supposé. */
  live?: { seat: 'fo' | 'captain' | 'cadet' | 'instructor' | 'pilot'; posted?: string; sure: boolean; guess?: boolean; plane?: string; /** Critères vérifiés à la main. */ checked?: boolean; /** Page qui recrute en continu, sans annonce datée. */ open?: boolean; /** Version du tri qui a relu cette page. */ judged?: number }
}

/** drafted : l'e-mail attend dans les brouillons du candidat, qui l'envoie lui-même. */
export type AppStatus = 'queued' | 'running' | 'needs_you' | 'drafted' | 'submitted' | 'failed'
/** Où part un e-mail : boîte de test, brouillons du candidat, ou directement chez l'opérateur. */
export type MailMode = 'test' | 'draft' | 'send'
/** Ce que l'agent demande au candidat avant de reprendre. */
export type Ask =
  | { type: 'question'; key: string; label: string; options?: string[] }
  | { type: 'document'; kind: DocKind; label: string }
  | { type: 'human'; label: string }
  /** Une page attend le candidat en direct : l'agent reprend dès que la vérification est faite. */
  | { type: 'live'; label: string }
/** Où en est une candidature une fois partie. C'est le candidat qui le sait : il le note ici. */
export const STAGES = { sent: 'Envoyée', reply: 'Réponse reçue', selection: 'Sélection', interview: 'Entretien', sim: 'Simulateur', offer: 'Offre reçue', rejected: 'Refusée', closed: 'Classée' } as const
export type Stage = keyof typeof STAGES
export type Track = { id: string; offerId: string | null; airline: string; code: string; title: string; url: string; stage: Stage; /** Prochain rendez-vous ou date de relance. */ next: string; note: string; sentOn: string; history: { at: string; stage: Stage }[] }
export type Application = {
  id: string; offerId: string; status: AppStatus; asks: Ask[]; reference: string | null
  /** L'envoi avait commencé quand l'agent s'est arrêté. */
  real: boolean; mode: MailMode; uncertain: boolean
  createdAt: string; updatedAt: string; events: { at: string; message: string }[]
}
