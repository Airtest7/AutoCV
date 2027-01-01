import { General } from '../../../components/General'
import { DossierHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { getLetters, listDocs, pickDoc } from '../../../lib/db'
import { generalCv } from '../../../lib/general-cv'
import { baseLetter } from '../../../lib/letter'

export default async function Page() {
  const user = await requireUser(), letters = getLetters(user.id), file = pickDoc(listDocs(user.id), 'cv', '')
  return <Shell userId={user.id} at="dossier"><DossierHead at="cv" /><General key={file?.id} file={file ? { id: file.id, name: file.filename } : null} cv={await generalCv(user.id)} fr={baseLetter(letters, 'fr')} en={baseLetter(letters, 'en')} /></Shell>
}
