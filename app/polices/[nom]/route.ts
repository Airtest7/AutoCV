import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FONTS } from '../../../lib/style'

/** Polices proposées pour le CV, pour que la liste montre chacune dans son propre dessin. */
export async function GET(_: Request, { params }: { params: Promise<{ nom: string }> }) {
  const { nom } = await params; if (!Object.hasOwn(FONTS, nom)) return new Response('Introuvable', { status: 404 })
  return new Response(new Uint8Array(readFileSync(join(process.cwd(), 'assets/fonts', `${FONTS[nom as keyof typeof FONTS][1]}-Regular.ttf`))), { headers: { 'Content-Type': 'font/ttf', 'Cache-Control': 'public, max-age=31536000, immutable' } })
}
