import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { cpSync, existsSync, mkdirSync } from 'node:fs'
import type { Scheduler } from 'tesseract.js'
import { dataDir } from './crypto'
import { pdfPages } from './extract'
import { textLines, type Cell, type Line } from './hours'
import { orientation, upright } from './photo'

const require = createRequire(import.meta.url)
/** Les modèles de langue sont livrés avec le projet : rien n'est téléchargé, aucune image ne quitte la machine. */
function models() {
  const dir = join(dataDir(), 'ocr'); mkdirSync(dir, { recursive: true })
  for (const lang of ['eng', 'fra']) {
    const to = join(dir, `${lang}.traineddata.gz`)
    if (!existsSync(to)) cpSync(join(dirname(require.resolve(`@tesseract.js-data/${lang}/package.json`)), '4.0.0_best_int', `${lang}.traineddata.gz`), to)
  }
  return dir
}

/** Pages utiles d'un long document : le début, et la fin où se trouvent les totaux d'un carnet. */
export const usefulPages = (n: number) => [...new Set([1, 2, n - 1, n])].filter(i => i >= 1 && i <= n).sort((a, b) => a - b)

/** Pages d'un PDF en images. */
export async function pageImages(data: Buffer, pages: number[], scale = 2): Promise<Buffer[]> {
  const { getDocumentProxy, renderPageAsImage } = await import('unpdf'), count = (await getDocumentProxy(new Uint8Array(data))).numPages, out: Buffer[] = []
  for (const page of pages) if (page >= 1 && page <= count) out.push(Buffer.from(await renderPageAsImage(new Uint8Array(data), page, { canvasImport: () => import('@napi-rs/canvas'), scale })))
  return out
}

// Deux lecteurs restent prêts entre deux pièces : les charger prend plus de temps que lire une page. Ils s'arrêtent après une minute sans travail.
let pool: Promise<Scheduler> | null = null, rest: NodeJS.Timeout | undefined, jobs = 0
function readers() {
  return pool ??= (async () => {
    const { createScheduler, createWorker } = await import('tesseract.js'), s = createScheduler(), langPath = models()
    for (const w of await Promise.all([0, 1].map(() => createWorker(['eng', 'fra'], 1, { langPath, cacheMethod: 'none', gzip: true })))) {
      // Texte épars : par défaut, la lecture prend toute la page pour un seul paragraphe, perd titres et tableaux, et se trompe sur une photo couchée.
      await w.setParameters({ tessedit_pageseg_mode: '11' as never }); s.addWorker(w)
    }
    return s
  })().catch(e => { pool = null; throw e })
}
export async function stopReaders() { clearTimeout(rest); const p = pool; pool = null; if (p) await (await p).terminate() }

export type Page = { text: string; lines: Line[]; /** Lue sur une image. */ ocr: boolean; /** Confiance moyenne des mots, de 0 à 100. */ sure: number }
async function look(image: Buffer): Promise<Page> {
  clearTimeout(rest); jobs++
  try {
    const { data: d } = await (await readers()).addJob('recognize', image, { rotateAuto: true }, { text: true, blocks: true })
    const rows = (d.blocks ?? []).flatMap(b => b.paragraphs.flatMap(p => p.lines)), words = rows.flatMap(l => l.words).filter(w => /[\p{L}\d]{3}/u.test(w.text)), lines: Line[] = []
    // Un tableau est parfois découpé en blocs : on réunit ce qui est à la même hauteur.
    const merged: { y: number; h: number; words: { x0: number; x1: number; text: string }[] }[] = []
    for (const l of rows) { const y = (l.bbox.y0 + l.bbox.y1) / 2, h = l.bbox.y1 - l.bbox.y0, same = merged.find(m => Math.abs(m.y - y) < Math.min(m.h, h) * .5), words = l.words.map(w => ({ x0: w.bbox.x0, x1: w.bbox.x1, text: w.text })); if (same) same.words.push(...words); else merged.push({ y, h, words }) }
    for (const m of merged.sort((a, b) => a.y - b.y)) { const line: Cell[] = []; for (const w of m.words.sort((a, b) => a.x0 - b.x0)) { const last = line.at(-1); if (last && w.x0 - last.x - last.w < m.h * 1.1) { last.text += ` ${w.text}`; last.w = w.x1 - last.x } else line.push({ x: w.x0, w: w.x1 - w.x0, text: w.text, y: -m.y, s: m.h }) } lines.push(line) }
    // Peu de mots : ce n'est pas une page lue, même si chacun paraît sûr.
    return { text: rows.length ? lines.map(l => l.map(c => c.text).join(' ')).join('\n') : d.text, lines: rows.length ? lines : textLines(d.text), ocr: true, sure: words.length ? words.reduce((n, w) => n + w.confidence, 0) / words.length * Math.min(1, words.length / 6) : 0 }
  } finally { if (!--jobs) { rest = setTimeout(() => void stopReaders(), 60_000); rest.unref() } }
}
/** Lit une image. Une photo prise de côté ou à l'envers est remise droite avant la lecture. */
async function readImage(data: Buffer): Promise<Page> {
  const first = await look(await upright(data, orientation(data), 2600))
  if (first.sure >= 55) return first
  const turned = await Promise.all([6, 8, 3].map(async turn => ({ turn, page: await look(await upright(data, orientation(data), 1300, turn)) }))), best = turned.sort((a, b) => b.page.sure - a.page.sure)[0]
  return best.page.sure > first.sure + 12 ? look(await upright(data, orientation(data), 2600, best.turn)) : first
}

/** Au-delà, c'est un carnet ou un manuel : on ne lit que les pages utiles et on ne cherche pas plusieurs pièces dedans. */
export const MAX_PAGES = 12
/** Chaque page d'une pièce : son propre texte s'il existe, sinon celui lu sur l'image. */
export async function readPages(data: Buffer, mime: string): Promise<Page[]> {
  if (mime !== 'application/pdf') return [await readImage(data)]
  const pages: Page[] = (await pdfPages(data)).map(p => ({ ...p, ocr: false, sure: 100 })), n = pages.length, blank = pages.flatMap((p, i) => (p.text.trim().length < 40 ? [i + 1] : []))
  const scan = n <= MAX_PAGES ? blank : blank.length === n ? usefulPages(n) : []
  // Deux images à la fois : une page rendue pèse plusieurs mégaoctets.
  for (let i = 0; i < scan.length; i += 2) await Promise.all(scan.slice(i, i + 2).map(async page => { const [image] = await pageImages(data, [page]); if (image) pages[page - 1] = await readImage(image) }))
  return pages
}
