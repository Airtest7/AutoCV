import { General } from '../../../components/General'
import { DossierHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { getLetters, getMails, getProfile, listDocs, pickDoc } from '../../../lib/db'
import { generalCv } from '../../../lib/general-cv'
import { baseLetter } from '../../../lib/letter'
import { baseMail, mailLines } from '../../../lib/mail'

export default async function Page() {
  const user = await requireUser(), letters = getLetters(user.id), mails = getMails(user.id), profile = getProfile(user.id), docs = listDocs(user.id).filter(d => !d.offerId), file = pickDoc(docs, 'cv', '')
  return <Shell userId={user.id} at="dossier"><DossierHead at="cv" /><General key={file?.id} file={file ? { id: file.id, name: file.filename } : null} cv={await generalCv(user.id)} fr={baseLetter(letters, 'fr')} en={baseLetter(letters, 'en')} mails={{ fr: baseMail(mails, 'fr'), en: baseMail(mails, 'en') }} lines={{ fr: mailLines(profile, 'fr'), en: mailLines(profile, 'en') }} have={[...new Set(docs.map(d => d.kind))]} /></Shell>
}
