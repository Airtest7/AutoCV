'use client'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { apply, declare, deleteDoc, dropFiles, updateLetter } from '../app/actions'
import type { Check } from '../lib/eligibility'
import { DOC_KINDS, type DocKind, type Offer } from '../lib/types'

export type OfferView = Pick<Offer, 'id' | 'code' | 'airline' | 'title' | 'place' | 'url' | 'status' | 'note' | 'checkedAt'> & {
  checks: Check[]; missing: DocKind[]; letter: string; ownLetter: boolean; cv: { id: string; name: string; own: boolean } | null
  group: 'pret' | 'manque' | 'non' | 'fermee' | 'envoyee'
}
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`

export function Upload({ kind, offerId, label, onDone }: { kind: DocKind; offerId?: string; label: string; onDone?: () => void }) {
  const [pending, start] = useTransition(), [error, setError] = useState('')
  return <span>
    <label className="btn" style={{ position: 'relative' }}>{pending ? 'Envoi…' : label}
      <input className="sr" type="file" accept=".pdf,.jpg,.jpeg,.png" disabled={pending} onChange={e => {
        const file = e.target.files?.[0]; e.target.value = ''; if (!file) return
        if (file.size > 10 * 1024 * 1024) return setError('Fichier de plus de 10 Mo.')
        const form = new FormData(); form.append('files', file); form.append('kind', kind); if (offerId) form.append('offerId', offerId)
        start(async () => { try { const r = await dropFiles(form); setError(r.refused[0] ? `Refusé : ${r.refused[0].why}.` : ''); if (!r.refused.length) onDone?.() } catch { setError("L'envoi a échoué. Réessaie.") } })
      }} /></label>
    {error && <span className="erreur" role="alert"> {error}</span>}
  </span>
}

function Row({ o, picked, onPick }: { o: OfferView; picked?: boolean; onPick?: () => void }) {
  const [open, setOpen] = useState(false), [letter, setLetter] = useState(o.letter), [saved, setSaved] = useState(o.letter), [pending, start] = useTransition(), [error, setError] = useState(false)
  if (saved !== o.letter && letter === saved) { setLetter(o.letter); setSaved(o.letter) }
  const ko = o.checks.filter(c => c.state === 'ko'), unknown = o.checks.filter(c => c.state === 'unknown')
  const asks = unknown.filter(c => c.ask), blanks = unknown.filter(c => !c.ask)
  const [cls, label] = o.group === 'pret' ? ['ok', 'Éligible'] : o.group === 'manque' ? ['attente', unknown.length ? 'Info manquante' : 'Pièce manquante'] : o.group === 'fermee' ? ['', 'Offre fermée'] : ['ko', plural(ko.length, 'critère non rempli', 'critères non remplis')]
  const editable = o.group === 'pret' || o.group === 'manque'
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } })
  return (
    <li className={`strip ${cls}`}>
      <div className={`rang${onPick ? '' : ' simple'}`}>
        {onPick && <label className="case"><input type="checkbox" checked={picked} onChange={onPick} aria-label={`Postuler chez ${o.airline}`} /></label>}
        <div className="code">{o.code}</div>
        <div className="poste"><b>{o.airline}</b><span>{o.title}, {o.place}</span>{o.status === 'a_confirmer' && <span className="discret">Ouverture à confirmer</span>}</div>
        <div className="cote"><span className={`etat ${cls}`}>{label}</span><button className="lien" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Fermer' : editable ? 'CV et lettre' : 'Pourquoi'}</button></div>
      </div>
      {o.group === 'manque' && (
        <div className="detail" style={{ gap: 12 }}>
          {asks.map(c => <div className="manque" key={c.ask!.key}><span>{c.ask!.question}</span><span style={{ display: 'flex', gap: 8 }}><button className="btn" disabled={pending} onClick={() => run(() => declare(c.ask!.key, true))}>Oui</button><button className="btn" disabled={pending} onClick={() => run(() => declare(c.ask!.key, false))}>Non</button></span></div>)}
          {blanks.length > 0 && <div className="manque"><span>À préciser dans ton profil : {blanks.map(c => c.label).join(', ')}</span><Link className="btn" href="/dossier">Compléter</Link></div>}
          {o.missing.map(k => <div className="manque" key={k}><span>Pièce demandée : {DOC_KINDS[k]}</span><Upload kind={k} label="Ajouter" /></div>)}
        </div>)}
      {open && (
        <div className="detail">
          {editable && <>
            <div className="manque"><span><b>CV envoyé</b><br />{o.cv ? <a href={`/pieces/${o.cv.id}`} target="_blank">{o.cv.name}</a> : 'Aucun CV dans ton dossier'}</span>
              <Upload kind="cv" offerId={o.id} label="Utiliser un autre CV pour cette offre" />
              {o.cv?.own && <button className="lien" onClick={() => run(() => deleteDoc(o.cv!.id))}>Revenir au CV du dossier</button>}</div>
            <div className="pile" style={{ gap: 8 }}><b id={`l-${o.id}`}>Lettre pour {o.airline}</b>
              <textarea aria-labelledby={`l-${o.id}`} rows={13} value={letter} onChange={e => setLetter(e.target.value)} />
              <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                <button className="btn" disabled={letter === saved || pending} onClick={() => run(async () => { await updateLetter(o.id, letter); setSaved(letter) })}>{letter === saved ? 'Lettre à jour' : 'Enregistrer la lettre'}</button>
                {o.ownLetter && <button className="lien" disabled={pending} onClick={() => run(async () => { setLetter(saved); await updateLetter(o.id, null) })}>Revenir à la lettre du dossier</button>}
              </div></div>
          </>}
          {error && <p className="erreur" role="alert">Le changement n'a pas été enregistré. Réessaie.</p>}
          <ul className="criteres">{[...ko, ...unknown, ...o.checks.filter(c => c.state === 'ok')].map(c => <li key={c.label}><span className={`etat ${c.state === 'ok' ? 'ok' : c.state === 'ko' ? 'ko' : 'attente'}`}>{c.state === 'ok' ? 'Rempli' : c.state === 'ko' ? 'Manque' : 'À préciser'}</span><span>{c.label}</span></li>)}</ul>
          <p className="discret">{o.note && `${o.note} `}Critères relevés le {o.checkedAt.split('-').reverse().join('/')} sur <a href={o.url} target="_blank" rel="noreferrer">la page de {o.airline}</a>.</p>
        </div>)}
    </li>
  )
}

export function Offers({ offers }: { offers: OfferView[] }) {
  const by = (g: OfferView['group']) => offers.filter(o => o.group === g)
  const ready = by('pret'), missing = by('manque'), no = by('non'), closed = by('fermee'), sent = by('envoyee')
  const [off, setOff] = useState<string[]>([]), [mandate, setMandate] = useState(false), [pending, start] = useTransition(), [error, setError] = useState(false)
  const picked = ready.filter(o => !off.includes(o.id)).map(o => o.id)
  return (
    <>
      <div className="tete"><h1>{ready.length ? `Tu peux postuler à ${plural(ready.length, 'offre', 'offres')}` : 'Aucune offre prête pour le moment'}</h1>
        <p>{ready.length ? 'Décoche celles qui ne t’intéressent pas, et adapte ton CV ou ta lettre si besoin.' : missing.length ? 'Complète les infos ci-dessous pour débloquer tes premières offres.' : sent.length ? 'Tes candidatures sont déjà entre les mains des agents.' : 'Ton profil ne correspond à aucune des offres suivies.'}</p></div>
      {ready.length > 0 && <ul className="strips">{ready.map(o => <Row key={o.id} o={o} picked={picked.includes(o.id)} onPick={() => setOff(x => (x.includes(o.id) ? x.filter(i => i !== o.id) : [...x, o.id]))} />)}</ul>}
      {missing.length > 0 && <section className="groupe"><h2>Il manque quelque chose</h2><ul className="strips">{missing.map(o => <Row key={o.id} o={o} />)}</ul></section>}
      {sent.length > 0 && <p className="groupe">{plural(sent.length, 'offre déjà confiée', 'offres déjà confiées')} aux agents. <Link href="/candidatures">Voir tes candidatures</Link></p>}
      {closed.length > 0 && <details className="groupe"><summary>Offres fermées ({closed.length})</summary><ul className="strips">{closed.map(o => <Row key={o.id} o={o} />)}</ul></details>}
      {no.length > 0 && <details className="groupe"><summary>Offres où tu n'es pas éligible ({no.length})</summary><ul className="strips">{no.map(o => <Row key={o.id} o={o} />)}</ul></details>}
      {ready.length > 0 && (
        <div className="envoi"><div>
          <label><input type="checkbox" checked={mandate} onChange={e => setMandate(e.target.checked)} /><span>J'autorise les agents à créer les comptes à mon nom, à accepter les conditions des sites et à envoyer mes pièces. Mon dossier est exact.</span></label>
          {error && <span className="erreur" role="alert">L'envoi n'a pas démarré. Réessaie.</span>}
          <button className="btn main" disabled={!mandate || !picked.length || pending} onClick={() => start(async () => {
            try { await apply(picked, mandate); setError(false) } catch (e) { if (String((e as { digest?: string }).digest).startsWith('NEXT_')) throw e; setError(true) }
          })}>Postuler à {plural(picked.length, 'offre', 'offres')}</button>
        </div></div>)}
    </>
  )
}
