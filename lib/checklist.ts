import { pickDoc, type Doc } from './db'
import { OFFERS } from './offers'
import type { Criterion, DocKind, Offer } from './types'

export type Slot = { kind: DocKind; hint: string; asked: string[]; proves: string[] }
export type Section = { title: string; slots: Slot[] }

const SECTIONS: [string, [DocKind, string][]][] = [
  ['Les indispensables', [
    ['cv', 'Le même CV sert partout, et tu peux en mettre un autre pour une offre.'], ['licence', 'Toutes les pages, avec les qualifications.'],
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
const followed = () => OFFERS.filter(o => o.status !== 'fermee')

/** Pour chaque pièce : qui la réclame au dépôt, et chez qui elle justifie un critère. */
export function checklist(): Section[] {
  const offers = followed(), names = (f: (o: Offer) => boolean) => offers.filter(f).map(o => o.airline)
  return SECTIONS.map(([title, slots]) => ({ title, slots: slots.map(([kind, hint]) => ({
    kind, hint, asked: names(o => o.documents.includes(kind)),
    proves: names(o => !o.documents.includes(kind) && flat(o.criteria).some(c => PROOF[kind]?.(c))),
  })) }))
}
export function coverage(docs: Doc[]) {
  const offers = followed()
  return { total: offers.length, covered: offers.filter(o => o.documents.every(k => k === 'lettre' || pickDoc(docs, k, o.id))).length }
}
