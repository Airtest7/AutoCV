'use client'
import type { Cv } from '../lib/cv'

export function CvEditor({ cv, onChange }: { cv: Cv; onChange: (cv: Cv) => void }) {
  const set = (i: number, patch: Partial<Cv['sections'][number]>) => onChange({ ...cv, sections: cv.sections.map((s, n) => (n === i ? { ...s, ...patch } : s)) })
  return (
    <div className="pile">
      <label className="champ">Titre du CV<input value={cv.headline} onChange={e => onChange({ ...cv, headline: e.target.value })} /></label>
      <label className="champ">Présentation<textarea value={cv.summary} onChange={e => onChange({ ...cv, summary: e.target.value })} /></label>
      {cv.sections.map((s, i) => (
        <div className="carte section" key={i}>
          <input aria-label={`Titre de la section ${i + 1}`} value={s.title} placeholder="Titre de la section" onChange={e => set(i, { title: e.target.value })} />
          <textarea aria-label={`Contenu de ${s.title || `la section ${i + 1}`}`} value={s.body} onChange={e => set(i, { body: e.target.value })} />
          <div><button type="button" className="lien rouge petit" onClick={() => onChange({ ...cv, sections: cv.sections.filter((_, n) => n !== i) })}>Retirer cette section</button></div>
        </div>))}
      <div><button type="button" className="btn" onClick={() => onChange({ ...cv, sections: [...cv.sections, { title: '', body: '' }] })}>Ajouter une section</button></div>
      <p className="petit gris">Commence une ligne par un tiret pour en faire une puce. Ton nom et tes coordonnées viennent de ton profil.</p>
    </div>
  )
}
