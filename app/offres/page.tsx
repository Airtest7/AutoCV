import { Offers, type OfferView } from '../../components/Offers'
import { Shell, TestMode } from '../../components/Shell'
import { requireUser } from '../../lib/auth'
import { getCvs, getLetters, getProfile, getProposals, listApplications, listDocs, pickDoc } from '../../lib/db'
import { evaluate } from '../../lib/eligibility'
import { generalCv } from '../../lib/general-cv'
import { letterFor } from '../../lib/letter'
import { OFFERS } from '../../lib/offers'
import { aiReady } from '../../lib/tailor'

export default async function Page() {
  const user = await requireUser(), profile = getProfile(user.id), docs = listDocs(user.id), letters = getLetters(user.id), cvs = getCvs(user.id), proposals = getProposals(user.id)
  const done = new Set(listApplications(user.id).map(a => a.offerId))
  const views: OfferView[] = OFFERS.map(o => {
    const verdict = evaluate(o, profile), missing = o.documents.filter(k => k !== 'lettre' && !pickDoc(docs, k, o.id))
    const file = pickDoc(docs, 'cv', o.id)
    const group = done.has(o.id) ? 'envoyee' : verdict.state === 'ineligible' ? 'non' : o.status === 'fermee' ? 'fermee' : verdict.state === 'incomplete' || missing.length ? 'manque' : 'pret'
    return {
      id: o.id, code: o.code, airline: o.airline, title: o.title, place: o.place, url: o.url, status: o.status, note: o.note, checkedAt: o.checkedAt, group, checks: verdict.checks, missing,
      letter: letterFor(letters, o, profile), ownLetter: o.id in letters, cv: cvs[o.id] ?? null, file: file ? { id: file.id, name: file.filename, own: !!file.offerId } : null, proposal: proposals[o.id] ?? null,
    }
  })
  return <Shell userId={user.id} at="offres"><Offers offers={views} base={await generalCv(user.id)} ai={aiReady()} test={<TestMode />} /></Shell>
}
