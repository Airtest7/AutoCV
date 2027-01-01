import { Offers, type OfferView } from '../../components/Offers'
import { OffersHead, Shell, TestMode } from '../../components/Shell'
import { requireUser } from '../../lib/auth'
import { getCvs, getLetters, getMailbox, getMails, getProfile, getProposals, lastCollect, listApplications, listContacts, listDocs, listTracks, offerFor, pickDoc, pickLetter } from '../../lib/db'
import { catalog, questions, seat } from '../../lib/catalog'
import { proofs } from '../../lib/checklist'
import { evaluate } from '../../lib/eligibility'
import { generalCv } from '../../lib/general-cv'
import { countries, countryName, regionOf } from '../../lib/geo'
import { getT } from '../../lib/lang'
import { letterFor, letterLang } from '../../lib/letter'
import { extras, mailFor, mailLines } from '../../lib/mail'
import { missingDocs } from '../../lib/ready'
import { aiReady } from '../../lib/tailor'
import type { Offer } from '../../lib/types'

// Ce que le candidat ne peut pas acquérir : on le dit autrement que « il te manque ».
const FIXED = ['age', 'nationality', 'rightToWork', 'height', 'declared', 'education']

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const t = await getT(), user = await requireUser(), profile = getProfile(user.id), docs = listDocs(user.id), letters = getLetters(user.id), cvs = getCvs(user.id), proposals = getProposals(user.id), mails = getMails(user.id), box = getMailbox(user.id)
  const done = new Set(listApplications(user.id).filter(a => !(box && !a.real && a.status !== 'queued' && a.status !== 'running' && offerFor(user.id, a.offerId)?.email)).map(a => a.offerId))
  for (const k of listTracks(user.id)) if (k.offerId && !listApplications(user.id).some(a => a.id === k.id)) done.add(k.offerId)
  const all = catalog(), last = lastCollect(), fresh = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10)
  const views: OfferView[] = [...all, ...listContacts(user.id)].map(o => {
    const verdict = evaluate(o, profile, undefined, t), missing = missingDocs(o, profile, docs, mails)
    const file = pickDoc(docs, 'cv', o.id), lang = letterLang(o), letter = pickLetter(docs, letters, o.id, lang)
    const ko = verdict.checks.map((c, i) => ({ ...c, fixed: FIXED.includes(o.criteria[i].t) })).filter(c => c.state === 'ko'), closed = o.status === 'fermee', say = (c: (typeof ko)[number]) => c.label + (c.gap ? ` (${c.gap})` : '')
    const near = ko.length <= 2 && !ko.some(c => c.fixed)
    // Une annonce qui ne dit presque rien de ses conditions n'est jamais annoncée comme compatible.
    const vague = !!o.live && !o.live.sure
    // À une adresse qui reçoit les candidatures, on peut toujours écrire : le candidat la coche lui-même.
    const spontaneous = vague && !!o.email && verdict.state === 'eligible' && !missing.length
    const group = done.has(o.id) ? 'envoyee' : spontaneous ? 'pret' : vague && verdict.state !== 'ineligible' ? 'verifier' : verdict.state === 'ineligible' ? (closed ? 'fermee' : near ? 'proche' : 'non') : closed ? 'fermee' : verdict.state === 'incomplete' || missing.length ? 'manque' : 'pret'
    return {
      id: o.id, code: o.code, airline: o.airline, title: t.lang === 'en' ? o.titleEn : o.title, place: t(o.place) || (o.country ? countryName(o.country, t.lang) : ''), url: o.url, status: o.status, note: t.lang === 'en' ? o.noteEn ?? (o.note && t(o.note)) : o.note, checkedAt: o.checkedAt, group, checks: verdict.checks, missing,
      letter: letters[o.id] ?? null, role: lang === 'fr' ? o.title : o.titleEn, ownLetter: o.id in letters, cv: cvs[o.id] ?? null, file: file ? { id: file.id, name: file.filename, own: !!file.offerId } : null, proposal: proposals[o.id] ?? null,
      email: o.email, own: o.own, open: spontaneous, lang, region: regionOf(o.country), countryName: o.country ? countryName(o.country, t.lang) : '', seat: seat(o), live: o.live ? { fresh: (o.live.posted ?? '') >= fresh, posted: o.live.posted ?? null, guess: !!o.live.guess, checked: !!o.live.checked } : null, letterFile: letter ? { id: letter.id, name: letter.filename, own: !!letter.offerId } : null,
      lacks: ko.filter(c => !c.fixed).map(say), bars: ko.filter(c => c.fixed).map(say), proofs: o.own || o.email ? [] : proofs(o, docs), mail: o.email ? mailFor(mails, o, profile) : null, ownMail: o.id in mails, asked: o.own ? [] : o.documents,
    }
  })
  // La lettre générale n'est envoyée qu'une fois à l'écran : seuls la compagnie et le poste changent d'une offre à l'autre.
  const model = (country: string) => letterFor(letters, { id: '-', airline: '{compagnie}', title: '{poste}', titleEn: '{poste}', country } as Offer, profile)
  // Le plus proche d'abord : moins il manque de critères, plus l'offre est haut. Puis les annonces les plus récentes.
  views.sort((a, b) => a.lacks.length + a.bars.length * 2 - b.lacks.length - b.bars.length * 2 || a.missing.length - b.missing.length || (b.live?.posted ?? '').localeCompare(a.live?.posted ?? ''))
  return <Shell userId={user.id} at="offres"><Offers blank={!profile.licences.length && !docs.length} countries={countries(t.lang)} start={String((await searchParams).q ?? '').slice(0, 80)} mode={!box ? 'test' : box.live ? 'send' : 'draft'} extras={extras(docs)} lines={{ fr: mailLines(profile, 'fr'), en: mailLines(profile, 'en') }} models={{ fr: model('FR'), en: model('') }} offers={views} asks={questions(all.filter(o => !done.has(o.id)), profile, t)} online={all.filter(o => o.live).length} checked={last} base={await generalCv(user.id)} ai={aiReady()} have={[...new Set(docs.filter(d => !d.offerId).map(d => d.kind))]} test={<><OffersHead at="offres" /><TestMode box={box && { address: box.address, live: box.live }} /></>} /></Shell>
}
