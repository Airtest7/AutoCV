'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { closeSession, requireUser, signIn, signUp } from '../lib/auth'
import { cleanCv, parseCv, type Cv } from '../lib/cv'
import { addDoc, createApplication, dropOfferCvFile, dropProposal, getCvs, getLetters, getProposals, pushInput, requestProposal, saveCv, type LiveInput, getProfile, listApplications, listDocs, pickDoc, removeDoc, requeue, requeueAnswered, saveAnswer, saveLetter, saveProfile, setDocKind, settleSubmission } from '../lib/db'
import { evaluate } from '../lib/eligibility'
import { classify, mergeProfile, pdfText, readCv, sniff } from '../lib/extract'
import { offerById } from '../lib/offers'
import { aiReady } from '../lib/tailor'
import { DOC_KINDS, emptyProfile, type DocKind, type Profile } from '../lib/types'

const MAX = 10 * 1024 * 1024
const isKind = (k: unknown): k is DocKind => typeof k === 'string' && k in DOC_KINDS

export async function authenticate(_: string | null, form: FormData): Promise<string | null> {
  const email = String(form.get('email') ?? '').trim().toLowerCase(), password = String(form.get('password') ?? '')
  const error = form.get('mode') === 'in' ? await signIn(email, password) : await signUp(email, password)
  if (error) return error
  redirect('/dossier')
}
export async function logout() { await closeSession(); redirect('/') }

