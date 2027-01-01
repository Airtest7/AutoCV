'use client'
import Link from 'next/link'
import { useState, useTransition, type DragEvent } from 'react'
import { changeKind, deleteDoc, dropFiles, type DropResult } from '../app/actions'
import type { Section, Slot } from '../lib/checklist'
import type { Doc } from '../lib/db'
import { DOC_KINDS, type DocKind } from '../lib/types'
import { useT } from './Lang'
import { Check } from './ui'
import { ACCEPT, MAX } from './Upload'

export function Pieces({ docs, sections }: { docs: Doc[]; sections: Section[] }) {
  const t = useT(), [over, setOver] = useState<string | null>(null), [pending, start] = useTransition()
  const [result, setResult] = useState<DropResult | null>(null), [failed, setFailed] = useState<string[]>([])

  const send = (files: FileList | null, kind?: DocKind) => {
    if (!files?.length) return
    const all = [...files]
    setFailed([]); setResult(null)
    start(async () => {
      // Un envoi par fichier : une pièce refusée ne bloque pas les autres.
      const sum: DropResult = { added: [], refused: [], filled: [], reading: 0 }, lost: string[] = []
      for (const f of all) {
        if (f.size > MAX) { sum.refused.push({ name: f.name, why: 'plus de 10 Mo' }); continue }
        const form = new FormData(); form.append('files', f); if (kind) form.append('kind', kind)
        try { const r = await dropFiles(form); sum.added.push(...r.added); sum.refused.push(...r.refused); sum.filled.push(...r.filled); sum.reading += r.reading } catch { lost.push(f.name) }
      }
      setResult(sum); setFailed(lost)
    })
  }
  const zone = (id: string, kind?: DocKind) => ({
    onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(id) },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null) },
    onDrop: (e: DragEvent) => { e.preventDefault(); setOver(null); if (!pending) send(e.dataTransfer.files, kind) },
  })
  const files = (list: Doc[], sort = false) => (
    <ul className="suite">{list.map(d => (
      <li className="fichier" key={d.id}>
        <a href={`/pieces/${d.id}`} target="_blank" title={d.filename}>{d.filename}</a>
        <select aria-label={`${t('Type de', 'Type of')} ${d.filename}`} value={sort ? d.kind : ''} disabled={pending} onChange={e => start(() => changeKind(d.id, e.target.value as DocKind))}>
          {!sort && <option value="">{t('Déplacer', 'Move')}</option>}
          {Object.entries(DOC_KINDS).filter(([k]) => sort || k !== d.kind).map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
        </select>
        <button className="lien rouge" disabled={pending} onClick={() => start(() => deleteDoc(d.id))} aria-label={`${t('Supprimer', 'Delete')} ${d.filename}`}>{t('Supprimer', 'Delete')}</button>
      </li>))}</ul>)

  const have = (k: DocKind) => docs.filter(d => d.kind === k), loose = docs.filter(d => d.kind === 'autre'), one = result?.added.length === 1
  const row = (s: Slot) => {
    const mine = have(s.kind), label = t(DOC_KINDS[s.kind])
    return (
      <li key={s.kind} className={`rang${over === s.kind ? ' dessus' : ''}`} {...zone(s.kind, s.kind)}>
        <span className={`rond${mine.length ? ' plein' : ''}`}>{mine.length > 0 && <Check />}</span>
        <div className="titre"><b>{label}</b><span className="petit gris">{t(s.hint)}</span></div>
        <label className="lien">{t('Ajouter', 'Add')}<span className="sr">{t.colon}{label}</span>
          <input className="sr" type="file" multiple accept={ACCEPT} disabled={pending} onChange={e => { send(e.target.files, s.kind); e.target.value = '' }} /></label>
        {mine.length > 0 && files(mine)}
      </li>)
  }
  return (
    <div>
      <div className="pile">
        <label className={`depot${over === 'tout' ? ' dessus' : ''}`} {...zone('tout')}>
          <input className="sr" type="file" multiple accept={ACCEPT} disabled={pending} onChange={e => { send(e.target.files); e.target.value = '' }} />
          <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 26V7M12.5 14 20 6.5l7.5 7.5M6 25v5a4 4 0 0 0 4 4h20a4 4 0 0 0 4-4v-5" /></svg>
          <strong>{pending ? t('Un instant…', 'One moment…') : t('Dépose tout en vrac', 'Drop everything here')}</strong>
          <span className="petit gris">{t('Le site range chaque fichier à sa place. PDF, JPG ou PNG, 10 Mo maximum.', 'The site puts each file in its place. PDF, JPG or PNG, 10 MB maximum.')}</span>
        </label>
        <div aria-live="polite" className="petit" style={{ padding: '0 4px' }}>
          {result && result.added.length > 0 && <p>{one ? t('1 pièce ajoutée.', '1 document added.') : t(`${result.added.length} pièces ajoutées.`, `${result.added.length} documents added.`)}{result.filled.length > 0 && <> <b className="ok">{t(`Ton CV a rempli ${result.filled.length} cases de ton profil.`, `Your resume filled in ${result.filled.length} profile fields.`)}</b> <Link href="/dossier/profil">{t('Vérifier', 'Check')}</Link></>}{result.reading > 0 && <> {t('Lecture en cours pour remplir ton profil.', 'Reading in progress to fill in your profile.')} <Link href="/dossier/profil">{t('Voir', 'View')}</Link></>}</p>}
          {result?.refused.map(r => <p className="ko" key={r.name}>{r.name} {t("n'a pas été ajouté", 'was not added')}{t.colon}{t(r.why)}.</p>)}
          {failed.map(n => <p className="ko" key={n}>{n} {t("n'est pas passé. Dépose-le à nouveau.", 'did not go through. Drop it again.')}</p>)}
        </div>
      </div>
      {loose.length > 0 && <section className="groupe"><h2>{t('À classer', 'To sort')}</h2><div className="carte pad" style={{ paddingBlock: 16 }}><p className="petit gris">{t("Choisis le type de ces fichiers pour que les agents puissent s'en servir.", 'Choose what these files are so the agents can use them.')}</p>{files(loose, true)}</div></section>}
      {sections.map(s => <section className="groupe" key={s.title}><h2>{t(s.title)}</h2><ul className="liste">{s.slots.map(row)}</ul></section>)}
      <p className="petit gris" style={{ marginTop: 24, paddingLeft: 4 }}>{t('Rien n’est obligatoire ici. Chaque offre te dit ce qu’il lui manque.', 'Nothing is mandatory here. Each job tells you what is missing.')} <Link href="/offres">{t('Voir les offres', 'See the jobs')}</Link></p>
    </div>
  )
}
