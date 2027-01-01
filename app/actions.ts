'use server'
import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { closeSession, requireUser, signIn, signUp } from '../lib/auth'
import { NAME } from '../lib/brand'
import { readAnswers } from '../lib/answers'
import { profileFrom } from '../lib/landing'
import { readBatch, settlePick } from '../lib/batch'
import { cleanPatch, newPick, unread, type Pick } from '../lib/batch-parts'
import { cleanCv, type Cv } from '../lib/cv'
import { renderCv } from '../lib/render'
import { cleanStyle, type Style } from '../lib/style'
import { directory, dropMailbox, getMailbox, saveMailbox, setMailboxLive, addContact, addDoc, editProfile, getMails, listContacts, offerFor, removeContact, requestRead, saveMail, createApplication, dropOfferFile, listTracks, removeTrack, saveTrack, dropProposal, getCvs, getLetters, pushInput, requestProposal, saveCv, type LiveInput, getProfile, listApplications, listDocs, pickDoc, removeDoc, requeue, requeueAnswered, saveAnswer, saveLetter, saveProfile, setDocInfo, setDocKind, setDocLabel, setDocLang, isSecondCv, getPicks, savePick, dropPicks, finishRead, draftsSent, dropDraft, saveDesign, saveDraft, settleSubmission } from '../lib/db'
import { isHourPath, placeNote } from '../lib/hour-paths'
import { companyKey } from '../lib/contacts'
import { baseMail, cleanMail, fillMail, isEmail, mailFor, mailLines, slotOf } from '../lib/mail'
import { copyChoices, langOf, type Lang, type Mail } from '../lib/mail-parts'
import { checkDrafts, imapProblem } from '../lib/drafts'
import { providerOf, SERVERS } from '../lib/providers'
import { sendVia, serverProblem, smtpProblem } from '../lib/smtp'
import { canApply } from '../lib/ready'
import { learn, letterLanguage, newCv, rejoin } from '../lib/intake'
import { LEARNED } from '../lib/read'
import { groupPages, recognize } from '../lib/recognize'
import { iso, pdfPages, sniff } from '../lib/extract'
import { getLang, getT } from '../lib/lang'
import { aiReady } from '../lib/tailor'
import { DOC_KINDS, emptyProfile, STAGES, type DocKind, type MailMode, type Profile, type Stage, type Track } from '../lib/types'

const MAX = 10 * 1024 * 1024
const isLang = (l: unknown): l is 'fr' | 'en' => l === 'fr' || l === 'en', isDay = (d: unknown): d is string => typeof d === 'string' && (d === '' || !!iso(d))
/** Nom d'une pièce jointe : pas de caractère refusé par un système de fichiers. */
const docLabel = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)
const isKind = (k: unknown): k is DocKind => typeof k === 'string' && k in DOC_KINDS

export async function authenticate(_: string | null, form: FormData): Promise<string | null> {
  const email = String(form.get('email') ?? '').trim().toLowerCase(), password = String(form.get('password') ?? '')
  const q = new URLSearchParams(String(form.get('depart') ?? '')), start = readAnswers(k => q.get(k)), error = form.get('mode') === 'in' ? await signIn(email, password) : await signUp(email, password, p => (start ? profileFrom(start, p) : p))
  if (error) return error
  redirect('/dossier')
}
export async function logout() { await closeSession(); redirect('/') }

