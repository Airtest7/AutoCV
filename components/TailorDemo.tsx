'use client'
import { useState } from 'react'
import type { Demo } from '../lib/landing'
import { useT } from './Lang'
import { Check } from './ui'

/** Le même CV, avant et après, pour trois vraies annonces. */
export function TailorDemo({ items }: { items: Demo[] }) {
  const t = useT(), [at, setAt] = useState(0), [on, setOn] = useState(true), x = items[at], said = x.points.filter(p => p.said || on).length
  return (
    <div className="essai-cv">
      <div className="essai-choix"><div role="group" aria-label={t('Compagnie', 'Airline')}>{items.map((o, i) => <button key={o.airline} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{o.airline}</button>)}</div><label><input type="checkbox" className="bascule" checked={on} onChange={e => setOn(e.target.checked)} />{t('Adapter le CV', 'Tailor the resume')}</label></div>
      <div className="essai-corps">
        <div className="essai-points"><p aria-live="polite"><b>{said}</b>{t(` point${said > 1 ? 's' : ''} sur ${x.points.length}`, ` of ${x.points.length} points`)}<small>{t('demandés par l’annonce, dits par le CV', 'asked by the ad, covered by the resume')}</small></p>
          <ul>{x.points.map(p => <li key={p.label} className={p.said ? 'dit' : on ? 'ajoute' : ''}>{p.said || on ? <Check /> : <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 8h8" /></svg>}{p.label}</li>)}</ul></div>
        <div className="essai-page" key={`${at}-${on}`}><strong>{x.pilot}</strong>{x.lines.filter(l => on || !l.added).map((l, i) => l.head ? <h4 key={i}>{l.s}</h4> : <p key={i} className={l.added ? 'plus' : undefined}>{l.s}</p>)}</div>
      </div>
    </div>
  )
}
