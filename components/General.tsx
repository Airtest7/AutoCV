'use client'
import { useState, useTransition } from 'react'
import { deleteDoc, updateCv, updateLetter, updateMail } from '../app/actions'
import { emptyCv, type Cv } from '../lib/cv'
import { CvEditor } from './CvEditor'
import type { Mail } from '../lib/mail'
import type { DocKind } from '../lib/types'
import { useT } from './Lang'
import { MailEditor, type Extra, type Line } from './MailEditor'
import { Segments } from './ui'
import { Upload } from './Upload'

type File = { id: string; name: string } | null
export function General({ file, letterFiles, cv: initial, fr, en, mails, lines, have, extras }: { extras: Extra[]; mails: Record<'fr' | 'en', Mail>; lines: Record<'fr' | 'en', Line[]>; have: DocKind[]; file: File; letterFiles: Record<'fr' | 'en', File>; cv: Cv | null; fr: string; en: string }) {
  const t = useT(), [cv, setCv] = useState(initial ?? emptyCv), [savedCv, setSavedCv] = useState(cv), [open, setOpen] = useState(false)
  const [lang, setLang] = useState<'fr' | 'en'>(t.lang), [text, setText] = useState({ fr, en }), [saved, setSaved] = useState({ fr, en }), [write, setWrite] = useState(false)
  const [mailLang, setMailLang] = useState<'fr' | 'en'>(t.lang), [mail, setMail] = useState(mails), [savedMail, setSavedMail] = useState(mails)
  const [pending, start] = useTransition(), [error, setError] = useState(false)
  const run = (f: () => Promise<void>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } })
  const empty = !cv.summary && !cv.sections.length, letter = letterFiles[lang], LANGS: ['fr' | 'en', string][] = [['fr', t('Français', 'French')], ['en', t('Anglais', 'English')]]
  return (
    <>
      {error && <p className="ko" role="alert">{t("Le changement n'a pas été enregistré. Réessaie.", 'The change was not saved. Try again.')}</p>}
      <section><h2 style={{ margin: '0 0 12px 4px' }}>{t('CV général', 'General resume')}</h2>
        <div className="carte pad pile">
          <div className="ligne" style={{ justifyContent: 'space-between' }}>
            <div>{file ? <><a href={`/pieces/${file.id}`} target="_blank"><b>{file.name}</b></a><p className="petit gris">{t("Envoyé tel quel aux compagnies, sauf si tu l'adaptes.", 'Sent to airlines as is, unless you tailor it.')}</p></> : <><b>{t("Aucun CV pour l'instant", 'No resume yet')}</b><p className="petit gris">{t('En PDF de préférence : le site lit tes heures et remplit ton profil.', 'PDF works best: the site reads your hours and fills in your profile.')}</p></>}</div>
            <Upload kind="cv" label={file ? t('Remplacer', 'Replace') : t('Ajouter mon CV', 'Add my resume')} className={file ? 'btn' : 'btn main'} />
          </div>
          {file && empty && !open && <p className="note alerte">{t("Le site n'a pas pu lire le texte de ce CV. Pour l'adapter aux compagnies, dépose-le en PDF ou saisis son contenu.", 'The site could not read this resume. To tailor it, upload it as PDF or type its content.')}</p>}
          {file && <div className="ligne"><button type="button" className="lien" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t('Masquer le contenu', 'Hide the content') : t('Voir le contenu lu par le site', 'See what the site read')}</button></div>}
          {file && open && <>
            <p className="petit gris">{t('Ce texte sert de base aux versions par compagnie. Le corriger ne change pas ton fichier.', 'This text is the basis for tailored versions. Editing it does not change your file.')}</p>
            <CvEditor cv={cv} onChange={setCv} />
            <div><button className="btn main" disabled={pending || cv === savedCv} onClick={() => run(async () => { await updateCv('', cv); setSavedCv(cv) })}>{cv === savedCv ? t('Contenu enregistré', 'Content saved') : t('Enregistrer', 'Save')}</button></div>
          </>}
        </div>
      </section>
      <section className="groupe"><h2>{t('Lettre de motivation', 'Cover letter')}</h2>
        <div className="carte pad pile">
          <div><Segments label={t('Langue', 'Language')} value={lang} options={LANGS} onPick={setLang} /></div>
          <div className="ligne" style={{ justifyContent: 'space-between' }}>
            <div style={{ flex: '1 1 260px' }}>{letter ? <><a href={`/pieces/${letter.id}`} target="_blank"><b>{letter.name}</b></a><p className="petit gris">{t('Ton fichier part tel quel, avec ta mise en page.', 'Your file is sent as is, with your own layout.')}</p></> : <><b>{t('Dépose ta lettre, comme ton CV', 'Upload your letter, like your resume')}</b><p className="petit gris">{lang === 'fr' ? t('Envoyée aux compagnies françaises.', 'Sent to French airlines.') : t('Envoyée à toutes les autres compagnies.', 'Sent to every other airline.')}</p></>}</div>
            <div className="ligne"><Upload key={lang} kind="lettre" lang={lang} label={letter ? t('Remplacer', 'Replace') : t('Ajouter ma lettre', 'Add my letter')} className={letter ? 'btn' : 'btn main'} />{letter && <button className="lien rouge" disabled={pending} onClick={() => run(() => deleteDoc(letter.id))}>{t('Retirer', 'Remove')}</button>}</div>
          </div>
          {!letter && <div><button type="button" className="lien" aria-expanded={write} onClick={() => setWrite(!write)}>{write ? t('Masquer le texte', 'Hide the text') : t('Ou écris-la ici', 'Or write it here')}</button></div>}
          {!letter && write && <>
            <p className="petit gris">{t('Les mots entre accolades se remplissent seuls pour chaque compagnie.', 'Words in braces are filled in for each airline.')}</p>
            <textarea aria-label={t('Texte de la lettre', 'Letter text')} value={text[lang]} onChange={e => setText({ ...text, [lang]: e.target.value })} />
            <div><button className="btn main" disabled={text[lang] === saved[lang] || pending} onClick={() => run(async () => { await updateLetter(lang === 'fr' ? '' : 'en', text[lang]); setSaved({ ...saved, [lang]: text[lang] }) })}>{text[lang] === saved[lang] ? t('Lettre enregistrée', 'Letter saved') : t('Enregistrer', 'Save')}</button></div></>}
        </div>
      </section>
      <section className="groupe"><h2>{t('E-mail général', 'General e-mail')}</h2>
        <div className="pile">
          <div><Segments label={t("Langue de l'e-mail", 'E-mail language')} value={mailLang} options={LANGS} onPick={setMailLang} /></div>
          <p className="petit gris" style={{ paddingLeft: 4 }}>{t("Il sert pour les opérateurs à qui l'on postule par e-mail. Tu pourras le changer pour chacun.", 'Used for operators that take applications by e-mail. You can change it for each one.')}</p>
          <MailEditor mail={mail[mailLang]} lines={lines[mailLang]} docs={have} files={extras} onChange={m => setMail({ ...mail, [mailLang]: m })} />
          <div><button className="btn main" disabled={mail[mailLang] === savedMail[mailLang] || pending} onClick={() => run(async () => { await updateMail(mailLang === 'fr' ? '' : 'en', mail[mailLang]); setSavedMail({ ...savedMail, [mailLang]: mail[mailLang] }) })}>{mail[mailLang] === savedMail[mailLang] ? t('E-mail enregistré', 'E-mail saved') : t('Enregistrer', 'Save')}</button></div>
        </div>
      </section>
    </>
  )
}
