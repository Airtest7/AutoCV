import { parseCv, type Cv } from './cv'
import { getCvs, getProfile, listDocs, pickDoc, readDoc, saveCv } from './db'
import { pdfText } from './extract'

/** Contenu du CV général, relu depuis le fichier s'il ne l'a pas encore été. */
export async function generalCv(userId: string): Promise<Cv | null> {
  const known = getCvs(userId)['']
  if (known) return known
  const doc = pickDoc(listDocs(userId), 'cv', '')
  if (doc?.mime !== 'application/pdf') return null
  const text = await pdfText(readDoc(userId, doc.id)!.data)
  if (!text.trim()) return null
  const cv = parseCv(text, getProfile(userId))
  saveCv(userId, '', cv)
  return cv
}
