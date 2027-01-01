import { finishProposal, getCvs, getLetters, getProfile } from '../lib/db'
import { emptyCv } from '../lib/cv'
import { evaluate } from '../lib/eligibility'
import { letterFor } from '../lib/letter'
import { offerById } from '../lib/offers'
import { tailor, TailorError } from '../lib/tailor'

export async function propose({ userId, offerId }: { userId: string; offerId: string }) {
  try {
    const offer = offerById(offerId)
    if (!offer) throw new TailorError('Offre inconnue.')
    const profile = getProfile(userId), { [offerId]: _, ...base } = getLetters(userId)
    const proposal = await tailor(offer, profile, getCvs(userId)[''] ?? emptyCv, letterFor(base, offer, profile), evaluate(offer, profile).checks.map(c => c.label))
    finishProposal(userId, offerId, proposal, null)
  } catch (e) {
    if (!(e instanceof TailorError)) console.error('proposition', e)
    finishProposal(userId, offerId, null, e instanceof TailorError ? e.message : "L'adaptation a échoué. Réessaie.")
  }
}
