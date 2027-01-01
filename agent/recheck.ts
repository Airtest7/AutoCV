import type { Browser } from 'playwright-core'
import type { Get } from '../lib/ats'
import { openCall } from '../lib/contacts'
import { dropPosting, listPostings, revivePosting, secondChance, tidyPosting } from '../lib/db'
import { BOARD, JUDGED, isFactory, isHiring, isOpening, isSchool } from '../lib/judge'
import { plainText, sift } from '../lib/posting'
import type { Offer } from '../lib/types'
import { draw, get } from './web'

/** Pourquoi cette page n'est pas une offre, ou null si elle en est une. Une annonce au titre précis garde le bénéfice du doute. */
export function refusal(o: Offer, html: string): string | null {
  const text = plainText(html)
  if (isFactory(o.titleEn || o.title, text, o.url)) return 'usine'
  if (isSchool(text)) return 'école'
  if (!o.live?.open) return isOpening(text) ? null : 'ne recrute pas'
  if (openCall(html, o.url) === 'ferme') return 'candidatures fermées'
  return isHiring(text) ? null : 'ne recrute pas'
}
/** Relit une fois les pages sans date rangées ou écartées par un tri plus ancien. Une page illisible garde sa place. */
export async function recheckPages(browser: Browser | null, opt: { read?: Get; log?: (s: string) => void } = {}): Promise<{ read: number; dropped: number; revived: number }> {
  const read = opt.read ?? get, undated = (o: Offer) => (o.live?.open || !o.live?.posted) && !BOARD.test(o.url), out = { read: 0, dropped: 0, revived: 0 }, say = (what: string, o: Offer) => opt.log?.(`${what} : ${o.airline}, ${o.titleEn || o.title}, ${o.url}`)
  const todo = [...listPostings().filter(o => undated(o) && (o.live?.judged ?? 0) < JUDGED).map(o => ({ o, gone: false })), ...secondChance(JUDGED).filter(undated).map(o => ({ o: sift(o)!, gone: true }))]
  const one = async ({ o, gone }: { o: Offer; gone: boolean }) => {
    const seen = { ...o, live: { ...o.live!, judged: JUDGED } }, drop = (why: string) => { tidyPosting(seen); if (gone) return; dropPosting(o.id); out.dropped++; say(`Retirée (${why})`, o) }
    let r = await read(o.url).catch(() => null)
    if (r && (r.status === 404 || r.status === 410)) return drop('page disparue')
    if (!r || r.status >= 400 || plainText(r.body).length < 400 || refusal(o, r.body)) r = (await draw(browser, o.url).catch(() => null)) ?? r
    if (!r || r.status >= 400 || plainText(r.body).length < 400) { if (gone) tidyPosting(seen); return }
    out.read++; const why = refusal(o, r.body); if (why) return drop(why)
    if (gone) { revivePosting(seen); out.revived++; say('Remise', o) } else tidyPosting(seen)
  }
  await Promise.all(Array.from({ length: 6 }, async () => { for (let x; (x = todo.shift());) await one(x).catch(() => {}) }))
  return out
}
