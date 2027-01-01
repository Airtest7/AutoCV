import type { Page } from 'playwright-core'
import { closeLive, publishFrame, setStatus, takeInputs, type LiveInput } from '../lib/db'
import { captchaPending } from './run'

const PATIENCE = Number(process.env.LIVE_TIMEOUT_MS) || 15 * 60_000
/** Format d'un téléphone : l'image reste lisible partout. */
export const VIEW = { width: 440, height: 640 }

async function act(page: Page, i: LiveInput) {
  const X = (n: number) => n * VIEW.width, Y = (n: number) => n * VIEW.height
  if (i.t === 'click') await page.mouse.click(X(i.x), Y(i.y))
  else if (i.t === 'drag') { await page.mouse.move(X(i.x), Y(i.y)); await page.mouse.down(); await page.mouse.move(X(i.x2), Y(i.y2), { steps: 20 }); await page.mouse.up() }
  else if (i.t === 'type') await page.keyboard.type(i.text)
  else if (i.t === 'key') await page.keyboard.press(i.key)
  else await page.mouse.wheel(0, i.dy)
}

/** Montre la page au candidat et rejoue ses gestes. C'est lui qui répond à la vérification, jamais l'agent. */
export async function handOver(page: Page, id: string, onWait: (waiting: boolean) => void) {
  const size = page.viewportSize(), until = Date.now() + PATIENCE
  await page.setViewportSize(VIEW)
  await page.locator('[data-captcha], .g-recaptcha, .h-captcha, .cf-turnstile, iframe[src*="captcha" i], iframe[src*="challenges.cloudflare" i]').first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {})
  publishFrame(id, await page.screenshot({ type: 'jpeg', quality: 70 }))
  setStatus(id, 'needs_you', { asks: [{ type: 'live', label: 'Une vérification à faire, et l’agent termine.' }] })
  onWait(true)
  try {
    while (Date.now() < until) {
      for (const i of takeInputs(id)) await act(page, i)
      // La page peut changer pendant la vérification : on réessaie au tour suivant.
      const pending = await captchaPending(page).catch(() => true)
      if (!pending) return true
      const frame = await page.screenshot({ type: 'jpeg', quality: 70 }).catch(() => null)
      if (frame) publishFrame(id, frame)
      await page.waitForTimeout(350)
    }
    return false
  } finally {
    closeLive(id); onWait(false); setStatus(id, 'running')
    if (size) await page.setViewportSize(size).catch(() => {})
  }
}
