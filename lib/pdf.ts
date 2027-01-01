import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, setCharacterSpacing, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib'
import type { Cv } from './cv'
import { countryName } from './geo'
import { baseStyle, channels, FONTS, onColor, readable, type Font, type Style } from './style'
import type { Profile } from './types'

type Color = ReturnType<typeof rgb>
const PAPER = { a4: [595.28, 841.89], letter: [612, 792] } as const, INK = rgb(.1, .11, .13), SOFT = rgb(.4, .42, .46), LINE = rgb(.84, .85, .87)
const files = new Map<string, Buffer>()
const fontFile = (f: Font, bold: boolean) => { const name = `${FONTS[f][1]}-${bold ? 'Bold' : 'Regular'}.ttf`; if (!files.has(name)) files.set(name, readFileSync(join(process.cwd(), 'assets/fonts', name))); return files.get(name)! }

/** Une police et ses largeurs : un caractère qu'elle n'a pas est remplacé par sa lettre sans accent. */
class Face {
  private widths = new Map<string, number>(); private has: Set<number>
  constructor(readonly font: PDFFont) { this.has = new Set(font.getCharacterSet()) }
  clean(s: string) { const ok = (c: string) => c === '\n' || this.has.has(c.codePointAt(0)!), plain: Record<string, string> = { Ł: 'L', ł: 'l', Đ: 'D', đ: 'd', '’': "'", '–': '-', '—': '-' }; return [...s.normalize('NFC').replace(/\r/g, '').replace(/[\u00a0\u202f\t]/g, ' ')].map(c => (ok(c) ? c : plain[c] ?? c.normalize('NFD')[0])).filter(ok).join('') }
  width(s: string, size: number) { let w = 0; for (const part of s.split(/( )/)) { if (!part) continue; let n = this.widths.get(part); if (n === undefined) { n = this.font.widthOfTextAtSize(part, 100) / 100; this.widths.set(part, n) } w += n } return w * size }
  wrap(text: string, size: number, width: number) {
    const rows: string[] = []; let row = ''
    for (let word of text.split(' ')) {
      // Un mot plus large que la colonne (une adresse e-mail) est coupé.
      while (this.width(word, size) > width && word.length > 4) { let n = word.length - 1; while (n > 2 && this.width(word.slice(0, n), size) > width) n--; const at = word.slice(0, n).search(/[@.][^@.]*$/); if (at > 3) n = at; if (row) { rows.push(row); row = '' } rows.push(word.slice(0, n)); word = word.slice(n) }
      const longer = row ? `${row} ${word}` : word
      if (row && this.width(longer, size) > width) { rows.push(row); row = word } else row = longer
    }
    return [...rows, row]
  }
}
type Put = { size?: number; bold?: boolean; color?: Color; indent?: number; lead?: number; align?: 'left' | 'center' | 'right'; track?: number }

