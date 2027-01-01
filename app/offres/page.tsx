import { Offers, type OfferView } from '../../components/Offers'
import { OffersHead, Shell, TestMode } from '../../components/Shell'
import { requireUser } from '../../lib/auth'
import { applied } from '../../lib/batch'
import { getMailbox, getMails, getPicks, getProfile, lastCollect, listContacts, listDocs } from '../../lib/db'
import { catalog, questions, seat } from '../../lib/catalog'
import { proofs } from '../../lib/checklist'
import { evaluate } from '../../lib/eligibility'
import { countries, countryName, regionOf } from '../../lib/geo'
import { getT } from '../../lib/lang'
import { missingDocs } from '../../lib/ready'

// Ce que le candidat ne peut pas acquérir : on le dit autrement que « il te manque ».
const FIXED = ['age', 'nationality', 'rightToWork', 'height', 'declared', 'education']

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const t = await getT(), user = await requireUser(), profile = getProfile(user.id), docs = listDocs(user.id), mails = getMails(user.id), box = getMailbox(user.id)
  const done = applied(user.id), all = catalog(), last = lastCollect(), fresh = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10)
  const views: OfferView[] = [...all, ...listContacts(user.id)].map(o => {
    const verdict = evaluate(o, profile, undefined, t), missing = missingDocs(o, profile, docs, mails)
    const ko = verdict.checks.map((c, i) => ({ ...c, fixed: FIXED.includes(o.criteria[i].t) })).filter(c => c.state === 'ko'), closed = o.status === 'fermee', say = (c: (typeof ko)[number]) => c.label + (c.gap ? ` (${c.gap})` : '')
    const near = ko.length <= 2 && !ko.some(c => c.fixed)
    // Une annonce qui ne dit presque rien de ses conditions n'est jamais annoncée comme compatible.
    const vague = !!o.live && !o.live.sure
    // À une adresse qui reçoit les candidatures, on peut toujours écrire : le candidat la coche lui-même.
    const spontaneous = vague && !!o.email && verdict.state === 'eligible' && !missing.length
    const group = done.has(o.id) ? 'envoyee' : spontaneous ? 'pret' : vague && verdict.state !== 'ineligible' ? 'verifier' : verdict.state === 'ineligible' ? (closed ? 'fermee' : near ? 'proche' : 'non') : closed ? 'fermee' : verdict.state === 'incomplete' || missing.length ? 'manque' : 'pret'
    return {
      id: o.id, code: o.code, airline: o.airline, title: t.lang === 'en' ? o.titleEn : o.title, place: t(o.place) || (o.country ? countryName(o.country, t.lang) : ''), url: o.url, status: o.status, note: t.lang === 'en' ? o.noteEn ?? (o.note && t(o.note)) : o.note, checkedAt: o.checkedAt, group, checks: verdict.checks, missing,
      email: o.email, own: o.own, open: spontaneous, region: regionOf(o.country), countryName: o.country ? countryName(o.country, t.lang) : '', seat: seat(o), live: o.live ? { fresh: (o.live.posted ?? '') >= fresh, posted: o.live.posted ?? null, guess: !!o.live.guess, checked: !!o.live.checked } : null,
      lacks: ko.filter(c => !c.fixed).map(say), bars: ko.filter(c => c.fixed).map(say), proofs: o.own || o.email ? [] : proofs(o, docs),
    }
  })
  // Le plus proche d'abord : moins il manque de critères, plus l'offre est haut. Puis les annonces les plus récentes.
  views.sort((a, b) => a.lacks.length + a.bars.length * 2 - b.lacks.length - b.bars.length * 2 || a.missing.length - b.missing.length || (b.live?.posted ?? '').localeCompare(a.live?.posted ?? ''))
  return <Shell userId={user.id} at="offres"><Offers blank={!profile.licences.length && !docs.length} countries={countries(t.lang)} start={String((await searchParams).q ?? '').slice(0, 80)} offers={views} asks={questions(all.filter(o => !done.has(o.id)), profile, t)} online={all.filter(o => o.live).length} checked={last} ticked={Object.keys(getPicks(user.id))} have={[...new Set(docs.filter(d => !d.offerId).map(d => d.kind))]} test={<><OffersHead at="offres" /><TestMode box={box && { address: box.address, live: box.live }} /></>} /></Shell>
}
