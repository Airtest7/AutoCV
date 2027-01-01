import { offerFor, finishProposal, getCvs, getLetters, getProfile } from '../lib/db'
import { emptyCv } from '../lib/cv'
import { evaluate } from '../lib/eligibility'
import { letterFor } from '../lib/letter'
import { live } from '../lib/make'
import { tailor, TailorError } from '../lib/tailor'

export async function propose({ userId, offerId, lang }: { userId: string; offerId: string; lang: 'fr' | 'en' }) {
  try {
    const offer = offerFor(userId, offerId)
    if (!offer) throw new TailorError('Offre inconnue.')
    const profile = getProfile(userId), { [offerId]: _, ...base } = getLetters(userId)
    const cvs = getCvs(userId), cv = live(cvs[offerId] ?? cvs[''] ?? emptyCv, profile)
    // Une version déjà retouchée pour cette compagnie sert de départ : le travail du candidat n'est pas perdu.
    const proposal = await tailor(offer, profile, cv, letterFor(base, offer, profile), evaluate(offer, profile).checks.map(c => c.label), lang)
    finishProposal(userId, offerId, proposal, null)
  } catch (e) {
    if (!(e instanceof TailorError)) console.error('proposition', e)
    finishProposal(userId, offerId, null, e instanceof TailorError ? e.message : "L'adaptation a échoué. Réessaie.")
  }
}
