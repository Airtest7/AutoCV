'use client'
import Link from 'next/link'
import { useState, useTransition, type DragEvent } from 'react'
import { changeKind, deleteDoc, dropFiles, type DropResult } from '../app/actions'
import type { Section, Slot } from '../lib/checklist'
import type { Doc } from '../lib/db'
import { DOC_KINDS, type DocKind } from '../lib/types'
import { Check } from './ui'
import { ACCEPT, MAX } from './Upload'


const companies = (n: number) => `${n} ${n > 1 ? 'compagnies' : 'compagnie'}`

export function Pieces({ docs, sections, coverage }: { docs: Doc[]; sections: Section[]; coverage: { total: number; covered: number } }) {
  const [over, setOver] = useState<string | null>(null), [pending, start] = useTransition()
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
        <select aria-label={`Type de ${d.filename}`} value={sort ? d.kind : ''} disabled={pending} onChange={e => start(() => changeKind(d.id, e.target.value as DocKind))}>
          {!sort && <option value="">Déplacer</option>}
          {Object.entries(DOC_KINDS).filter(([k]) => sort || k !== d.kind).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <button className="lien rouge" disabled={pending} onClick={() => start(() => deleteDoc(d.id))} aria-label={`Supprimer ${d.filename}`}>Supprimer</button>
      </li>))}</ul>)

  const slots = sections.flatMap(s => s.slots), have = (k: DocKind) => docs.filter(d => d.kind === k)
  const count = slots.filter(s => have(s.kind).length).length
  const loose = docs.filter(d => d.kind === 'autre' || d.kind === 'lettre')

  const row = (s: Slot) => {
    const mine = have(s.kind), label = DOC_KINDS[s.kind]
    const use = [s.asked.length && `demandé par ${companies(s.asked.length)}`, s.proves.length && (s.asked.length ? `utile pour ${s.proves.length} ${s.proves.length > 1 ? 'autres' : 'autre'}` : `utile pour ${companies(s.proves.length)}`)].filter(Boolean).join(', ')
    return (
      <li key={s.kind} className={`rang${over === s.kind ? ' dessus' : ''}`} {...zone(s.kind, s.kind)}>
        <span className={`rond${mine.length ? ' plein' : ''}`}>{mine.length > 0 && <Check />}</span>
        <div className="titre"><b>{label}</b><span className="petit gris">{s.hint}</span>{use && <span className="petit gris" title={[...s.asked, ...s.proves].join(', ')}>{use[0].toUpperCase() + use.slice(1)}</span>}</div>
        <label className="lien">Ajouter<span className="sr"> : {label}</span>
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
          <strong>{pending ? 'Un instant…' : 'Dépose tout en vrac'}</strong>
          <span className="petit gris">Le site range chaque fichier à sa place. PDF, JPG ou PNG, 10 Mo maximum.</span>
        </label>
        <div aria-live="polite" className="petit" style={{ padding: '0 4px' }}>
          {result && result.added.length > 0 && <p>{result.added.length === 1 ? '1 pièce ajoutée.' : `${result.added.length} pièces ajoutées.`}{result.filled.length > 0 && <> Ton CV a complété ton profil. <Link href="/dossier/profil">Vérifier le profil</Link></>}{result.reading > 0 && <> {result.reading > 1 ? `${result.reading} pièces sont` : 'Une pièce est'} en cours de lecture pour remplir ton profil. <Link href="/dossier/profil">Voir</Link></>}</p>}
          {result?.refused.map(r => <p className="ko" key={r.name}>{r.name} n'a pas été ajouté : {r.why}.</p>)}
          {failed.map(n => <p className="ko" key={n}>{n} n'est pas passé. Dépose-le à nouveau.</p>)}
        </div>
        <div className="bilan">
          <p><b>{count} {count > 1 ? 'types de pièces' : 'type de pièce'} sur {slots.length}.</b> <span className="gris">Tu as tout ce que demandent {coverage.covered} {coverage.covered > 1 ? 'compagnies' : 'compagnie'} sur {coverage.total}.</span></p>
          <div className="jauge" aria-hidden="true"><i style={{ width: `${(count / slots.length) * 100}%` }} /></div>
        </div>
      </div>
      {loose.length > 0 && <section className="groupe"><h2>{loose.some(d => d.kind === 'autre') ? 'À classer' : 'Lettre déposée'}</h2><div className="carte pad" style={{ paddingBlock: 16 }}><p className="petit gris">{loose.some(d => d.kind === 'autre') ? "Choisis le type de ces fichiers pour que les agents puissent s'en servir." : 'Son texte sert de base à ta lettre générale.'}</p>{files(loose, true)}</div></section>}
      {sections.map(s => <section className="groupe" key={s.title}><h2>{s.title}</h2><ul className="liste">{s.slots.map(row)}</ul></section>)}
    </div>
  )
}
