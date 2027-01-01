import type { Cv } from './cv'
import { readCvLayout } from './cv-read'
import { getCvs, getProfile, listDocs, pickDoc, readDoc, saveCv } from './db'
import { pdfRead } from './extract'

/** Contenu du CV général, relu depuis le fichier s'il ne l'a pas encore été. */
export async function generalCv(userId: string): Promise<Cv | null> {
  const known = getCvs(userId)['']
  if (known) return known
  const doc = pickDoc(listDocs(userId), 'cv', '')
  if (doc?.mime !== 'application/pdf') return null
  const { text, lines } = await pdfRead(readDoc(userId, doc.id)!.data)
  if (!text.trim()) return null
  const cv = readCvLayout(lines, text, getProfile(userId))
  saveCv(userId, '', cv)
  return cv
}
