'use client'
import type { Mail } from '../lib/mail'
import { useState } from 'react'
import { DOC_KINDS, type DocKind } from '../lib/types'
import { useT } from './Lang'

/** Ce qu'on joint d'habitude à une candidature. */
const USUAL: DocKind[] = ['cv', 'lettre', 'licence', 'medical', 'carnet', 'qualification', 'mcc', 'recommandation', 'heures']
export type Line = { label: string; text: string }
/** Ajoute ou retire une ligne du profil. Les lignes ajoutées restent ensemble, après l'introduction. */
function toggle(body: string, line: Line, all: Line[]) {
  const rows = body.split('\n'), at = rows.indexOf(line.text)
  if (at >= 0) return rows.filter((_, i) => i !== at).join('\n').replace(/\n{3,}/g, '\n\n')
  const last = rows.findLastIndex(r => all.some(l => l.text === r))
  if (last >= 0) return [...rows.slice(0, last + 1), line.text, ...rows.slice(last + 1)].join('\n')
  const parts = body.split('\n\n')
  return [...parts.slice(0, 2), line.text, ...parts.slice(2)].join('\n\n')
}

export function MailEditor({ mail, lines, docs, asked = [], onChange }: { mail: Mail; lines: Line[]; docs: DocKind[]; asked?: DocKind[]; onChange: (m: Mail) => void }) {
  // Une pièce rare, comme un casier judiciaire, n'est proposée d'emblée que si l'opérateur la demande.
  const t = useT(), [all, setAll] = useState(false), every = [...new Set<DocKind>(['cv', 'lettre', ...docs, ...asked, ...mail.docs])].filter(k => k !== 'autre'), kinds = every.filter(k => all || USUAL.includes(k) || asked.includes(k) || mail.docs.includes(k)), has = (k: DocKind) => k === 'lettre' || docs.includes(k)
  return (
    <div className="pile courriel">
      <label className="champ">{t('Objet', 'Subject')}<input value={mail.subject} maxLength={200} onChange={e => onChange({ ...mail, subject: e.target.value })} /></label>
      <label className="champ">Message<textarea value={mail.body} onChange={e => onChange({ ...mail, body: e.target.value })} /></label>
      {lines.length > 0 && <div><p className="petit gris" style={{ marginBottom: 8 }}>{t('Ajouter depuis ton profil', 'Add from your profile')}</p><div className="puces" role="group" aria-label={t('Informations à ajouter', 'Information to add')}>{lines.map(l => <button key={l.label} type="button" title={l.text} aria-pressed={mail.body.split('\n').includes(l.text)} onClick={() => onChange({ ...mail, body: toggle(mail.body, l, lines) })}>{t(l.label)}</button>)}</div></div>}
      <div><p className="petit gris" style={{ marginBottom: 8 }}>{t('Pièces jointes', 'Attachments')}</p><div className="liste">{kinds.map(k => <label className="reglage" style={{ minHeight: 52, cursor: 'pointer' }} key={k}><span>{t(DOC_KINDS[k])}<small className="gris" style={{ display: 'block', fontSize: '.8125rem' }}>{[asked.includes(k) && t("Demandé par l'opérateur", 'Requested by the operator'), !has(k) && t('Absent de ton dossier', 'Not in your file')].filter(Boolean).join('. ')}</small></span><input type="checkbox" checked={mail.docs.includes(k)} onChange={e => onChange({ ...mail, docs: e.target.checked ? [...mail.docs, k] : mail.docs.filter(d => d !== k) })} /></label>)}</div>{every.length > kinds.length && <button type="button" className="lien" onClick={() => setAll(true)}>{t('Joindre une autre pièce', 'Attach another document')}</button>}</div>
    </div>
  )
}
