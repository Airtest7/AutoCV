import { pickDoc, type Doc } from './db'
import { evaluate } from './eligibility'
import type { Criterion, DocKind, Offer, Profile } from './types'

/** n : nombre d'offres à ta portée qui s'en servent. */
export type Slot = { kind: DocKind; hint: string; n: number }
export type Sections = { main: Slot[]; kept: Slot[] }

export const HINT: Record<Exclude<DocKind, 'autre'>, string> = {
  cv: 'Le même CV sert partout, et tu peux en mettre un autre pour une offre.', lettre: 'Ton fichier part tel quel. Une lettre en français et une en anglais, si tu peux.', licence: 'Toutes les pages, avec les qualifications.',
  medical: 'Recto et verso.', carnet: 'La première page et les deux dernières.', passeport: 'La page avec ta photo.', atpl: 'Le relevé de toutes les épreuves, rattrapages compris.', mcc: 'MCC ou APS MCC.', uprt: 'Le certificat UPRT avancé.',
  ecole: 'Signé par le responsable de formation, en anglais.', anglais: 'Mention FCL.055, TOEIC, TOEFL ou IELTS.', diplome: 'Ton diplôme le plus élevé.', heures: 'Signée par ton employeur ou ton école.', qualification: 'La page de ta licence ou le certificat de l’examinateur.',
  incident: "Délivrée par ton autorité de l'aviation civile.", recommandation: "D'un instructeur ou d'un employeur.", travail: "Si tu vises un pays où il t'en faut un.", casier: 'Un extrait récent.', photo: 'Sur fond neutre.',
}
const PROOF: Partial<Record<DocKind, (c: Criterion) => boolean>> = {
  licence: c => c.t === 'licence' || c.t === 'ir' || c.t === 'rating', medical: c => c.t === 'medical', qualification: c => c.t === 'type' || c.t === 'cs25',
  carnet: c => c.t === 'hours' || c.t === 'pic' || c.t === 'hoursByTraining', atpl: c => c.t === 'flag' && c.field === 'atplTheory',
  mcc: c => c.t === 'mcc', uprt: c => c.t === 'flag' && c.field === 'uprt', anglais: c => c.t === 'language' && c.code === 'en', diplome: c => c.t === 'education',
  passeport: c => c.t === 'nationality',
}
const flat = (cs: Criterion[]): Criterion[] => cs.flatMap(c => (c.t === 'anyOf' ? flat(c.options.flat()) : [c]))
const uses = (o: Offer, k: DocKind) => o.documents.includes(k) || flat(o.criteria).some(c => PROOF[k]?.(c))
/** Ce que le candidat n'a pas : inutile de lui en demander la preuve. */
const lacks = (k: DocKind, p: Profile) => (k === 'qualification' && !p.types?.length) || (k === 'mcc' && p.mcc === 'none') || (k === 'uprt' && p.uprt === false) || (k === 'atpl' && p.atplTheory === false) || (k === 'diplome' && p.education === 'none')

/** Ne propose que les pièces qui servent à une offre ouverte à ce profil. Le rapport d'école, par exemple, n'a de sens qu'en sortie de formation. */
export function checklist(p: Profile, offers: Offer[], docs: Doc[]): Sections {
  const open = offers.filter(o => o.status !== 'fermee' && evaluate(o, p).state !== 'ineligible'), junior = p.totalHours === null || p.totalHours < 500
  const slots = (Object.keys(HINT) as Exclude<DocKind, 'autre'>[]).map(kind => ({ kind, hint: HINT[kind], n: open.filter(o => uses(o, kind)).length }))
  const base: DocKind[] = ['cv', 'lettre', 'licence', 'medical', 'carnet'], shown = (s: Slot) => base.includes(s.kind) || (s.n > 0 && !lacks(s.kind, p) && (s.kind !== 'ecole' || junior))
  return { main: slots.filter(shown), kept: slots.filter(s => !shown(s) && docs.some(d => d.kind === s.kind)) }
}
/** Cases rares du profil dont dépend au moins une offre encore ouverte : taille, études, type de formation. */
export function needs(p: Profile, offers: Offer[]): string[] {
  const open = offers.filter(o => o.status !== 'fermee' && evaluate(o, p).state !== 'ineligible').flatMap(o => flat(o.criteria))
  return [open.some(c => c.t === 'height') && 'height', open.some(c => c.t === 'education') && 'education', open.some(c => (c.t === 'pic' || c.t === 'hoursByTraining') && c.integrated !== c.modular) && 'training'].filter(x => typeof x === 'string')
}
/** Pièces qui prouvent les critères d'une offre et que le candidat n'a pas encore déposées. Elles ne bloquent rien, la compagnie les demandera. */
export const proofs = (o: Offer, docs: Doc[]): DocKind[] =>
  (Object.keys(PROOF) as DocKind[]).filter(k => !o.documents.includes(k) && flat(o.criteria).some(c => PROOF[k]!(c)) && !pickDoc(docs, k, o.id))
