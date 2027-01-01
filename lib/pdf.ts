import { PDFDocument, rgb, StandardFonts, type PDFFont } from 'pdf-lib'
import type { Cv } from './cv'
import type { Profile } from './types'
import { countryName } from './geo'

const W = 595, H = 842, INK = rgb(0.11, 0.11, 0.12), SOFT = rgb(0.42, 0.42, 0.45)

// Les polices standard ne couvrent que l'alphabet latin occidental : ailleurs, on garde la lettre sans son accent.
function cleaner(font: PDFFont) {
  const allowed = new Set(font.getCharacterSet())
  const ok = (c: string) => c === '\n' || allowed.has(c.codePointAt(0)!)
  return (s: string) => [...s.normalize('NFC').replace(/\r/g, '').replace(/[\u00a0\u202f\t]/g, ' ')].map(c => (ok(c) ? c : c.normalize('NFD')[0])).filter(ok).join('')
}
function wrap(text: string, font: PDFFont, size: number, width: number) {
  const rows: string[] = []
  let row = ''
  for (const word of text.split(' ')) {
    const longer = row ? `${row} ${word}` : word
    if (row && font.widthOfTextAtSize(longer, size) > width) { rows.push(row); row = word } else row = longer
  }
  return [...rows, row]
}
async function writer(margin: number) {
  const pdf = await PDFDocument.create(), regular = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const clean = cleaner(regular)
  let page = pdf.addPage([W, H]), y = H - margin
  const room = (h: number) => { if (y - h < margin) { page = pdf.addPage([W, H]); y = H - margin } }
  const put = (text: string, o: { size?: number; font?: PDFFont; color?: typeof INK; x?: number; lead?: number } = {}) => {
    const { size = 10.5, font = regular, color = INK, x = 0, lead = 1.45 } = o
    for (const para of clean(text).split('\n')) for (const row of wrap(para, font, size, W - 2 * margin - x)) {
      room(size * lead); y -= size * lead; page.drawText(row, { x: margin + x, y, size, font, color })
    }
  }
  return {
    bold, put, room, gap: (n: number) => { y -= n },
    bullet: (text: string) => { room(16); page.drawText('\u2022', { x: margin, y: y - 15.2, size: 10.5, font: regular, color: SOFT }); put(text, { x: 12 }) },
    rule: () => { page.drawLine({ start: { x: margin, y }, end: { x: W - margin, y }, thickness: 0.6, color: rgb(0.82, 0.82, 0.84) }) },
    done: async () => Buffer.from(await pdf.save()),
  }
}

export async function letterPdf(text: string) {
  const w = await writer(68)
  w.put(text, { size: 11 })
  return w.done()
}

export async function cvPdf(cv: Cv, p: Profile) {
  const w = await writer(54)
  w.put(`${p.firstName} ${p.lastName}`.trim(), { size: 22, font: w.bold, lead: 1.2 })
  if (cv.headline) w.put(cv.headline, { size: 12, color: SOFT })
  const contact = [p.email, p.phone, [p.city, p.country && countryName(p.country)].filter(Boolean).join(', ')].filter(Boolean).join('   |   ')
  if (contact) w.put(contact, { size: 9.5, color: SOFT })
  if (cv.summary) { w.gap(10); w.put(cv.summary) }
  for (const s of cv.sections) {
    w.room(60); w.gap(16); w.put(s.title, { size: 12, font: w.bold }); w.gap(5); w.rule(); w.gap(3)
    for (const line of s.body.split('\n')) line.startsWith('- ') ? w.bullet(line.slice(2)) : line.trim() ? w.put(line) : w.gap(5)
  }
  return w.done()
}