/** Le document et ses pages. Plusieurs colonnes peuvent avancer chacune à leur rythme. */
class Sheet {
  pages: PDFPage[] = []; regular!: Face; bold!: Face; W: number; H: number
  private constructor(readonly pdf: PDFDocument, readonly s: Style, readonly scale: number, readonly paint: (page: PDFPage, n: number, sheet: Sheet) => void) { [this.W, this.H] = PAPER[s.paper] }
  static async open(s: Style, scale: number, title: string, paint: Sheet['paint'] = () => {}) {
    const pdf = await PDFDocument.create(), sheet = new Sheet(pdf, s, scale, paint); pdf.registerFontkit(fontkit); pdf.setTitle(title)
    // Sans ligatures : les logiciels de recrutement relisent le texte lettre par lettre.
    const put = async (bold: boolean) => new Face(await pdf.embedFont(fontFile(s.font, bold), { subset: true, features: { liga: false, clig: false, calt: false } }))
    sheet.regular = await put(false); sheet.bold = await put(true); return sheet
  }
  page(n: number) { while (this.pages.length <= n) { const p = this.pdf.addPage([this.W, this.H]); this.pages.push(p); this.paint(p, this.pages.length - 1, this) } return this.pages[n] }
  flow(x: number, width: number, top: number, next: number, ink = INK, soft = SOFT) { return new Flow(this, x, width, this.H - top, next, ink, soft) }
}
class Flow {
  n = 0
  constructor(readonly sheet: Sheet, readonly x: number, readonly width: number, public y: number, /** Marge du haut des pages suivantes. */ readonly next: number, readonly ink: Color, readonly soft: Color) { sheet.page(0) }
  get size() { return this.sheet.s.size * this.sheet.scale }
  get page() { return this.sheet.page(this.n) }
  gap(k: number) { this.y -= k * this.sheet.s.space * this.sheet.scale }
  room(h: number) { if (this.y - h < this.sheet.s.margin * .8) { this.n++; this.sheet.page(this.n); this.y = this.sheet.H - this.next } }
  face(bold?: boolean) { return bold ? this.sheet.bold : this.sheet.regular }
  text(text: string, o: Put = {}) {
    const { size = this.size, bold, color = this.ink, indent = 0, lead = 1.42, align = 'left', track = 0 } = o, face = this.face(bold)
    for (const para of face.clean(text).split('\n')) for (const row of face.wrap(para, size, (this.width - indent) * (track ? .9 : 1))) {
      this.room(size * lead); this.y -= size * lead; const w = face.width(row, size) + track * row.length, x = this.x + indent + (align === 'left' ? 0 : (this.width - indent - w) / (align === 'center' ? 2 : 1))
      if (track) this.page.pushOperators(setCharacterSpacing(track))
      if (row) this.page.drawText(row, { x, y: this.y + size * .12, size, font: face.font, color })
      if (track) this.page.pushOperators(setCharacterSpacing(0))
    }
  }
  rule(color = LINE, thickness = .7) { this.page.drawLine({ start: { x: this.x, y: this.y }, end: { x: this.x + this.width, y: this.y }, thickness, color }) }
}

const PAIR = /^([^:|]{2,34}?)\s*:\s+(\S.{0,60})$/, NUMBER = /^[\d\s.,\u00a0\u202f]+\s*(?:h|hours?|heures?)?$/i
/** Corps d'une section. « - » fait une puce, « | » met une date à droite, et des lignes « Total : 215 h » deviennent un tableau. */
function body(f: Flow, text: string, accent: Color, narrow: boolean) {
  const lines = text.split('\n'), z = f.size
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim(); if (!line) { f.gap(5); continue }
    const pairs: [string, string][] = []; for (let k = i; k < lines.length; k++) { const m = lines[k].trim().match(PAIR); if (!m || /^- /.test(lines[k].trim())) break; pairs.push([m[1], m[2]]) }
    if (pairs.length > 1) {
      i += pairs.length - 1
      if (pairs.every(([, v]) => NUMBER.test(v)) && !narrow) {
        const cols = f.width > 420 ? 4 : 3, w = f.width / cols
        for (let k = 0; k < pairs.length; k += cols) {
          const row = pairs.slice(k, k + cols); f.room(z * 3.1); f.gap(3); const y = f.y
          row.forEach(([label, value], c) => { const x = f.x + c * w, page = f.page; page.drawText(f.face(true).clean(value), { x, y: y - z * 1.25, size: z * 1.25, font: f.face(true).font, color: f.ink }); page.drawText(f.face().clean(label), { x, y: y - z * 2.35, size: z * .86, font: f.face().font, color: f.soft }) })
          f.y = y - z * 2.7
        }
      } else if (narrow) for (const [label, value] of pairs) { f.room(z * 2.6); f.text(label, { size: z * .86, color: f.soft, lead: 1.3 }); f.text(value, { lead: 1.3, bold: true }); f.gap(3) }
      else { const w = Math.min(f.width * .36, Math.max(...pairs.map(([l]) => f.face().width(f.face().clean(l), z))) + 16)
        for (const [label, value] of pairs) { f.room(z * 1.42); const y = f.y, n = f.n; f.text(label, { color: f.soft }); const end = f.n === n ? f.y : y; if (f.n === n) f.y = y; f.text(value, { indent: w }); f.y = Math.min(f.y, end) } }
      continue
    }
    if (line.startsWith('- ')) { f.room(z * 1.42); f.page.drawCircle({ x: f.x + z * .25, y: f.y - z * .95, size: z * .14, color: accent }); f.text(line.slice(2), { indent: z * 1.05 }); f.gap(1.5); continue }
    const at = line.indexOf('|')
    if (at > 0) {
      const left = line.slice(0, at).trim(), right = line.slice(at + 1).trim(); f.room(z * 3); f.gap(2)
      if (narrow) { f.text(left, { bold: true }); f.text(right, { color: f.soft, size: z * .9 }) }
      else { const w = f.face().width(f.face().clean(right), z * .94), y = f.y, x = f.x + f.width - w, page = f.page; page.drawText(f.face().clean(right), { x, y: y - z * 1.3, size: z * .94, font: f.face().font, color: f.soft }); new Flow2(f, f.width - w - 14).text(left, { bold: true }) }
      continue
    }
    f.text(line)
  }
}
/** La même colonne, plus étroite, le temps d'une ligne. */
class Flow2 { constructor(readonly f: Flow, readonly width: number) {} text(t: string, o: Put) { const f = this.f, w = f.width; Object.defineProperty(f, 'width', { value: this.width, configurable: true, writable: true }); f.text(t, o); Object.defineProperty(f, 'width', { value: w, configurable: true, writable: true }) } }

