import { Offers, type OfferView } from '../../components/Offers'
import { OffersHead, Shell, TestMode } from '../../components/Shell'
import { requireUser } from '../../lib/auth'
import { getCvs, getLetters, getMailbox, getMails, getProfile, getProposals, listApplications, listContacts, listDocs, offerFor, pickDoc } from '../../lib/db'
import { evaluate } from '../../lib/eligibility'
import { generalCv } from '../../lib/general-cv'
import { letterFor, letterLang } from '../../lib/letter'
import { mailFor, mailLines } from '../../lib/mail'
import { OFFERS } from '../../lib/offers'
import { missingDocs } from '../../lib/ready'
import { aiReady } from '../../lib/tailor'

export default async function Page() {
  const user = await requireUser(), profile = getProfile(user.id), docs = listDocs(user.id), letters = getLetters(user.id), cvs = getCvs(user.id), proposals = getProposals(user.id), mails = getMails(user.id), box = getMailbox(user.id), from = box?.live ? box.address : null
  const done = new Set(listApplications(user.id).filter(a => !(from && !a.real && a.status !== 'queued' && a.status !== 'running' && offerFor(user.id, a.offerId)?.email)).map(a => a.offerId))
  const views: OfferView[] = [...OFFERS, ...listContacts(user.id)].map(o => {
    const verdict = evaluate(o, profile), missing = missingDocs(o, profile, docs, mails)
    const file = pickDoc(docs, 'cv', o.id)
    const group = done.has(o.id) ? 'envoyee' : verdict.state === 'ineligible' ? 'non' : o.status === 'fermee' ? 'fermee' : verdict.state === 'incomplete' || missing.length ? 'manque' : 'pret'
    return {
      id: o.id, code: o.code, airline: o.airline, title: o.title, place: o.place, url: o.url, status: o.status, note: o.note, checkedAt: o.checkedAt, group, checks: verdict.checks, missing,
      letter: letterFor(letters, o, profile), ownLetter: o.id in letters, cv: cvs[o.id] ?? null, file: file ? { id: file.id, name: file.filename, own: !!file.offerId } : null, proposal: proposals[o.id] ?? null,
      email: o.email, own: o.own, mail: o.email ? mailFor(mails, o, profile) : null, ownMail: o.id in mails, lines: o.email ? mailLines(profile, letterLang(o)) : [], asked: o.own ? [] : o.documents,
    }
  })
  return <Shell userId={user.id} at="offres"><Offers real={!!from} offers={views} base={await generalCv(user.id)} ai={aiReady()} have={[...new Set(docs.filter(d => !d.offerId).map(d => d.kind))]} test={<><OffersHead at="offres" /><TestMode from={from} /></>} /></Shell>
}
