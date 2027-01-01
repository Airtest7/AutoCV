'use client'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { sendInput } from '../app/actions'
import { Sheet } from './ui'

/** Page du site carrière en direct. Les gestes du candidat sont rejoués par l'agent, qui reprend dès que c'est validé. */
export function Live({ id, code, airline, left, onDone, onClose }: { id: string; code: string; airline: string; left: number; onDone: () => void; onClose: () => void }) {
  const [src, setSrc] = useState(''), [text, setText] = useState(''), down = useRef<{ x: number; y: number } | null>(null), done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    let alive = true, url = ''
    const tick = async () => {
      while (alive) {
        try {
          const r = await fetch(`/direct/${id}`, { cache: 'no-store' })
          if (!alive) return
          if (r.status !== 200) return done.current()
          const next = URL.createObjectURL(await r.blob()); setSrc(next); if (url) URL.revokeObjectURL(url); url = next
        } catch { /* réseau coupé : on réessaie */ }
        await new Promise(r => setTimeout(r, 450))
      }
    }
    void tick()
    return () => { alive = false; if (url) URL.revokeObjectURL(url) }
  }, [id])
  const at = (e: PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(), c = (n: number) => Math.min(1, Math.max(0, n)); return { x: c((e.clientX - b.left) / b.width), y: c((e.clientY - b.top) / b.height) } }
  return (
    <Sheet code={code} title="Une vérification, et c'est reparti" subtitle={airline} onClose={onClose}>
      <div className="direct">
        <p className="gris">Réponds ci-dessous comme sur le site. L'agent reprend tout seul juste après.{left > 1 && ` Il y en a ${left}, elles s’enchaînent.`}</p>
        <div className="ecran" role="application" aria-label="Page du site carrière" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); down.current = at(e) }} onPointerUp={e => {
          const a = down.current, b = at(e); down.current = null; if (!a) return
          void sendInput(id, Math.hypot(a.x - b.x, a.y - b.y) < .02 ? { t: 'click', ...a } : { t: 'drag', ...a, x2: b.x, y2: b.y })
        }} onWheel={e => void sendInput(id, { t: 'scroll', dy: Math.max(-2000, Math.min(2000, e.deltaY)) })}>{src && <img src={src} alt="" draggable={false} />}</div>
        <form className="ligne" style={{ width: 'min(440px, 100%)', flexWrap: 'nowrap' }} onSubmit={e => { e.preventDefault(); if (text) { void sendInput(id, { t: 'type', text }); setText('') } }}>
          <label className="champ" style={{ flex: 1 }}><span className="sr">Texte à écrire dans la page</span><input value={text} maxLength={200} placeholder="Un texte à recopier ?" autoComplete="off" onChange={e => setText(e.target.value)} /></label><button className="btn" disabled={!text}>Écrire</button>
        </form>
      </div>
    </Sheet>
  )
}
