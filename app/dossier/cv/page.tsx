import { CvStudio } from '../../../components/CvStudio'
import { DossierHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { catalog } from '../../../lib/catalog'
import { getDraft, getProfile, listDocs } from '../../../lib/db'
import { generalCv } from '../../../lib/general-cv'
import { styles } from '../../../lib/render'
import { aimed } from '../../../lib/suggest'

export default async function Page() {
  const user = await requireUser(), docs = listDocs(user.id).filter(d => !d.offerId), made = docs.findLast(d => d.kind === 'cv' && d.made), file = docs.findLast(d => d.kind === 'cv' && !d.made), general = await generalCv(user.id), read = made ? null : general
  const cites = general ? aimed(general.summary, [...new Set(catalog().map(o => o.airline))])?.name ?? null : null
  return <Shell userId={user.id} at="cv" wide><DossierHead at="cv" /><CvStudio cites={cites} key={file?.id ?? 'rien'} file={file ? { id: file.id, name: file.filename } : null} made={made?.id ?? null} draft={getDraft(user.id)} read={read} scanned={!!file && !made && !read} style={styles(user.id).cv} profile={getProfile(user.id)} hasPhoto={docs.some(d => d.kind === 'photo' && d.mime.startsWith('image/'))} /></Shell>
}
