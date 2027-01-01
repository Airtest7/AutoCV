'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { COLORS, FONTS, MODELS, PRESETS, type Font, type Model, type Style } from '../lib/style'
import { useT } from './Lang'
import { Segments } from './ui'
import { Upload } from './Upload'

/** Miniature d'un modèle, dans la couleur choisie. */
function Mini({ model }: { model: Model }) {
  const l = (x: number, y: number, w: number, o = .28, h = 2.4) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={1.2} fill="#0b1a2c" opacity={o} />, c = (x: number, y: number, w: number, h = 3) => <rect key={`c${x}-${y}`} x={x} y={y} width={w} height={h} rx={1.4} fill="var(--teinte)" />
  const block = (x: number, y: number, w: number) => [l(x, y, w), l(x, y + 5, w * .86), l(x, y + 10, w * .62)]
  return <svg viewBox="0 0 60 84" aria-hidden="true"><rect width="60" height="84" rx="4" fill="#fff" />
    {model === 'sobre' && <>{l(8, 9, 26, .85, 5)}{l(8, 17, 18)}{c(8, 27, 14)}{block(8, 33, 44)}{c(8, 50, 14)}{block(8, 56, 44)}</>}
    {model === 'bandeau' && <><path d="M0 4a4 4 0 0 1 4-4h52a4 4 0 0 1 4 4v18H0z" fill="var(--teinte)" /><rect x="8" y="7" width="26" height="4.6" rx="1.4" fill="#fff" /><rect x="8" y="14.5" width="18" height="2.2" rx="1" fill="#fff" opacity=".6" />{c(8, 30, 14)}{block(8, 36, 44)}{c(8, 53, 14)}{block(8, 59, 44)}</>}
    {model === 'colonne' && <><path d="M0 4a4 4 0 0 1 4-4h15v84H4a4 4 0 0 1-4-4z" fill="var(--teinte)" /><circle cx="9.5" cy="12" r="5" fill="#fff" opacity=".85" />{[24, 30, 36, 46, 52, 58].map(y => <rect key={y} x="4" y={y} width="11" height="2" rx="1" fill="#fff" opacity=".5" />)}{l(25, 9, 24, .85, 5)}{l(25, 18, 16)}{c(25, 28, 12)}{block(25, 34, 28)}{c(25, 51, 12)}{block(25, 57, 28)}</>}
    {model === 'marge' && <>{l(8, 9, 26, .85, 5)}{l(8, 17, 18)}{c(8, 29, 9)}{block(22, 29, 30)}{c(8, 46, 9)}{block(22, 46, 30)}{c(8, 63, 9)}{block(22, 63, 30)}</>}
    {model === 'centre' && <>{l(15, 9, 30, .85, 5)}{l(20, 17, 20)}{c(23, 28, 14)}{block(8, 34, 44)}{c(23, 51, 14)}{block(8, 57, 44)}</>}
  </svg>
}

