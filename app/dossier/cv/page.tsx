import { General } from '../../../components/General'
import { DossierHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { getLetters, getMails, getProfile, listDocs, pickDoc, pickLetter } from '../../../lib/db'
import { generalCv } from '../../../lib/general-cv'
import { baseLetter } from '../../../lib/letter'
import { baseMail, extras, mailLines } from '../../../lib/mail'

export default async function Page() {
  const user = await requireUser(), letters = getLetters(user.id), mails = getMails(user.id), profile = getProfile(user.id), docs = listDocs(user.id).filter(d => !d.offerId), file = pickDoc(docs, 'cv', ''), shown = (d?: { id: string; filename: string }) => (d ? { id: d.id, name: d.filename } : null), letter = (l: 'fr' | 'en') => shown(pickLetter(docs, {}, '', l))
  // Le modèle montre déjà le vrai nom du candidat. Seule la compagnie change d'un e-mail à l'autre.
  const named = (m: ReturnType<typeof baseMail>) => { const put = (x: string) => (profile.firstName && profile.lastName ? x.replaceAll('{prenom}', profile.firstName).replaceAll('{nom}', profile.lastName) : x); return { ...m, subject: put(m.subject), body: put(m.body) } }
  return <Shell userId={user.id} at="dossier"><DossierHead at="cv" /><General key={file?.id} file={shown(file)} letterFiles={{ fr: letter('fr'), en: letter('en') }} cv={await generalCv(user.id)} fr={baseLetter(letters, 'fr')} en={baseLetter(letters, 'en')} mails={{ fr: named(baseMail(mails, 'fr')), en: named(baseMail(mails, 'en')) }} lines={{ fr: mailLines(profile, 'fr'), en: mailLines(profile, 'en') }} extras={extras(docs)} have={[...new Set(docs.map(d => d.kind))]} /></Shell>
}
