'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { closeSession, requireUser, signIn, signUp } from '../lib/auth'
import { cleanCv, parseCv, type Cv } from '../lib/cv'
import { dropMailbox, getMailbox, saveMailbox, setMailboxLive, addContact, addDoc, editProfile, getMails, listContacts, offerFor, removeContact, requestRead, saveMail, createApplication, dropOfferCvFile, dropProposal, getCvs, getLetters, getProposals, pushInput, requestProposal, saveCv, type LiveInput, getProfile, listApplications, listDocs, pickDoc, removeDoc, requeue, requeueAnswered, saveAnswer, saveLetter, saveProfile, setDocKind, settleSubmission } from '../lib/db'
import { evaluate } from '../lib/eligibility'
import { cleanMail, isEmail, type Mail } from '../lib/mail'
import { providerOf, SERVERS } from '../lib/providers'
import { sendVia, serverProblem, smtpProblem } from '../lib/smtp'
import { canApply } from '../lib/ready'
import { READABLE } from '../lib/read'
import { classify, mergeProfile, pdfText, readCv, sniff } from '../lib/extract'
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

export type DropResult = { added: { name: string; kind: DocKind }[]; refused: { name: string; why: string }[]; filled: string[]; reading: number }
export async function dropFiles(form: FormData): Promise<DropResult> {
  const user = await requireUser()
  const offerId = form.get('offerId') ? String(form.get('offerId')) : null
  if (offerId && !offerFor(user.id, offerId)) throw new Error('Offre inconnue')
  const res: DropResult = { added: [], refused: [], filled: [], reading: 0 }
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
    const id = addDoc(user.id, { kind, filename: name, mime, offerId }, data)
    res.added.push({ name, kind })
    if (kind === 'cv' && !offerId) saveCv(user.id, '', null)
    if (kind === 'cv' && !offerId && text) {
      const profile = editProfile(user.id, p => { const m = mergeProfile(p, readCv(text), { name, kind }); res.filled.push(...m.filled); return m.profile })
      saveCv(user.id, '', parseCv(text, profile))
    } else if (!offerId && (READABLE.includes(kind) || (kind === 'autre' && !text))) { requestRead(user.id, id, 'local'); res.reading++ }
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

/** Chaque champ est enregistré seul, par son chemin (« hours.mep.pic ») : une lecture en cours n'est pas écrasée. */
export async function updateProfile(patch: Record<string, unknown>) {
  const u = await requireUser()
  editProfile(u.id, p => {
    const next = structuredClone(p) as Profile & Record<string, any>
    for (const [path, value] of Object.entries(patch)) {
      const keys = path.split('.')
      if (keys[0] === 'sources' || !Object.hasOwn(emptyProfile, keys[0]) || keys.length > 3 || !keys.every(k => /^\w+$/.test(k) && k !== '__proto__')) continue
      const last = keys.pop()!, to = keys.reduce<any>((o, k) => (o[k] ??= {}), next)
      if (value === null && keys.length && keys[0] !== 'medical') delete to[last]; else to[last] = value
      // Une valeur corrigée à la main n'est plus « lue dans une pièce ».
      for (const s of Object.keys(next.sources)) if (s === path || s.startsWith(`${path}.`)) delete next.sources[s]
    }
    return next
  })
  revalidatePath('/', 'layout')
}
/** Le candidat a relu ce qui a été lu dans ses pièces : ces valeurs deviennent les siennes. */
export async function confirmRead() { const u = await requireUser(); editProfile(u.id, p => ({ ...p, sources: {} })); revalidatePath('/', 'layout') }
export async function readPiece(id: string, ai: boolean) { const u = await requireUser(); if (!ai || aiReady()) requestRead(u.id, id, ai ? 'ai' : 'local'); revalidatePath('/', 'layout') }

export async function updateMail(offerId: string, mail: Mail | null) {
  const u = await requireUser()
  if (offerId && offerId !== 'en' && !offerFor(u.id, offerId)) throw new Error('Offre inconnue')
  saveMail(u.id, offerId, mail && cleanMail(mail, Object.keys(DOC_KINDS)))
  revalidatePath('/', 'layout')
}
export async function addOperator(c: { name: string; code: string; country: string; email: string }): Promise<string | null> {
  const u = await requireUser(), name = String(c.name).replace(/[\r\n]/g, ' ').trim().slice(0, 100), email = String(c.email).trim()
  if (!name) return "Il manque le nom de l'opérateur."
  if (!isEmail(email)) return "Cette adresse e-mail n'est pas valide."
  if (listContacts(u.id).some(o => o.email!.toLowerCase() === email.toLowerCase())) return 'Cette adresse est déjà dans ta liste.'
  if (listContacts(u.id).length >= 500) return 'Ta liste est pleine.'
  addContact(u.id, { name, code: /^[A-Z0-9]{2,4}$/.test(c.code) ? c.code : '', country: /^[A-Z]{2}$/.test(c.country) ? c.country : '', email })
  revalidatePath('/', 'layout')
  return null
}
/** Relie la boîte du candidat après un essai réussi, envoyé à lui-même et à personne d'autre. */
export async function linkMailbox(form: FormData): Promise<string | null> {
  const u = await requireUser(), text = (k: string) => String(form.get(k) ?? '').trim().slice(0, 300)
  const address = text('address').toLowerCase(), provider = providerOf(address), raw = String(form.get('password') ?? '').slice(0, 300)
  if (!isEmail(address) || !provider) return "Cette adresse e-mail n'est pas valide."
  if (provider === 'outlook') return 'Les boîtes Outlook ne sont pas encore prises en charge.'
  if (!raw.trim()) return 'Il manque le mot de passe.'
  const known = SERVERS[provider], host = known?.host ?? text('host').toLowerCase(), port = known?.port ?? Number(text('port'))
  const problem = known ? null : await serverProblem(host, port)
  if (problem) return problem
  // Google affiche ses mots de passe d'application avec des espaces, qui n'en font pas partie.
  const box = { address, host, port, login: known ? address : text('login') || address, password: known ? raw.replace(/\s/g, '') : raw }, p = getProfile(u.id)
  try { await sendVia(box, { from: { name: `${p.firstName} ${p.lastName}`.trim(), address }, to: address, subject: 'Essai : ta boîte est reliée', body: "Bonjour,\n\nSi tu lis ce message, tes candidatures peuvent partir de cette adresse.\nAucun opérateur n'a reçu d'e-mail. Les envois réels restent coupés tant que tu ne les actives pas.\n\nAuto CV pilote" }) }
  catch (e) { return smtpProblem(e) }
  saveMailbox(u.id, box)
  revalidatePath('/', 'layout')
  return null
}
export async function setRealMail(live: boolean) { const u = await requireUser(); setMailboxLive(u.id, live === true); revalidatePath('/', 'layout') }
export async function unlinkMailbox() { const u = await requireUser(); dropMailbox(u.id); revalidatePath('/', 'layout') }

export async function dropOperator(offerId: string) { const u = await requireUser(); removeContact(u.id, offerId); revalidatePath('/', 'layout') }

export async function declare(key: string, value: boolean) {
  const u = await requireUser()
  editProfile(u.id, p => ({ ...p, declared: { ...p.declared, [key]: value } }))
  revalidatePath('/', 'layout')
}
export async function updateLetter(offerId: string, body: string | null) {
  const u = await requireUser()
  if (offerId && offerId !== 'en' && !offerFor(u.id, offerId)) throw new Error('Offre inconnue')
  saveLetter(u.id, offerId, body?.slice(0, 20000) ?? null)
  revalidatePath('/', 'layout')
}

export async function updateCv(offerId: string, cv: Cv | null) {
  const u = await requireUser()
  if (offerId && !offerFor(u.id, offerId)) throw new Error('Offre inconnue')
  if (offerId) dropOfferCvFile(u.id, offerId)
  saveCv(u.id, offerId, cv && cleanCv(cv))
  revalidatePath('/', 'layout')
}

/** Demande une version adaptée. Seules les offres où le candidat est éligible sont concernées. */
export async function askTailoring(offerIds: string[]) {
  const u = await requireUser(), profile = getProfile(u.id)
  if (!aiReady() || !getCvs(u.id)['']) return
  for (const id of offerIds) { const o = offerFor(u.id, id); if (o && evaluate(o, profile).state === 'eligible') requestProposal(u.id, id) }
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
export async function apply(offerIds: string[], mandate: boolean, real: boolean) {
  const u = await requireUser()
  if (!mandate) return
  // La page affichait un autre mode que le réglage actuel : rien ne part sur un malentendu.
  const live = !!getMailbox(u.id)?.live
  if (live !== real) { revalidatePath('/', 'layout'); return 'Le réglage de ta boîte a changé entre-temps. Vérifie, puis renvoie.' }
  const profile = getProfile(u.id), docs = listDocs(u.id), mails = getMails(u.id)
  for (const id of offerIds) {
    const offer = offerFor(u.id, id)
    if (!offer || !canApply(offer, profile, docs, mails)) continue
    createApplication(u.id, id, live && !!offer.email)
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
