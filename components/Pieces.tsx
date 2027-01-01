'use client'
import { useState, useTransition, type DragEvent } from 'react'
import { changeKind, deleteDoc, dropFiles, type DropResult } from '../app/actions'
import type { Section, Slot } from '../lib/checklist'
import type { Doc } from '../lib/db'
import { DOC_KINDS, type DocKind } from '../lib/types'

const MAX = 10 * 1024 * 1024, ACCEPT = '.pdf,.jpg,.jpeg,.png'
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
      const sum: DropResult = { added: [], refused: [], filled: [] }, lost: string[] = []
      for (const f of all) {
        if (f.size > MAX) { sum.refused.push({ name: f.name, why: 'plus de 10 Mo' }); continue }
        const form = new FormData(); form.append('files', f); if (kind) form.append('kind', kind)
        try { const r = await dropFiles(form); sum.added.push(...r.added); sum.refused.push(...r.refused); sum.filled.push(...r.filled) } catch { lost.push(f.name) }
      }
      setResult(sum); setFailed(lost)
    })
  }
  const zone = (id: string, kind?: DocKind) => ({
    onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(id) },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null) },
    onDrop: (e: DragEvent) => { e.preventDefault(); setOver(null); if (!pending) send(e.dataTransfer.files, kind) },
  })
  const files = (list: Doc[]) => (
    <ul className="fichiers">{list.map(d => (
      <li key={d.id}>
        <a href={`/pieces/${d.id}`} target="_blank" title={d.filename}>{d.filename}</a>
        <select aria-label={`Type de ${d.filename}`} value={d.kind} disabled={pending} onChange={e => start(() => changeKind(d.id, e.target.value as DocKind))}>
          {Object.entries(DOC_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <button className="lien" disabled={pending} onClick={() => start(() => deleteDoc(d.id))} aria-label={`Supprimer ${d.filename}`}>Supprimer</button>
      </li>))}</ul>)

  const slots = sections.flatMap(s => s.slots), have = (k: DocKind) => docs.filter(d => d.kind === k)
  const count = slots.filter(s => have(s.kind).length).length
  const loose = docs.filter(d => d.kind === 'autre' || d.kind === 'lettre')

  const row = (s: Slot) => {
    const mine = have(s.kind), label = DOC_KINDS[s.kind]
    return (
      <li key={s.kind} className={`casier${mine.length ? ' ok' : s.asked.length ? ' attente' : ''}${over === s.kind ? ' dessus' : ''}`} {...zone(s.kind, s.kind)}>
        <div><b>{label}</b><span className="discret">{s.hint}</span>
          {(s.asked.length > 0 || s.proves.length > 0) && <div className="discret" title={[...s.asked, ...s.proves].join(', ')}>{[s.asked.length && `Demandé par ${companies(s.asked.length)}`, s.proves.length && (s.asked.length ? `utile pour ${s.proves.length} ${s.proves.length > 1 ? 'autres' : 'autre'}` : `Utile pour ${companies(s.proves.length)}`)].filter(Boolean).join(', ')}</div>}</div>
        <label className="btn" style={{ position: 'relative' }}>Ajouter<span className="sr"> : {label}</span>
          <input className="sr" type="file" multiple accept={ACCEPT} disabled={pending} onChange={e => { send(e.target.files, s.kind); e.target.value = '' }} /></label>
        {mine.length > 0 && files(mine)}
      </li>)
  }
  return (
    <div className="pile">
      <label className={`depot${over === 'tout' ? ' dessus' : ''}`} {...zone('tout')}>
        <input className="sr" type="file" multiple accept={ACCEPT} disabled={pending} onChange={e => { send(e.target.files); e.target.value = '' }} />
        <strong>{pending ? 'Un instant…' : 'Dépose tout en vrac'}</strong>
        <span className="discret">Le site range chaque fichier à sa place. PDF, JPG ou PNG, 10 Mo maximum par fichier.</span>
      </label>
      <div aria-live="polite">
        {result && result.added.length > 0 && <p>{result.added.length === 1 ? '1 pièce ajoutée.' : `${result.added.length} pièces ajoutées.`}{result.filled.length > 0 && ' Ton profil a été complété avec ton CV : vérifie-le plus bas.'}</p>}
        {result?.refused.map(r => <p className="erreur" key={r.name}>{r.name} n'a pas été ajouté : {r.why}.</p>)}
        {failed.map(n => <p className="erreur" key={n}>{n} n'est pas passé. Dépose-le à nouveau.</p>)}
      </div>
      <div className="bilan">
        <p><b>{count} {count > 1 ? 'types de pièces' : 'type de pièce'} sur {slots.length}.</b> Tu as toutes les pièces demandées au dépôt par {coverage.covered} {coverage.covered > 1 ? 'compagnies' : 'compagnie'} sur {coverage.total}.</p>
        <div className="jauge" aria-hidden="true"><i style={{ width: `${(count / slots.length) * 100}%` }} /></div>
      </div>
      {loose.length > 0 && <section><h2 style={{ marginBottom: 12 }}>{loose.some(d => d.kind === 'autre') ? 'À classer' : 'Lettre déposée'}</h2><div className="casier attente"><p className="discret">{loose.some(d => d.kind === 'autre') ? "Choisis le type de ces fichiers pour que les agents puissent s'en servir." : 'Son texte sert de base à tes lettres, plus bas.'}</p>{files(loose)}</div></section>}
      {sections.map(s => <section key={s.title}><h2 style={{ marginBottom: 12 }}>{s.title}</h2><ul className="casiers">{s.slots.map(row)}</ul></section>)}
    </div>
  )
}
