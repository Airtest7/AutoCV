import { readAnswers } from '../../lib/answers'
import { matches } from '../../lib/landing'
import { getT } from '../../lib/lang'

/** Offres compatibles avec les réponses de la page d'accueil. Rien n'est enregistré. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, a = readAnswers(k => q.get(k)); if (!a) return new Response('Réponses illisibles', { status: 400 })
  return Response.json(matches(a, await getT()))
}
