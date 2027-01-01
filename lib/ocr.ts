import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { dataDir } from './crypto'
import { pdfText } from './extract'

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

/** Texte d'une pièce : celui du PDF s'il existe, sinon lecture de l'image. */
export async function readText(data: Buffer, mime: string) {
  if (mime === 'application/pdf') { const text = await pdfText(data); if (text.trim().length > 40) return text }
  const images: Buffer[] = []
  if (mime === 'application/pdf') {
    const { getDocumentProxy, renderPageAsImage } = await import('unpdf')
    const pdf = await getDocumentProxy(new Uint8Array(data))
    for (const page of usefulPages(pdf.numPages)) images.push(Buffer.from(await renderPageAsImage(new Uint8Array(data), page, { canvasImport: () => import('@napi-rs/canvas'), scale: 2 })))
  } else images.push(data)
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker(['eng', 'fra'], 1, { langPath: models(), cacheMethod: 'none', gzip: true })
  try {
    const out: string[] = []
    for (const image of images) out.push((await worker.recognize(image, { rotateAuto: true })).data.text)
    return out.join('\n')
  } finally { await worker.terminate() }
}
