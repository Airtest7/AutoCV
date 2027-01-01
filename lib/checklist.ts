import { pickDoc, type Doc } from './db'
import type { Criterion, DocKind, Offer } from './types'

export type Slot = { kind: DocKind; hint: string }
export type Section = { title: string; slots: Slot[] }

const SECTIONS: [string, [DocKind, string][]][] = [
  ['Les indispensables', [
    ['cv', 'Le même CV sert partout, et tu peux en mettre un autre pour une offre.'], ['lettre', 'Ton fichier part tel quel. Une lettre en français et une en anglais, si tu peux.'], ['licence', 'Toutes les pages, avec les qualifications.'],
    ['medical', 'Recto et verso.'], ['carnet', 'La première page et les deux dernières.'], ['passeport', 'La page avec ta photo.'],
  ]],
  ['Ta formation', [
    ['atpl', "Le relevé de toutes les épreuves, rattrapages compris."], ['mcc', 'MCC ou APS MCC.'], ['uprt', 'Le certificat UPRT avancé.'],
    ['ecole', "Signé par le responsable de formation, en anglais."], ['anglais', 'Mention FCL.055, TOEIC, TOEFL ou IELTS.'], ['diplome', 'Ton diplôme le plus élevé.'],
  ]],
  ['Selon ton parcours', [
    ['heures', "Signée par ton employeur ou ton école."], ['qualification', "Si tu as déjà une qualification sur avion de ligne."], ['incident', "Délivrée par ton autorité de l'aviation civile."],
    ['recommandation', "D'un instructeur ou d'un employeur."], ['travail', "Si tu vises un pays où il t'en faut un."], ['casier', 'Un extrait récent.'], ['photo', 'Sur fond neutre.'],
  ]],
]
const PROOF: Partial<Record<DocKind, (c: Criterion) => boolean>> = {
  licence: c => c.t === 'licence' || c.t === 'ir' || c.t === 'rating', medical: c => c.t === 'medical', qualification: c => c.t === 'type' || c.t === 'cs25',
  carnet: c => c.t === 'hours' || c.t === 'pic' || c.t === 'hoursByTraining', atpl: c => c.t === 'flag' && c.field === 'atplTheory',
  mcc: c => c.t === 'mcc', uprt: c => c.t === 'flag' && c.field === 'uprt', anglais: c => c.t === 'language' && c.code === 'en', diplome: c => c.t === 'education',
  passeport: c => c.t === 'nationality', travail: c => c.t === 'rightToWork',
}
const flat = (cs: Criterion[]): Criterion[] => cs.flatMap(c => (c.t === 'anyOf' ? flat(c.options.flat()) : [c]))

export const checklist = (): Section[] => SECTIONS.map(([title, slots]) => ({ title, slots: slots.map(([kind, hint]) => ({ kind, hint })) }))
/** Pièces qui prouvent les critères d'une offre et que le candidat n'a pas encore déposées. Elles ne bloquent rien, la compagnie les demandera. */
export const proofs = (o: Offer, docs: Doc[]): DocKind[] =>
  (Object.keys(PROOF) as DocKind[]).filter(k => !o.documents.includes(k) && flat(o.criteria).some(c => PROOF[k]!(c)) && !pickDoc(docs, k, o.id))
