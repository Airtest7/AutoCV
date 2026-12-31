'use client'
import { useState, useTransition } from 'react'
import { changeKind, deleteDoc, dropFiles, type DropResult } from '../app/actions'
import type { Doc } from '../lib/db'
import { DOC_KINDS, type DocKind } from '../lib/types'

export function Pieces({ docs }: { docs: Doc[] }) {
  const [over, setOver] = useState(false), [pending, start] = useTransition()
  const [result, setResult] = useState<DropResult | null>(null), [failed, setFailed] = useState(false)
  const send = (files: FileList | null) => {
    if (!files?.length) return
    const all = [...files]
    setFailed(false); setResult(null)
    start(async () => {
      // Un envoi par fichier : une pièce refusée ne bloque pas les autres.
      const sum: DropResult = { added: [], refused: [], filled: [] }
      for (const f of all) {
        if (f.size > 10 * 1024 * 1024) { sum.refused.push({ name: f.name, why: 'plus de 10 Mo' }); continue }
        const form = new FormData(); form.append('files', f)
        try { const r = await dropFiles(form); sum.added.push(...r.added); sum.refused.push(...r.refused); sum.filled.push(...r.filled) } catch { setFailed(true) }
      }
      setResult(sum)
    })
  }
  return (
    <div className="pile">
      <label className={`depot${over ? ' dessus' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); send(e.dataTransfer.files) }}>
        <input className="sr" type="file" multiple accept=".pdf,.jpg,.jpeg,.png" disabled={pending} onChange={e => { send(e.target.files); e.target.value = '' }} />
        <strong>{pending ? 'Lecture de tes pièces…' : 'Dépose toutes tes pièces'}</strong>
        <span className="discret">CV, licence, médical, carnet de vol, MCC, passeport… en vrac. PDF, JPG ou PNG, 10 Mo maximum par fichier.</span>
      </label>
      <div aria-live="polite">
        {result && result.added.length > 0 && <p>{result.added.length === 1 ? '1 pièce ajoutée.' : `${result.added.length} pièces ajoutées.`}{result.filled.length > 0 && ' Ton profil a été complété avec ton CV : vérifie-le.'}</p>}
        {result?.refused.map(r => <p className="erreur" key={r.name}>{r.name} n'a pas été ajouté : {r.why}.</p>)}
        {failed && <p className="erreur">Une pièce n'est pas passée. Dépose-la à nouveau.</p>}
      </div>
      {docs.length > 0 && (
        <section className="panneau"><h2>Tes pièces</h2>
          <ul className="pieces">{docs.map(d => (
            <li key={d.id}>
              <a href={`/pieces/${d.id}`} target="_blank" title={d.filename}>{d.filename}</a>
              <select aria-label={`Type de ${d.filename}`} value={d.kind} onChange={e => start(() => changeKind(d.id, e.target.value as DocKind))}>
                {Object.entries(DOC_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
              <button className="lien" onClick={() => start(() => deleteDoc(d.id))} aria-label={`Supprimer ${d.filename}`}>Supprimer</button>
            </li>))}</ul>
        </section>)}
    </div>
  )
}