const contacts = (p: Profile) => [p.email, p.phone, [p.city, p.country && countryName(p.country)].filter(Boolean).join(', ')].filter(Boolean)
/** Sections courtes, rangées d'office dans la colonne. Le candidat peut en décider autrement. */
export const inSide = (s: Cv['sections'][number]) => s.side ?? /licen|qualif|rating|m[ée]dica|langu|comp[ée]t|skill|int[ée]r[êe]t|interest|hobb|heures|hours|certif|disponib|availab/i.test(s.title)
export type Photo = { png: Buffer } | null
async function place(sheet: Sheet, photo: Photo) { return photo ? sheet.pdf.embedPng(photo.png) : null }
const picture = (page: PDFPage, img: PDFImage, x: number, top: number, d: number) => page.drawImage(img, { x, y: top - d, width: d, height: d })

/** Essaie des tailles de plus en plus petites tant que le document déborde de la première page. */
async function fitted(s: Style, make: (scale: number) => Promise<Sheet>) {
  // À taille égale, Garamond est dessinée plus petite que les autres.
  const big = s.font === 'garamond' ? 1.12 : 1; let sheet = await make(big)
  if (s.fit) for (const k of [.96, .92, .88, .84, .8]) { if (sheet.pages.length === 1) break; const less = await make(k * big); if (less.pages.length === 1 || k === .8) { if (less.pages.length < sheet.pages.length) sheet = less; break } }
  return Buffer.from(await sheet.pdf.save())
}

