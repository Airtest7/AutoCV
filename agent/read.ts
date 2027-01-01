import { parseCv } from '../lib/cv'
import { editProfile, finishRead, getCvs, getLetters, listDocs, readDoc, saveCv, saveLetter, setDocKind, type ReadJob } from '../lib/db'
import { classify, mergeProfile } from '../lib/extract'
import { readText } from '../lib/ocr'
import { readLocally, readWithAi } from '../lib/read'
import { TailorError } from '../lib/tailor'

/** Lit une pièce déposée et complète le profil, sans jamais écraser une saisie du candidat. */
export async function readPiece({ docId, userId, mode }: ReadJob) {
  try {
    const found = readDoc(userId, docId)
    if (!found) return finishRead(docId, 'done', 0)
    const { doc, data } = found
    let kind = doc.kind, facts
    if (mode === 'ai') facts = await readWithAi(data, doc.mime)
    else {
      const { text, lines } = await readText(data, doc.mime)
      if (kind === 'autre') { kind = classify(doc.filename, text); if (kind !== 'autre') setDocKind(userId, docId, kind) }
      facts = readLocally(kind, text, lines)
      if (!doc.offerId && kind === 'lettre' && doc.lang !== 'en' && text.trim().length > 200 && !getLetters(userId)['']) saveLetter(userId, '', text.trim())
      // Un CV scanné devient modifiable, comme les autres.
      if (!doc.offerId && kind === 'cv' && text.trim().length > 200 && !getCvs(userId)['']) saveCv(userId, '', parseCv(text, { firstName: '', lastName: '' }))
    }
    let filled = 0
    // La pièce a pu être supprimée pendant la lecture.
    if (listDocs(userId).some(d => d.id === docId)) editProfile(userId, p => { const m = mergeProfile(p, facts, { name: doc.filename, kind }); filled = m.filled.length; return m.profile })
    finishRead(docId, 'done', filled)
  } catch (e) {
    if (!(e instanceof TailorError)) console.error('lecture', docId, (e as Error).message)
    finishRead(docId, 'error', 0, e instanceof TailorError ? e.message : 'Cette pièce n’a pas pu être lue.')
  }
}
