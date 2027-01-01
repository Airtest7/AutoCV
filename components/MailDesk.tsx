'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { dropFiles, renameDoc } from '../app/actions'
import { findLine, LINES, promised, refresh, setDocs, setLine, setPart, type Lang, type Line, type Mail } from '../lib/mail-parts'
import { DOC_KINDS, type DocKind } from '../lib/types'
import { useT } from './Lang'
import { Segments } from './ui'
import { ACCEPT, MAX, Upload } from './Upload'

/** Un fichier que le candidat joint sous son propre nom. */
export type Extra = { id: string; name: string; kind: DocKind }
/** Un e-mail à préparer. Avec plusieurs, une case cochée vaut pour tous. */
export type DeskItem = { id: string; name: string; lang: Lang; mail: Mail; to?: ReactNode; asked?: DocKind[] }

/** Cochée pour tous, pour aucun, ou pour quelques-uns. */
function Tick({ id, label, some, all, onPick }: { id?: string; label?: string; some: boolean; all: boolean; onPick: (on: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current!.indeterminate = some && !all }, [some, all])
  return <input id={id} ref={ref} type="checkbox" aria-label={label} checked={all} onChange={() => onPick(!all)} />
}
/** Le nom se change sur place. C'est celui que la compagnie verra. */
function Mine({ f, some, all, onPick }: { f: Extra; some: boolean; all: boolean; onPick: (on: boolean) => void }) {
  const t = useT(), [name, setName] = useState(f.name), [pending, start] = useTransition(), free = f.kind === 'perso'
  const save = () => { const v = name.trim(); if (!v) return setName(f.name); if (v !== f.name) start(async () => { try { await renameDoc(f.id, v) } catch { setName(f.name) } }) }
  return <li className="reglage mien" style={{ minHeight: 52 }}>
    {free ? <input type="text" className="nom" aria-label={t('Nom du fichier joint', 'Name of the attached file')} value={name} maxLength={100} disabled={pending} onChange={e => setName(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} /> : <span>{f.name}<small>{t(DOC_KINDS[f.kind])}</small></span>}
    <a className="petit" href={`/pieces/${f.id}`} target="_blank">{t('Voir', 'View')}<span className="sr"> {f.name}</span></a>
    <Tick label={`${t('Joindre', 'Attach')} ${f.name}`} some={some} all={all} onPick={onPick} /></li>
}

/** À gauche, ce que le candidat veut mettre. À droite, l'e-mail tel que la compagnie le recevra. */
export function MailDesk({ items, lines, have, files, onChange, keep, picker }: { items: DeskItem[]; lines: Record<Lang, Line[]>; /** Pièces déjà dans son dossier. */ have: DocKind[]; files: Extra[]; onChange: (mails: Mail[]) => void; /** Reprendre ces cases pour les prochains e-mails. */ keep?: { on: boolean; set: (on: boolean) => void }; /** Nom du choix de l'e-mail affiché. */ picker?: string }) {
  const t = useT(), router = useRouter(), [pending, start] = useTransition(), [error, setError] = useState(''), [view, setView] = useState<'choix' | 'texte'>('choix'), [shown, setShown] = useState(items[0]?.id), away = useRef(false)
  const at = Math.max(0, items.findIndex(x => x.id === shown)), item = items[at], mail = item.mail, /* Les cases parlent la langue du site, l'e-mail celle de la compagnie. */ mine = lines[t.lang]
  // De retour de son profil, le candidat retrouve ici ce qu'il vient d'y ajouter.
  useEffect(() => { const back = () => { if (away.current) { away.current = false; router.refresh() } }; window.addEventListener('focus', back); return () => window.removeEventListener('focus', back) }, [router])
  const every = (f: (x: DeskItem) => Mail) => onChange(items.map(f)), line = (x: DeskItem, key: string) => lines[x.lang].find(l => l.key === key)
  const edit = (patch: Partial<Mail>) => onChange(items.map((x, i) => (i === at ? { ...x.mail, ...patch } : x.mail)))
  const count = (f: (x: DeskItem) => boolean) => { const n = items.filter(f).length; return { some: n > 0, all: n === items.length } }
  const pick = (keys: string[], on: boolean) => every(x => keys.reduce((m, k) => { const l = line(x, k); return l ? setLine(m, l, lines[x.lang], on) : m }, x.mail))
  const attach = (kinds: DocKind[], ids: string[], on: boolean) => every(x => setDocs(x.mail, on ? [...new Set([...x.mail.docs, ...kinds])] : x.mail.docs.filter(d => !kinds.includes(d)), on ? [...new Set([...(x.mail.files ?? []), ...ids])] : (x.mail.files ?? []).filter(f => !ids.includes(f)), x.lang))
  const has = (k: DocKind) => k === 'lettre' || have.includes(k), asked = new Set(items.flatMap(x => x.asked ?? [])), used = new Set<DocKind>(['cv', 'lettre', ...asked, ...have, ...items.flatMap(x => x.mail.docs)]), kinds = (Object.keys(DOC_KINDS) as DocKind[]).filter(k => used.has(k) && k !== 'autre' && k !== 'perso')
  const add = (list: File[]) => start(async () => {
    const ids: string[] = [], bad: string[] = []
    // Un envoi par fichier : un fichier refusé ne bloque pas les autres.
    for (const f of list) {
      if (f.size > MAX) { bad.push(`${f.name}${t.colon}${t('plus de 10 Mo', 'over 10 MB')}`); continue }
      const form = new FormData(); form.append('files', f); form.append('kind', 'perso')
      try { const r = await dropFiles(form); ids.push(...r.added.map(x => x.id)); bad.push(...r.refused.map(x => `${x.name}${t.colon}${t(x.why)}`)) } catch { bad.push(`${f.name}${t.colon}${t("l'envoi a échoué", 'upload failed')}`) }
    }
    if (ids.length) attach([], ids, true); setError(bad.join(' '))
  })
  const here = (key: string) => { const l = line(item, key); return l ? findLine(mail.body, l) : null }, inText = mine.filter(l => here(l.key)).length, blank = Object.entries(LINES).filter(([k]) => !mine.some(l => l.key === k)).map(([, l]) => t(l)), lost = promised(mail), slot = mail.body.match(/\{(?:compagnie|company)\}/)?.[0] ?? mail.subject.match(/\{(?:compagnie|company)\}/)?.[0]
  const names = [...kinds.filter(k => mail.docs.includes(k)).map(k => ({ name: t(DOC_KINDS[k]), ok: has(k) })), ...files.filter(f => mail.files?.includes(f.id)).map(f => ({ name: f.name, ok: true }))]
  return (
    <div className="bureau"><div className={`bureau-corps voir-${view}`}>
      <div className="bureau-vues"><Segments label={t('Affichage', 'View')} value={view} options={[['choix', t('Ce que je mets', 'What I include')], ['texte', t('L’e-mail', 'The e-mail')]]} onPick={setView} /></div>
      <div className="bureau-choix">
        <section><div className="bureau-titre"><h3>{t('Dans le message', 'In the message')}</h3>{mine.length > 1 && <button type="button" className="lien petit" onClick={() => pick(mine.map(l => l.key), !inText)}>{inText ? t('Tout retirer', 'Remove all') : t('Tout mettre', 'Add all')}</button>}</div>
          {mine.length > 0 && <ul className="liste">{mine.map(l => {
            const c = count(x => { const k = line(x, l.key); return !!k && !!findLine(x.mail.body, k) }), old = here(l.key)?.stale
            return <li key={l.key}><label className="reglage"><span>{t(l.label)}{!(c.some && l.parts.length > 1) && <small>{l.parts.filter(p => !p.off).map(p => p.text).join(', ')}</small>}</span><Tick some={c.some} all={c.all} onPick={on => pick([l.key], on)} /></label>
              {c.some && l.parts.length > 1 && <div className="puces" role="group" aria-label={`${t(l.label)}${t.colon}${t('détail', 'details')}`}>{l.parts.map(p => { const on = count(x => { const k = line(x, l.key); return !!k && !!findLine(x.mail.body, k)?.kept.has(p.key) }).all; return <button key={p.key} type="button" aria-pressed={on} onClick={() => every(x => { const k = line(x, l.key); return k ? setPart(x.mail, k, lines[x.lang], p.key, !on) : x.mail })}>{p.text}</button> })}</div>}
              {old && <p className="petit attente">{t('Ton profil a changé depuis.', 'Your profile has changed since.')} <button type="button" className="lien" onClick={() => every(x => { const k = line(x, l.key); return k ? refresh(x.mail, k, lines[x.lang]) : x.mail })}>{t('Mettre à jour', 'Update')}</button></p>}</li>
          })}</ul>}
          {blank.length > 0 && <p className="petit gris bureau-note">{t('Pas encore dans ton profil', 'Not in your profile yet')}{t.colon}{blank.join(', ')}. <a href="/dossier/profil" target="_blank" onClick={() => { away.current = true }}>{t('Compléter', 'Fill in')}</a></p>}</section>
        <section><div className="bureau-titre"><h3>{t('En pièces jointes', 'Attached')}</h3>
          <label className="lien petit">{pending ? t('Envoi…', 'Uploading…') : t('+ Un fichier à moi', '+ My own file')}<input className="sr" type="file" multiple accept={ACCEPT} disabled={pending} onChange={e => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) add(l) }} /></label></div>
          <ul className="liste">{kinds.map(k => { const c = count(x => x.mail.docs.includes(k)), say = [asked.has(k) && t("Demandé par l'opérateur", 'Requested by the operator'), !has(k) && t('Absent de ton dossier', 'Not in your file')].filter(Boolean).join('. ')
            return <li key={k} className="reglage"><label htmlFor={`joindre-${k}`}>{t(DOC_KINDS[k])}{say && <small>{say}</small>}</label>{!has(k) && <Upload kind={k} label={t('Ajouter', 'Add')} what={t(DOC_KINDS[k])} className="lien petit" />}<Tick id={`joindre-${k}`} some={c.some} all={c.all} onPick={on => attach([k], [], on)} /></li> })}
            {files.map(f => { const c = count(x => !!x.mail.files?.includes(f.id)); return <Mine key={f.id + f.name} f={f} some={c.some} all={c.all} onPick={on => attach([], [f.id], on)} /> })}</ul>
          {files.some(f => f.kind === 'perso') && <p className="petit gris bureau-note">{t('Clique sur le nom d’un de tes fichiers pour le changer. La compagnie le verra écrit comme ça.', 'Click the name of one of your files to change it. The airline will see it written that way.')}</p>}
          {error && <p className="ko petit bureau-note" role="alert">{error}</p>}</section>
        {keep && <label className="bureau-garder"><input type="checkbox" checked={keep.on} onChange={e => keep.set(e.target.checked)} /><span>{t('Garder ces choix pour mes prochains e-mails', 'Keep these choices for my next e-mails')}</span></label>}
      </div>
      <div className="bureau-mail">
        {items.length > 1 && (items.length < 4 ? <Segments label={picker ?? t('E-mail affiché', 'E-mail shown')} value={item.id} options={items.map(x => [x.id, x.name])} onPick={setShown} />
          : <label className="champ">{picker ?? t('E-mail affiché', 'E-mail shown')}<select value={item.id} onChange={e => setShown(e.target.value)}>{items.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>)}
        <div className="enveloppe">
          {item.to && <div className="enveloppe-rang"><span>{t('À', 'To')}</span><div>{item.to}</div></div>}
          <label className="enveloppe-rang"><span>{t('Objet', 'Subject')}</span><input value={mail.subject} maxLength={200} onChange={e => edit({ subject: e.target.value })} /></label>
          <textarea aria-label="Message" value={mail.body} onChange={e => edit({ body: e.target.value })} />
          <div className="enveloppe-pieces" aria-live="polite">{names.length ? names.map((n, i) => <span key={i} className={n.ok ? undefined : 'absente'}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m13 7.3-5.2 5.2a3.2 3.2 0 0 1-4.5-4.5l5.5-5.5a2.1 2.1 0 0 1 3 3L6.4 10.9a1 1 0 0 1-1.5-1.5l4.8-4.8" /></svg>{n.name}{!n.ok && t(', à ajouter', ', to add')}</span>) : <em>{t('Aucune pièce jointe', 'No attachment')}</em>}</div>
        </div>
        {lost.length > 0 && <p className="note alerte"><span>{t(`Ton message parle de : ${lost.map(k => t(DOC_KINDS[k])).join(', ')}. Ce n’est pas joint.`, `Your message mentions: ${lost.map(k => t(DOC_KINDS[k])).join(', ')}. It is not attached.`)}</span></p>}
        {slot && <p className="petit gris bureau-note">{t(`${slot} sera remplacé par le nom de la compagnie.`, `${slot} will be replaced with the operator's name.`)}</p>}
        <p className="petit gris bureau-note">{t('Tu peux aussi écrire directement dans le message.', 'You can also type straight into the message.')}</p>
      </div>
    </div></div>
  )
}
