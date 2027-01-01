'use client'
import type { Cv } from '../lib/cv'
import { useT } from './Lang'

export function CvEditor({ cv, onChange }: { cv: Cv; onChange: (cv: Cv) => void }) {
  const t = useT(), set = (i: number, patch: Partial<Cv['sections'][number]>) => onChange({ ...cv, sections: cv.sections.map((s, n) => (n === i ? { ...s, ...patch } : s)) })
  return (
    <div className="pile">
      <label className="champ">{t('Titre du CV', 'Resume headline')}<input value={cv.headline} onChange={e => onChange({ ...cv, headline: e.target.value })} /></label>
      <label className="champ">{t('Présentation', 'Summary')}<textarea value={cv.summary} onChange={e => onChange({ ...cv, summary: e.target.value })} /></label>
      {cv.sections.map((s, i) => (
        <div className="carte section" key={i}>
          <input aria-label={`${t('Titre de la section', 'Section title')} ${i + 1}`} value={s.title} placeholder={t('Titre de la section', 'Section title')} onChange={e => set(i, { title: e.target.value })} />
          <textarea aria-label={`${t('Contenu de', 'Content of')} ${s.title || `section ${i + 1}`}`} value={s.body} onChange={e => set(i, { body: e.target.value })} />
          <div><button type="button" className="lien rouge petit" onClick={() => onChange({ ...cv, sections: cv.sections.filter((_, n) => n !== i) })}>{t('Retirer cette section', 'Remove this section')}</button></div>
        </div>))}
      <div><button type="button" className="btn" onClick={() => onChange({ ...cv, sections: [...cv.sections, { title: '', body: '' }] })}>{t('Ajouter une section', 'Add a section')}</button></div>
      <p className="petit gris">{t('Commence une ligne par un tiret pour en faire une puce. Ton nom et tes coordonnées viennent de ton profil.', 'Start a line with a dash to make it a bullet. Your name and contact details come from your profile.')}</p>
    </div>
  )
}
