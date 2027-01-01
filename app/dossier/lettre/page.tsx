import { LetterStudio } from '../../../components/LetterStudio'
import { DossierHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { getLetters, getProfile, listDocs, pickLetter } from '../../../lib/db'
import { baseLetter } from '../../../lib/letter'
import { styles } from '../../../lib/render'

export default async function Page() {
  const user = await requireUser(), profile = getProfile(user.id), letters = getLetters(user.id), docs = listDocs(user.id).filter(d => !d.offerId), s = styles(user.id), file = (l: 'fr' | 'en') => { const d = pickLetter(docs, {}, '', l); return d ? { id: d.id, name: d.filename } : null }
  return <Shell userId={user.id} at="lettre" wide><DossierHead at="lettre" /><LetterStudio key={`${file('fr')?.id}-${file('en')?.id}`} files={{ fr: file('fr'), en: file('en') }} fr={baseLetter(letters, 'fr', profile)} en={baseLetter(letters, 'en', profile)} cvStyle={s.cv} own={s.own ? s.lettre : null} profile={profile} /></Shell>
}
