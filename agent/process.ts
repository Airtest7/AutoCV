import type { Browser } from 'playwright-core'
import { getAnswers, getLetters, getProfile, listDocs, logEvent, markAccountReady, markSubmitStarted, pickDoc, readDoc, setStatus, siteAccount, type Job } from '../lib/db'
import { letterFor } from '../lib/letter'
import { offerById } from '../lib/offers'
import { letterPdf } from './letter-pdf'
import { runApplication } from './run'

/** Cette version n'envoie rien aux compagnies : tout part vers le site carrière de test. */
const target = (offerId: string) => `${process.env.TESTSITE_URL || 'http://localhost:4100'}/${offerId}`

export async function processJob(browser: Browser, job: Job) {
  const offer = offerById(job.offerId)
  if (!offer) return setStatus(job.id, 'failed')
  const url = target(offer.id), site = `${new URL(url).host}/${offer.id}`
  const profile = getProfile(job.userId), docs = listDocs(job.userId), letters = getLetters(job.userId)
  const letter = letterFor(letters, offer, profile)
  const pdf = await letterPdf(letter)
  const account = siteAccount(job.userId, site, profile.email)
  const context = await browser.newContext({ locale: 'fr-FR' })
  context.setDefaultTimeout(15000)
  let sending = false
  try {
    const out = await runApplication(await context.newPage(), url, { profile, login: account.login, password: account.password, letter, answers: getAnswers(job.userId) }, {
      log: m => logEvent(job.id, m),
      accountReady: account.ready,
      onAccountReady: () => markAccountReady(job.userId, site),
      onSubmit: started => { sending = started; markSubmitStarted(job.id, started) },
      file: kind => {
        if (kind === 'lettre') return { name: 'lettre-de-motivation.pdf', mimeType: 'application/pdf', buffer: pdf }
        const doc = pickDoc(docs, kind, offer.id), found = doc && readDoc(job.userId, doc.id)
        return found ? { name: found.doc.filename, mimeType: found.doc.mime, buffer: found.data } : null
      },
    })
    if (out.status === 'submitted') setStatus(job.id, 'submitted', { reference: out.reference })
    else if (out.status === 'needs_you') { logEvent(job.id, "L'agent attend ta réponse"); setStatus(job.id, 'needs_you', { asks: out.asks }) }
    else { logEvent(job.id, out.reason); setStatus(job.id, 'failed') }
  } catch (e) {
    console.error(job.id, e)
    logEvent(job.id, "Le site n'a pas répondu comme prévu")
    if (sending) setStatus(job.id, 'needs_you', { asks: [{ type: 'human', label: "Le site a cessé de répondre pendant l'envoi. Vérifie dans ton espace candidat si la candidature est bien arrivée." }] })
    else setStatus(job.id, 'failed')
  } finally { await context.close() }
}
