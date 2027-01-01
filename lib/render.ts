import type { Cv } from './cv'
import { generalCv } from './general-cv'
import { getCvs, getDesigns, getProfile, listDocs, pickDoc, readDoc } from './db'
import { live } from './make'
import { cvPdf, letterPdf, type Letter } from './pdf'
import { roundPhoto } from './photo'
import { styleFor, type Style } from './style'

/** Style choisi par le candidat. Sans choix propre, la lettre suit le CV : les deux vont ensemble. */
export function styles(userId: string): { cv: Style; lettre: Style; own: boolean } {
  const d = getDesigns(userId), cv = d.cv ?? styleFor(getProfile(userId))
  return { cv, lettre: d.lettre ?? cv, own: !!d.lettre }
}
export async function photoOf(userId: string) { const d = pickDoc(listDocs(userId), 'photo', ''), f = d && readDoc(userId, d.id); return f ? roundPhoto(f.data, f.doc.mime) : null }
/** Le CV d'un candidat, dans son style, avec ses informations du moment. */
export async function renderCv(userId: string, cv: Cv, style = styles(userId).cv) { const p = getProfile(userId); return cvPdf(live(cv, p), p, style, style.photo ? await photoOf(userId) : null) }
export const renderLetter = (userId: string, text: string, l: Letter, style = styles(userId).lettre) => letterPdf(text, getProfile(userId), style, l)
/** Une pièce telle qu'elle part. Un CV créé ici est redessiné à chaque fois : il suit le profil. */
export async function readPiece(userId: string, id: string) {
  const f = readDoc(userId, id); if (!f?.doc.made) return f
  const cv = f.doc.offerId ? getCvs(userId)[f.doc.offerId] : await generalCv(userId); return cv ? { doc: f.doc, data: await renderCv(userId, cv) } : f
}