export async function cvPdf(cv: Cv, p: Profile, s: Style = baseStyle, photo: Photo = null) {
  const name = `${p.firstName} ${p.lastName}`.trim(), accent = rgb(...readable(s.color)), fill = rgb(...channels(s.color)), on = rgb(...onColor(s.color)), onSoft = rgb(...onColor(s.color).map((v, i) => v * .78 + channels(s.color)[i] * .22) as [number, number, number])
  const list = cv.sections.filter(x => x.body.trim()), lines = contacts(p), m = s.margin, title = (x: string) => (s.caps ? x.toUpperCase() : x)
  return fitted(s, async k => {
    const z = s.size * k, SIDE = 186
    const sheet = await Sheet.open(s, k, `CV ${name}`, (page, _, sh) => { if (s.model === 'colonne') page.drawRectangle({ x: 0, y: 0, width: SIDE, height: sh.H, color: fill }) }), W = sheet.W, img = s.photo ? await place(sheet, photo) : null
    const section = (f: Flow, x: Cv['sections'][number], narrow = false) => {
      f.room(z * 5); f.gap(13)
      if (s.model === 'centre') { f.text(title(x.title), { size: z * 1.05, bold: true, color: accent, align: 'center', track: s.caps ? 1.1 : 0 }); f.gap(3); f.rule(); f.gap(3) }
      else if (s.model === 'bandeau') { f.text(title(x.title), { size: z * 1.18, bold: true, color: accent }); f.gap(3) }
      else { f.text(title(x.title), { size: z * 1.14, bold: true, color: narrow ? f.ink : accent }); f.gap(4); f.rule(narrow ? onSoft : LINE); f.gap(3) }
      body(f, x.body, narrow ? f.ink : accent, narrow)
    }
    if (s.model === 'colonne') {
      const side = sheet.flow(24, SIDE - 46, img ? 30 : 40, 40, on, onSoft), main = sheet.flow(SIDE + 30, W - SIDE - 30 - Math.max(30, m * .8), 44, 44)
      if (img) { const d = 104; picture(side.page, img, (SIDE - d) / 2, side.y, d); side.y -= d + 12 }
      for (const c of lines) { side.text(c, { size: z * .9, lead: 1.35 }); side.gap(2) }
      for (const x of list.filter(inSide)) section(side, x, true)
      main.text(name, { size: z * 2.5, bold: true, lead: 1.1 }); if (cv.headline) { main.gap(3); main.text(cv.headline, { size: z * 1.15, color: accent, bold: true }) }
      if (cv.summary) { main.gap(8); main.text(cv.summary) }
      for (const x of list.filter(x => !inSide(x))) section(main, x)
      return sheet
    }
    if (s.model === 'bandeau') {
      // La hauteur du bandeau suit son contenu.
      const d = img ? 74 : 0, inner = W - 2 * m - (d ? d + 18 : 0), rows = (t: string, size: number, bold: boolean) => (t ? (bold ? sheet.bold : sheet.regular).wrap((bold ? sheet.bold : sheet.regular).clean(t), size, inner).length * size * 1.3 : 0), contact = lines.join('   ·   ')
      const h = Math.max(d + 44, 46 + rows(name, z * 2.4, true) + rows(cv.headline, z * 1.15, false) + rows(contact, z * .92, false) + 8), page = sheet.page(0)
      page.drawRectangle({ x: 0, y: sheet.H - h, width: W, height: h, color: fill }); if (img) picture(page, img, W - m - d, sheet.H - (h - d) / 2, d)
      const head = sheet.flow(m, inner, 21, m, on, onSoft); head.text(name, { size: z * 2.4, bold: true, lead: 1.3 }); if (cv.headline) head.text(cv.headline, { size: z * 1.15, lead: 1.3 }); head.y -= 5; if (contact) head.text(contact, { size: z * .92, color: onSoft, lead: 1.3 })
      const f = sheet.flow(m, W - 2 * m, h + 8, m); if (cv.summary) { f.gap(10); f.text(cv.summary) } for (const x of list) section(f, x); return sheet
    }
    if (s.model === 'marge') {
      const left = 122, f = sheet.flow(m, W - 2 * m - (img ? 92 : 0), m * .9, m); if (img) picture(f.page, img, W - m - 76, f.y, 76)
      f.text(name, { size: z * 2.5, bold: true, lead: 1.1 }); if (cv.headline) { f.gap(2); f.text(cv.headline, { size: z * 1.15, color: accent }) } f.gap(3); f.text(lines.join('   ·   '), { size: z * .92, color: SOFT })
      const main = sheet.flow(m + left, W - 2 * m - left, sheet.H - Math.min(f.y, img ? sheet.H - m * .9 - 80 : f.y), m), all = [...(cv.summary ? [{ title: '', body: cv.summary }] : []), ...list]
      for (const x of all) { main.gap(14); main.room(z * 4); const y = main.y, n = main.n; main.page.drawLine({ start: { x: m, y: y + 5 }, end: { x: W - m, y: y + 5 }, thickness: .6, color: LINE }); if (x.title) { const side = new Flow(sheet, m, left - 18, y, m, INK, SOFT); side.n = n; side.text(title(x.title), { bold: true, color: accent }) } body(main, x.body, accent, false) }
      return sheet
    }
    const mid = s.model === 'centre', f = sheet.flow(m, W - 2 * m, m * .85, m), d = img ? (mid ? 72 : 78) : 0
    if (img && mid) { picture(f.page, img, (W - d) / 2, f.y, d); f.y -= d + 8 } else if (img) picture(f.page, img, W - m - d, f.y, d)
    const top = f.y, head = img && !mid ? sheet.flow(m, W - 2 * m - d - 16, sheet.H - f.y, m) : f, align = mid ? 'center' as const : 'left' as const
    head.text(mid && s.caps ? name.toUpperCase() : name, { size: z * (mid ? 2.1 : 2.5), bold: true, lead: 1.15, align, track: mid && s.caps ? 2 : 0 }); if (cv.headline) { head.gap(2); head.text(cv.headline, { size: z * 1.15, color: mid ? SOFT : accent, align }) }
    head.gap(3); if (lines.length) head.text(lines.join('   ·   '), { size: z * .92, color: SOFT, align }); f.y = img && !mid ? Math.min(head.y, top - d) : head.y
    if (cv.summary) { f.gap(10); f.text(cv.summary, { align: mid ? 'center' : 'left' }) }
    for (const x of list) section(f, x)
    return sheet
  })
}

