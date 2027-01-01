import { CvStudio } from '../../../components/CvStudio'
import { DossierHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { getDraft, getProfile, listDocs } from '../../../lib/db'
import { generalCv } from '../../../lib/general-cv'
import { styles } from '../../../lib/render'

export default async function Page() {
  const user = await requireUser(), docs = listDocs(user.id).filter(d => !d.offerId), made = docs.findLast(d => d.kind === 'cv' && d.made), file = docs.findLast(d => d.kind === 'cv' && !d.made), read = made ? null : await generalCv(user.id)
  return <Shell userId={user.id} at="cv" wide><DossierHead at="cv" /><CvStudio key={file?.id ?? 'rien'} file={file ? { id: file.id, name: file.filename } : null} made={made?.id ?? null} draft={getDraft(user.id)} read={read} scanned={!!file && !made && !read} style={styles(user.id).cv} profile={getProfile(user.id)} hasPhoto={docs.some(d => d.kind === 'photo' && d.mime.startsWith('image/'))} /></Shell>
}
