import { currentUser } from '../../../lib/auth'
import { cleanCv } from '../../../lib/cv'
import { getProfile, readDoc } from '../../../lib/db'
import { pageImages } from '../../../lib/ocr'
import { fillLetter } from '../../../lib/letter'
import { renderCv, renderLetter } from '../../../lib/render'
import { cleanStyle } from '../../../lib/style'

/** Aperçu en direct : le vrai PDF, montré en images. Rien n'est enregistré. */
export async function POST(req: Request) {
  const user = await currentUser(); if (!user) return new Response('Introuvable', { status: 404 })
  if (Number(req.headers.get('content-length') ?? 0) > 300_000) return new Response('Trop long', { status: 413 })
  const b = (await req.json()) as Record<string, unknown>, style = cleanStyle(b.style), lang = b.lang === 'en' ? 'en' as const : 'fr' as const, said = (v: unknown, or: string) => (typeof v === 'string' && v ? v.slice(0, 160) : or), to = said(b.to, lang === 'fr' ? 'Air Exemple' : 'Example Air'), about = said(b.about, lang === 'fr' ? 'Copilote A320' : 'A320 First Officer')
  // Le fichier du candidat, montré comme il partira.
  if (b.kind === 'piece') {
    const found = readDoc(user.id, String(b.id)); if (!found) return new Response('Introuvable', { status: 404 })
    const pdf = found.doc.mime === 'application/pdf', images = pdf ? await pageImages(found.data, [1, 2, 3], 1.7) : [found.data]
    return Response.json({ pages: images.map(p => `data:${pdf ? 'image/png' : found.doc.mime};base64,${p.toString('base64')}`) }, { headers: { 'Cache-Control': 'no-store' } })
  }
  const pdf = b.kind === 'lettre' ? await renderLetter(user.id, fillLetter(String(b.text ?? '').slice(0, 20000), getProfile(user.id), lang, { compagnie: to, poste: about }), { to, about, lang, date: new Date().toISOString().slice(0, 10) }, style) : await renderCv(user.id, cleanCv(b.cv), style)
  return Response.json({ pages: (await pageImages(pdf, [1, 2, 3], 1.7)).map(p => `data:image/png;base64,${p.toString('base64')}`) }, { headers: { 'Cache-Control': 'no-store' } })
}
