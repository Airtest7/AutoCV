'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type DragEvent } from 'react'
import { changeKind, deleteDoc, dropFiles, keepWhole, renameDoc } from '../app/actions'
import type { Sections, Slot } from '../lib/checklist'
import type { Doc, ReadState } from '../lib/db'
import { countryName } from '../lib/geo'
import { openNotes } from '../lib/hour-paths'
import { DOC_KINDS, type DocKind } from '../lib/types'
import { useT } from './Lang'
import { Check } from './ui'
import { ACCEPT, MAX } from './Upload'

type Sent = { key: number; name: string; state: 'envoi' | 'ok' | 'refuse' | 'perdu'; id?: string; why?: string }
/** Ce que la lecture a vu sur la pièce, en quelques mots. */
function Info({ d }: { d: Doc }) {
  const t = useT(), i = d.info, left = i?.expires ? Math.ceil((Date.parse(i.expires) - Date.now()) / 86_400_000) : 0
  if (d.made) return <span className="petit gris">{t('Créé ici, toujours à jour avec ton profil', 'Built here, always up to date with your profile')}</span>
  if (d.kind === 'cv' && d.lang) return <span className="petit gris">{d.lang === 'en' ? t('Version anglaise, pour les compagnies qui recrutent en anglais', 'English version, for airlines that recruit in English') : t('Version française, pour les compagnies qui recrutent en français', 'French version, for airlines that recruit in French')}</span>
  const said = i ? [i.cls && t(`Classe ${i.cls}`, `Class ${i.cls}`), i.country && countryName(i.country, t.lang), i.level && t(`Niveau ${i.level}`, `Level ${i.level}`), i.hours && `${t.n(i.hours)} h`, ...(i.names ?? [])].filter(Boolean).join(', ') : ''
  if (!said && !i?.expires) return null
  return <span className="petit gris">{said}{said && i?.expires && ', '}{i?.expires && <span className={left < 0 ? 'date-ko' : left < 60 ? 'date-bientot' : ''}>{left < 0 ? t(`expiré depuis le ${t.date(i.expires)}`, `expired on ${t.date(i.expires)}`) : t(`valable jusqu’au ${t.date(i.expires)}`, `valid until ${t.date(i.expires)}`)}</span>}</span>
}

