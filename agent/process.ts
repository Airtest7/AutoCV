import type { Browser } from 'playwright-core'
import { getAnswers, getCvs, getMailbox, getMails, keepSent, offerFor, getLetters, getProfile, listDocs, logEvent, markAccountReady, markSubmitStarted, pickDoc, pickLetter, readDoc, requeue, setMailboxLive, setStatus, siteAccount, type Job } from '../lib/db'
import { letterFor, letterLang } from '../lib/letter'
import { MAIL_BYTES, mailFor } from '../lib/mail'
import { cvPdf, letterPdf } from '../lib/pdf'
import { handOver } from './live'
import type { Attachment } from '../lib/smtp'
import { deliver, waitTurn } from './mail'
import { runApplication } from './run'
import { DOC_KINDS, type DocKind, type Offer } from '../lib/types'

/** Les formulaires partent tous vers le site carrière de test. */
const target = (offerId: string) => `${process.env.TESTSITE_URL || 'http://localhost:4100'}/${offerId}`

/** Pièces d'une candidature. Pour une offre : fichier déposé exprès, sinon version adaptée, sinon dossier général. */
async function pieces(userId: string, offer: Offer) {
  const profile = getProfile(userId), docs = listDocs(userId), letters = getLetters(userId), letter = letterFor(letters, offer, profile), pdf = await letterPdf(letter)
  const version = getCvs(userId)[offer.id], ownCv = version && await cvPdf(version, profile)
  const file = (kind: DocKind) => {
    if (kind === 'lettre') {
      const own = pickLetter(docs, letters, offer.id, letterLang(offer)), found = own && readDoc(userId, own.id)
      return found ? { name: found.doc.filename, mimeType: found.doc.mime, buffer: found.data } : { name: 'lettre-de-motivation.pdf', mimeType: 'application/pdf', buffer: pdf }
    }
    if (kind === 'cv' && ownCv) return { name: 'cv.pdf', mimeType: 'application/pdf', buffer: ownCv }
    const doc = pickDoc(docs, kind, offer.id), found = doc && readDoc(userId, doc.id)
    return found ? { name: found.doc.filename, mimeType: found.doc.mime, buffer: found.data } : null
  }
  return { profile, letter, file }
}

async function processMail(job: Job, offer: Offer) {
  const { profile, file } = await pieces(job.userId, offer), mail = mailFor(getMails(job.userId), offer, profile)
  const files: Attachment[] = [], missing: DocKind[] = []
  for (const kind of mail.docs) { const f = file(kind); if (f) files.push({ filename: f.name, contentType: f.mimeType, content: f.buffer }); else missing.push(kind) }
  const stop = (label: string) => { logEvent(job.id, "L'agent attend ta réponse"); setStatus(job.id, 'needs_you', { asks: [{ type: 'human', label }] }) }
  if (missing.length) { logEvent(job.id, "L'agent attend ta réponse"); return setStatus(job.id, 'needs_you', { asks: missing.map(kind => ({ type: 'document', kind, label: DOC_KINDS[kind] })) }) }
  if (files.reduce((n, f) => n + f.content.length, 0) > MAIL_BYTES) return stop('Les pièces jointes dépassent 15 Mo. Retires-en, ou dépose des fichiers plus légers, puis relance.')
  logEvent(job.id, `E-mail prêt pour ${offer.email}, ${files.length} ${files.length > 1 ? 'pièces jointes' : 'pièce jointe'}`)
  // Un envoi réel sans boîte active s'arrête : il ne part ni ailleurs, ni en test.
  const ready = () => { const b = getMailbox(job.userId); return b?.live ? b : null }
  const off = () => stop('Les envois réels sont coupés. Active-les dans « Ma boîte », puis reprends.')
  if (job.real) { if (!ready()) return off(); await waitTurn(job.userId) }
  const box = job.real ? ready() : null
  if (job.real && !box) return off()
  const from = box?.address ?? profile.email
  let sending = false
  try {
    sending = true; markSubmitStarted(job.id, true)
    await deliver({ name: `${profile.firstName} ${profile.lastName}`.trim(), to: offer.email!, replyTo: from, subject: mail.subject, body: mail.body, files }, box)
    keepSent(job.id, { to: offer.email!, replyTo: from, subject: mail.subject, body: mail.body, files: files.map(f => f.filename) })
    logEvent(job.id, box ? `E-mail envoyé depuis ${from}` : 'E-mail envoyé à la boîte de test'); setStatus(job.id, 'submitted')
  } catch (e) {
    console.error(job.id, (e as Error).message)
    const code = (e as { code?: string; responseCode?: number })
    if (box && code.code === 'EAUTH') { setMailboxLive(job.userId, false); markSubmitStarted(job.id, false); return stop("Ta boîte refuse le mot de passe enregistré. Relie-la à nouveau dans « Ma boîte », puis reprends.") }
    // Connexion impossible ou refus net du serveur : rien n'est parti, on peut relancer sans risque de doublon.
    if (code.responseCode || ['ECONNECTION', 'ECONNREFUSED', 'EDNS', 'EENVELOPE', 'EAUTH', 'ESOCKET'].includes(code.code ?? '')) { markSubmitStarted(job.id, false); logEvent(job.id, `L'e-mail n'est pas parti${code.responseCode ? ` : refusé par le serveur (code ${code.responseCode})` : ''}`); setStatus(job.id, 'failed') }
    else if (sending) setStatus(job.id, 'needs_you', { asks: [{ type: 'human', label: "La connexion s'est coupée pendant l'envoi de l'e-mail. Il est peut-être arrivé." }] })
  }
}

export async function processJob(browser: Browser, job: Job, onWait: (waiting: boolean) => void = () => {}) {
  const offer = offerFor(job.userId, job.offerId)
  if (!offer) return setStatus(job.id, 'failed')
  if (offer.email) return processMail(job, offer)
  const url = target(offer.id), site = `${new URL(url).host}/${offer.id}`
  const { profile, letter, file } = await pieces(job.userId, offer)
  const account = siteAccount(job.userId, site, profile.email)
  const answers = getAnswers(job.userId)
  const context = await browser.newContext({ locale: 'fr-FR' })
  context.setDefaultTimeout(15000)
  let sending = false
  try {
    const out = await runApplication(await context.newPage(), url, { profile, login: account.login, password: account.password, letter, answers }, {
      log: m => logEvent(job.id, m),
      accountReady: account.ready,
      onAccountReady: () => markAccountReady(job.userId, site),
      onSubmit: started => { sending = started; markSubmitStarted(job.id, started) },
      human: page => handOver(page, job.id, onWait),
      file,
    })
    if (out.status === 'submitted') setStatus(job.id, 'submitted', { reference: out.reference })
    else if (out.status === 'needs_you') {
      logEvent(job.id, "L'agent attend ta réponse")
      setStatus(job.id, 'needs_you', { asks: out.asks })
      // La réponse a pu arriver pendant ce temps, pour une autre compagnie.
      const now = getAnswers(job.userId)
      if (out.asks.every(a => a.type === 'question' && !(a.key in answers) && a.key in now)) requeue(job.userId, job.id)
    }
    else { logEvent(job.id, out.reason); setStatus(job.id, 'failed') }
  } catch (e) {
    console.error(job.id, e)
    logEvent(job.id, "Le site n'a pas répondu comme prévu")
    if (sending) setStatus(job.id, 'needs_you', { asks: [{ type: 'human', label: "Le site a cessé de répondre pendant l'envoi. Vérifie dans ton espace candidat si la candidature est bien arrivée." }] })
    else setStatus(job.id, 'failed')
  } finally { await context.close() }
}
