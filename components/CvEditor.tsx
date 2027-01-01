'use client'
import type { Cv, Section } from '../lib/cv'
import { useT } from './Lang'

const Arrow = ({ up }: { up?: boolean }) => <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={up ? 'M3 8.5 7 4.5l4 4' : 'M3 5.5l4 4 4-4'} /></svg>
/** side : le modèle a une colonne, où chaque section peut aller. */
export function CvEditor({ cv, onChange, side, isSide }: { cv: Cv; onChange: (cv: Cv) => void; side?: boolean; isSide?: (s: Section) => boolean }) {
  const t = useT(), set = (i: number, patch: Partial<Section>) => onChange({ ...cv, sections: cv.sections.map((s, n) => (n === i ? { ...s, ...patch } : s)) }), free = (k: 'headline' | 'summary') => cv.auto && { auto: cv.auto.filter(a => a !== k) }
  const move = (i: number, by: number) => { const list = [...cv.sections], [s] = list.splice(i, 1); list.splice(i + by, 0, s); onChange({ ...cv, sections: list }) }, add = (title: string) => onChange({ ...cv, sections: [...cv.sections, { title, body: '' }] })
  const hint = (s: Section) => (/exp[ée]rience|employ/i.test(s.title) ? t('Instructeur FI, Aéroclub de Lyon | 2025 à 2026\n- Ce que tu y as fait, une ligne par idée', 'Flight instructor, Lyon Flying Club | 2025 to 2026\n- What you did there, one idea per line') : /formation|education|training/i.test(s.title) ? t('ATPL intégré, nom de l’école | 2023 à 2025', 'Integrated ATPL, school name | 2023 to 2025') : t('Une ligne par information', 'One line per item'))
  return (
    <div className="pile">
      <label className="champ">{t('Titre du CV', 'Resume headline')}<input value={cv.headline} onChange={e => onChange({ ...cv, ...free('headline'), headline: e.target.value })} /></label>
      <label className="champ">{t('Présentation', 'Summary')}<textarea style={{ minHeight: 84 }} value={cv.summary} onChange={e => onChange({ ...cv, ...free('summary'), summary: e.target.value })} /></label>
      {cv.sections.map((s, i) => (
        <div className="carte section" key={i}>
          <div className="section-tete"><input aria-label={`${t('Titre de la section', 'Section title')} ${i + 1}`} value={s.title} placeholder={t('Titre de la section', 'Section title')} onChange={e => set(i, { title: e.target.value })} />
            <button type="button" className="rond-btn" disabled={i === 0} aria-label={`${t('Monter', 'Move up')} ${s.title}`} onClick={() => move(i, -1)}><Arrow up /></button><button type="button" className="rond-btn" disabled={i === cv.sections.length - 1} aria-label={`${t('Descendre', 'Move down')} ${s.title}`} onClick={() => move(i, 1)}><Arrow /></button></div>
          <textarea aria-label={`${t('Contenu de', 'Content of')} ${s.title || `section ${i + 1}`}`} value={s.body} placeholder={hint(s)} onChange={e => set(i, { body: e.target.value, from: undefined })} />
          <div className="ligne" style={{ justifyContent: 'space-between', gap: 4 }}>{s.from ? <span className="petit ok">{t('Suit ton profil', 'Follows your profile')}</span> : !s.body.trim() ? <span className="petit gris">{t('Vide, donc absente du CV', 'Empty, so left out')}</span> : <span />}
            <span className="ligne" style={{ gap: 14 }}>{side && <label className="petit ligne" style={{ gap: 8 }}><input type="checkbox" className="bascule petite" checked={isSide?.(s) ?? false} onChange={e => set(i, { side: e.target.checked })} />{t('Dans la colonne', 'In the sidebar')}</label>}<button type="button" className="lien rouge petit" onClick={() => onChange({ ...cv, sections: cv.sections.filter((_, n) => n !== i) })}>{t('Retirer', 'Remove')}<span className="sr"> {s.title}</span></button></span></div>
        </div>))}
      <div className="ligne" style={{ gap: 8 }}><button type="button" className="btn mini" onClick={() => add('')}>{t('Ajouter une section', 'Add a section')}</button></div>
      <p className="petit gris">{t('Un tiret en début de ligne fait une puce. Une barre « | » met la date à droite. Ton nom et tes coordonnées viennent de ton profil.', 'Start a line with a dash for a bullet. Use “|” to push the date to the right. Your name and contact details come from your profile.')}</p>
    </div>
  )
}
