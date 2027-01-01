export type LicenceType = 'CPL' | 'ATPL' | 'MPL'
export type Licence = { type: LicenceType; authority: string }
export type Flag = 'meIr' | 'atplTheory' | 'uprt' | 'medical1'

export type Profile = {
  firstName: string; lastName: string; email: string; phone: string
  birthDate: string; city: string; country: string
  nationalities: string[]; rightToWork: string[]
  licences: Licence[]
  meIr: boolean | null; atplTheory: boolean | null; uprt: boolean | null; medical1: boolean | null
  mcc: 'none' | 'mcc' | 'aps' | null
  training: 'integrated' | 'modular' | null
  totalHours: number | null; picHours: number | null
  languages: Record<string, number>
  education: 'none' | 'bac' | 'bachelor' | null
  heightCm: number | null
  /** Réponses aux questions propres à une compagnie, réutilisées partout. */
  declared: Record<string, boolean>
}

export const emptyProfile: Profile = {
  firstName: '', lastName: '', email: '', phone: '', birthDate: '', city: '', country: '',
  nationalities: [], rightToWork: [], licences: [],
  meIr: null, atplTheory: null, uprt: null, medical1: null, mcc: null, training: null,
  totalHours: null, picHours: null, languages: {}, education: null, heightCm: null, declared: {},
}

export const DOC_KINDS = {
  cv: 'CV', lettre: 'Lettre de motivation', licence: 'Licence', medical: 'Certificat médical classe 1',
  carnet: 'Carnet de vol', mcc: 'Attestation MCC', uprt: 'Attestation UPRT', atpl: 'Résultats ATPL théorique',
  passeport: 'Passeport', ecole: "Rapport de l'école", anglais: "Niveau d'anglais", diplome: 'Diplôme',
  heures: "Attestation d'heures", qualification: 'Qualification de type', incident: 'Attestation sans accident ni incident',
  recommandation: 'Lettres de recommandation', travail: 'Visa ou permis de travail', casier: 'Casier judiciaire', photo: "Photo d'identité", autre: 'À classer',
} as const
export type DocKind = keyof typeof DOC_KINDS

export type Criterion =
  | { t: 'licence'; types: LicenceType[]; authorities?: string[] }
  | { t: 'flag'; field: Flag }
  | { t: 'mcc' }
  | { t: 'hours'; min: number }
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
  criteria: Criterion[]; documents: DocKind[]; note?: string
}

export type AppStatus = 'queued' | 'running' | 'needs_you' | 'submitted' | 'failed'
/** Ce que l'agent demande au candidat avant de reprendre. */
export type Ask =
  | { type: 'question'; key: string; label: string; options?: string[] }
  | { type: 'document'; kind: DocKind; label: string }
  | { type: 'human'; label: string }
  /** Une page attend le candidat en direct : l'agent reprend dès que la vérification est faite. */
  | { type: 'live'; label: string }
export type Application = {
  id: string; offerId: string; status: AppStatus; asks: Ask[]; reference: string | null
  /** L'envoi avait commencé quand l'agent s'est arrêté. */
  uncertain: boolean
  createdAt: string; updatedAt: string; events: { at: string; message: string }[]
}
