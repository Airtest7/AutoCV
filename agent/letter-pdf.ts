import { PDFDocument, StandardFonts } from 'pdf-lib'

export async function letterPdf(text: string) {
  const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica)
  const size = 11, line = 16, margin = 68, width = 595 - 2 * margin
  // Les polices standard ne couvrent que l'alphabet latin occidental.
  const allowed = new Set(font.getCharacterSet())
  const clean = [...text.normalize('NFC').replace(/\r/g, '').replace(/[\u00a0\u202f\t]/g, ' ')].map(c => (c === '\n' || allowed.has(c.codePointAt(0)!) ? c : c.normalize('NFD')[0])).filter(c => c === '\n' || allowed.has(c.codePointAt(0)!)).join('')
  let page = pdf.addPage([595, 842]), y = 842 - margin
  const put = (s: string) => { if (y < margin) { page = pdf.addPage([595, 842]); y = 842 - margin } page.drawText(s, { x: margin, y, size, font }); y -= line }
  for (const para of clean.split('\n')) {
    let row = ''
    for (const word of para.split(' ')) {
      const longer = row ? `${row} ${word}` : word
      if (row && font.widthOfTextAtSize(longer, size) > width) { put(row); row = word } else row = longer
    }
    put(row)
  }
  return Buffer.from(await pdf.save())
}
