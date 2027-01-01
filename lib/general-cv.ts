import type { Cv } from './cv'
import { readCvLayout } from './cv-read'
import { getCvs, getProfile, isSecondCv, listDocs, pickCv, pickDoc, readDoc, saveCv } from './db'
import { pdfRead } from './extract'

/** Contenu du CV général, relu depuis le fichier s'il ne l'a pas encore été. Avec une langue, celui du CV écrit dans cette langue s'il existe. */
export async function generalCv(userId: string, lang?: 'fr' | 'en'): Promise<Cv | null> {
  const docs = listDocs(userId), doc = lang ? pickCv(docs, '', lang) : pickDoc(docs, 'cv', ''), slot = doc && isSecondCv(doc) ? doc.lang! : '', known = getCvs(userId)[slot]
  if (known) return known
  if (doc?.mime !== 'application/pdf') return null
  const { text, lines } = await pdfRead(readDoc(userId, doc.id)!.data)
  if (!text.trim()) return null
  const cv = { ...readCvLayout(lines, text, getProfile(userId)), ...(slot && { lang: slot }) }
  saveCv(userId, slot, cv)
  return cv
}
