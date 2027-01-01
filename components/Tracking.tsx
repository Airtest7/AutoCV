'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { answer, settle } from '../app/actions'
import type { SentMail } from '../lib/db'
import type { Application, AppStatus } from '../lib/types'
import { Live } from './Live'
import { Sheet, Tile } from './ui'
import { Upload } from './Upload'

type View = Application & { mail: boolean; code: string; airline: string; title: string; url: string; sent: SentMail | null }
const STATE: Record<AppStatus, [string, string]> = { queued: ['gris', 'En file'], running: ['actif', 'Agent en cours'], needs_you: ['attente', 'Ta réponse est attendue'], submitted: ['ok', 'Envoyée'], failed: ['ko', 'Bloquée'] }
const isLive = (a: View) => a.asks[0]?.type === 'live'

function Row({ a, onOpen }: { a: View; onOpen: () => void }) {
  const [pending, start] = useTransition(), [given, setGiven] = useState<string[]>([]), [error, setError] = useState(false)
  const [cls, label] = STATE[a.status], last = a.events.at(-1)
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } })
  const docs = a.asks.filter(x => x.type === 'document')
  return (
    <li className="rang">
      <Tile code={a.code} />
      <div className="titre"><b>{a.airline}</b><span className="petit gris">{a.title}</span><span className={`petit ${cls}`}>{label}{a.status === 'submitted' && !a.real ? ' (essai)' : ''}{a.reference ? `, référence ${a.reference}` : a.status === 'running' && last ? ` : ${last.message}` : ''}</span></div>
      <button className="lien" onClick={onOpen}>Journal<span className="sr"> : {a.airline}</span></button>
      {a.status === 'needs_you' && !isLive(a) && (
        <form className="suite pile" style={{ gap: 12, paddingBlock: 8 }} onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => answer(a.id, f)) }}>
          {a.asks.map(x => x.type === 'question'
            ? <label className="champ" key={x.key}>{x.label}{x.options ? <select name={x.key} required defaultValue=""><option value="" disabled>Choisir</option>{x.options.map(o => <option key={o}>{o}</option>)}</select> : <input name={x.key} required />}</label>
            : x.type === 'document' ? <div className="ligne" style={{ justifyContent: 'space-between' }} key={x.kind + x.label}><span>Pièce demandée : {x.label}</span>{given.includes(x.kind) ? <span className="ok">Ajoutée</span> : <Upload kind={x.kind} label="Ajouter" what={x.label} onDone={() => setGiven(g => [...g, x.kind])} />}</div>
            : <p key={x.label}>{x.label} {a.uncertain && a.url && <a href={a.url} target="_blank" rel="noreferrer">Ouvrir le site de {a.airline}</a>}</p>)}
          {a.uncertain
            ? <div className="ligne"><button type="button" className="btn main" disabled={pending} onClick={() => run(() => settle(a.id, true))}>Elle est bien arrivée</button><button type="button" className="btn" disabled={pending} onClick={() => run(() => settle(a.id, false))}>Rien reçu, renvoyer</button></div>
            : <div><button className="btn main" disabled={pending || docs.some(d => !given.includes(d.kind))}>Reprendre</button></div>}
        </form>)}
      {a.status === 'failed' && <div className="suite ligne"><span className="petit gris">{last?.message}</span><button className="btn" disabled={pending} onClick={() => run(() => answer(a.id, new FormData()))}>Relancer</button></div>}
      {error && <p className="suite ko petit" role="alert">Ça n'a pas marché. Réessaie.</p>}
    </li>
  )
}

export function Tracking({ apps }: { apps: View[] }) {
  const router = useRouter(), [log, setLog] = useState<string | null>(null), [live, setLive] = useState(false), [finished, setFinished] = useState<string[]>([])
  const checks = apps.filter(a => isLive(a) && !finished.includes(a.id)), active = apps.some(a => a.status === 'queued' || a.status === 'running' || isLive(a)), shown = apps.find(a => a.id === log), now = checks[0]
  useEffect(() => { if (!active) return; const t = setInterval(() => router.refresh(), 2000); return () => clearInterval(t) }, [active, router])
  // Une vérification peut revenir plus tard sur la même candidature : on l'oublie dès que l'agent a repris.
  useEffect(() => { setFinished(f => { const keep = f.filter(id => apps.some(a => a.id === id && isLive(a))); return keep.length === f.length ? f : keep }) }, [apps])
  const group = (title: string, list: View[]) => list.length > 0 && <section className="groupe"><h2>{title}</h2><ul className="liste">{list.map(a => <Row key={a.id} a={a} onOpen={() => setLog(a.id)} />)}</ul></section>
  return (
    <>
      {checks.length > 0 && <div className="carte pad ligne" style={{ justifyContent: 'space-between' }} role="status"><div style={{ flex: '1 1 280px' }}><b>{checks.length > 1 ? `${checks.length} vérifications à faire` : 'Une vérification à faire'}</b><p className="petit gris">{checks.map(a => a.airline).join(', ')} {checks.length > 1 ? 'veulent' : 'veut'} s'assurer que tu n'es pas un robot. Quelques secondes suffisent.</p></div><button className="btn main" onClick={() => setLive(true)}>{checks.length > 1 ? 'Tout valider' : 'Valider'}</button></div>}
      {group('À toi de jouer', apps.filter(a => (a.status === 'needs_you' && !isLive(a)) || a.status === 'failed'))}
      {group('En cours', apps.filter(a => a.status === 'running' || a.status === 'queued' || isLive(a)))}
      {group('Envoyées', apps.filter(a => a.status === 'submitted'))}
      {live && now && <Live key={now.id} id={now.id} code={now.code} airline={now.airline} left={checks.length} onClose={() => setLive(false)} onDone={() => { setFinished(f => [...f, now.id]); if (checks.length === 1) setLive(false); router.refresh() }} />}
      {shown && <Sheet code={shown.code} title={shown.airline} subtitle={shown.title} onClose={() => setLog(null)}><ol className="liste">{shown.events.map((e, i) => <li className="reglage" style={{ minHeight: 48 }} key={i}><span>{e.message}</span><time className="petit gris" dateTime={e.at} suppressHydrationWarning>{new Date(e.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time></li>)}</ol>{shown.sent && <section className="carte pad pile"><div><b>{shown.sent.subject}</b><p className="petit gris">À {shown.sent.to}. Réponses vers {shown.sent.replyTo}.</p></div><p className="texte">{shown.sent.body}</p><p className="petit gris">Pièces jointes : {shown.sent.files.join(', ') || 'aucune'}</p></section>}</Sheet>}
    </>
  )
}
