'use client'
import { useState, useTransition } from 'react'
import { updateMail } from '../app/actions'
import type { Mail } from '../lib/mail'
import type { DocKind } from '../lib/types'
import { useT } from './Lang'
import { MailEditor, type Extra, type Line } from './MailEditor'
import { Segments } from './ui'

type L = 'fr' | 'en'
/** Texte de départ de tous les e-mails de candidature. */
export function GeneralMail({ mails, lines, have, extras }: { extras: Extra[]; mails: Record<L, Mail>; lines: Record<L, Line[]>; have: DocKind[] }) {
  const t = useT(), [lang, setLang] = useState<L>(t.lang), [mail, setMail] = useState(mails), [saved, setSaved] = useState(mails), [pending, start] = useTransition(), [error, setError] = useState(false)
  return <section className="groupe"><h2>{t('Ton e-mail type', 'Your standard e-mail')}</h2><div className="pile">
    <p className="petit gris" style={{ paddingLeft: 4 }}>{t("Il sert pour les opérateurs à qui l'on postule par e-mail. Tu pourras le changer pour chacun.", 'Used for operators that take applications by e-mail. You can change it for each one.')}</p>
    <div><Segments label={t("Langue de l'e-mail", 'E-mail language')} value={lang} options={[['fr', t('Français', 'French')], ['en', t('Anglais', 'English')]]} onPick={setLang} /></div>
    <MailEditor mail={mail[lang]} lines={lines[lang]} docs={have} files={extras} onChange={m => setMail({ ...mail, [lang]: m })} />
    {error && <p className="ko" role="alert">{t("Le changement n'a pas été enregistré. Réessaie.", 'The change was not saved. Try again.')}</p>}
    <div><button className="btn main" disabled={mail[lang] === saved[lang] || pending} onClick={() => start(async () => { try { await updateMail(lang === 'fr' ? '' : 'en', mail[lang]); setSaved({ ...saved, [lang]: mail[lang] }); setError(false) } catch { setError(true) } })}>{mail[lang] === saved[lang] ? t('E-mail enregistré', 'E-mail saved') : t('Enregistrer', 'Save')}</button></div></div></section>
}
