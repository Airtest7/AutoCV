import { Offers, type OfferView } from '../../components/Offers'
import { OffersHead, Shell, TestMode } from '../../components/Shell'
import { requireUser } from '../../lib/auth'
import { getCvs, getLetters, getMailbox, getMails, getProfile, getProposals, listApplications, listContacts, listDocs, listTracks, offerFor, pickDoc, pickLetter } from '../../lib/db'
import { proofs } from '../../lib/checklist'
import { evaluate } from '../../lib/eligibility'
import { generalCv } from '../../lib/general-cv'
import { countryName, regionOf } from '../../lib/geo'
import { getT } from '../../lib/lang'
import { letterFor, letterLang } from '../../lib/letter'
import { mailFor, mailLines } from '../../lib/mail'
import { OFFERS } from '../../lib/offers'
import { missingDocs } from '../../lib/ready'
import { aiReady } from '../../lib/tailor'

// Ce que le candidat ne peut pas acquérir : on le dit autrement que « il te manque ».
const FIXED = ['age', 'nationality', 'rightToWork', 'height', 'declared', 'education']

export default async function Page() {
  const t = await getT(), user = await requireUser(), profile = getProfile(user.id), docs = listDocs(user.id), letters = getLetters(user.id), cvs = getCvs(user.id), proposals = getProposals(user.id), mails = getMails(user.id), box = getMailbox(user.id), from = box?.live ? box.address : null
  const done = new Set(listApplications(user.id).filter(a => !(from && !a.real && a.status !== 'queued' && a.status !== 'running' && offerFor(user.id, a.offerId)?.email)).map(a => a.offerId))
  for (const k of listTracks(user.id)) if (k.offerId && !listApplications(user.id).some(a => a.id === k.id)) done.add(k.offerId)
  const views: OfferView[] = [...OFFERS, ...listContacts(user.id)].map(o => {
    const verdict = evaluate(o, profile, undefined, t), missing = missingDocs(o, profile, docs, mails)
    const file = pickDoc(docs, 'cv', o.id), lang = letterLang(o), letter = pickLetter(docs, letters, o.id, lang)
    const ko = verdict.checks.map((c, i) => ({ ...c, fixed: FIXED.includes(o.criteria[i].t) })).filter(c => c.state === 'ko'), closed = o.status === 'fermee', say = (c: (typeof ko)[number]) => c.label + (c.gap ? ` (${c.gap})` : '')
    const near = ko.length <= 2 && !ko.some(c => c.fixed)
    const group = done.has(o.id) ? 'envoyee' : verdict.state === 'ineligible' ? (closed ? 'fermee' : near ? 'proche' : 'non') : closed ? 'fermee' : verdict.state === 'incomplete' || missing.length ? 'manque' : 'pret'
    return {
      id: o.id, code: o.code, airline: o.airline, title: t.lang === 'en' ? o.titleEn : o.title, place: t(o.place), url: o.url, status: o.status, note: t.lang === 'en' ? o.noteEn ?? (o.note && t(o.note)) : o.note, checkedAt: o.checkedAt, group, checks: verdict.checks, missing,
      letter: letterFor(letters, o, profile), ownLetter: o.id in letters, cv: cvs[o.id] ?? null, file: file ? { id: file.id, name: file.filename, own: !!file.offerId } : null, proposal: proposals[o.id] ?? null,
      email: o.email, own: o.own, lang, region: regionOf(o.country), countryName: o.country ? countryName(o.country, t.lang) : '', letterFile: letter ? { id: letter.id, name: letter.filename, own: !!letter.offerId } : null,
      lacks: ko.filter(c => !c.fixed).map(say), bars: ko.filter(c => c.fixed).map(say), proofs: o.own || o.email ? [] : proofs(o, docs), mail: o.email ? mailFor(mails, o, profile) : null, ownMail: o.id in mails, lines: o.email ? mailLines(profile, letterLang(o)) : [], asked: o.own ? [] : o.documents,
    }
  })
  // Le plus proche d'abord : moins il manque de critères, plus l'offre est haut.
  views.sort((a, b) => a.lacks.length + a.bars.length * 2 - b.lacks.length - b.bars.length * 2)
  return <Shell userId={user.id} at="offres"><Offers real={!!from} offers={views} base={await generalCv(user.id)} ai={aiReady()} have={[...new Set(docs.filter(d => !d.offerId).map(d => d.kind))]} test={<><OffersHead at="offres" /><TestMode from={from} /></>} /></Shell>
}
