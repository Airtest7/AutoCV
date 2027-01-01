'use client'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { deleteDoc, designCv, useOwnCv as backToFile } from '../app/actions'
import type { Cv, Section } from '../lib/cv'
import { inLanguage, makeCv } from '../lib/make'
import type { Style } from '../lib/style'
import type { Profile } from '../lib/types'
import { CvEditor } from './CvEditor'
import { useT } from './Lang'
import { Preview, StylePanel } from './Style'
import { Segments } from './ui'
import { Upload } from './Upload'

type File = { id: string; name: string } | null
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const SIDE = /licen|qualif|rating|m[ée]dica|langu|comp[ée]t|skill|int[ée]r[êe]t|interest|hobb|heures|hours|certif|disponib|availab/i
/** Le CV générique : le PDF du candidat envoyé tel quel, sa version modifiée ici, ou un CV créé de zéro. Un seul part à la fois. */
export function CvStudio({ file, made, draft, read, style: first, profile, hasPhoto, scanned, cites }: { file: File; /** CV créé ou modifié ici, déjà en service. */ made: string | null; draft: Cv | null; /** Contenu lu dans le fichier du candidat. */ read: Cv | null; style: Style; profile: Profile; hasPhoto: boolean; scanned: boolean; /** Compagnie nommée dans la présentation : ce CV n'est pas générique. */ cites: string | null }) {
  const t = useT(), [open, setOpen] = useState(!!made), [panel, setPanel] = useState<'style' | 'texte' | 'vue'>('texte')
  const [cv, setCv] = useState<Cv>(() => (made && draft) || read || draft || makeCv(profile, t.lang, null)), [style, setStyle] = useState(first), [saved, setSaved] = useState({ cv, style }), [pending, start] = useTransition(), [error, setError] = useState(false)
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } }), dirty = !same({ cv, style }, saved), lang = cv.lang ?? t.lang, thin = !cv.sections.some(s => s.body.trim())
  const save = () => run(async () => { await designCv(style, cv); setSaved({ cv, style }) }), edit = (next: Cv) => { setCv(next); setPanel('texte'); setOpen(true) }
  const fail = error && <p className="ko" role="alert">{t("Le changement n'a pas été enregistré. Réessaie.", 'The change was not saved. Try again.')}</p>
  const warn = cites && <p className="note alerte"><span><b>{t(`Ta présentation vise ${cites}.`, `Your summary targets ${cites}.`)}</b> {t('Ce CV part à toutes les compagnies : retire ce nom ici, tu le remettras dans la version faite pour elle.', 'This resume goes to every airline: remove the name here, and put it back in the version made for them.')}</span></p>

  if (!file && !open) return <div className="pile" style={{ gap: 20 }}>{fail}
    <section className="carte pad pile generique"><div><h2>{t('Il te faut un CV générique', 'You need one general resume')}</h2><p className="gris">{t('Celui qui ne vise aucune compagnie en particulier. Le site lit tes heures et ton parcours dedans, tu le modifies ici quand tu veux, puis tu l’adaptes offre par offre.', 'One that targets no airline in particular. The site reads your hours and background from it, you edit it here whenever you like, then tailor it job by job.')}</p></div>
      <div className="ligne"><Upload kind="cv" label={t('Déposer mon CV', 'Upload my resume')} className="btn main grand" /><button className="btn grand" onClick={() => edit(makeCv(profile, t.lang, null))}>{t('Je n’en ai pas, le créer ici', 'I have none, build it here')}</button></div>
      <p className="petit gris">{t('PDF de préférence. Une photo ou un scan marche aussi.', 'PDF works best. A photo or scan works too.')}</p></section></div>

  if (!open && file) return <div className="pile" style={{ gap: 20 }}>{fail}{warn}
    <section className="carte pad pile">
      <div className="ligne" style={{ justifyContent: 'space-between' }}><div style={{ flex: '1 1 280px' }}><b>{t('Ton CV générique', 'Your general resume')}</b><p className="petit gris"><a href={`/pieces/${file.id}`} target="_blank">{file.name}</a>, {t('envoyé tel quel tant que tu n’y touches pas', 'sent as is until you change it')}</p></div>
        <div className="ligne">{read && <button className="btn main" onClick={() => edit(read)}>{t('Le modifier', 'Edit it')}</button>}<Upload kind="cv" label={t('Remplacer', 'Replace')} /></div></div>
      {scanned ? <p className="note alerte"><span>{t("Le site n'a pas pu lire le texte de ce CV, il ne peut donc pas le modifier. Dépose-le en PDF, ou crée-le ici.", 'The site could not read the text of this resume, so it cannot edit it. Upload it as PDF, or build it here.')}</span></p> : <p className="petit gris">{t('Quand tu le modifies, le site reprend ton texte et refait la mise en page dans le style que tu choisis. Ton fichier reste dans ton dossier.', 'When you edit it, the site keeps your text and redoes the layout in the style you pick. Your file stays in your documents.')}</p>}
      <div className="ligne">{draft && !same(draft, read) && <button className="lien" onClick={() => edit(draft)}>{t('Reprendre ma dernière version modifiée', 'Go back to my last edited version')}</button>}<button className="lien" onClick={() => edit(makeCv(profile, t.lang, read))}>{t('Le refaire avec mon profil', 'Rebuild it from my profile')}</button><button className="lien rouge" disabled={pending} onClick={() => run(() => deleteDoc(file.id))}>{t('Supprimer', 'Delete')}</button></div>
      <Preview label={file.name} body={{ kind: 'piece', id: file.id }} />
    </section></div>

  return (
    <div className="pile" style={{ gap: 16 }}>
      {fail}{made && !dirty && warn}
      <div className="carte pad ligne" style={{ justifyContent: 'space-between', paddingBlock: 14 }}><div style={{ flex: '1 1 300px' }}><b>{t('Ton CV générique', 'Your general resume')}</b><p className="petit gris">{!made ? t('Pas encore enregistré. Il remplacera ton fichier pour toutes les compagnies.', 'Not saved yet. It will replace your file for every airline.') : t('C’est cette version qui part partout, sauf là où tu en as fait une autre.', 'This version goes everywhere, except where you made another one.')}</p></div>
        <div className="ligne">{file && (made ? <button className="lien" disabled={pending} onClick={() => run(async () => { await backToFile(); setOpen(false) })}>{t('Revenir à mon fichier', 'Back to my file')}</button> : <button className="lien" onClick={() => setOpen(false)}>{t('Annuler', 'Cancel')}</button>)}<Upload kind="cv" label={file ? t('Remplacer', 'Replace') : t('Déposer mon CV', 'Upload my resume')} /></div></div>
      <section className="studio">
        <div className="studio-barre"><div className="seulement-mobile"><Segments label={t('Affichage', 'View')} value={panel} options={[['texte', t('Contenu', 'Content')], ['style', 'Style'], ['vue', t('Aperçu', 'Preview')]]} onPick={setPanel} /></div><div className="sauf-mobile"><Segments label={t('Réglages', 'Settings')} value={panel === 'vue' ? 'texte' : panel} options={[['texte', t('Contenu', 'Content')], ['style', 'Style']]} onPick={setPanel} /></div>
          <div className="ligne" style={{ gap: 10 }}><Segments label={t('Langue du CV', 'Resume language')} value={lang} options={[['fr', 'FR'], ['en', 'EN']]} onPick={l => l !== lang && setCv(inLanguage(cv, profile, l))} /><button className="btn main" disabled={pending || (!!made && !dirty)} onClick={save}>{pending ? t('Un instant…', 'One moment…') : made && !dirty ? t('Enregistré', 'Saved') : t('Enregistrer', 'Save')}</button></div></div>
        {!profile.lastName && <p className="note alerte"><span>{t('Ton nom manque en haut du CV : le site ne l’a pas trouvé dans ton fichier.', 'Your name is missing at the top: the site did not find it in your file.')} <Link href="/dossier/profil">{t('L’ajouter', 'Add it')}</Link></span></p>}
        {thin && <p className="note"><span>{t('Ton profil est presque vide. Dépose tes pièces et ce CV se remplit tout seul.', 'Your profile is almost empty. Upload your documents and this resume fills itself in.')} <Link href="/dossier">{t('Déposer mes pièces', 'Upload my documents')}</Link></span></p>}
        <div className={`studio-corps vue-${panel}`}>
          <div className="studio-reglages">{panel === 'style' ? <StylePanel style={style} onChange={setStyle} hasPhoto={hasPhoto} /> : <CvEditor cv={cv} onChange={setCv} side={style.model === 'colonne'} isSide={(s: Section) => s.side ?? SIDE.test(s.title)} />}</div>
          <div className="studio-vue"><Preview label={t('Ton CV', 'Your resume')} body={{ kind: 'cv', cv, style, photo: hasPhoto }} />{made && !dirty && <a className="petit" href={`/pieces/${made}`} target="_blank">{t('Ouvrir le PDF', 'Open the PDF')}</a>}</div>
        </div>
      </section>
    </div>
  )
}
