'use client'
import type { Mail } from '../lib/mail'
import { useState, useTransition } from 'react'
import { dropFiles, renameDoc } from '../app/actions'
import { DOC_KINDS, type DocKind } from '../lib/types'
import { useT } from './Lang'
import { ACCEPT, MAX } from './Upload'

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

/** Un fichier que le candidat joint sous son propre nom. */
export type Extra = { id: string; name: string; kind: DocKind }
/** Le nom se change sur place. C'est celui que la compagnie verra. */
function Mine({ f, on, onTick }: { f: Extra; on: boolean; onTick: (on: boolean) => void }) {
  const t = useT(), [name, setName] = useState(f.name), [pending, start] = useTransition(), free = f.kind === 'perso'
  const save = () => { const v = name.trim(); if (!v) return setName(f.name); if (v !== f.name) start(async () => { try { await renameDoc(f.id, v) } catch { setName(f.name) } }) }
  return <li className="reglage mien" style={{ minHeight: 52 }}>
    {free ? <input type="text" className="nom" aria-label={t('Nom du fichier joint', 'Name of the attached file')} value={name} maxLength={100} disabled={pending} onChange={e => setName(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} /> : <span>{f.name}<small className="gris" style={{ display: 'block', fontSize: '.8125rem' }}>{t(DOC_KINDS[f.kind])}</small></span>}
    <a className="petit" href={`/pieces/${f.id}`} target="_blank">{t('Voir', 'View')}<span className="sr"> {f.name}</span></a>
    <input type="checkbox" aria-label={`${t('Joindre', 'Attach')} ${f.name}`} checked={on} onChange={e => onTick(e.target.checked)} /></li>
}

export function MailEditor({ mail, lines, docs, files = [], asked = [], onChange }: { mail: Mail; lines: Line[]; docs: DocKind[]; /** Ses propres fichiers, et ceux qui font double emploi. */ files?: Extra[]; asked?: DocKind[]; onChange: (m: Mail) => void }) {
  const t = useT(), [pending, start] = useTransition(), [error, setError] = useState(''), kinds = [...new Set<DocKind>(['cv', 'lettre', ...asked, ...docs, ...mail.docs])].filter(k => k !== 'autre' && k !== 'perso'), has = (k: DocKind) => k === 'lettre' || docs.includes(k), ticked = mail.files ?? []
  const tick = (ids: string[], on: boolean) => onChange({ ...mail, files: on ? [...new Set([...ticked, ...ids])] : ticked.filter(x => !ids.includes(x)) })
  const add = (list: File[]) => start(async () => {
    const ids: string[] = [], bad: string[] = []
    // Un envoi par fichier : un fichier refusé ne bloque pas les autres.
    for (const f of list) {
      if (f.size > MAX) { bad.push(`${f.name}${t.colon}${t('plus de 10 Mo', 'over 10 MB')}`); continue }
      const form = new FormData(); form.append('files', f); form.append('kind', 'perso')
      try { const r = await dropFiles(form); ids.push(...r.added.map(x => x.id)); bad.push(...r.refused.map(x => `${x.name}${t.colon}${t(x.why)}`)) } catch { bad.push(`${f.name}${t.colon}${t("l'envoi a échoué", 'upload failed')}`) }
    }
    if (ids.length) tick(ids, true); setError(bad.join(' '))
  })
  return (
    <div className="pile courriel">
      <label className="champ">{t('Objet', 'Subject')}<input value={mail.subject} maxLength={200} onChange={e => onChange({ ...mail, subject: e.target.value })} /></label>
      <label className="champ">Message<textarea value={mail.body} onChange={e => onChange({ ...mail, body: e.target.value })} /></label>
      {lines.length > 0 && <div><p className="petit gris" style={{ marginBottom: 8 }}>{t('Ajouter depuis ton profil', 'Add from your profile')}</p><div className="puces" role="group" aria-label={t('Informations à ajouter', 'Information to add')}>{lines.map(l => <button key={l.label} type="button" title={l.text} aria-pressed={mail.body.split('\n').includes(l.text)} onClick={() => onChange({ ...mail, body: toggle(mail.body, l, lines) })}>{t(l.label)}</button>)}</div></div>}
      <div><div className="ligne" style={{ justifyContent: 'space-between', marginBottom: 8 }}><p className="petit gris">{t('Pièces jointes', 'Attachments')}</p>
        <label className="btn mini">{pending ? t('Envoi…', 'Uploading…') : t('+ Ajouter un fichier à moi', '+ Add my own file')}<input className="sr" type="file" multiple accept={ACCEPT} disabled={pending} onChange={e => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) add(l) }} /></label></div>
        <ul className="liste">{kinds.map(k => <li key={k}><label className="reglage" style={{ minHeight: 52, cursor: 'pointer' }}><span>{t(DOC_KINDS[k])}<small className="gris" style={{ display: 'block', fontSize: '.8125rem' }}>{[asked.includes(k) && t("Demandé par l'opérateur", 'Requested by the operator'), !has(k) && t('Absent de ton dossier', 'Not in your file')].filter(Boolean).join('. ')}</small></span><input type="checkbox" checked={mail.docs.includes(k)} onChange={e => onChange({ ...mail, docs: e.target.checked ? [...mail.docs, k] : mail.docs.filter(d => d !== k) })} /></label></li>)}
          {files.map(f => <Mine key={f.id + f.name} f={f} on={ticked.includes(f.id)} onTick={on => tick([f.id], on)} />)}</ul>
        {files.some(f => f.kind === 'perso') && <p className="petit gris" style={{ margin: '8px 4px 0' }}>{t('Clique sur le nom d’un de tes fichiers pour le changer. La compagnie le verra écrit comme ça.', 'Click the name of one of your files to change it. The airline will see it written that way.')}</p>}
        {error && <p className="ko petit" role="alert" style={{ marginTop: 8 }}>{error}</p>}</div>
    </div>
  )
}
