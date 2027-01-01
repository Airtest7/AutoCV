'use client'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { deleteDoc, designCv, useOwnCv as backToFile } from '../app/actions'
import type { Cv, Section } from '../lib/cv'
import { makeCv } from '../lib/make'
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
/** Deux façons d'avoir son CV : son propre PDF, ou un CV créé ici. Une seule part à la fois. */
export function CvStudio({ file, made, draft, read, style: first, profile, hasPhoto, scanned }: { file: File; /** CV créé ici, déjà en service. */ made: string | null; draft: Cv | null; /** Contenu lu dans le fichier du candidat. */ read: Cv | null; style: Style; profile: Profile; hasPhoto: boolean; scanned: boolean }) {
  const t = useT(), [view, setView] = useState<'file' | 'made'>(made || !file ? 'made' : 'file'), [panel, setPanel] = useState<'style' | 'texte' | 'vue'>('style')
  const [cv, setCv] = useState<Cv>(() => draft ?? makeCv(profile, t.lang, read)), [style, setStyle] = useState(first), [saved, setSaved] = useState({ cv, style }), [pending, start] = useTransition(), [error, setError] = useState(false)
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } }), dirty = !same({ cv, style }, saved), lang = cv.lang ?? t.lang, thin = !cv.sections.some(s => s.from)
  const save = () => run(async () => { await designCv(style, cv); setSaved({ cv, style }) })
  return (
    <div className="pile" style={{ gap: 20 }}>
      <div className="choix-duo" role="radiogroup" aria-label={t('CV envoyé aux compagnies', 'Resume sent to airlines')}>
        <button type="button" role="radio" aria-checked={view === 'file'} onClick={() => setView('file')}><b>{t('Mon fichier', 'My file')}</b><span>{file ? file.name : t('Dépose ton PDF, il part tel quel', 'Upload your PDF, sent as is')}</span>{!made && file && <em>{t('C’est lui qui part', 'This one is sent')}</em>}</button>
        <button type="button" role="radio" aria-checked={view === 'made'} onClick={() => setView('made')}><b>{t('Créé ici', 'Built here')}</b><span>{t('Rempli avec ton profil, dans le style que tu veux', 'Filled from your profile, in any style you like')}</span>{made && <em>{t('C’est lui qui part', 'This one is sent')}</em>}</button>
      </div>
      {error && <p className="ko" role="alert">{t("Le changement n'a pas été enregistré. Réessaie.", 'The change was not saved. Try again.')}</p>}
      {view === 'file' ? <section className="carte pad pile">
        {file ? <><div className="ligne" style={{ justifyContent: 'space-between' }}><div style={{ flex: '1 1 260px' }}><a href={`/pieces/${file.id}`} target="_blank"><b>{file.name}</b></a><p className="petit gris">{t("Envoyé tel quel aux compagnies, sauf si tu l'adaptes.", 'Sent to airlines as is, unless you tailor it.')}</p></div><Upload kind="cv" label={t('Remplacer', 'Replace')} /></div>
          {scanned && <p className="note alerte">{t("Le site n'a pas pu lire le texte de ce CV. Pour l'adapter aux compagnies, dépose-le en PDF ou crée-le ici.", 'The site could not read this resume. To tailor it, upload it as PDF or build it here.')}</p>}
          <div className="ligne">{made ? <button className="btn main" disabled={pending} onClick={() => run(backToFile)}>{t('Envoyer ce fichier aux compagnies', 'Send this file to airlines')}</button> : <button className="btn" onClick={() => { setCv(makeCv(profile, t.lang, read)); setView('made') }}>{t('Refaire sa mise en page ici', 'Redo its layout here')}</button>}<button className="lien rouge" disabled={pending} onClick={() => run(() => deleteDoc(file.id))}>{t('Supprimer', 'Delete')}</button></div><Preview label={file.name} body={{ kind: 'piece', id: file.id }} /></>
          : <><div><b>{t("Aucun CV pour l'instant", 'No resume yet')}</b><p className="petit gris">{t('En PDF de préférence : le site lit tes heures et remplit ton profil.', 'PDF works best: the site reads your hours and fills in your profile.')}</p></div><div><Upload kind="cv" label={t('Ajouter mon CV', 'Add my resume')} className="btn main" /></div></>}
      </section> : <section className="studio">
        <div className="studio-barre"><div className="seulement-mobile"><Segments label={t('Affichage', 'View')} value={panel} options={[['style', 'Style'], ['texte', t('Contenu', 'Content')], ['vue', t('Aperçu', 'Preview')]]} onPick={setPanel} /></div><div className="sauf-mobile"><Segments label={t('Réglages', 'Settings')} value={panel === 'vue' ? 'style' : panel} options={[['style', 'Style'], ['texte', t('Contenu', 'Content')]]} onPick={setPanel} /></div>
          <div className="ligne" style={{ gap: 10 }}><Segments label={t('Langue du CV', 'Resume language')} value={lang} options={[['fr', 'FR'], ['en', 'EN']]} onPick={l => l !== lang && setCv(makeCv(profile, l, cv))} /><button className="btn main" disabled={pending || (!!made && !dirty)} onClick={save}>{pending ? t('Un instant…', 'One moment…') : !made ? t('Utiliser ce CV', 'Use this resume') : dirty ? t('Enregistrer', 'Save') : t('Enregistré', 'Saved')}</button></div></div>
        {thin && <p className="note"><span>{t('Ton profil est presque vide. Dépose tes pièces et ce CV se remplit tout seul.', 'Your profile is almost empty. Upload your documents and this resume fills itself in.')} <Link href="/dossier">{t('Déposer mes pièces', 'Upload my documents')}</Link></span></p>}
        <div className={`studio-corps vue-${panel}`}>
          <div className="studio-reglages">{panel === 'texte' ? <CvEditor cv={cv} onChange={setCv} side={style.model === 'colonne'} isSide={(s: Section) => s.side ?? SIDE.test(s.title)} /> : <StylePanel style={style} onChange={setStyle} hasPhoto={hasPhoto} />}</div>
          <div className="studio-vue"><Preview label={t('Ton CV', 'Your resume')} body={{ kind: 'cv', cv, style, photo: hasPhoto }} />{made && !dirty && <a className="petit" href={`/pieces/${made}`} target="_blank">{t('Ouvrir le PDF', 'Open the PDF')}</a>}</div>
        </div>
      </section>}
    </div>
  )
}
