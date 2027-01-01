import { editProfile, finishRead, listDocs, readDoc, setDocKind, type ReadJob } from '../lib/db'
import { mergeProfile } from '../lib/extract'
import { learn, newCv, split } from '../lib/intake'
import { MAX_PAGES, readPages } from '../lib/ocr'
import { isPortrait } from '../lib/photo'
import { readWithAi } from '../lib/read'
import { recognize } from '../lib/recognize'
import { TailorError } from '../lib/tailor'

/** Lit une pièce déposée, la range si elle vient d'un dépôt en vrac, et complète le profil sans jamais écraser une saisie du candidat. */
export async function readPiece({ docId, userId, mode }: ReadJob) {
  try {
    const found = readDoc(userId, docId)
    if (!found) return finishRead(docId, 'done', 0)
    const { doc, data } = found, still = () => listDocs(userId).find(d => d.id === docId)
    if (mode === 'ai') {
      const facts = await readWithAi(data, doc.mime); let filled = 0
      // La pièce a pu être supprimée pendant la lecture.
      const now = still(); if (now) editProfile(userId, p => { const m = mergeProfile(p, facts, { name: doc.filename, kind: now.kind }); filled = m.filled.length; return m.profile })
      return finishRead(docId, 'done', filled)
    }
    const pages = await readPages(data, doc.mime), text = pages.map(p => p.text).join('\n')
    if (mode === 'tri' && pages.length > 1 && pages.length <= MAX_PAGES && await split(userId, doc, data, pages)) return finishRead(docId, 'done', 0)
    const now = still(); if (!now) return
    let kind = now.kind
    // Le candidat a pu choisir le type lui-même pendant la lecture : son choix reste.
    if (kind === doc.kind && (mode === 'tri' || kind === 'autre')) {
      const seen = recognize(doc.filename, text)
      if (seen.kind !== 'autre') kind = seen.kind; else if (kind === 'autre' && pages[0]?.sure < 50 && await isPortrait(data, doc.mime)) kind = 'photo'
      if (kind !== doc.kind) { setDocKind(userId, docId, kind); if (kind === 'cv' && !doc.offerId) newCv(userId, docId) }
    }
    finishRead(docId, 'done', learn(userId, now, kind, text, pages.flatMap(p => p.lines), pages.some(p => p.ocr)))
  } catch (e) {
    if (!(e instanceof TailorError)) console.error('lecture', docId, (e as Error).message)
    finishRead(docId, 'error', 0, e instanceof TailorError ? e.message : 'Cette pièce n’a pas pu être lue.')
  }
}
