'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition, type ReactNode } from 'react'
import { acceptProposal, apply, askTailoring, declare, deleteDoc, rejectProposal, dropOperator, updateCv, updateLetter, updateMail } from '../app/actions'
import { emptyCv, type Cv } from '../lib/cv'
import type { ProposalState } from '../lib/db'
import type { Check as Criterion } from '../lib/eligibility'
import { DOC_KINDS, type DocKind, type Offer } from '../lib/types'
import type { Mail } from '../lib/mail'
import { CvEditor } from './CvEditor'
import { MailEditor, type Line } from './MailEditor'
import { Segments, Sheet, Tile } from './ui'
import { Upload } from './Upload'

export type OfferView = Pick<Offer, 'id' | 'code' | 'airline' | 'title' | 'place' | 'url' | 'status' | 'note' | 'checkedAt' | 'email' | 'own'> & {
  mail: Mail | null; ownMail: boolean; lines: Line[]; asked: DocKind[]
  checks: Criterion[]; missing: DocKind[]; letter: string; ownLetter: boolean; cv: Cv | null; file: { id: string; name: string; own: boolean } | null; proposal: ProposalState | null
  group: 'pret' | 'manque' | 'non' | 'fermee' | 'envoyee'
}
type Tab = 'mail' | 'cv' | 'lettre' | 'criteres'
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
const working = (o: OfferView) => o.proposal?.status === 'queued' || o.proposal?.status === 'running'
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Tout ce qui concerne une offre : ce qui part, la proposition de l'IA, les critères. */
function OfferSheet({ o, base, ai, have, onClose }: { have: DocKind[]; o: OfferView; base: Cv | null; ai: boolean; onClose: () => void }) {
  const draft = o.proposal?.status === 'ready' ? o.proposal.proposal : null, editable = (o.group === 'pret' || o.group === 'manque') && !working(o)
  const [tab, setTab] = useState<Tab>(editable || working(o) ? (o.mail && !draft ? 'mail' : 'cv') : o.own ? 'mail' : 'criteres')
  const [cv, setCv] = useState<Cv | null>(draft?.cv ?? o.cv), [letter, setLetter] = useState(draft?.letter ?? o.letter), [mail, setMail] = useState(o.mail)
  const [pending, start] = useTransition(), [error, setError] = useState(false)
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } })
  const dirty = !draft && ((cv !== null && !same(cv, o.cv)) || letter !== o.letter || !same(mail, o.mail))
  const save = () => run(async () => { if (cv && !same(cv, o.cv)) await updateCv(o.id, cv); if (letter !== o.letter) await updateLetter(o.id, letter); if (mail && !same(mail, o.mail)) await updateMail(o.id, mail) })
  const adapt = ai && base && editable && !draft && o.checks.every(c => c.state === 'ok')
  return (
    <Sheet code={o.code} title={o.airline} subtitle={`${o.title}, ${o.place}`} onClose={onClose} footer={draft
      ? <><button className="btn" disabled={pending} onClick={() => run(() => rejectProposal(o.id))}>Ignorer</button><button className="btn main" disabled={pending || !cv} onClick={() => run(() => acceptProposal(o.id, cv!, letter))}>Utiliser cette version</button></>
      : editable && tab !== 'criteres' ? <>{adapt && <button className="btn" disabled={pending || dirty} onClick={() => run(() => askTailoring([o.id]))}>{o.cv ? "Refaire avec l'IA" : "Adapter avec l'IA"}</button>}<button className="btn main" disabled={!dirty || pending} onClick={save}>{dirty ? 'Enregistrer' : 'À jour'}</button></> : undefined}>
      <div><Segments label="Contenu" value={tab} options={[...(o.mail ? [['mail', 'E-mail'] as [Tab, string]] : []), ['cv', 'CV'], ['lettre', 'Lettre'], ...(o.own ? [] : [['criteres', 'Critères'] as [Tab, string]])]} onPick={setTab} /></div>
      {error && <p className="ko" role="alert">Le changement n'a pas été enregistré. Réessaie.</p>}
      {working(o) && tab !== 'criteres' && tab !== 'mail' && <p className="note" role="status">L'IA adapte ton CV et ta lettre. Tu peux fermer cette fenêtre, la proposition t'attendra ici.</p>}
      {o.proposal?.status === 'error' && tab !== 'criteres' && <p className="note alerte" role="alert">{o.proposal.error}</p>}
      {draft && tab !== 'criteres' && <>
        <div className="note"><b>Proposition de l'IA, à relire</b><ul>{draft.changes.map(c => <li key={c}>{c}</li>)}</ul><p>Corrige ce que tu veux. Rien ne part sans ton accord.</p></div>
        {draft.warnings.map(w => <p className="note alerte" key={w}>{w}</p>)}
      </>}
      {tab === 'mail' && mail && <>
        <p className="petit gris">Envoyé à <b>{o.email}</b>. Les réponses arrivent directement sur ton adresse. Seuls ce texte et les pièces cochées partent.</p>
        <MailEditor mail={mail} lines={o.lines} docs={have} asked={o.asked} onChange={setMail} />
        <div className="ligne">{o.ownMail && editable && <button className="lien" disabled={pending} onClick={() => run(async () => { await updateMail(o.id, null); onClose() })}>Revenir au modèle</button>}{o.own && editable && <button className="lien rouge" disabled={pending} onClick={() => run(async () => { await dropOperator(o.id); onClose() })}>Retirer cet opérateur</button>}</div></>}
      {tab === 'cv' && (cv && !working(o)
        ? <><CvEditor cv={cv} onChange={setCv} />
          {!draft && o.cv && <div className="ligne"><a className="btn" href={`/apercu/${o.id}`} target="_blank">Voir le PDF envoyé</a><button className="lien" disabled={pending} onClick={() => run(async () => { await updateCv(o.id, null); setCv(null) })}>Revenir au CV général</button></div>}</>
        : <div className="carte pad pile">
            <div>{o.file ? <><a href={`/pieces/${o.file.id}`} target="_blank"><b>{o.file.name}</b></a><p className="petit gris">{o.file.own ? 'Fichier choisi pour cette offre' : 'CV général, envoyé tel quel'}</p></> : <b>Aucun CV dans ton dossier</b>}</div>
            {editable && <div className="ligne"><button className="btn" onClick={() => setCv(base ?? emptyCv)}>Modifier pour {o.airline}</button><Upload kind="cv" offerId={o.id} label="Envoyer un autre fichier" />
              {o.file?.own && <button className="lien" disabled={pending} onClick={() => run(() => deleteDoc(o.file!.id))}>Revenir au CV général</button>}</div>}
          </div>)}
      {tab === 'lettre' && <><textarea aria-label={`Lettre pour ${o.airline}`} value={letter} readOnly={!editable} onChange={e => setLetter(e.target.value)} style={{ background: 'var(--carte)' }} />
        {!draft && o.ownLetter && editable && <div><button className="lien" disabled={pending} onClick={() => run(async () => { await updateLetter(o.id, null); onClose() })}>Revenir à la lettre générale</button></div>}</>}
      {tab === 'criteres' && <>
        {o.checks.length > 0 && <ul className="liste">{[...o.checks].sort((a, b) => ['ko', 'unknown', 'ok'].indexOf(a.state) - ['ko', 'unknown', 'ok'].indexOf(b.state)).map(c => <li className="reglage" style={{ minHeight: 48 }} key={c.label}><span>{c.label}</span><span className={`petit ${c.state === 'ok' ? 'ok' : c.state === 'ko' ? 'ko' : 'attente'}`}>{c.state === 'ok' ? 'Rempli' : c.state === 'ko' ? 'Non rempli' : 'À préciser'}</span></li>)}</ul>}
        <p className="petit gris">{o.note && `${o.note} `}Page consultée le {o.checkedAt.split('-').reverse().join('/')} : <a href={o.url} target="_blank" rel="noreferrer">voir l'annonce de {o.airline}</a>.</p></>}
    </Sheet>
  )
}

function Row({ o, picked, onPick, onOpen }: { o: OfferView; picked?: boolean; onPick?: () => void; onOpen: () => void }) {
  const [pending, start] = useTransition(), [error, setError] = useState(false)
  const unknown = o.checks.filter(c => c.state === 'unknown'), ko = o.checks.filter(c => c.state === 'ko').length
  const [cls, state] = working(o) ? ['actif', "L'IA écrit…"] : o.proposal?.status === 'ready' ? ['attente', 'Proposition prête'] : o.proposal?.status === 'error' ? ['ko', 'Adaptation échouée']
    : o.group === 'non' ? ['ko', plural(ko, 'critère non rempli', 'critères non remplis')] : o.group === 'fermee' ? ['gris', 'Fermée'] : o.group === 'manque' ? ['attente', 'À compléter']
    : o.cv || o.ownLetter || o.file?.own ? ['ok', 'Version adaptée'] : ['gris', o.ownMail ? 'E-mail personnalisé' : o.mail ? 'Par e-mail, modèle général' : 'CV général']
  const say = (key: string, v: boolean) => start(async () => { try { await declare(key, v); setError(false) } catch { setError(true) } })
  return (
    <li className="rang offre" style={onPick ? { gridTemplateColumns: 'auto auto minmax(0, 1fr) auto' } : undefined}>
      {onPick && <input type="checkbox" checked={picked} onChange={onPick} aria-label={`Postuler chez ${o.airline}`} />}
      <Tile code={o.code} />
      <div className="titre"><b>{o.airline}</b><span className="petit gris">{o.title}, {o.place}{o.status === 'a_confirmer' && '. Ouverture à confirmer'}</span><span className={`petit ${cls}`}>{state}</span></div>
      <button className="lien" onClick={onOpen}>{o.group === 'pret' ? (o.proposal?.status === 'ready' ? 'Relire' : o.mail ? "Voir l'e-mail" : 'Adapter') : 'Détails'}<span className="sr"> : {o.airline}</span></button>
      {o.group === 'manque' && <div className="suite pile" style={{ gap: 8, gridColumn: '1 / -1', paddingTop: 8 }}>
        {unknown.filter(c => c.ask).map(c => <div className="ligne" style={{ justifyContent: 'space-between' }} key={c.ask!.key}><span className="petit" style={{ flex: '1 1 240px' }}>{c.ask!.question}</span><span className="ligne" style={{ gap: 8 }}><button className="btn" disabled={pending} onClick={() => say(c.ask!.key, true)}>Oui</button><button className="btn" disabled={pending} onClick={() => say(c.ask!.key, false)}>Non</button></span></div>)}
        {unknown.some(c => !c.ask) && <div className="ligne" style={{ justifyContent: 'space-between' }}><span className="petit" style={{ flex: '1 1 240px' }}>À préciser : {unknown.filter(c => !c.ask).map(c => c.label).join(', ')}</span><Link className="btn" href="/dossier/profil">Compléter mon profil</Link></div>}
        {o.missing.map(k => <div className="ligne" style={{ justifyContent: 'space-between' }} key={k}><span className="petit" style={{ flex: '1 1 240px' }}>Pièce demandée : {DOC_KINDS[k]}</span><Upload kind={k} label="Ajouter" what={DOC_KINDS[k]} /></div>)}
        {error && <p className="ko petit" role="alert">Réponse non enregistrée. Réessaie.</p>}
      </div>}
    </li>
  )
}

export function Offers({ offers, base, ai, have, test, real }: { real: boolean; have: DocKind[]; offers: OfferView[]; base: Cv | null; ai: boolean; test: ReactNode }) {
  const router = useRouter(), by = (g: OfferView['group']) => offers.filter(o => o.group === g)
  const ready = by('pret'), tracked = ready.filter(o => !o.own), own = ready.filter(o => o.own), missing = by('manque'), no = by('non'), closed = by('fermee'), sent = by('envoyee')
  const [off, setOff] = useState<string[]>(real ? ready.filter(o => o.email).map(o => o.id) : []), [mandate, setMandate] = useState(false), [pending, start] = useTransition(), [error, setError] = useState(''), [open, setOpen] = useState<string | null>(null)
  const picked = ready.filter(o => !off.includes(o.id)), letters = real ? picked.filter(o => o.email).length : 0, fresh = picked.filter(o => !o.cv && !o.proposal), unread = picked.filter(o => o.proposal?.status === 'ready').length, busy = offers.some(working), shown = offers.find(o => o.id === open)
  useEffect(() => { if (!busy) return; const t = setInterval(() => router.refresh(), 2500); return () => clearInterval(t) }, [busy, router])
  const pick = (o: OfferView) => <Row key={o.id} o={o} picked={picked.includes(o)} onPick={() => setOff(x => (x.includes(o.id) ? x.filter(i => i !== o.id) : [...x, o.id]))} onOpen={() => setOpen(o.id)} />
  const row = (o: OfferView) => <Row key={o.id} o={o} onOpen={() => setOpen(o.id)} />
  return (
    <>
      <div className="tete"><h1>{tracked.length ? `${plural(tracked.length, 'offre', 'offres')} pour toi` : 'Aucune offre prête'}</h1>
        <p>{tracked.length ? real ? 'Tu remplis tous les critères. Un e-mail ne part que si tu le coches.' : 'Tu remplis tous les critères. Décoche celles qui ne t’intéressent pas.' : missing.length ? 'Complète les infos ci-dessous pour débloquer tes premières offres.' : sent.length ? 'Tes candidatures sont déjà entre les mains des agents.' : 'Ton profil ne correspond à aucune des offres suivies. Tu peux écrire à n’importe quel opérateur.'}</p></div>
      {test}
      {ready.length > 0 && (ai && base ? fresh.length > 0 && (
        <div className="carte pad ligne" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ flex: '1 1 300px' }}><b>Un CV et une lettre par compagnie</b><p className="petit gris">L'IA part de tes versions générales, tu relis, puis ça part. Ton CV et ton profil sont envoyés à Claude, d'Anthropic.</p></div>
          <button className="btn" disabled={pending} onClick={() => start(async () => { try { await askTailoring(fresh.map(o => o.id)); setError('') } catch { setError("L'adaptation n'a pas démarré. Réessaie.") } })}>Adapter {plural(fresh.length, 'offre', 'offres')}</button>
        </div>) : <p className="petit gris" style={{ marginBottom: 16 }}>{ai ? 'Dépose ton CV en PDF pour que l’IA puisse l’adapter à chaque compagnie.' : "L'adaptation par l'IA n'est pas encore activée sur ce site. Tu peux déjà modifier ton CV et ta lettre pour chaque offre."}</p>)}
      {tracked.length > 0 && <ul className="liste">{tracked.map(pick)}</ul>}
      {own.length > 0 && <section className="groupe"><h2>Tes opérateurs, par e-mail</h2><ul className="liste">{own.map(pick)}</ul></section>}
      {missing.length > 0 && <section className="groupe"><h2>Presque prêtes</h2><ul className="liste">{missing.map(row)}</ul></section>}
      {sent.length > 0 && <p className="groupe">{plural(sent.length, 'offre confiée', 'offres confiées')} aux agents. <Link href="/candidatures">Voir tes candidatures</Link></p>}
      {closed.length > 0 && <details className="groupe"><summary>Offres fermées ({closed.length})</summary><ul className="liste">{closed.map(row)}</ul></details>}
      {no.length > 0 && <details className="groupe"><summary>Pas encore pour toi ({no.length})</summary><ul className="liste">{no.map(row)}</ul></details>}
      {shown && <OfferSheet key={`${shown.id}-${shown.proposal?.status}-${!!shown.cv}-${shown.file?.id}-${shown.ownMail}`} have={have} o={shown} base={base} ai={ai} onClose={() => setOpen(null)} />}
      {ready.length > 0 && (
        <div className="action">
          <label><input type="checkbox" checked={mandate} onChange={e => setMandate(e.target.checked)} /><span>{unread > 0 && <b className="attente">{plural(unread, 'proposition à relire', 'propositions à relire')} : sans ton accord, la version actuelle partira. </b>}{letters > 0 && <b>{plural(letters, 'e-mail partira vraiment', 'e-mails partiront vraiment')}. </b>}J'autorise les agents à créer les comptes à mon nom, accepter les conditions des sites et envoyer mes e-mails et mes pièces. Mon dossier est exact.</span></label>
          {error && <span className="ko petit" role="alert">{error}</span>}
          <button className="btn main grand" disabled={!mandate || !picked.length || pending} onClick={() => start(async () => {
            try { setError((await apply(picked.map(o => o.id), mandate, real)) ?? '') } catch (e) { if (String((e as { digest?: string }).digest).startsWith('NEXT_')) throw e; setError("L'envoi n'a pas démarré. Réessaie.") }
          })}>Envoyer {plural(picked.length, 'candidature', 'candidatures')}</button>
        </div>)}
    </>
  )
}
