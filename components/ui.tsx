'use client'
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { useT } from './Lang'

export const Check = () => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 8.5 3.2 3.2L13 5" /></svg>
/** Chaque compagnie garde toujours la même teinte, tirée de son code. */
const HUES = [212, 198, 176, 152, 32, 14, 344, 268, 236]
export const Tile = ({ code }: { code: string }) => <span className="tuile" aria-hidden="true" style={{ '--h': HUES[[...code].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % HUES.length] } as CSSProperties}>{code}</span>

export function Segments<T extends string>({ value, options, onPick, label }: { value: T; options: [T, string][]; onPick: (v: T) => void; label: string }) {
  return <div className="segments" role="group" aria-label={label}>{options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}</div>
}

/** Feuille modale native : Échap, clic à côté et retour du focus sont gérés par le navigateur. */
export function Sheet({ code, title, subtitle, large, onClose, footer, children }: { /** Deux colonnes, sur un écran assez grand. */ large?: boolean; code?: string; title: string; subtitle?: string; onClose: () => void; footer?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), t = useT()
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); document.documentElement.style.overflow = 'hidden'; return () => { document.documentElement.style.overflow = '' } }, [])
  return (
    <dialog ref={ref} className={large ? 'feuille large' : 'feuille'} aria-label={title} onClose={onClose} onMouseDown={e => { if (e.target === ref.current) ref.current.close() }}>
      <header>{code ? <Tile code={code} /> : <span />}<div><h2>{title}</h2>{subtitle && <p className="petit gris">{subtitle}</p>}</div>
        <button type="button" className="fermer" aria-label={t('Fermer', 'Close')} onClick={() => ref.current?.close()}><svg viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m2 2 8 8M10 2l-8 8" /></svg></button></header>
      <div className="corps">{children}</div>
      {footer && <footer>{footer}</footer>}
    </dialog>
  )
}
