import { PDFDocument } from 'pdf-lib'
import { readCvLayout } from './cv-read'
import { addDoc, editProfile, finishRead, getCvs, getLetters, listDocs, readDoc, removeDoc, requestRead, saveCv, saveLetter, setDocInfo, setDocLang, type Doc } from './db'
import { mergeProfile } from './extract'
import { forgetHours } from './hour-paths'
import { groupPages, describe } from './recognize'
import { readLocally } from './read'
import { HOURS_READ, readHoursOf, type Line } from './hours'
import type { DocKind } from './types'

// Ce qui se passe une fois une pièce reconnue : son contenu va dans le profil, le CV ou la lettre.

/** Langue d'une lettre, quand son texte le dit clairement. */
export const letterLanguage = (text: string): 'fr' | 'en' | null => { const f = /madame|monsieur|motivation|cordialement|salutations/i.test(text), e = /dear |sincerely|regards|application|yours/i.test(text); return f === e ? null : f ? 'fr' : 'en' }
/** Un nouveau CV prend la place de celui créé ici, et de son contenu. */
export function newCv(userId: string, id: string) { for (const d of listDocs(userId)) if (d.made && !d.offerId && d.id !== id) removeDoc(userId, d.id); saveCv(userId, '', null) }

/** Range le contenu d'une pièce et dit combien de cases du profil elle a remplies. */
export function learn(userId: string, doc: Doc, kind: DocKind, text: string, lines: Line[], ocr: boolean): number {
  const facts = readLocally(kind, text, lines)
  const counts = kind === 'cv' || kind === 'carnet' || kind === 'heures'
  setDocInfo(userId, doc.id, { ...describe(kind, text, facts, ocr), ...(counts && { v: HOURS_READ, notes: readHoursOf(lines).notes.slice(0, 80) }) })
  let filled = 0
  const profile = editProfile(userId, old => {
    const p = counts ? forgetHours(old, { name: doc.filename, kind }) : old
    // Un passeport donne tous les prénoms : il complète une identité vide, il ne change pas celle que le candidat utilise.
    if (kind !== 'cv' && p.lastName) { delete facts.firstName; delete facts.lastName }
    const m = mergeProfile(p, facts, { name: doc.filename, kind }); filled = m.filled.length; return m.profile
  })
  if (doc.offerId || text.trim().length <= 200) return filled
  if (kind === 'cv' && !getCvs(userId)['']) saveCv(userId, '', readCvLayout(lines, text, profile))
  if (kind === 'lettre') { const lang = doc.lang ?? letterLanguage(text), slot = lang === 'en' ? 'en' : ''; if (!doc.lang && lang) setDocLang(userId, doc.id, lang); if (lang && !getLetters(userId)[slot]) saveLetter(userId, slot, text.trim()) }
  return filled
}

/** Un PDF par groupe de pages. Null si le fichier est protégé : il reste alors entier. */
async function cut(data: Buffer, groups: number[][]): Promise<Buffer[] | null> {
  try {
    const all = await PDFDocument.load(data), out: Buffer[] = []
    for (const pages of groups) { const one = await PDFDocument.create(); for (const p of await one.copyPages(all, pages.map(n => n - 1))) one.addPage(p); out.push(Buffer.from(await one.save())) }
    return out
  } catch { return null }
}
/** Sépare un PDF qui réunit plusieurs pièces. Renvoie faux s'il n'en contient qu'une. */
export async function split(userId: string, doc: Doc, data: Buffer, pages: { text: string; lines: Line[]; ocr: boolean }[]): Promise<boolean> {
  const groups = groupPages(pages.map(p => p.text)); if (groups.length < 2) return false
  const files = await cut(data, groups.map(g => g.pages)); if (!files) return false
  // Le candidat a pu supprimer ou classer la pièce pendant la lecture.
  const now = listDocs(userId).find(d => d.id === doc.id); if (!now || now.kind !== doc.kind) return true
  const base = doc.filename.replace(/\.pdf$/i, '')
  for (const [i, g] of groups.entries()) {
    const mine = g.pages.map(n => pages[n - 1]), a = g.pages[0], b = g.pages.at(-1)!, text = mine.map(p => p.text).join('\n'), filename = `${base}, p. ${a === b ? a : `${a}-${b}`}.pdf`
    const id = addDoc(userId, { kind: g.kind, filename, mime: 'application/pdf', part: doc.id }, files[i])
    if (g.kind === 'cv') newCv(userId, id)
    requestRead(userId, id, 'local'); finishRead(id, 'done', learn(userId, listDocs(userId).find(d => d.id === id)!, g.kind, text, mine.flatMap(p => p.lines), mine.some(p => p.ocr)))
  }
  removeDoc(userId, doc.id)
  return true
}
/** Réunit les pièces sorties d'un même PDF, dans l'ordre des pages. */
export async function rejoin(userId: string, part: string) {
  const docs = listDocs(userId).filter(d => d.part === part); if (docs.length < 2) return
  const all = await PDFDocument.create()
  for (const d of docs) { const from = await PDFDocument.load(readDoc(userId, d.id)!.data); for (const p of await all.copyPages(from, from.getPageIndices())) all.addPage(p) }
  addDoc(userId, { kind: docs[0].kind, filename: docs[0].filename.replace(/, p\. [\d-]+\.pdf$/, '.pdf'), mime: 'application/pdf', lang: docs[0].lang, info: docs[0].info }, Buffer.from(await all.save()))
  for (const d of docs) removeDoc(userId, d.id)
}
