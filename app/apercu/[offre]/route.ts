import { currentUser } from '../../../lib/auth'
import { getCvs, getProfile } from '../../../lib/db'
import { cvPdf } from '../../../lib/pdf'

/** Le CV d'une offre, exactement tel que l'agent l'enverra. */
export async function GET(_: Request, { params }: { params: Promise<{ offre: string }> }) {
  const user = await currentUser(), cv = user && getCvs(user.id)[(await params).offre]
  if (!user || !cv) return new Response('Introuvable', { status: 404 })
  return new Response(new Uint8Array(await cvPdf(cv, getProfile(user.id))), { headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="cv.pdf"' } })
}
