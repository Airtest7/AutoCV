'use client'
import { useState, useTransition } from 'react'
import { updateCv, updateLetter, updateMail } from '../app/actions'
import { emptyCv, type Cv } from '../lib/cv'
import { CvEditor } from './CvEditor'
import type { Mail } from '../lib/mail'
import type { DocKind } from '../lib/types'
import { MailEditor, type Line } from './MailEditor'
import { Segments } from './ui'
import { Upload } from './Upload'

export function General({ file, cv: initial, fr, en, mails, lines, have }: { mails: Record<'fr' | 'en', Mail>; lines: Record<'fr' | 'en', Line[]>; have: DocKind[]; file: { id: string; name: string } | null; cv: Cv | null; fr: string; en: string }) {
  const [cv, setCv] = useState(initial ?? emptyCv), [savedCv, setSavedCv] = useState(cv), [open, setOpen] = useState(false)
  const [lang, setLang] = useState<'fr' | 'en'>('fr'), [text, setText] = useState({ fr, en }), [saved, setSaved] = useState({ fr, en })
  const [mailLang, setMailLang] = useState<'fr' | 'en'>('fr'), [mail, setMail] = useState(mails), [savedMail, setSavedMail] = useState(mails)
  const [pending, start] = useTransition(), [error, setError] = useState(false)
  const run = (f: () => Promise<void>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } })
  const empty = !cv.summary && !cv.sections.length
  return (
    <>
      {error && <p className="ko" role="alert">Le changement n'a pas été enregistré. Réessaie.</p>}
      <section><h2 style={{ margin: '0 0 12px 4px' }}>CV général</h2>
        <div className="carte pad pile">
          <div className="ligne" style={{ justifyContent: 'space-between' }}>
            <div>{file ? <><a href={`/pieces/${file.id}`} target="_blank"><b>{file.name}</b></a><p className="petit gris">Envoyé tel quel aux compagnies, sauf si tu l'adaptes.</p></> : <><b>Aucun CV pour l'instant</b><p className="petit gris">En PDF de préférence : le site pourra en lire le contenu.</p></>}</div>
            <Upload kind="cv" label={file ? 'Remplacer' : 'Ajouter mon CV'} className={file ? 'btn' : 'btn main'} />
          </div>
          {file && empty && !open && <p className="note alerte">Le site n'a pas pu lire le texte de ce CV. Pour l'adapter aux compagnies, dépose-le en PDF ou saisis son contenu.</p>}
          {file && <div className="ligne"><button type="button" className="lien" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Masquer le contenu' : 'Voir le contenu lu par le site'}</button></div>}
          {file && open && <>
            <p className="petit gris">Ce texte sert de base aux versions par compagnie. Le corriger ne change pas ton fichier.</p>
            <CvEditor cv={cv} onChange={setCv} />
            <div><button className="btn main" disabled={pending || cv === savedCv} onClick={() => run(async () => { await updateCv('', cv); setSavedCv(cv) })}>{cv === savedCv ? 'Contenu enregistré' : 'Enregistrer'}</button></div>
          </>}
        </div>
      </section>
      <section className="groupe"><h2>Lettre générale</h2>
        <div className="carte pad pile">
          <div><Segments label="Langue" value={lang} options={[['fr', 'Français'], ['en', 'Anglais']]} onPick={setLang} /></div>
          <p className="petit gris">Les mots entre accolades se remplissent seuls. Les compagnies françaises reçoivent la version française, les autres l'anglaise.</p>
          <textarea aria-label="Texte de la lettre" value={text[lang]} onChange={e => setText({ ...text, [lang]: e.target.value })} />
          <div><button className="btn main" disabled={text[lang] === saved[lang] || pending} onClick={() => run(async () => { await updateLetter(lang === 'fr' ? '' : 'en', text[lang]); setSaved({ ...saved, [lang]: text[lang] }) })}>{text[lang] === saved[lang] ? 'Lettre enregistrée' : 'Enregistrer'}</button></div>
        </div>
      </section>
      <section className="groupe"><h2>E-mail général</h2>
        <div className="pile">
          <div><Segments label="Langue de l'e-mail" value={mailLang} options={[['fr', 'Français'], ['en', 'Anglais']]} onPick={setMailLang} /></div>
          <p className="petit gris" style={{ paddingLeft: 4 }}>Il sert pour les opérateurs à qui l'on postule par e-mail. Tu pourras le changer pour chacun.</p>
          <MailEditor mail={mail[mailLang]} lines={lines[mailLang]} docs={have} onChange={m => setMail({ ...mail, [mailLang]: m })} />
          <div><button className="btn main" disabled={mail[mailLang] === savedMail[mailLang] || pending} onClick={() => run(async () => { await updateMail(mailLang === 'fr' ? '' : 'en', mail[mailLang]); setSavedMail({ ...savedMail, [mailLang]: mail[mailLang] }) })}>{mail[mailLang] === savedMail[mailLang] ? 'E-mail enregistré' : 'Enregistrer'}</button></div>
        </div>
      </section>
    </>
  )
}
