import { deleteDoc } from '../../actions'
import { CvStudio } from '../../../components/CvStudio'
import { DossierHead, Shell } from '../../../components/Shell'
import { Upload } from '../../../components/Upload'
import { requireUser } from '../../../lib/auth'
import { airlineNames } from '../../../lib/catalog'
import { getDraft, getProfile, isSecondCv, listDocs } from '../../../lib/db'
import { cvText } from '../../../lib/cv'
import { cvLanguage } from '../../../lib/cv-read'
import { getT } from '../../../lib/lang'
import { generalCv } from '../../../lib/general-cv'
import { styles } from '../../../lib/render'
import { aimed } from '../../../lib/suggest'

export default async function Page() {
  const user = await requireUser(), docs = listDocs(user.id).filter(d => !d.offerId && !isSecondCv(d)), made = docs.findLast(d => d.kind === 'cv' && d.made), file = docs.findLast(d => d.kind === 'cv' && !d.made), general = await generalCv(user.id), read = made ? null : general
  const cites = general ? aimed(general.summary, airlineNames())?.name ?? null : null
  const t = await getT(), second = listDocs(user.id).findLast(isSecondCv), other = general && (general.lang ?? cvLanguage(cvText(general))) === 'en' ? 'fr' as const : 'en' as const
  return <Shell userId={user.id} at="cv" wide><DossierHead at="cv" /><CvStudio cites={cites} key={file?.id ?? 'rien'} file={file ? { id: file.id, name: file.filename } : null} made={made?.id ?? null} draft={getDraft(user.id)} read={read} scanned={!!file && !made && !read} style={styles(user.id).cv} profile={getProfile(user.id)} hasPhoto={docs.some(d => d.kind === 'photo' && d.mime.startsWith('image/'))} />
    {(made || file) && <section className="carte pad ligne langue-cv" style={{ marginTop: 28 }}><div style={{ flex: '1 1 320px' }}><b>{second ? second.filename : other === 'en' ? t('Tu as aussi un CV en anglais ?', 'Do you also have an English resume?') : t('Tu as aussi un CV en français ?', 'Do you also have a French resume?')}</b><p className="petit gris">{(second?.lang ?? other) === 'en' ? t('Il part tout seul aux compagnies qui recrutent en anglais.', 'It goes to the airlines that recruit in English, on its own.') : t('Il part tout seul aux compagnies qui recrutent en français.', 'It goes to the airlines that recruit in French, on its own.')}</p></div>{second && <form action={deleteDoc.bind(null, second.id)}><button className="lien rouge">{t('Retirer', 'Remove')}</button></form>}<Upload kind="cv" lang={second?.lang ?? other} label={second ? t('Remplacer', 'Replace') : t('L’ajouter', 'Add it')} /></section>}</Shell>
}
