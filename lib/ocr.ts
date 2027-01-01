import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { dataDir } from './crypto'
import { pdfRead } from './extract'
import { textLines, type Cell, type Line } from './hours'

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

/** Texte et colonnes d'une pièce : ceux du PDF s'ils existent, sinon lecture de l'image. */
export async function readText(data: Buffer, mime: string): Promise<{ text: string; lines: Line[] }> {
  if (mime === 'application/pdf') { const r = await pdfRead(data); if (r.text.trim().length > 40) return r }
  const images: Buffer[] = []
  if (mime === 'application/pdf') {
    const { getDocumentProxy, renderPageAsImage } = await import('unpdf')
    const pdf = await getDocumentProxy(new Uint8Array(data))
    for (const page of usefulPages(pdf.numPages)) images.push(Buffer.from(await renderPageAsImage(new Uint8Array(data), page, { canvasImport: () => import('@napi-rs/canvas'), scale: 2 })))
  } else images.push(data)
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker(['eng', 'fra'], 1, { langPath: models(), cacheMethod: 'none', gzip: true })
  try {
    const out: string[] = [], lines: Line[] = []
    for (const image of images) {
      const { data: d } = await worker.recognize(image, { rotateAuto: true }, { text: true, blocks: true })
      out.push(d.text)
      const rows = (d.blocks ?? []).flatMap(b => b.paragraphs.flatMap(p => p.lines))
      if (!rows.length) { lines.push(...textLines(d.text)); continue }
      // Un tableau est parfois découpé en blocs : on réunit ce qui est à la même hauteur.
      const merged: { y: number; h: number; words: { x0: number; x1: number; text: string }[] }[] = []
      for (const l of rows) { const y = (l.bbox.y0 + l.bbox.y1) / 2, h = l.bbox.y1 - l.bbox.y0, same = merged.find(m => Math.abs(m.y - y) < Math.min(m.h, h) * .5), words = l.words.map(w => ({ x0: w.bbox.x0, x1: w.bbox.x1, text: w.text })); if (same) same.words.push(...words); else merged.push({ y, h, words }) }
      for (const m of merged.sort((a, b) => a.y - b.y)) { const line: Cell[] = []; for (const w of m.words.sort((a, b) => a.x0 - b.x0)) { const last = line.at(-1); if (last && w.x0 - last.x - last.w < m.h * 1.1) { last.text += ` ${w.text}`; last.w = w.x1 - last.x } else line.push({ x: w.x0, w: w.x1 - w.x0, text: w.text }) } lines.push(line) }
    }
    return { text: out.join('\n'), lines }
  } finally { await worker.terminate() }
}
