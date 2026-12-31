'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { closeSession, requireUser, signIn, signUp } from '../lib/auth'
import { addDoc, createApplication, getLetters, getProfile, listApplications, listDocs, pickDoc, removeDoc, requeue, requeueAnswered, saveAnswer, saveLetter, saveProfile, setDocKind, settleSubmission } from '../lib/db'
import { evaluate } from '../lib/eligibility'
import { classify, mergeProfile, pdfText, readCv, sniff } from '../lib/extract'
import { offerById } from '../lib/offers'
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
    addDoc(user.id, { kind, filename: name, mime, offerId }, data)
    res.added.push({ name, kind })
    if (kind === 'cv' && !offerId && text) {
      const merged = mergeProfile(getProfile(user.id), readCv(text))
      saveProfile(user.id, merged.profile); res.filled.push(...merged.filled)
    }
    if (kind === 'lettre' && !offerId && text.trim().length > 200 && !getLetters(user.id)['']) saveLetter(user.id, '', text.trim())
  }
  revalidatePath('/', 'layout')
  return res
}
export async function changeKind(id: string, kind: DocKind) { const u = await requireUser(); if (isKind(kind)) setDocKind(u.id, id, kind); revalidatePath('/', 'layout') }
export async function deleteDoc(id: string) { const u = await requireUser(); removeDoc(u.id, id); revalidatePath('/', 'layout') }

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