export function StylePanel({ style, onChange, hasPhoto, letter }: { style: Style; onChange: (s: Style) => void; hasPhoto: boolean; /** Une lettre n'a ni photo ni titres. */ letter?: boolean }) {
  const t = useT(), set = (patch: Partial<Style>) => onChange({ ...style, ...patch }), own = !COLORS.includes(style.color)
  const slide = (k: 'size' | 'space' | 'margin', label: string, min: number, max: number, step: number, shown: string) => <label className="curseur"><span>{label}<output>{shown}</output></span><input type="range" min={min} max={max} step={step} value={style[k]} onChange={e => set({ [k]: Number(e.target.value) })} /></label>
  const flip = (k: 'photo' | 'caps' | 'fit', label: string) => <label className="reglage">{label}<input type="checkbox" className="bascule" checked={style[k]} onChange={e => set({ [k]: e.target.checked })} /></label>
  return (
    <div className="pile" style={{ gap: 22, '--teinte': style.color } as CSSProperties}>
      <fieldset><legend>{t('Modèle', 'Template')}</legend><div className="modeles">{(Object.keys(MODELS) as Model[]).map(m => <button key={m} type="button" aria-pressed={style.model === m} onClick={() => set({ model: m, ...(style.model !== m && { font: PRESETS[m].font, caps: PRESETS[m].caps }) })}><Mini model={m} /><span>{t(MODELS[m][0], MODELS[m][1])}</span></button>)}</div></fieldset>
      <fieldset><legend>{t('Couleur', 'Colour')}</legend><div className="nuancier">{COLORS.map(c => <button key={c} type="button" aria-label={`${t('Couleur', 'Colour')} ${c}`} aria-pressed={style.color === c} style={{ background: c }} onClick={() => set({ color: c })} />)}
        <label className={own ? 'libre choisie' : 'libre'} style={own ? { background: style.color } : undefined}><span className="sr">{t('Choisir une autre couleur', 'Pick another colour')}</span><input type="color" value={style.color} onChange={e => set({ color: e.target.value })} /></label></div></fieldset>
      <fieldset><legend>{t('Police', 'Font')}</legend><div className="polices">{(Object.keys(FONTS) as Font[]).map(f => <button key={f} type="button" aria-pressed={style.font === f} style={{ fontFamily: `cv-${f}` }} onClick={() => set({ font: f })}>{f === 'b612' ? 'B612' : FONTS[f][0]}</button>)}</div>{style.font === 'b612' && <p className="petit gris">{t('La police des écrans de cockpit Airbus.', 'The typeface of Airbus cockpit displays.')}</p>}</fieldset>
      <div className="pile" style={{ gap: 12 }}>{slide('size', t('Taille du texte', 'Text size'), 8, 13, .5, `${t.n(style.size)} pt`)}{slide('space', t('Espacement', 'Spacing'), .6, 1.6, .1, `${Math.round(style.space * 100)} %`)}{slide('margin', t('Marges', 'Margins'), 28, 80, 2, `${t.n(style.margin / 28.35, 1)} cm`)}</div>
      <div className="liste plate">{!letter && (hasPhoto ? flip('photo', t('Photo', 'Photo')) : <div className="reglage"><span>{t('Photo', 'Photo')}</span><Upload kind="photo" label={t('Ajouter', 'Add')} what={t('Photo', 'Photo')} className="btn mini" onDone={() => set({ photo: true })} /></div>)}{!letter && flip('caps', t('Titres en capitales', 'Headings in capitals'))}{flip('fit', t('Tenir sur une page', 'Fit on one page'))}
        <div className="reglage"><span>{t('Papier', 'Paper')}</span><Segments label={t('Papier', 'Paper')} value={style.paper} options={[['a4', 'A4'], ['letter', 'Letter']]} onPick={v => set({ paper: v })} /></div></div>
    </div>
  )
}

/** Le document tel qu'il partira, redessiné à chaque changement. */
export function Preview({ body, label }: { body: Record<string, unknown>; label: string }) {
  const t = useT(), key = JSON.stringify(body), [pages, setPages] = useState<string[]>([]), [busy, setBusy] = useState(true), [error, setError] = useState(false), first = useRef(true)
  useEffect(() => {
    const stop = new AbortController(); setBusy(true)
    const timer = setTimeout(async () => { try { const r = await fetch('/apercu/page', { method: 'POST', body: key, headers: { 'Content-Type': 'application/json' }, signal: stop.signal }); if (!r.ok) throw new Error(String(r.status)); setPages((await r.json()).pages); setError(false); setBusy(false) } catch { if (!stop.signal.aborted) { setError(true); setBusy(false) } } }, first.current ? 0 : 260)
    first.current = false; return () => { clearTimeout(timer); stop.abort() }
  }, [key])
  return <div className={`feuilles${busy ? ' attend' : ''}`} aria-busy={busy}>{error && <p className="ko petit" role="alert">{t('L’aperçu n’a pas pu être dessiné. Change un réglage pour réessayer.', 'The preview could not be drawn. Change a setting to try again.')}</p>}{pages.length ? pages.map((p, i) => <img key={i} src={p} alt={`${label}, page ${i + 1}`} />) : <div className="page-vide" />}</div>
}
