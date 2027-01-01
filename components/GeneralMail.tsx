'use client'
import { useState, useTransition } from 'react'
import { updateMail } from '../app/actions'
import type { Lang, Line, Mail } from '../lib/mail-parts'
import type { DocKind } from '../lib/types'
import { useT } from './Lang'
import { MailDesk, type Extra } from './MailDesk'

/** Texte de départ de tous les e-mails de candidature. */
export function GeneralMail({ mails, lines, have, extras }: { extras: Extra[]; mails: Record<Lang, Mail>; lines: Record<Lang, Line[]>; have: DocKind[] }) {
  const t = useT(), [mail, setMail] = useState(mails), [saved, setSaved] = useState(mails), [pending, start] = useTransition(), [error, setError] = useState(false), order: Lang[] = t.lang === 'fr' ? ['fr', 'en'] : ['en', 'fr'], changed = order.filter(l => JSON.stringify(mail[l]) !== JSON.stringify(saved[l]))
  return <section className="groupe"><h2>{t('Ton e-mail type', 'Your standard e-mail')}</h2><div className="pile">
    <p className="petit gris" style={{ paddingLeft: 4 }}>{t("Il sert pour les opérateurs à qui l'on postule par e-mail. Tu pourras le changer pour chacun.", 'Used for operators that take applications by e-mail. You can change it for each one.')}</p>
    <MailDesk items={order.map(l => ({ id: l, lang: l, name: l === 'fr' ? t('Français', 'French') : t('Anglais', 'English'), mail: mail[l] }))} picker={t("Langue de l'e-mail", 'E-mail language')} lines={lines} have={have} files={extras} onChange={m => setMail(Object.fromEntries(order.map((l, i) => [l, m[i]])) as Record<Lang, Mail>)} />
    {error && <p className="ko" role="alert">{t("Le changement n'a pas été enregistré. Réessaie.", 'The change was not saved. Try again.')}</p>}
    <div><button className="btn main" disabled={!changed.length || pending} onClick={() => start(async () => { try { for (const l of changed) await updateMail(l === 'fr' ? '' : 'en', mail[l]); setSaved(mail); setError(false) } catch { setError(true) } })}>{changed.length ? t('Enregistrer', 'Save') : t('E-mail enregistré', 'E-mail saved')}</button></div></div></section>
}
