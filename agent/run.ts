import type { Page } from 'playwright-core'
import { DOC_KINDS, type Ask, type DocKind } from '../lib/types'
import { plan, type Context, type Field } from './fields'

export type Outcome =
  | { status: 'submitted'; reference: string | null }
  | { status: 'needs_you'; asks: Ask[] }
  | { status: 'failed'; reason: string }
export type Hooks = {
  log(message: string): void
  file(kind: DocKind): { name: string; mimeType: string; buffer: Buffer } | null
  accountReady: boolean
  onAccountReady(): void
  /** Appelé juste avant le clic qui envoie : après lui, on ne rejoue plus jamais seul. */
  onSubmit(started: boolean): void
  /** Confie la page au candidat ; répond vrai dès que la vérification est passée. */
  human(page: Page): Promise<boolean>
}

const MAX_STEPS = 12
const WIDGET = 'iframe[src*="captcha" i], iframe[src*="challenges.cloudflare" i], .g-recaptcha, .h-captcha, .cf-turnstile, [data-captcha]'
const TOKEN = '[name="g-recaptcha-response"], [name="h-captcha-response"], [name="cf-turnstile-response"], [name="captcha-response"]'
const EXPIRED: Ask = { type: 'human', label: 'Le site demande une vérification que toi seul peux faire, et elle a expiré. Relance quand tu es prêt.' }
const SUBMIT = /submit (my )?application|send (my )?application|envoyer (ma|la) candidature|bewerbung (absenden|senden)|enviar (mi )?(candidatura|solicitud)|^submit$|^envoyer$/i
const NEXT = /next|continue|suivant|continuer|weiter|siguiente|create.*account|cr[ée]er.*compte|register|sign ?up|log ?in|sign ?in|connecter|connexion|apply|postuler/i
const DONE = /application (has been )?(received|submitted)|thank you for (applying|your application)|candidature (a bien [ée]t[ée] |bien )?(re[çc]ue|envoy[ée]e|enregistr[ée]e)|bewerbung (ist )?eingegangen/i

/** Relève les champs visibles et leur pose un repère pour les retrouver. */
async function readFields(page: Page): Promise<Field[]> {
  // tsx entoure les fonctions nommées d'un appel à __name, absent dans la page.
  await page.evaluate('globalThis.__name ??= f => f')
  return page.evaluate(() => {
    const seen = new Set<string>(), out: any[] = []
    const txt = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim()
    document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea').forEach((el, i) => {
      if (['hidden', 'submit', 'button', 'reset', 'image'].includes(el.type) || el.disabled) return
      // Un champ invisible est souvent un piège à robots ; les envois de fichiers sont, eux, souvent masqués par le style.
      if (el.type !== 'file' && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return
      const own = txt(el.labels?.[0]) || el.getAttribute('aria-label') || txt(document.getElementById(el.getAttribute('aria-labelledby') ?? '')) || el.getAttribute('placeholder') || el.name || ''
      el.dataset.agent = String(i)
      if (el.type === 'radio') {
        const group = `${el.name}`; if (seen.has(group)) return; seen.add(group)
        const all = [...document.querySelectorAll<HTMLInputElement>(`input[type=radio][name="${CSS.escape(el.name)}"]`)]
        all.forEach((r, n) => { r.dataset.agent = `${i}-${n}` })
        out.push({ id: String(i), type: 'radio', label: txt(el.closest('fieldset')?.querySelector('legend')) || el.name, required: all.some(r => r.required), value: all.find(r => r.checked)?.value ?? '', options: all.map((r, n) => ({ value: String(n), text: txt(r.labels?.[0]) || r.value })) })
        return
      }
      out.push({
        id: String(i), type: el.type, label: own.trim(), required: el.required || el.getAttribute('aria-required') === 'true' || /\*\s*$/.test(own),
        value: el.type === 'checkbox' ? ((el as HTMLInputElement).checked ? 'on' : '') : el.value,
        ...(el instanceof HTMLSelectElement ? { options: [...el.options].map(o => ({ value: o.value, text: txt(o) })) } : {}),
      })
    })
    return out
  })
}

/** Une vérification visible et pas encore validée. Le simple badge reCAPTCHA ne demande rien. */
export async function captchaPending(page: Page) {
  return page.evaluate(([widget, token]) => {
    const seen = [...document.querySelectorAll(widget)].filter(e => !e.closest('.grecaptcha-badge') && e.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) && e.getBoundingClientRect().height > 20)
    return seen.length > 0 && ![...document.querySelectorAll<HTMLInputElement>(token)].some(t => t.value)
  }, [WIDGET, TOKEN])
}

const BUTTONS = 'button, input[type=submit], a[role=button], a.button'
async function button(page: Page, pattern: RegExp) {
  const index = await page.locator(BUTTONS).evaluateAll((all, [source, flags]) => all.findIndex(b => b.checkVisibility({ checkVisibilityCSS: true }) && new RegExp(source, flags).test((b.textContent || (b as HTMLInputElement).value || '').trim())), [pattern.source, pattern.flags])
  return index < 0 ? null : page.locator(BUTTONS).nth(index)
}
const errors = (page: Page) => page.locator('[role=alert], .error, .field-error').allInnerTexts().then(t => t.map(s => s.trim()).filter(Boolean).join(' '))

