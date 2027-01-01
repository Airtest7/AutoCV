import type { Photo } from './pdf'

/** Orientation notée par l'appareil photo (1 à 8). Sans elle, un portrait de téléphone se retrouve couché. */
export function orientation(d: Buffer): number {
  if (d[0] !== 0xff || d[1] !== 0xd8) return 1
  for (let i = 2; i + 4 < d.length && d[i] === 0xff;) {
    const size = d.readUInt16BE(i + 2)
    if (d[i + 1] === 0xe1 && d.toString('latin1', i + 4, i + 8) === 'Exif') {
      const t = i + 10, le = d.toString('latin1', t, t + 2) === 'II', u16 = (o: number) => (o + 2 <= d.length ? (le ? d.readUInt16LE(o) : d.readUInt16BE(o)) : 0), at = t + (le ? d.readUInt32LE(t + 4) : d.readUInt32BE(t + 4))
      for (let k = 0, n = u16(at); k < n && k < 100; k++) if (u16(at + 2 + k * 12) === 0x112) return u16(at + 10 + k * 12) || 1
      return 1
    }
    if (d[i + 1] === 0xda) break
    i += 2 + size
  }
  return 1
}
/** Image redressée et ramenée à une taille raisonnable. « extra » ajoute un quart ou un demi-tour à l'orientation notée par l'appareil. */
export async function upright(data: Buffer, turn: number, max: number, extra = 1): Promise<Buffer> {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas'), img = await loadImage(data), raw = jpegSize(data), deg = (t: number) => (t === 6 ? 90 : t === 8 ? 270 : t === 3 ? 180 : 0)
  const done = raw && turn > 4 && img.width === raw.h && img.height === raw.w, angle = ((done ? 0 : deg(turn)) + deg(extra)) % 360, k = Math.min(1, max / Math.max(img.width, img.height)), iw = Math.round(img.width * k), ih = Math.round(img.height * k), side = angle % 180 > 0
  if (!angle && k === 1 && !done) return data
  const c = createCanvas(side ? ih : iw, side ? iw : ih), g = c.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.translate(c.width / 2, c.height / 2); g.rotate(angle * Math.PI / 180); g.drawImage(img, -iw / 2, -ih / 2, iw, ih)
  return c.toBuffer('image/png')
}
/** Portrait sur fond uni : une photo d'identité, pas un document. Une photo d'avion ou de paysage n'est pas retenue. */
export async function isPortrait(data: Buffer, mime: string): Promise<boolean> {
  if (!mime.startsWith('image/')) return false
  try {
    const { createCanvas, loadImage } = await import('@napi-rs/canvas'), img = await loadImage(await upright(data, orientation(data), 600)), ratio = img.height / img.width
    if (ratio < 1 || ratio > 1.7) return false
    const W = 60, H = Math.round(W * ratio), c = createCanvas(W, H), g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H)
    const px = g.getImageData(0, 0, W, H).data, at = (x: number, y: number) => { const i = (y * W + x) * 4; return [px[i], px[i + 1], px[i + 2]] as const }
    // Peau : la teinte varie peu d'une personne à l'autre, c'est la luminosité qui change.
    const skin = ([r, g, b]: readonly [number, number, number]) => { const cb = 128 - .169 * r - .331 * g + .5 * b, cr = 128 + .5 * r - .419 * g - .081 * b; return cb > 77 && cb < 128 && cr > 134 && cr < 175 && r > 45 }
    let n = 0, hit = 0; for (let y = Math.round(H * .2); y < H * .6; y++) for (let x = Math.round(W * .32); x < W * .68; x++) { n++; if (skin(at(x, y))) hit++ }
    const edge: number[] = []; for (let y = 0; y < H * .3; y++) for (const x of [0, 1, 2, 3, W - 4, W - 3, W - 2, W - 1]) { const [r, g, b] = at(x, y); edge.push((r + g + b) / 3) }
    const mean = edge.reduce((a, b) => a + b, 0) / edge.length, spread = Math.sqrt(edge.reduce((a, b) => a + (b - mean) ** 2, 0) / edge.length)
    return hit / n > .45 && spread < 22
  } catch { return false }
}
/** Photo recadrée en rond, prête à poser sur le CV. Un PDF ou une image illisible ne donne pas de photo. */
export async function roundPhoto(data: Buffer, mime: string): Promise<Photo> {
  if (!mime.startsWith('image/')) return null
  try {
    const { createCanvas, loadImage } = await import('@napi-rs/canvas'), img = await loadImage(data), turn = orientation(data), S = 420, c = createCanvas(S, S), g = c.getContext('2d')
    // La bibliothèque redresse parfois elle-même l'image : on ne tourne que si elle est restée couchée.
    const raw = jpegSize(data), done = raw && turn > 4 && img.width === raw.h && img.height === raw.w, angle = done ? 0 : turn === 6 ? 90 : turn === 8 ? -90 : turn === 3 ? 180 : 0, w = angle % 180 ? img.height : img.width, h = angle % 180 ? img.width : img.height, k = S / Math.min(w, h)
    g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.clip(); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S)
    // Un visage est plutôt dans le haut de la photo.
    g.translate(S / 2, S / 2 + (h > w ? (h * k - S) * .32 : 0)); g.rotate(angle * Math.PI / 180); g.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k)
    return { png: c.toBuffer('image/png') }
  } catch { return null }
}
function jpegSize(d: Buffer) { for (let i = 2; i + 9 < d.length && d[i] === 0xff;) { const m = d[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: d.readUInt16BE(i + 5), w: d.readUInt16BE(i + 7) }; i += 2 + d.readUInt16BE(i + 2) } return null }
