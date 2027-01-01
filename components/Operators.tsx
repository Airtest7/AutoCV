'use client'
import Link from 'next/link'
import { useMemo, useState, useTransition } from 'react'
import { addOperator } from '../app/actions'
import { Sheet, Tile } from './ui'

export type Operator = { name: string; code: string; country: string; countryName: string; known: 'suivie' | 'liste' | null }
type Draft = { name: string; code: string; country: string; email: string; listed: boolean }
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const STEP = 40

export function Operators({ operators }: { operators: Operator[] }) {
  const [q, setQ] = useState(''), [country, setCountry] = useState(''), [shown, setShown] = useState(STEP), [draft, setDraft] = useState<Draft | null>(null), [error, setError] = useState(''), [added, setAdded] = useState(''), [pending, start] = useTransition()
  const countries = useMemo(() => [...new Map(operators.filter(o => o.country).map(o => [o.country, o.countryName])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'fr')), [operators])
  const found = useMemo(() => { const w = plain(q.trim()); return operators.filter(o => (!country || o.country === country) && (!w || plain(`${o.name} ${o.code} ${o.countryName}`).includes(w))) }, [operators, q, country])
  const open = (d: Draft) => { setError(''); setAdded(''); setDraft(d) }
  const blank = () => open({ name: found.length ? '' : q.trim(), code: '', country, email: '', listed: false })
  return (
    <>
      <div className="ligne recherche"><label className="champ" style={{ flex: '2 1 240px' }}><span className="sr">Rechercher un opérateur</span><input type="search" placeholder="Nom, code ou pays" value={q} onChange={e => { setQ(e.target.value); setShown(STEP) }} /></label>
        <label className="champ" style={{ flex: '1 1 180px' }}><span className="sr">Pays</span><select value={country} onChange={e => { setCountry(e.target.value); setShown(STEP) }}><option value="">Tous les pays</option>{countries.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label></div>
      <div aria-live="polite">{added && <p className="note" style={{ marginBottom: 16 }}>{added} est dans ta liste. <Link href="/offres">Relire l'e-mail et l'envoyer</Link></p>}</div>
      <div className="ligne" style={{ justifyContent: 'space-between', marginBottom: 8 }}><p className="petit gris" style={{ paddingLeft: 4 }}>{found.length} {found.length > 1 ? 'opérateurs' : 'opérateur'}</p><button className="lien" onClick={blank}>Ajouter un opérateur absent</button></div>
      {found.length > 0 ? <ul className="liste">{found.slice(0, shown).map(o => <li className="rang" key={o.name + o.country}><Tile code={o.code || o.name.replace(/[^\p{L}]/gu, '').slice(0, 2).toUpperCase()} /><div className="titre"><b>{o.name}</b><span className="petit gris">{o.countryName}</span></div>
        {o.known ? <Link className="petit" href="/offres">{o.known === 'suivie' ? 'Offre suivie' : 'Dans ta liste'}</Link> : <button className="lien" onClick={() => open({ name: o.name, code: o.code, country: o.country, email: '', listed: true })}>Écrire<span className="sr"> à {o.name}</span></button>}</li>)}</ul>
        : <div className="carte pad pile"><p>Cet opérateur n'est pas dans l'annuaire. Une adresse e-mail suffit pour lui écrire.</p><div><button className="btn main" onClick={blank}>L'ajouter</button></div></div>}
      {found.length > shown && <div style={{ textAlign: 'center', marginTop: 16 }}><button className="btn" onClick={() => setShown(n => n + 100)}>Voir la suite</button></div>}
      <p className="petit gris" style={{ marginTop: 24 }}>Annuaire établi à partir d'OpenTravelData (CC BY 4.0) et de nos recherches. Il indique qui existe, pas qui recrute.</p>
      {draft && <Sheet code={draft.code || undefined} title={draft.listed ? draft.name : 'Nouvel opérateur'} subtitle={draft.listed ? 'Candidature spontanée par e-mail' : undefined} onClose={() => setDraft(null)}
        footer={<button className="btn main" disabled={pending || !draft.name.trim() || !draft.email.trim()} onClick={() => start(async () => { try { const e = await addOperator(draft); if (e) return setError(e); setAdded(draft.name); setDraft(null) } catch { setError("L'ajout a échoué. Réessaie.") } })}>Ajouter à ma liste</button>}>
        <div className="pile">
          {!draft.listed && <><label className="champ">Nom<input value={draft.name} maxLength={100} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
            <label className="champ">Pays<select value={draft.country} onChange={e => setDraft({ ...draft, country: e.target.value })}><option value="">Non précisé</option>{countries.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label></>}
          <label className="champ">Adresse e-mail de recrutement<input type="email" autoComplete="off" placeholder="recrutement@…" value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} /></label>
          {error && <p className="ko" role="alert">{error}</p>}
          <p className="petit gris">Prends l'adresse sur le site de l'opérateur. {draft.name.trim() && <a href={`https://www.google.com/search?q=${encodeURIComponent(`${draft.name.trim()} pilot recruitment careers email`)}`} target="_blank" rel="noreferrer">Chercher sa page recrutement</a>}</p>
          <p className="petit gris">Rien ne part tout de suite : tu relis l'e-mail et choisis les pièces jointes avant l'envoi.</p>
        </div></Sheet>}
    </>
  )
}
