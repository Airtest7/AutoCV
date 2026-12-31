import { Offers, type OfferView } from '../../components/Offers'
import { Shell, TestMode } from '../../components/Shell'
import { requireUser } from '../../lib/auth'
import { getLetters, getProfile, listApplications, listDocs, pickDoc } from '../../lib/db'
import { evaluate } from '../../lib/eligibility'
import { letterFor } from '../../lib/letter'
import { OFFERS } from '../../lib/offers'

export default async function Page() {
  const user = await requireUser(), profile = getProfile(user.id), docs = listDocs(user.id), letters = getLetters(user.id)
  const done = new Set(listApplications(user.id).map(a => a.offerId))
  const views: OfferView[] = OFFERS.map(o => {
    const verdict = evaluate(o, profile), missing = o.documents.filter(k => k !== 'lettre' && !pickDoc(docs, k, o.id))
    const cv = pickDoc(docs, 'cv', o.id)
    const group = done.has(o.id) ? 'envoyee' : verdict.state === 'ineligible' ? 'non' : o.status === 'fermee' ? 'fermee' : verdict.state === 'incomplete' || missing.length ? 'manque' : 'pret'
    return { id: o.id, code: o.code, airline: o.airline, title: o.title, place: o.place, url: o.url, status: o.status, note: o.note, checkedAt: o.checkedAt, checks: verdict.checks, missing, letter: letterFor(letters, o, profile), ownLetter: o.id in letters, cv: cv ? { id: cv.id, name: cv.filename, own: !!cv.offerId } : null, group }
  })
  return <Shell userId={user.id} at="offres"><TestMode /><Offers offers={views} /></Shell>
}