export type DropResult = { added: { id: string; name: string; kind: DocKind }[]; refused: { name: string; why: string }[] }
export async function dropFiles(form: FormData): Promise<DropResult> {
  const user = await requireUser()
  const offerId = form.get('offerId') ? String(form.get('offerId')) : null
  if (offerId && !offerFor(user.id, offerId)) throw new Error('Offre inconnue')
  const res: DropResult = { added: [], refused: [] }
  for (const file of form.getAll('files')) {
    if (!(file instanceof File)) continue
    const name = file.name.replace(/[\u0000-\u001f/\\"]/g, '_').slice(-120)
    if (file.size > MAX) { res.refused.push({ name, why: 'plus de 10 Mo' }); continue }
    const data = Buffer.from(await file.arrayBuffer()), mime = sniff(data)
    if (!mime) { res.refused.push({ name, why: 'format non pris en charge (PDF, JPG ou PNG)' }); continue }
    const pages = mime === 'application/pdf' ? await pdfPages(data) : [], text = pages.map(p => p.text).join('\n'), lines = pages.flatMap(p => p.lines)
    const forced = form.get('kind')
    const kind = isKind(forced) ? forced : recognize(name, text).kind
    // Un nouveau fichier pour cette offre remplace la version précédente.
    if (kind === 'cv' && offerId) { dropOfferFile(user.id, offerId, 'cv'); saveCv(user.id, offerId, null) }
    if (kind === 'lettre' && offerId) dropOfferFile(user.id, offerId, 'lettre')
    // Un second CV, dans une autre langue, s'ajoute au premier sans le remplacer.
    const said = form.get('lang'), second = kind === 'cv' && !offerId && isLang(said) && !!pickDoc(listDocs(user.id), 'cv', ''), lang = second ? said : kind !== 'lettre' ? null : isLang(said) ? said : letterLanguage(text)
    if (second) { for (const d of listDocs(user.id)) if (isSecondCv(d) && d.lang === said) removeDoc(user.id, d.id); saveCv(user.id, said, null) }
    // Une seule lettre générale par langue : la nouvelle remplace l'ancienne.
    if (kind === 'lettre' && !offerId && isLang(said)) for (const d of listDocs(user.id)) if (d.kind === 'lettre' && !d.offerId && d.lang === said) removeDoc(user.id, d.id)
    const id = addDoc(user.id, { kind, filename: name, mime, offerId, lang, label: kind === 'perso' ? docLabel(name.replace(/\.[a-z0-9]{2,4}$/i, '')) : null }, data)
    res.added.push({ id, name, kind })
    if (offerId || second) continue
    if (kind === 'cv') newCv(user.id, id)
    // Un CV en texte est lu tout de suite. Le reste passe par l'agent, qui lit aussi les images et sépare les PDF qui réunissent plusieurs pièces.
    const several = !isKind(forced) && pages.length > 1 && (pages.some(p => p.text.trim().length < 40) || groupPages(pages.map(p => p.text)).length > 1)
    if (kind === 'cv' && text.trim() && !several) { requestRead(user.id, id, 'local'); finishRead(id, 'done', learn(user.id, listDocs(user.id).find(d => d.id === id)!, kind, text, lines, false)) }
    else if (!isKind(forced)) requestRead(user.id, id, 'tri')
    else if (LEARNED.includes(kind)) requestRead(user.id, id, 'local')
  }
  revalidatePath('/', 'layout')
  return res
}
/** Quand le CV général change, son contenu est relu depuis le nouveau fichier. */
function forgetCv(userId: string, id: string, kind?: DocKind) {
  const d = listDocs(userId).find(x => x.id === id)
  if (d && isSecondCv(d)) saveCv(userId, d.lang!, null)
  if (d && !d.offerId && ((d.kind === 'cv' && !d.lang) || kind === 'cv')) saveCv(userId, '', null)
}
/** Sans CV générique, celui qui reste prend sa place. */
function promoteCv(userId: string) { const docs = listDocs(userId), d = docs.findLast(isSecondCv); if (d && !pickDoc(docs, 'cv', '')) { saveCv(userId, '', getCvs(userId)[d.lang!] ?? null); saveCv(userId, d.lang!, null); setDocLang(userId, d.id, null) } }
export async function changeKind(id: string, kind: DocKind) { const u = await requireUser(); if (isKind(kind)) { forgetCv(u.id, id, kind); setDocKind(u.id, id, kind); if (kind === 'cv') { setDocLang(u.id, id, null); newCv(u.id, id) } promoteCv(u.id); setDocInfo(u.id, id, null); if (LEARNED.includes(kind)) requestRead(u.id, id, 'local') } revalidatePath('/', 'layout') }
/** Le candidat préfère garder son PDF entier. */
export async function keepWhole(part: string) { const u = await requireUser(); await rejoin(u.id, String(part)); revalidatePath('/', 'layout') }
/** Le candidat nomme son fichier comme il veut : c'est le nom que la compagnie verra. */
export async function renameDoc(id: string, label: string) { const u = await requireUser(), name = docLabel(label); if (name) setDocLabel(u.id, id, name); revalidatePath('/', 'layout') }
export async function deleteDoc(id: string) { const u = await requireUser(); forgetCv(u.id, id); removeDoc(u.id, id); promoteCv(u.id); revalidatePath('/', 'layout') }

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
export async function confirmRead() {
  const u = await requireUser(); editProfile(u.id, p => ({ ...p, sources: {} }))
  for (const d of listDocs(u.id)) if (d.info?.notes) setDocInfo(u.id, d.id, { ...d.info, notes: undefined })
  revalidatePath('/', 'layout')
}
/** Le candidat dit à quoi correspond un nombre d'heures lu dans une pièce. */
export async function sortHour(docId: string, at: number, to: string) {
  const u = await requireUser(), d = listDocs(u.id).find(x => x.id === docId), notes = d?.info?.notes, note = notes?.[Number(at)]
  if (!d || !notes || !note || (to !== 'rien' && !isHourPath(String(to)))) return
  editProfile(u.id, p => placeNote(p, note, to).profile)
  // Deux valeurs pour une même case : en choisir une règle aussi l'autre.
  const next = notes.map((x, i) => (i === Number(at) ? { line: x.line, n: x.n, path: to === 'rien' ? null : to, ok: true } : to !== 'rien' && x.path === to && x.why !== 'somme' ? { ...x, why: undefined, ok: true, ...(x.n !== note.n && { path: null }) } : x))
  setDocInfo(u.id, d.id, { ...d.info, notes: next }); revalidatePath('/', 'layout')
}
export async function readPiece(id: string, ai: boolean) { const u = await requireUser(); if (!ai || aiReady()) requestRead(u.id, id, ai ? 'ai' : 'local'); revalidatePath('/', 'layout') }

/** Retient les cases cochées sur un e-mail dans les deux modèles. Les phrases du candidat n'y changent pas. */
function keepChoices(userId: string, from: Mail, lang: Lang, only?: readonly Lang[]) {
  const p = getProfile(userId), mails = getMails(userId), lines = mailLines(p, lang)
  for (const l of only ?? (['fr', 'en'] as const)) saveMail(userId, slotOf(l), copyChoices(from, lines, baseMail(mails, l), mailLines(p, l), l))
}
export async function updateMail(offerId: string, mail: Mail | null, keep = false) {
  const u = await requireUser(), offer = offerId && offerId !== 'en' ? offerFor(u.id, offerId) : undefined
  if (offerId && offerId !== 'en' && !offer) throw new Error('Offre inconnue')
  const clean = mail && cleanMail(mail, Object.keys(DOC_KINDS))
  saveMail(u.id, offerId, clean)
  if (keep && clean && offer) keepChoices(u.id, clean, langOf(offer.country))
  revalidatePath('/', 'layout')
}
/** Les e-mails changés d'un coup, juste avant de postuler. */
export async function updateMails(mails: Record<string, Mail>, keep = false) {
  const u = await requireUser(), list = Object.entries(mails ?? {}).slice(0, 1000).flatMap(([id, m]) => { const offer = offerFor(u.id, id); return offer?.email ? [{ offer, mail: cleanMail(m, Object.keys(DOC_KINDS)) }] : [] })
  for (const x of list) saveMail(u.id, x.offer.id, x.mail)
  if (keep && list[0]) keepChoices(u.id, list[0].mail, langOf(list[0].offer.country))
  revalidatePath('/', 'layout')
}
/** Ces e-mails suivent de nouveau le modèle. */
export async function resetMails(ids: string[]) { const u = await requireUser(); for (const id of ids.slice(0, 1000).map(String)) if (id && id !== 'en') saveMail(u.id, id, null); revalidatePath('/', 'layout') }

/** Une compagnie saisie par le candidat, ou plusieurs de l'annuaire, avec l'e-mail qu'il vient de composer. */
export async function prepareMails(who: { name: string; code: string; country: string; email: string } | string[], mails: Partial<Record<Lang, Mail>>, opts: { /** Garder ces cases pour la suite. */ keep: boolean; /** Mettre tout de suite les e-mails dans ses brouillons. */ draft: boolean }): Promise<{ error?: string; added: number; drafted: number }> {
  const u = await requireUser(), mine = new Set(listContacts(u.id).map(o => o.email!.toLowerCase())), ids: string[] = [], put = (c: { name: string; code: string; country: string; email: string }) => { ids.push(addContact(u.id, c)); mine.add(c.email.toLowerCase()) }, no = (error: string) => ({ error, added: 0, drafted: 0 })
  if (Array.isArray(who)) {
    const wanted = new Set(who.slice(0, 500))
    for (const c of directory()) if (c.email && c.ask !== 1 && wanted.has(companyKey(c)) && !mine.has(c.email.toLowerCase()) && mine.size < 500 && isEmail(c.email)) put({ name: c.name, code: c.code, country: c.country, email: c.email })
  } else {
    const name = String(who.name).replace(/[\r\n]/g, ' ').trim().slice(0, 100), email = String(who.email).trim()
    if (!name) return no("Il manque le nom de l'opérateur.")
    if (!isEmail(email)) return no("Cette adresse e-mail n'est pas valide.")
    if (mine.has(email.toLowerCase())) return no('Cette adresse est déjà dans ta liste.')
    if (mine.size >= 500) return no('Ta liste est pleine.')
    put({ name, code: /^[A-Z0-9]{2,4}$/.test(who.code) ? who.code : '', country: /^[A-Z]{2}$/.test(who.country) ? who.country : '', email })
  }
  const profile = getProfile(u.id), written = (['fr', 'en'] as const).filter(l => mails?.[l]), clean = Object.fromEntries(written.map(l => [l, cleanMail(mails[l], Object.keys(DOC_KINDS))])) as Partial<Record<Lang, Mail>>
  // D'abord les modèles : un e-mail identique à son modèle continue de le suivre.
  // Un texte écrit pour plusieurs compagnies, avec leur nom entre accolades, est repris en entier. Sinon, seulement les cases.
  if (opts?.keep) for (const l of ['fr', 'en'] as const) { const m = clean[l], from = m ? l : written[0]; if (m && /\{(compagnie|company)\}/.test(m.body)) saveMail(u.id, slotOf(l), m); else if (from) keepChoices(u.id, clean[from]!, from, [l]) }
  for (const id of ids) {
    const offer = offerFor(u.id, id)!, m = clean[langOf(offer.country)], full = m && fillMail(m, profile, offer.airline)
    if (full && JSON.stringify(full) !== JSON.stringify(cleanMail(mailFor(getMails(u.id), offer, profile), Object.keys(DOC_KINDS)))) saveMail(u.id, id, full)
  }
  // Un brouillon ne part pas tout seul : le candidat le relit et l'envoie depuis sa boîte.
  const box = getMailbox(u.id), docs = listDocs(u.id), all = getMails(u.id); let drafted = 0
  if (opts?.draft && box && !box.live) for (const id of ids) if (canApply(offerFor(u.id, id)!, profile, docs, all)) { createApplication(u.id, id, 'draft'); drafted++ }
  revalidatePath('/', 'layout'); return { added: ids.length, drafted }
}
/** Relie la boîte du candidat : le site vérifie qu'il peut y ranger des brouillons. Rien n'est lu, rien n'est envoyé. */
export async function linkMailbox(form: FormData): Promise<string | null> {
  const u = await requireUser(), text = (k: string) => String(form.get(k) ?? '').trim().slice(0, 300)
  const address = text('address').toLowerCase(), provider = providerOf(address), raw = String(form.get('password') ?? '').slice(0, 300)
  if (!isEmail(address) || !provider) return "Cette adresse e-mail n'est pas valide."
  if (provider === 'outlook') return 'Les boîtes Outlook ne sont pas encore prises en charge.'
  if (!raw.trim()) return 'Il manque le mot de passe.'
  const known = SERVERS[provider], imap = known?.imap ?? text('imap').toLowerCase(), host = known?.host ?? (text('host').toLowerCase() || imap.replace(/^imap\./, 'smtp.')), port = known?.port ?? (Number(text('port')) || 465)
  const problem = known ? null : await serverProblem(imap, 993) ?? (text('host') ? await serverProblem(host, port) : null)
  if (problem) return problem
  // Google affiche ses mots de passe d'application avec des espaces, qui n'en font pas partie.
  const box = { address, host, port, imap, login: known ? address : text('login') || address, password: known ? raw.replace(/\s/g, '') : raw }
  try { await checkDrafts({ ...box, live: false }) } catch (e) { return imapProblem(e) }
  saveMailbox(u.id, box)
  revalidatePath('/', 'layout')
  return null
}
/** L'envoi direct ne s'active qu'après un essai réussi, envoyé au candidat lui-même et à personne d'autre. */
export async function setRealMail(live: boolean): Promise<string | null> {
  const u = await requireUser(), box = getMailbox(u.id), p = getProfile(u.id); if (!box) return null
  if (live === true) {
    const problem = SERVERS[providerOf(box.address) ?? 'autre'] ? null : await serverProblem(box.host, box.port); if (problem) return problem
    try { await sendVia(box, { from: { name: `${p.firstName} ${p.lastName}`.trim(), address: box.address }, to: box.address, subject: 'Essai : tes candidatures peuvent partir de cette adresse', body: `Bonjour,\n\nSi tu lis ce message, l'envoi direct fonctionne.\nAucune compagnie n'a reçu d'e-mail.\n\n${NAME}` }) } catch (e) { return smtpProblem(e) }
  }
  setMailboxLive(u.id, live === true); revalidatePath('/', 'layout'); return null
}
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
  // Écrire une lettre pour cette offre remplace le fichier déposé pour elle.
  if (offerId && offerId !== 'en') dropOfferFile(u.id, offerId, 'lettre')
  saveLetter(u.id, offerId, body?.slice(0, 20000) ?? null)
  revalidatePath('/', 'layout')
}

export async function updateCv(offerId: string, cv: Cv | null) {
  const u = await requireUser()
  if (offerId && !offerFor(u.id, offerId)) throw new Error('Offre inconnue')
  if (offerId) dropOfferFile(u.id, offerId, 'cv')
  saveCv(u.id, offerId, cv && cleanCv(cv))
  revalidatePath('/', 'layout')
}

/** Le CV créé ici devient le CV général. Le fichier déposé reste dans le dossier, et revient dès que celui-ci est retiré. */
export async function designCv(style: Style, cv: Cv) {
  const u = await requireUser(), p = getProfile(u.id), next = cleanCv(cv)
  saveDesign(u.id, 'cv', cleanStyle(style)); saveCv(u.id, '', next); saveDraft(u.id, next)
  for (const d of listDocs(u.id)) if (d.made && !d.offerId) removeDoc(u.id, d.id)
  addDoc(u.id, { kind: 'cv', filename: `CV ${`${p.firstName} ${p.lastName}`.trim()}`.trim().replace(/[\/\\:"]/g, ' ') + '.pdf', mime: 'application/pdf', made: true }, await renderCv(u.id, next))
  revalidatePath('/', 'layout')
}
/** Retour au fichier déposé par le candidat. Le style choisi reste en mémoire. */
export async function useOwnCv() { const u = await requireUser(); for (const d of listDocs(u.id)) if (d.made && !d.offerId) removeDoc(u.id, d.id); saveCv(u.id, '', null); revalidatePath('/', 'layout') }
/** Style de la lettre. Sans style propre, elle prend celui du CV. */
export async function designLetter(style: Style | null) { const u = await requireUser(); saveDesign(u.id, 'lettre', style && cleanStyle(style)); revalidatePath('/', 'layout') }

/** Retient les offres cochées. Ce qui a déjà été choisi pour elles est gardé. */
function keepPicks(userId: string, offerIds: string[]) {
  const old = getPicks(userId), ids = [...new Set(offerIds.slice(0, 1000).map(String))], cvs = getCvs(userId), profile = getProfile(userId), docs = listDocs(userId), mails = getMails(userId)
  // Une offre ajoutée plus tard suit le choix déjà fait pour les autres.
  const known = Object.values(old).map(p => p.cv), cv = known.includes('adapte') ? 'adapte' : known.includes('general') ? 'general' : ''
  for (const id of ids) { const o = offerFor(userId, id); if (!old[id] && o && canApply(o, profile, docs, mails)) savePick(userId, id, { ...newPick, cv: cvs[id] ? 'main' : cv }) }
  dropPicks(userId, Object.keys(old).filter(id => !ids.includes(id)))
}
export async function tick(offerIds: string[]) { const u = await requireUser(); keepPicks(u.id, offerIds); revalidatePath('/', 'layout') }
/** Les offres cochées passent à la préparation. */
export async function prepare(offerIds: string[], first?: string) {
  const u = await requireUser(); keepPicks(u.id, offerIds)
  revalidatePath('/', 'layout'); redirect(`/offres/envoi${first ? `?offre=${encodeURIComponent(first)}` : ''}`)
}
/** Un choix du candidat, pour une ou plusieurs compagnies. */
export async function choose(patches: Record<string, Partial<Pick>>) {
  const u = await requireUser(), old = getPicks(u.id)
  for (const [id, patch] of Object.entries(patches ?? {}).slice(0, 1000)) if (old[id]) savePick(u.id, id, { ...old[id], ...cleanPatch(patch) })
  revalidatePath('/', 'layout')
}
export async function unpick(ids: string[]) { const u = await requireUser(); dropPicks(u.id, ids.map(String)); revalidatePath('/', 'layout') }
/** L'IA relit les CV de ces compagnies. Ses modifications remplacent celles du site, et seront toutes à relire. */
export async function askAi(ids: string[]) {
  const u = await requireUser(), old = getPicks(u.id), lang = await getLang(); if (!aiReady()) return
  for (const id of ids.slice(0, 200).map(String)) if (old[id] && offerFor(u.id, id)) { requestProposal(u.id, id, lang); savePick(u.id, id, { ...old[id], cv: 'adapte', taken: {}, texts: {}, seen: false }) }
  revalidatePath('/', 'layout')
}
export async function dropAi(id: string) { const u = await requireUser(), p = getPicks(u.id)[id]; dropProposal(u.id, id); if (p) savePick(u.id, id, { ...p, taken: {}, texts: {} }); revalidatePath('/', 'layout') }

export async function sendInput(applicationId: string, input: LiveInput) {
  const u = await requireUser(), unit = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 1
  const ok = input.t === 'click' ? unit(input.x) && unit(input.y) : input.t === 'drag' ? [input.x, input.y, input.x2, input.y2].every(unit)
    : input.t === 'type' ? typeof input.text === 'string' && input.text.length <= 200 : input.t === 'key' ? ['Enter', 'Backspace', 'Tab'].includes(input.key) : input.t === 'scroll' && Math.abs(input.dy) <= 2000
  if (ok) pushInput(u.id, applicationId, input)
}

/** Le serveur revérifie tout : seules les offres ouvertes, éligibles et complètes partent. */
export async function apply(offerIds: string[], mandate: boolean, mode: MailMode) {
  const u = await requireUser()
  if (!mandate) return
  // La page affichait un autre mode que le réglage actuel : rien ne part sur un malentendu.
  const box = getMailbox(u.id), now: MailMode = !box ? 'test' : box.live ? 'send' : 'draft'
  if (now !== mode) { revalidatePath('/', 'layout'); return 'Le réglage de ta boîte a changé entre-temps. Vérifie, puis renvoie.' }
  for (const x of (await readBatch(u.id, await getT(), offerIds.slice(0, 1000).map(String))).items) {
    if (unread(x)) continue
    settlePick(u.id, x); createApplication(u.id, x.id, x.email ? now : 'test'); dropProposal(u.id, x.id)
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

/** Le candidat a appuyé sur Envoyer dans sa messagerie : ces candidatures passent dans le suivi. */
export async function markSent(ids: string[]) { const u = await requireUser(); if (Array.isArray(ids)) draftsSent(u.id, ids.slice(0, 1000).map(String)); revalidatePath('/', 'layout') }
/** Brouillon jeté ou à refaire : l'offre revient dans la liste. */
export async function redoDraft(id: string) { const u = await requireUser(); dropDraft(u.id, String(id)); revalidatePath('/', 'layout') }

/** Envoi incertain : c'est le candidat, après vérification, qui tranche. */
export async function settle(applicationId: string, arrived: boolean) {
  const u = await requireUser()
  settleSubmission(u.id, applicationId, arrived)
  revalidatePath('/', 'layout')
}

/** Suivi d'une candidature : étape, prochain rendez-vous, notes. Sans identifiant, c'est une candidature faite ailleurs. */
export async function track(t: { id?: string; offerId?: string | null; airline: string; code?: string; title: string; url: string; stage: Stage; next: string; note: string; sentOn: string }) {
  const u = await requireUser(), one = (s: unknown, n: number) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, n)
  if (!Object.hasOwn(STAGES, t.stage) || !isDay(t.next) || !isDay(t.sentOn) || !one(t.airline, 100)) return
  const app = t.id ? listApplications(u.id).find(a => a.id === t.id) : undefined, old = t.id ? listTracks(u.id).find(x => x.id === t.id) : undefined
  if (t.id && !app && !old) return
  const wanted = app?.offerId ?? old?.offerId ?? t.offerId, offer = wanted ? offerFor(u.id, String(wanted)) : undefined, url = one(t.url, 500)
  saveTrack(u.id, {
    id: t.id ?? randomUUID(), offerId: offer?.id ?? old?.offerId ?? null, airline: offer?.airline ?? one(t.airline, 100), code: offer?.code ?? old?.code ?? (/^[A-Z0-9]{2,4}$/.test(t.code ?? '') ? t.code! : one(t.airline, 100).replace(/[^\p{L}]/gu, '').slice(0, 3).toUpperCase()),
    title: offer?.title ?? one(t.title, 150), url: offer?.url ?? (/^https?:\/\//.test(url) ? url : ''), stage: t.stage, next: t.next, note: String(t.note ?? '').slice(0, 5000), sentOn: t.sentOn || new Date().toISOString().slice(0, 10),
  } satisfies Omit<Track, 'history'>)
  revalidatePath('/', 'layout')
}
export async function untrack(id: string) { const u = await requireUser(); removeTrack(u.id, id); revalidatePath('/', 'layout') }

export async function setLanguage(lang: 'fr' | 'en') { if (isLang(lang)) (await cookies()).set('lang', lang, { path: '/', maxAge: 31536000, sameSite: 'lax' }); revalidatePath('/', 'layout') }