export function Pieces({ docs, sections, reads }: { docs: Doc[]; sections: Sections; reads: Record<string, ReadState> }) {
  const t = useT(), router = useRouter(), [over, setOver] = useState<string | null>(null), [working, start] = useTransition(), [sent, setSent] = useState<Sent[]>([]), next = useRef(0)
  const pending = working, busy = (id: string) => ['queued', 'running'].includes(reads[id]?.status ?? ''), reading = docs.some(d => busy(d.id))
  useEffect(() => { if (!reading) return; const timer = setInterval(() => router.refresh(), 1200); return () => clearInterval(timer) }, [reading, router])

  const send = async (files: FileList | null, kind?: DocKind) => {
    if (!files?.length) return
    const all = [...files].map(file => ({ file, key: next.current++ })), put = (key: number, v: Partial<Sent>) => setSent(l => l.map(s => (s.key === key ? { ...s, ...v } : s)))
    setSent(l => [...all.map(({ file, key }): Sent => ({ key, name: file.name, state: 'envoi' })), ...l.filter(s => s.state === 'envoi' || s.state === 'ok')])
    // Un envoi par fichier : une pièce refusée ne bloque pas les autres.
    for (const { file, key } of all) {
      if (file.size > MAX) { put(key, { state: 'refuse', why: 'plus de 10 Mo' }); continue }
      const form = new FormData(); form.append('files', file); if (kind) form.append('kind', kind)
      try { const r = await dropFiles(form); put(key, r.added[0] ? { state: 'ok', id: r.added[0].id } : { state: 'refuse', why: r.refused[0]?.why }) } catch { put(key, { state: 'perdu' }) }
    }
  }
  const zone = (id: string, kind?: DocKind) => ({
    onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(id) },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null) },
    onDrop: (e: DragEvent) => { e.preventDefault(); setOver(null); void send(e.dataTransfer.files, kind) },
  })
  const files = (list: Doc[], sort = false) => (
    <ul className="suite">{list.map(d => (
      <li className="fichier" key={d.id}>
        <span className="nom-fichier"><a href={`/pieces/${d.id}`} target="_blank" title={d.filename}>{d.filename}</a>{busy(d.id) ? <span className="petit gris">{t('Lecture en cours…', 'Reading…')}</span> : <Info d={d} />}</span>
        <select aria-label={`${t('Type de', 'Type of')} ${d.filename}`} value={sort ? d.kind : ''} disabled={pending} onChange={e => start(() => changeKind(d.id, e.target.value as DocKind))}>
          {!sort && <option value="">{t('Déplacer', 'Move')}</option>}
          {Object.entries(DOC_KINDS).filter(([k]) => sort || k !== d.kind).map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
        </select>
        <button className="lien rouge" disabled={pending} onClick={() => start(() => deleteDoc(d.id))} aria-label={`${t('Supprimer', 'Delete')} ${d.filename}`}>{t('Supprimer', 'Delete')}</button>
      </li>))}</ul>)

  const have = (k: DocKind) => docs.filter(d => d.kind === k), perso = have('perso'), loose = docs.filter(d => d.kind === 'autre' && !busy(d.id))
  const row = (s: Slot) => {
    const mine = have(s.kind), label = t(DOC_KINDS[s.kind])
    return (
      <li key={s.kind} className={`rang${over === s.kind ? ' dessus' : ''}`} {...zone(s.kind, s.kind)}>
        <span className={`rond${mine.length ? ' plein' : ''}`}>{mine.length > 0 && <Check />}</span>
        <div className="titre"><b>{label}</b><span className="petit gris">{t(s.hint)}</span>{s.n > 0 && s.kind !== 'cv' && <span className="petit ok">{t(`Sert à ${s.n} ${s.n > 1 ? 'offres' : 'offre'} à ta portée`, `Used by ${s.n} ${s.n > 1 ? 'jobs' : 'job'} within your reach`)}</span>}</div>
        <span className="gestes">{!mine.length && (s.kind === 'cv' || s.kind === 'lettre') && <Link href={s.kind === 'cv' ? '/dossier/cv' : '/dossier/lettre'}>{t('Créer', 'Create')}<span className="sr">{t.colon}{label}</span></Link>}
        <label className="lien">{t('Ajouter', 'Add')}<span className="sr">{t.colon}{label}</span>
          <input className="sr" type="file" multiple accept={ACCEPT} disabled={pending} onChange={e => { void send(e.target.files, s.kind); e.target.value = '' }} /></label></span>
        {mine.length > 0 && files(mine)}
      </li>)
  }
  // Ce qui vient d'être déposé, dans l'ordre : un PDF séparé apparaît sous la forme de ses pièces.
  type Row = { s: Sent; d: Doc | null; i: number; n: number }
  const recent = sent.flatMap((s): Row[] => { const mine = s.id ? docs.filter(d => d.id === s.id || d.part === s.id) : []; return mine.length ? mine.map((d, i) => ({ s, d, i, n: mine.length })) : s.state === 'ok' ? [] : [{ s, d: null, i: 0, n: 1 }] })
  const unclear = docs.reduce((n, d) => { const o = openNotes(d.info?.notes ?? []); return n + o.asks.length + o.twice.length }, 0)
  const later = loose.filter(d => !recent.some(r => r.d?.id === d.id))
  const filled = recent.reduce((n, r) => n + (r.d ? reads[r.d.id]?.filled ?? 0 : 0), 0), waiting = recent.filter(r => r.s.state === 'envoi' || (r.d && busy(r.d.id))).length
  return (
    <div>
      <div className="pile" style={{ gap: 20 }}>
        <label className={`depot ciel${over === 'tout' ? ' dessus' : ''}`} {...zone('tout')}>
          <input className="sr" type="file" multiple accept={ACCEPT} onChange={e => { void send(e.target.files); e.target.value = '' }} />
          <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 26V7M12.5 14 20 6.5l7.5 7.5M6 25v5a4 4 0 0 0 4 4h20a4 4 0 0 0 4-4v-5" /></svg>
          <strong>{t('Dépose tout en vrac', 'Drop everything here')}</strong>
          <span className="gris">{t('Scans, photos de téléphone, PDF de dix pages : chaque pièce est lue, reconnue et rangée. Ton profil se remplit avec.', 'Scans, phone photos, ten-page PDFs: each document is read, recognised and filed, and fills in your profile.')}</span>
          <span className="btn">{t('Choisir des fichiers', 'Choose files')}</span>
        </label>
        {recent.length > 0 && <section className="carte reconnues" aria-live="polite">
          <header><b>{waiting ? t(`Lecture de ${waiting} ${waiting > 1 ? 'pièces' : 'pièce'}…`, `Reading ${waiting} ${waiting > 1 ? 'documents' : 'document'}…`) : loose.length ? t('Il reste un type à choisir', 'One type left to choose') : t('Tout est rangé', 'Everything is filed')}</b>{filled > 0 && <span className="petit"><span className="ok">{t(`${filled} ${filled > 1 ? 'cases remplies' : 'case remplie'} dans ton profil.`, `${filled} profile ${filled > 1 ? 'fields' : 'field'} filled in.`)}</span> <Link href={docs.some(d => d.info?.notes?.length) ? '/dossier/profil?partie=heures' : '/dossier/profil'}>{t('Vérifier', 'Check')}</Link></span>}</header>
          <ul>{recent.map(({ s, d, i, n }) => {
            const wait = s.state === 'envoi' || (d && busy(d.id)), bad = s.state === 'refuse' || s.state === 'perdu', r = d ? reads[d.id] : undefined
            return <li className="rang" key={`${s.key}-${d?.id ?? ''}`}>
              {wait ? <span className="tourne" aria-hidden="true" /> : <span className={`rond${bad ? ' non' : d?.kind === 'autre' ? '' : ' plein'}`}>{!bad && d?.kind !== 'autre' && <Check />}</span>}
              <div className="titre"><b>{d && !wait ? (d.kind === 'autre' ? t('Type à choisir', 'Type to choose') : t(DOC_KINDS[d.kind])) : s.name}</b>
                {bad ? <span className="petit ko">{s.state === 'perdu' ? t("N'est pas passé. Dépose-le à nouveau.", 'Did not go through. Drop it again.') : `${t("N'a pas été ajouté", 'Was not added')}${t.colon}${t(s.why ?? '')}.`}</span> : wait ? <span className="petit gris">{s.state === 'envoi' ? t('Envoi…', 'Uploading…') : t('Lecture en cours…', 'Reading…')}</span> : d && <><Info d={d} /><span className="petit gris">{d.filename}{r?.filled ? t(`, ${r.filled} ${r.filled > 1 ? 'cases remplies' : 'case remplie'}`, `, ${r.filled} ${r.filled > 1 ? 'fields' : 'field'} filled in`) : ''}</span>{r?.status === 'error' && <span className="petit ko">{t(r.error ?? '')}</span>}</>}
                {n > 1 && i === n - 1 && d?.part && <button className="lien petit" disabled={pending} onClick={() => start(async () => { await keepWhole(d.part!); setSent(l => l.filter(x => x.key !== s.key)) })}>{t(`Ce PDF réunissait ${n} pièces. Le garder en un seul fichier`, `This PDF held ${n} documents. Keep it as one file`)}</button>}</div>
              {d && !wait && <span className="gestes"><select className="doux" aria-label={`${t('Type de', 'Type of')} ${d.filename}`} value={d.kind} disabled={pending} onChange={e => start(() => changeKind(d.id, e.target.value as DocKind))}>{Object.entries(DOC_KINDS).map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}</select><a href={`/pieces/${d.id}`} target="_blank">{t('Voir', 'View')}<span className="sr">{t.colon}{d.filename}</span></a></span>}
            </li>
          })}</ul></section>}
      </div>
      {unclear > 0 && <p className="note alerte" style={{ marginTop: 20 }}><span><b>{t(`${unclear} ${unclear > 1 ? 'nombres d’heures peuvent' : 'nombre d’heures peut'} vouloir dire plusieurs choses.`, `${unclear} hour ${unclear > 1 ? 'figures' : 'figure'} could mean several things.`)}</b> <Link href="/dossier/profil?partie=heures">{t('Dire au site de quoi il s’agit', 'Tell the site what they are')}</Link></span></p>}
      {later.length > 0 && <section className="groupe"><h2>{t('À classer', 'To sort')}</h2><div className="carte pad" style={{ paddingBlock: 16 }}><p className="petit gris">{t("Choisis le type de ces fichiers pour que les agents puissent s'en servir.", 'Choose what these files are so the agents can use them.')}</p>{files(later, true)}</div></section>}
      <section className="groupe"><h2>{t('Ce qui te sert', 'What you need')}</h2><ul className="liste">{sections.main.map(row)}</ul></section>
      {sections.kept.length > 0 && <details className="groupe"><summary>{t('Aussi dans ton dossier', 'Also in your file')} ({sections.kept.length})</summary><p className="petit gris" style={{ margin: '0 4px 12px' }}>{t('Peu de compagnies les demandent. Le site les joint seulement quand une offre les réclame.', 'Few airlines ask for these. The site only attaches them when a job requires them.')}</p><ul className="liste">{sections.kept.map(row)}</ul></details>}
      <section className="groupe"><h2>{t('Tes propres fichiers', 'Your own files')}</h2><div className={`carte pad pile${over === 'perso' ? ' dessus' : ''}`} {...zone('perso', 'perso')}>
        <div className="ligne" style={{ justifyContent: 'space-between' }}><p className="petit gris" style={{ flex: '1 1 260px' }}>{t('Tout ce que tu veux joindre à tes e-mails, sous le nom que tu choisis.', 'Anything you want to attach to your e-mails, under the name you choose.')}</p><label className="btn">{t('Ajouter', 'Add')}<span className="sr">{t.colon}{t('Tes propres fichiers', 'Your own files')}</span><input className="sr" type="file" multiple accept={ACCEPT} disabled={pending} onChange={e => { void send(e.target.files, 'perso'); e.target.value = '' }} /></label></div>
        {perso.length > 0 && <ul>{perso.map(d => <li className="fichier mien" key={d.id + d.label}><input className="nom" type="text" aria-label={t('Nom du fichier joint', 'Name of the attached file')} defaultValue={d.label || d.filename} maxLength={100} disabled={pending} onBlur={e => { const v = e.target.value.trim(); if (!v) e.target.value = d.label || d.filename; else if (v !== d.label) start(() => renameDoc(d.id, v)) }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /><a href={`/pieces/${d.id}`} target="_blank" style={{ flex: 'none' }}>{t('Voir', 'View')}</a><button className="lien rouge" disabled={pending} onClick={() => start(() => deleteDoc(d.id))} aria-label={`${t('Supprimer', 'Delete')} ${d.label || d.filename}`}>{t('Supprimer', 'Delete')}</button></li>)}</ul>}</div></section>
      <p className="petit gris" style={{ marginTop: 24, paddingLeft: 4 }}>{t('Une compagnie demande autre chose ? Son offre te le dit, et tu l’ajoutes là-bas.', 'An airline wants something else? Its job tells you, and you add it there.')} <Link href="/offres">{t('Voir les offres', 'See the jobs')}</Link></p>
    </div>
  )
}
