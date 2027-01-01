import { currentUser } from '../../../lib/auth'
import { readFrame } from '../../../lib/db'

/** Dernière image de la page confiée au candidat. 204 quand il n'y a plus rien à vérifier. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(), frame = user && readFrame(user.id, (await params).id)
  return frame ? new Response(new Uint8Array(frame), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } }) : new Response(null, { status: 204 })
}
