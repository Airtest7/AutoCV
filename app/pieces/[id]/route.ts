import { currentUser } from '../../../lib/auth'
import { readPiece } from '../../../lib/render'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(), found = user && await readPiece(user.id, (await params).id)
  if (!found) return new Response('Introuvable', { status: 404 })
  return new Response(new Uint8Array(found.data), { headers: {
    'Content-Type': found.doc.mime, 'Cache-Control': 'private, no-store',
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(found.doc.filename)}`,
  } })
}