export type Letter = { to?: string; about?: string; lang?: 'fr' | 'en'; /** AAAA-MM-JJ */ date?: string }
const longDate = (iso: string, lang: 'fr' | 'en', us: boolean) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(lang === 'fr' ? 'fr-FR' : us ? 'en-US' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 (?=\p{L})/u, lang === 'fr' ? '1er ' : '1 ')
/** Lettre mise en page : en-tête du candidat, destinataire, objet, puis son texte. */
export async function letterPdf(text: string, p: Pick<Profile, 'firstName' | 'lastName' | 'email' | 'phone' | 'city' | 'country'> | null = null, s: Style = baseStyle, l: Letter = {}) {
  const name = p ? `${p.firstName} ${p.lastName}`.trim() : '', lines = p ? contacts(p as Profile) : [], lang = l.lang ?? 'fr', accent = rgb(...readable(s.color)), fill = rgb(...channels(s.color)), on = rgb(...onColor(s.color)), m = Math.max(s.margin, 50) + 8
  // Une lettre collée telle quelle a parfois déjà son en-tête : on ne le répète pas.
  const start = text.trim().split('\n').slice(0, 8).join('\n'), own = !name || (!!p!.email && start.includes(p!.email)) || start.split('\n')[0].trim().toLowerCase() === name.toLowerCase(), about = /^\s*(objet|re|subject|object)\s*:/im.test(start) ? '' : l.about
  return fitted(s, async k => {
    const z = (s.size + .5) * k, sheet = await Sheet.open(s, k, lang === 'fr' ? `Lettre de motivation ${name}` : `Cover letter ${name}`, (page, n, sh) => { if (s.model === 'colonne') page.drawRectangle({ x: 0, y: 0, width: 14, height: sh.H, color: fill }); if (s.model === 'bandeau' && !n && !own) page.drawRectangle({ x: 0, y: sh.H - 92 * Math.max(k, .9), width: sh.W, height: 92 * Math.max(k, .9), color: fill }) })
    const W = sheet.W, mid = s.model === 'centre', f = sheet.flow(m, W - 2 * m, own ? m : s.model === 'bandeau' ? 22 : m * .9, m), align = mid ? 'center' as const : 'left' as const
    if (!own) {
      const band = s.model === 'bandeau'
      f.text(mid && s.caps ? name.toUpperCase() : name, { size: z * 1.9, bold: true, lead: 1.2, color: band ? on : s.model === 'sobre' ? INK : accent, align, track: mid && s.caps ? 1.6 : 0 }); f.text(lines.join('   ·   '), { size: z * .9, color: band ? on : SOFT, align })
      if (band) f.y = Math.min(f.y, sheet.H - 92 * Math.max(k, .9)); if (mid || s.model === 'marge' || s.model === 'sobre') { f.gap(8); f.rule(s.model === 'sobre' ? LINE : accent) }
      f.gap(22); if (l.to) f.text(l.to, { bold: true })
      if (l.date) f.text(`${p!.city && lang === 'fr' ? `${p!.city}, le ` : p!.city ? `${p!.city}, ` : ''}${longDate(l.date, lang, s.paper === 'letter')}`, { color: SOFT }); f.gap(12)
    }
    if (about) { f.text(`${lang === 'fr' ? 'Objet : ' : 'Re: '}${about}`, { bold: true, color: accent }); f.gap(10) }
    for (const para of text.trim().split('\n')) para.trim() ? f.text(para, { size: z, lead: 1.5 }) : f.gap(8)
    return sheet
  })
}
