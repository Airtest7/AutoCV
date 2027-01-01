import type { Browser } from 'playwright-core'
import type { Get } from '../lib/ats'
import { openCall } from '../lib/contacts'
import { dropPosting, listPostings, tidyPosting } from '../lib/db'
import { BOARD, JUDGED, isFactory, isHiring, isSchool } from '../lib/judge'
import { plainText } from '../lib/posting'
import type { Offer } from '../lib/types'
import { draw, get } from './web'

/** Pourquoi cette page n'est pas une offre, ou null si elle en est une. */
export function refusal(o: Offer, html: string): string | null {
  const text = plainText(html)
  if (isFactory(o.titleEn || o.title, text)) return 'usine'
  if (isSchool(text)) return 'école'
  if (o.live?.open && openCall(html, o.url) === 'ferme') return 'candidatures fermées'
  if ((text.match(/pilot|piloto|first officer|flight ?crew|copilot|cockpit|captain|commandant/gi) ?? []).length < 2) return 'ne parle pas de pilotes'
  return isHiring(text) ? null : 'ne recrute pas'
}
/** Relit une fois les pages sans date rangées avant ce tri. Une page illisible garde sa place. */
export async function recheckPages(browser: Browser | null, opt: { read?: Get; log?: (s: string) => void } = {}): Promise<{ read: number; dropped: number }> {
  const read = opt.read ?? get, todo = listPostings().filter(o => (o.live?.open || !o.live?.posted) && !BOARD.test(o.url) && (o.live?.judged ?? 0) < JUDGED), out = { read: 0, dropped: 0 }
  const one = async (o: Offer) => {
    let r = await read(o.url).catch(() => null)
    if (r && (r.status === 404 || r.status === 410)) { dropPosting(o.id); out.dropped++; opt.log?.(`Retirée (page disparue) : ${o.airline}, ${o.titleEn || o.title}, ${o.url}`); return }
    if (!r || r.status >= 400 || plainText(r.body).length < 400 || refusal(o, r.body)) r = (await draw(browser, o.url).catch(() => null)) ?? r
    if (!r || r.status >= 400 || plainText(r.body).length < 400) return
    out.read++; const why = refusal(o, r.body)
    if (why) { dropPosting(o.id); out.dropped++; opt.log?.(`Retirée (${why}) : ${o.airline}, ${o.titleEn || o.title}, ${o.url}`) } else tidyPosting({ ...o, live: { ...o.live!, judged: JUDGED } })
  }
  const queue = [...todo]; await Promise.all(Array.from({ length: 6 }, async () => { for (let o; (o = queue.shift());) await one(o).catch(() => {}) }))
  return out
}
