'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { answer, settle } from '../app/actions'
import type { Application, AppStatus } from '../lib/types'
import { Upload } from './Offers'

type View = Application & { code: string; airline: string; title: string; url: string }
const STATE: Record<AppStatus, [string, string]> = { queued: ['', 'En file'], running: ['route', 'Agent en cours'], needs_you: ['attente', 'Ta réponse est attendue'], submitted: ['ok', 'Envoyée'], failed: ['ko', 'Bloquée'] }
const ORDER: AppStatus[] = ['needs_you', 'failed', 'running', 'queued', 'submitted']

function Row({ a }: { a: View }) {
  const [open, setOpen] = useState(false), [pending, start] = useTransition(), [given, setGiven] = useState<string[]>([]), [error, setError] = useState(false)
  const [cls, label] = STATE[a.status], last = a.events.at(-1)
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } })
  const docs = a.asks.filter(x => x.type === 'document')
  return (
    <li className={`strip ${cls}`}>
      <div className="rang simple">
        <div className="code">{a.code}</div>
        <div className="poste"><b>{a.airline}</b><span>{a.title}</span><span className="discret">{a.reference ? `Référence ${a.reference}` : last?.message}</span></div>
        <div className="cote"><span className={`etat ${cls}`}>{label}</span><button className="lien" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Fermer' : 'Journal'}</button></div>
      </div>
      {a.status === 'needs_you' && (
        <form className="detail" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => answer(a.id, f)) }}>
          <div className="demande">
            {a.asks.map(x => x.type === 'question'
              ? <label className="champ" key={x.key}>{x.label}{x.options ? <select name={x.key} required defaultValue=""><option value="" disabled>Choisir</option>{x.options.map(o => <option key={o}>{o}</option>)}</select> : <input name={x.key} required />}</label>
              : x.type === 'document'
                ? <div className="manque" key={x.kind + x.label}><span>Pièce demandée : {x.label}</span>{given.includes(x.kind) ? <span className="etat ok">Ajoutée</span> : <Upload kind={x.kind} label="Ajouter" onDone={() => setGiven(g => [...g, x.kind])} />}</div>
                : <p key={x.label}>{x.label} <a href={a.url} target="_blank" rel="noreferrer">Ouvrir le site de {a.airline}</a></p>)}
            {a.uncertain
              ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}><button type="button" className="btn main" disabled={pending} onClick={() => run(() => settle(a.id, true))}>Elle est bien arrivée</button><button type="button" className="btn" disabled={pending} onClick={() => run(() => settle(a.id, false))}>Rien reçu, renvoyer</button></div>
              : <div><button className="btn main" disabled={pending || docs.some(d => !given.includes(d.kind))}>Reprendre la candidature</button></div>}
          </div>
        </form>)}
      {a.status === 'failed' && <div className="detail"><div><button className="btn" disabled={pending} onClick={() => run(() => answer(a.id, new FormData()))}>Relancer l'agent</button></div></div>}
      {error && <p className="erreur" role="alert" style={{ padding: '0 20px 16px' }}>Ça n'a pas marché. Réessaie.</p>}
      {open && <div className="detail"><ol className="journal" style={{ margin: 0, padding: 0, listStyle: 'none' }}>{a.events.map((e, i) => <li key={i}><time dateTime={e.at} suppressHydrationWarning>{new Date(e.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time><span>{e.message}</span></li>)}</ol></div>}
    </li>
  )
}

export function Tracking({ apps }: { apps: View[] }) {
  const router = useRouter(), active = apps.some(a => a.status === 'queued' || a.status === 'running')
  useEffect(() => { if (!active) return; const t = setInterval(() => router.refresh(), 2000); return () => clearInterval(t) }, [active, router])
  return <ul className="strips">{[...apps].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)).map(a => <Row key={a.id} a={a} />)}</ul>
}