/** Parcourt un site carrière page par page, de la création du compte à la confirmation. */
export async function runApplication(page: Page, url: string, ctx: Context, h: Hooks): Promise<Outcome> {
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  h.log('Site carrière ouvert')
  let previous = '', submitted = false

  for (let step = 0; step < MAX_STEPS; step++) {
    const body = await page.locator('body').innerText()
    if (DONE.test(body)) {
      const reference = body.match(/(?:reference|référence|ref\.?|referenz)\s*:?\s*([A-Z0-9][A-Z0-9-]{3,})/i)?.[1] ?? null
      h.log(reference ? `Candidature confirmée, référence ${reference}` : 'Candidature confirmée par le site')
      return { status: 'submitted', reference }
    }
    const problem = await errors(page)
    if (submitted) {
      // Un message d'erreur prouve que rien n'est parti. Sans message ni confirmation, on ne sait pas.
      if (!problem && await captchaPending(page)) {
        if (!(await h.human(page))) return { status: 'needs_you', asks: [{ type: 'human', label: "La vérification a expiré pendant l'envoi. Regarde dans ton espace candidat si la candidature est bien arrivée." }] }
        await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
        continue
      }
      if (problem) { h.onSubmit(false); return { status: 'failed', reason: `Le site a refusé l'envoi : ${problem}` } }
      return { status: 'needs_you', asks: [{ type: 'human', label: "Le site n'a pas confirmé l'envoi. Vérifie dans ton espace candidat si la candidature est bien arrivée." }] }
    }

    const fields = await readFields(page)
    const passwords = fields.filter(f => f.type === 'password').length
    if (passwords === 1 && !h.accountReady && step === 0) {
      const signup = page.locator('a').filter({ hasText: /create|register|sign ?up|cr[ée]er|inscri/i }).first()
      if (await signup.count()) { await signup.click(); await page.waitForLoadState('domcontentloaded'); continue }
    }
    if (passwords === 2 && h.accountReady) {
      const login = page.locator('a').filter({ hasText: /log ?in|sign ?in|connect|d[ée]j[àa]/i }).first()
      if (await login.count()) { await login.click(); await page.waitForLoadState('domcontentloaded'); h.log('Compte déjà créé, connexion'); continue }
    }

    const signature = `${page.url()}|${fields.map(f => f.label).join('|')}`
    if (signature === previous) {
      const refused = problem ? [] : await page.locator('input:invalid, select:invalid, textarea:invalid').evaluateAll(all => [...new Set(all.map(e => ((e as HTMLInputElement).labels?.[0]?.textContent ?? '').replace(/\s*\*\s*$/, '').trim()).filter(Boolean))])
      return { status: 'failed', reason: problem ? `Le site bloque cette étape : ${problem}` : refused.length ? `Le site refuse : ${refused.join(', ')}.` : "Le site ne passe pas à l'étape suivante." }
    }
    previous = signature
    const at = page.url()

    const asks: Ask[] = [], sent: string[] = []
    for (const f of fields) {
      const p = plan(f, ctx), el = page.locator(`[data-agent="${f.id}"]`)
      if (p.do === 'ask') asks.push({ type: 'question', key: p.key, label: f.label.replace(/\s*\*\s*$/, ''), ...(f.type === 'checkbox' ? { options: ['Oui', 'Non'] } : f.options ? { options: f.options.filter(o => o.value !== '').map(o => o.text) } : {}) })
      else if (p.do === 'fill') {
        await el.fill(p.value)
        // Un champ en heures entières refuse « 212.5 » sans rien dire. On arrondit vers le bas, jamais vers le haut.
        if (f.type === 'number' && await el.evaluate((x: HTMLInputElement) => x.validity.stepMismatch)) await el.fill(String(Math.floor(Number(p.value))))
      }
      else if (p.do === 'check') await el.check()
      else if (p.do === 'choose') f.type === 'radio' ? await page.locator(`[data-agent="${f.id}-${p.value}"]`).check() : await el.selectOption(p.value)
      else if (p.do === 'file') {
        const file = p.kind === 'autre' ? null : h.file(p.kind)
        if (file) { await el.setInputFiles(file); sent.push(DOC_KINDS[p.kind]) }
        else if (f.required) asks.push({ type: 'document', kind: p.kind, label: f.label.replace(/\s*\*\s*$/, '') })
      }
    }
    if (asks.length) return { status: 'needs_you', asks }

    // Juste avant de continuer : une vérification validée trop tôt expire.
    if (await captchaPending(page)) {
      const final = !!(await button(page, SUBMIT))
      h.log('Vérification demandée par le site')
      if (!(await h.human(page))) return { status: 'needs_you', asks: [EXPIRED] }
      h.log('Vérification faite, reprise')
      // La page a pu avancer seule, ou le candidat cliquer lui-même sur la suite, voire sur l'envoi.
      await page.waitForTimeout(700)
      await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
      if (page.url() !== at) { if (final) { h.onSubmit(true); submitted = true } previous = ''; continue }
    }

    const send = await button(page, SUBMIT), next = send ?? await button(page, NEXT)
    if (!next) return { status: 'failed', reason: "L'agent n'a pas trouvé comment continuer sur cette page." }
    if (send) { h.onSubmit(true); submitted = true }
    await Promise.all([page.waitForLoadState('domcontentloaded'), next.click()])
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})

    if (passwords && !(await errors(page))) {
      h.log(passwords === 2 ? 'Compte candidat créé' : 'Connecté au compte candidat'); h.onAccountReady()
    } else if (sent.length) h.log(`Pièces déposées : ${sent.join(', ')}`)
    else if (fields.length) h.log(`${fields.length} champs remplis`)
  }
  return { status: 'failed', reason: 'Le formulaire est plus long que prévu.' }
}