export type DropResult = { added: { name: string; kind: DocKind }[]; refused: { name: string; why: string }[]; filled: string[] }
export async function dropFiles(form: FormData): Promise<DropResult> {
  const user = await requireUser()
  const offerId = form.get('offerId') ? String(form.get('offerId')) : null
  if (offerId && !offerById(offerId)) throw new Error('Offre inconnue')
  const res: DropResult = { added: [], refused: [], filled: [] }
  for (const file of form.getAll('files')) {
    if (!(file instanceof File)) continue
    const name = file.name.replace(/[\u0000-\u001f/\\"]/g, '_').slice(-120)
    if (file.size > MAX) { res.refused.push({ name, why: 'plus de 10 Mo' }); continue }
    const data = Buffer.from(await file.arrayBuffer()), mime = sniff(data)
    if (!mime) { res.refused.push({ name, why: 'format non pris en charge (PDF, JPG ou PNG)' }); continue }
    const text = mime === 'application/pdf' ? await pdfText(data) : ''
    const forced = form.get('kind')
    const kind = isKind(forced) ? forced : classify(name, text)
    // Un nouveau fichier pour cette offre remplace la version précédente.
    if (kind === 'cv' && offerId) { dropOfferCvFile(user.id, offerId); saveCv(user.id, offerId, null) }
    addDoc(user.id, { kind, filename: name, mime, offerId }, data)
    res.added.push({ name, kind })
    if (kind === 'cv' && !offerId) saveCv(user.id, '', null)
    if (kind === 'cv' && !offerId && text) {
      const merged = mergeProfile(getProfile(user.id), readCv(text))
      saveProfile(user.id, merged.profile); res.filled.push(...merged.filled)
      saveCv(user.id, '', parseCv(text, merged.profile))
    }
    if (kind === 'lettre' && !offerId && text.trim().length > 200 && !getLetters(user.id)['']) saveLetter(user.id, '', text.trim())
  }
  revalidatePath('/', 'layout')
  return res
}
/** Quand le CV général change, son contenu est relu depuis le nouveau fichier. */
function forgetCv(userId: string, id: string, kind?: DocKind) {
  const d = listDocs(userId).find(x => x.id === id)
  if (d && !d.offerId && (d.kind === 'cv' || kind === 'cv')) saveCv(userId, '', null)
}
export async function changeKind(id: string, kind: DocKind) { const u = await requireUser(); if (isKind(kind)) { forgetCv(u.id, id, kind); setDocKind(u.id, id, kind) } revalidatePath('/', 'layout') }
export async function deleteDoc(id: string) { const u = await requireUser(); forgetCv(u.id, id); removeDoc(u.id, id); revalidatePath('/', 'layout') }

export async function updateProfile(patch: Partial<Profile>) {
  const u = await requireUser()
  const known = Object.fromEntries(Object.entries(patch).filter(([k]) => k in emptyProfile))
  saveProfile(u.id, { ...getProfile(u.id), ...known })
  revalidatePath('/', 'layout')
}
export async function declare(key: string, value: boolean) {
  const u = await requireUser(), p = getProfile(u.id)
  saveProfile(u.id, { ...p, declared: { ...p.declared, [key]: value } })
  revalidatePath('/', 'layout')
}
export async function updateLetter(offerId: string, body: string | null) {
  const u = await requireUser()
  if (offerId && offerId !== 'en' && !offerById(offerId)) throw new Error('Offre inconnue')
  saveLetter(u.id, offerId, body?.slice(0, 20000) ?? null)
  revalidatePath('/', 'layout')
}

export async function updateCv(offerId: string, cv: Cv | null) {
  const u = await requireUser()
  if (offerId && !offerById(offerId)) throw new Error('Offre inconnue')
  if (offerId) dropOfferCvFile(u.id, offerId)
  saveCv(u.id, offerId, cv && cleanCv(cv))
  revalidatePath('/', 'layout')
}

/** Demande une version adaptée. Seules les offres où le candidat est éligible sont concernées. */
export async function askTailoring(offerIds: string[]) {
  const u = await requireUser(), profile = getProfile(u.id)
  if (!aiReady() || !getCvs(u.id)['']) return
  for (const id of offerIds) { const o = offerById(id); if (o && evaluate(o, profile).state === 'eligible') requestProposal(u.id, id) }
  revalidatePath('/', 'layout')
}
/** Le candidat valide la proposition, après l'avoir corrigée s'il le veut. */
export async function acceptProposal(offerId: string, cv: Cv, letter: string) {
  const u = await requireUser()
  if (getProposals(u.id)[offerId]?.status !== 'ready') return
  dropOfferCvFile(u.id, offerId)
  saveCv(u.id, offerId, cleanCv(cv)); saveLetter(u.id, offerId, letter.slice(0, 20000)); dropProposal(u.id, offerId)
  revalidatePath('/', 'layout')
}
export async function rejectProposal(offerId: string) { const u = await requireUser(); dropProposal(u.id, offerId); revalidatePath('/', 'layout') }

export async function sendInput(applicationId: string, input: LiveInput) {
  const u = await requireUser(), unit = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 1
  const ok = input.t === 'click' ? unit(input.x) && unit(input.y) : input.t === 'drag' ? [input.x, input.y, input.x2, input.y2].every(unit)
    : input.t === 'type' ? typeof input.text === 'string' && input.text.length <= 200 : input.t === 'key' ? ['Enter', 'Backspace', 'Tab'].includes(input.key) : input.t === 'scroll' && Math.abs(input.dy) <= 2000
  if (ok) pushInput(u.id, applicationId, input)
}

/** Le serveur revérifie tout : seules les offres ouvertes, éligibles et complètes partent. */
export async function apply(offerIds: string[], mandate: boolean) {
  const u = await requireUser()
  if (!mandate) return
  const profile = getProfile(u.id), docs = listDocs(u.id)
  for (const id of offerIds) {
    const offer = offerById(id)
    if (!offer || offer.status === 'fermee' || evaluate(offer, profile).state !== 'eligible') continue
    if (offer.documents.some(k => k !== 'lettre' && !pickDoc(docs, k, id))) continue
    createApplication(u.id, id)
    dropProposal(u.id, id)
  }
  revalidatePath('/', 'layout')
  redirect('/candidatures')
}

export async function answer(applicationId: string, form: FormData) {
  const u = await requireUser()
  const app = listApplications(u.id).find(a => a.id === applicationId)
  if (!app) return
  for (const ask of app.asks) {
    const value = ask.type === 'question' ? String(form.get(ask.key) ?? '').trim() : ''
    if (ask.type === 'question' && value) saveAnswer(u.id, ask.key, value.slice(0, 2000))
  }
  requeue(u.id, applicationId)
  requeueAnswered(u.id)
  revalidatePath('/', 'layout')
}

/** Envoi incertain : c'est le candidat, après vérification, qui tranche. */
export async function settle(applicationId: string, arrived: boolean) {
  const u = await requireUser()
  settleSubmission(u.id, applicationId, arrived)
  revalidatePath('/', 'layout')
}
