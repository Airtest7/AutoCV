'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition, type ReactNode } from 'react'
import { acceptProposal, apply, askTailoring, declare, deleteDoc, rejectProposal, dropOperator, track, updateCv, updateLetter, updateMail } from '../app/actions'
import { emptyCv, type Cv } from '../lib/cv'
import type { ProposalState } from '../lib/db'
import type { Check as Criterion } from '../lib/eligibility'
import { REGIONS } from '../lib/geo'
import { DOC_KINDS, type DocKind, type Offer } from '../lib/types'
import type { Mail } from '../lib/mail'
import { CvEditor } from './CvEditor'
import { useT } from './Lang'
import { MailEditor, type Line } from './MailEditor'
import { Segments, Sheet, Tile } from './ui'
import { Upload } from './Upload'

export type OfferView = Pick<Offer, 'id' | 'code' | 'airline' | 'title' | 'place' | 'url' | 'status' | 'note' | 'checkedAt' | 'email' | 'own'> & {
  mail: Mail | null; ownMail: boolean; lines: Line[]; asked: DocKind[]
  checks: Criterion[]; missing: DocKind[]; letter: string; ownLetter: boolean; cv: Cv | null; file: { id: string; name: string; own: boolean } | null; proposal: ProposalState | null
  /** Critères non remplis : ce qui peut s'acquérir, et ce qui ne dépend pas du candidat. Puis les pièces que la compagnie demandera. */
  lacks: string[]; bars: string[]; proofs: DocKind[]
  letterFile: { id: string; name: string; own: boolean } | null; lang: 'fr' | 'en'; region: string; countryName: string
  group: 'pret' | 'manque' | 'proche' | 'non' | 'fermee' | 'envoyee'
}
type Tab = 'mail' | 'cv' | 'lettre' | 'criteres'
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const working = (o: OfferView) => o.proposal?.status === 'queued' || o.proposal?.status === 'running'
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Tout ce qui concerne une offre : ce qui part, la proposition de l'IA, les critères. */
function OfferSheet({ o, base, ai, have, onClose }: { have: DocKind[]; o: OfferView; base: Cv | null; ai: boolean; onClose: () => void }) {
  const t = useT(), draft = o.proposal?.status === 'ready' ? o.proposal.proposal : null, editable = (o.group === 'pret' || o.group === 'manque') && !working(o)
  const [tab, setTab] = useState<Tab>(editable || working(o) ? (o.mail && !draft ? 'mail' : 'cv') : o.own ? 'mail' : 'criteres')
  const [cv, setCv] = useState<Cv | null>(draft?.cv ?? o.cv), [letter, setLetter] = useState(draft?.letter ?? o.letter), [mail, setMail] = useState(o.mail)
  const [pending, start] = useTransition(), [error, setError] = useState(false)
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } })
  const dirty = !draft && ((cv !== null && !same(cv, o.cv)) || letter !== o.letter || !same(mail, o.mail))
  const [typing, setTyping] = useState(o.ownLetter), save = () => run(async () => { if (cv && !same(cv, o.cv)) await updateCv(o.id, cv); if (letter !== o.letter) await updateLetter(o.id, letter); if (mail && !same(mail, o.mail)) await updateMail(o.id, mail) })
  const adapt = ai && base && editable && !draft && o.checks.every(c => c.state === 'ok')
  return (
    <Sheet code={o.code} title={o.airline} subtitle={`${o.title}, ${o.place}`} onClose={onClose} footer={draft
      ? <><button className="btn" disabled={pending} onClick={() => run(() => rejectProposal(o.id))}>{t('Ignorer', 'Discard')}</button><button className="btn main" disabled={pending || !cv} onClick={() => run(() => acceptProposal(o.id, cv!, letter))}>{t('Utiliser cette version', 'Use this version')}</button></>
      : editable && tab !== 'criteres' ? <>{adapt && <button className="btn" disabled={pending || dirty} onClick={() => run(() => askTailoring([o.id]))}>{o.cv ? t("Refaire avec l'IA", 'Redo with AI') : t("Adapter avec l'IA", 'Tailor with AI')}</button>}<button className="btn main" disabled={!dirty || pending} onClick={save}>{dirty ? t('Enregistrer', 'Save') : t('À jour', 'Up to date')}</button></> : undefined}>
      <div><Segments label={t('Contenu', 'Content')} value={tab} options={[...(o.mail ? [['mail', 'E-mail'] as [Tab, string]] : []), ['cv', t('CV')], ['lettre', t('Lettre', 'Letter')], ...(o.own ? [] : [['criteres', t('Critères', 'Criteria')] as [Tab, string]])]} onPick={setTab} /></div>
      {error && <p className="ko" role="alert">{t("Le changement n'a pas été enregistré. Réessaie.", 'The change was not saved. Try again.')}</p>}
      {working(o) && tab !== 'criteres' && tab !== 'mail' && <p className="note" role="status">{t("L'IA adapte ton CV et ta lettre. Tu peux fermer cette fenêtre, la proposition t'attendra ici.", 'The AI is tailoring your resume and letter. You can close this window, the proposal will wait here.')}</p>}
      {o.proposal?.status === 'error' && tab !== 'criteres' && <p className="note alerte" role="alert">{t(o.proposal.error ?? '')}</p>}
      {draft && tab !== 'criteres' && <>
        <div className="note"><b>{t("Proposition de l'IA, à relire", 'AI proposal, to review')}</b><ul>{draft.changes.map(c => <li key={c}>{c}</li>)}</ul><p>{t('Corrige ce que tu veux. Rien ne part sans ton accord.', 'Edit anything you like. Nothing is sent without your approval.')}</p></div>
        {draft.warnings.map(w => <p className="note alerte" key={w}>{t(w)}</p>)}
      </>}
      {tab === 'mail' && mail && <>
        <p className="petit gris">{t('Envoyé à', 'Sent to')} <b>{o.email}</b>. {t('Les réponses arrivent directement sur ton adresse. Seuls ce texte et les pièces cochées partent.', 'Replies come straight to your address. Only this text and the ticked documents are sent.')}</p>
        <MailEditor mail={mail} lines={o.lines} docs={have} asked={o.asked} onChange={setMail} />
        <div className="ligne">{o.ownMail && editable && <button className="lien" disabled={pending} onClick={() => run(async () => { await updateMail(o.id, null); onClose() })}>{t('Revenir au modèle', 'Back to the template')}</button>}{o.own && editable && <button className="lien rouge" disabled={pending} onClick={() => run(async () => { await dropOperator(o.id); onClose() })}>{t('Retirer cet opérateur', 'Remove this operator')}</button>}</div></>}
      {tab === 'cv' && (cv && !working(o)
        ? <><CvEditor cv={cv} onChange={setCv} />
          {!draft && o.cv && <div className="ligne"><a className="btn" href={`/apercu/${o.id}`} target="_blank">{t('Voir le PDF envoyé', 'See the PDF sent')}</a><button className="lien" disabled={pending} onClick={() => run(async () => { await updateCv(o.id, null); setCv(null) })}>{t('Revenir au CV général', 'Back to the general resume')}</button></div>}</>
        : <div className="carte pad pile">
            <div>{o.file ? <><a href={`/pieces/${o.file.id}`} target="_blank"><b>{o.file.name}</b></a><p className="petit gris">{o.file.own ? t('Fichier choisi pour cette offre', 'File chosen for this job') : t('CV général, envoyé tel quel', 'General resume, sent as is')}</p></> : <b>{t('Aucun CV dans ton dossier', 'No resume in your file')}</b>}</div>
            {editable && <div className="ligne"><button className="btn" onClick={() => setCv(base ?? emptyCv)}>{t('Modifier pour', 'Edit for')} {o.airline}</button><Upload kind="cv" offerId={o.id} label={t('Envoyer un autre fichier', 'Use another file')} />
              {o.file?.own && <button className="lien" disabled={pending} onClick={() => run(() => deleteDoc(o.file!.id))}>{t('Revenir au CV général', 'Back to the general resume')}</button>}</div>}
          </div>)}
      {tab === 'lettre' && (o.letterFile && !draft && !typing
        ? <div className="carte pad pile"><div><a href={`/pieces/${o.letterFile.id}`} target="_blank"><b>{o.letterFile.name}</b></a><p className="petit gris">{o.letterFile.own ? t('Fichier choisi pour cette offre, envoyé tel quel', 'File chosen for this job, sent as is') : t('Ta lettre générale, envoyée telle quelle', 'Your general letter, sent as is')}</p></div>
            {editable && <div className="ligne"><Upload kind="lettre" offerId={o.id} label={t('Une autre pour', 'Another one for') + ` ${o.airline}`} /><button className="lien" onClick={() => setTyping(true)}>{t("L'écrire ici", 'Write it here')}</button>{o.letterFile.own && <button className="lien" disabled={pending} onClick={() => run(async () => { await deleteDoc(o.letterFile!.id); onClose() })}>{t('Revenir à la lettre générale', 'Back to the general letter')}</button>}</div>}</div>
        : <>{editable && !draft && <div className="ligne" style={{ justifyContent: 'space-between' }}><p className="petit gris" style={{ flex: '1 1 260px' }}>{o.letterFile ? t('Dès que tu enregistres ce texte, il remplace ton fichier pour cette offre.', 'Once saved, this text replaces your file for this job.') : o.lang === 'fr' ? t('Lettre en français, mise en page par le site.', 'Letter in French, laid out by the site.') : t('Lettre en anglais, mise en page par le site.', 'Letter in English, laid out by the site.')}</p><Upload kind="lettre" offerId={o.id} label={t('Déposer un fichier', 'Upload a file')} /></div>}
          <textarea aria-label={`${t('Lettre pour', 'Letter for')} ${o.airline}`} value={letter} readOnly={!editable} onChange={e => setLetter(e.target.value)} style={{ background: 'var(--carte)' }} />
          {!draft && o.ownLetter && editable && <div><button className="lien" disabled={pending} onClick={() => run(async () => { await updateLetter(o.id, null); onClose() })}>{t('Revenir à la lettre générale', 'Back to the general letter')}</button></div>}</>)}
      {tab === 'criteres' && <>
        {o.checks.length > 0 && <ul className="liste">{[...o.checks].sort((a, b) => ['ko', 'unknown', 'ok'].indexOf(a.state) - ['ko', 'unknown', 'ok'].indexOf(b.state)).map(c => <li className="reglage" style={{ minHeight: 48 }} key={c.label}><span>{c.label}{c.gap && c.state === 'ko' && <small className="ko" style={{ display: 'block' }}>{c.gap}</small>}</span><span className={`petit ${c.state === 'ok' ? 'ok' : c.state === 'ko' ? 'ko' : 'attente'}`}>{c.state === 'ok' ? t('Rempli', 'Met') : c.state === 'ko' ? t('Non rempli', 'Not met') : t('À préciser', 'To confirm')}</span></li>)}</ul>}
        <p className="petit gris">{o.note && `${o.note} `}{t('Page consultée le', 'Page checked on')} {t.date(o.checkedAt)}.</p>
        <div className="ligne"><a className="btn" href={o.url} target="_blank" rel="noreferrer">{t("Voir l'annonce officielle", 'See the official ad')}</a>{o.group !== 'envoyee' && <button className="lien" disabled={pending} onClick={() => run(async () => { await track({ offerId: o.id, airline: o.airline, title: o.title, url: o.url, stage: 'sent', next: '', note: '', sentOn: '' }); onClose() })}>{t("J'ai déjà postulé, suivre", 'I already applied, track it')}</button>}</div></>}
    </Sheet>
  )
}

function Row({ o, picked, onPick, onOpen }: { o: OfferView; picked?: boolean; onPick?: () => void; onOpen: () => void }) {
  const t = useT(), [pending, start] = useTransition(), [error, setError] = useState(false)
  const unknown = o.checks.filter(c => c.state === 'unknown'), more = unknown.filter(c => !c.ask).length - 4
  const [cls, state] = working(o) ? ['actif', t("L'IA écrit…", 'AI writing…')] : o.proposal?.status === 'ready' ? ['attente', t('Proposition prête', 'Proposal ready')] : o.proposal?.status === 'error' ? ['ko', t('Adaptation échouée', 'Tailoring failed')]
    : o.group === 'fermee' ? ['gris', t('Fermée', 'Closed')] : o.group !== 'pret' ? ['', ''] : o.cv || o.ownLetter || o.file?.own || o.letterFile?.own ? ['ok', t('Version adaptée', 'Tailored version')] : ['gris', o.ownMail ? t('E-mail personnalisé', 'Custom e-mail') : o.mail ? t('Par e-mail, modèle général', 'By e-mail, general template') : t('CV général', 'General resume')]
  const lacks = [...o.lacks, ...(o.group === 'proche' || o.group === 'non' ? o.missing.map(k => t(DOC_KINDS[k])) : [])]
  const say = (key: string, v: boolean) => start(async () => { try { await declare(key, v); setError(false) } catch { setError(true) } })
  return (
    <li className="rang offre" style={onPick ? { gridTemplateColumns: 'auto auto minmax(0, 1fr) auto' } : undefined}>
      {onPick && <input type="checkbox" checked={picked} onChange={onPick} aria-label={`${t('Postuler chez', 'Apply to')} ${o.airline}`} />}
      <Tile code={o.code} />
      <div className="titre"><b>{o.airline}</b><span className="petit gris">{o.title}, {o.place}{o.status === 'a_confirmer' && t('. Ouverture à confirmer', '. Opening to be confirmed')}</span>{state && <span className={`petit ${cls}`}>{state}</span>}
        {lacks.length > 0 && <span className="petit attente">{t('Il te manque', 'You are missing')}{t.colon}{lacks.join(', ')}</span>}{o.bars.length > 0 && <span className="petit ko">{t('Ne correspond pas', 'Does not match')}{t.colon}{o.bars.join(', ')}</span>}
        {o.group === 'pret' && o.proofs.length > 0 && <span className="petit gris">{t('Pas encore dans ton dossier', 'Not in your file yet')}{t.colon}{o.proofs.map(k => t(DOC_KINDS[k])).join(', ')}</span>}</div>
      <button className="lien" onClick={onOpen}>{o.group === 'pret' ? (o.proposal?.status === 'ready' ? t('Relire', 'Review') : o.mail ? t("Voir l'e-mail", 'See e-mail') : t('Adapter', 'Tailor')) : t('Détails', 'Details')}<span className="sr">{t.colon}{o.airline}</span></button>
      {o.group === 'manque' && <div className="suite pile" style={{ gap: 8, gridColumn: '1 / -1', paddingTop: 8 }}>
        {unknown.filter(c => c.ask).map(c => <div className="ligne" style={{ justifyContent: 'space-between' }} key={c.ask!.key}><span className="petit" style={{ flex: '1 1 240px' }}>{c.ask!.question}</span><span className="ligne" style={{ gap: 8 }}><button className="btn" disabled={pending} onClick={() => say(c.ask!.key, true)}>{t('Oui')}</button><button className="btn" disabled={pending} onClick={() => say(c.ask!.key, false)}>{t('Non')}</button></span></div>)}
        {unknown.some(c => !c.ask) && <div className="ligne" style={{ justifyContent: 'space-between' }}><span className="petit" style={{ flex: '1 1 240px' }}>{t('À préciser', 'To confirm')}{t.colon}{unknown.filter(c => !c.ask).slice(0, 4).map(c => c.label).join(', ')}{more > 0 && t(` et ${more} ${more > 1 ? 'autres points' : 'autre point'}`, ` and ${more} more`)}</span><Link className="btn" href="/dossier/profil">{t('Compléter mon profil', 'Complete my profile')}</Link></div>}
        {o.missing.length > 0 && <div className="ligne" style={{ gap: 8 }}><span className="petit">{t('Il te manque', 'You are missing')}{t.colon}</span>{o.missing.map(k => <Upload key={k} kind={k} label={`+ ${t(DOC_KINDS[k])}`} className="btn mini" />)}</div>}
        {error && <p className="ko petit" role="alert">{t('Réponse non enregistrée. Réessaie.', 'Answer not saved. Try again.')}</p>}
      </div>}
    </li>
  )
}

export function Offers({ offers, base, ai, have, test, real }: { real: boolean; have: DocKind[]; offers: OfferView[]; base: Cv | null; ai: boolean; test: ReactNode }) {
  const t = useT(), router = useRouter(), [q, setQ] = useState(''), [place, setPlace] = useState(''), w = plain(q.trim())
  // Le tri s'applique aussi à l'envoi : une offre masquée ne part jamais.
  const seen = offers.filter(o => (!place || o.region === place) && (!w || plain(`${o.airline} ${o.title} ${o.place} ${o.countryName}`).includes(w))), by = (g: OfferView['group']) => seen.filter(o => o.group === g)
  const ready = by('pret'), tracked = ready.filter(o => !o.own), own = ready.filter(o => o.own), missing = by('manque'), near = by('proche'), no = by('non'), closed = by('fermee'), sent = by('envoyee')
  const [off, setOff] = useState<string[]>(real ? offers.filter(o => o.group === 'pret').filter(o => o.email).map(o => o.id) : []), [mandate, setMandate] = useState(false), [pending, start] = useTransition(), [error, setError] = useState(''), [open, setOpen] = useState<string | null>(null)
  const picked = ready.filter(o => !off.includes(o.id)), letters = real ? picked.filter(o => o.email).length : 0, fresh = picked.filter(o => !o.cv && !o.proposal), unread = picked.filter(o => o.proposal?.status === 'ready').length, busy = offers.some(working), shown = offers.find(o => o.id === open)
  useEffect(() => { if (!busy) return; const timer = setInterval(() => router.refresh(), 2500); return () => clearInterval(timer) }, [busy, router])
  const pick = (o: OfferView) => <Row key={o.id} o={o} picked={picked.includes(o)} onPick={() => setOff(x => (x.includes(o.id) ? x.filter(i => i !== o.id) : [...x, o.id]))} onOpen={() => setOpen(o.id)} />
  const row = (o: OfferView) => <Row key={o.id} o={o} onOpen={() => setOpen(o.id)} />
  return (
    <>
      <div className="tete"><h1>{tracked.length ? t(`${plural(tracked.length, 'offre', 'offres')} pour toi`, `${plural(tracked.length, 'job', 'jobs')} for you`) : t('Aucune offre prête', 'No job ready')}</h1>
        <p>{tracked.length ? real ? t('Tu remplis tous les critères. Un e-mail ne part que si tu le coches.', 'You meet every requirement. An e-mail only goes out if you tick it.') : t('Tu remplis tous les critères. Décoche celles qui ne t’intéressent pas.', 'You meet every requirement. Untick the ones you do not want.') : missing.length ? t('Complète les infos ci-dessous pour débloquer tes premières offres.', 'Complete the details below to unlock your first jobs.') : sent.length ? t('Tes candidatures sont déjà entre les mains des agents.', 'Your applications are already with the agents.') : t('Chaque offre te dit ce qu’il te manque. Tu peux aussi écrire à n’importe quelle compagnie.', 'Each job tells you what is missing. You can also write to any operator.')}</p></div>
      {test}
      <div className="ligne recherche"><label className="champ" style={{ flex: '2 1 220px' }}><span className="sr">{t('Rechercher une offre', 'Search jobs')}</span><input type="search" placeholder={t('Compagnie, avion ou lieu', 'Operator, aircraft or place')} value={q} onChange={e => setQ(e.target.value)} /></label>
        <label className="champ" style={{ flex: '1 1 160px' }}><span className="sr">{t('Région', 'Region')}</span><select value={place} onChange={e => setPlace(e.target.value)}><option value="">{t('Monde entier', 'Worldwide')}</option>{REGIONS.filter(r => offers.some(o => o.region === r)).map(r => <option key={r} value={r}>{t(r)}</option>)}</select></label></div>
      {seen.length === 0 && <p className="note"><span>{t('Aucune offre suivie ne correspond.', 'No job matches.')} <Link href="/offres/operateurs">{t("Chercher dans l'annuaire des compagnies", 'Search the operator directory')}</Link></span></p>}
      {ready.length > 0 && (ai && base ? fresh.length > 0 && (
        <div className="carte pad ligne" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ flex: '1 1 300px' }}><b>{t('Un CV et une lettre par compagnie', 'One resume and letter per airline')}</b><p className="petit gris">{t("L'IA part de tes versions générales, tu relis, puis ça part. Ton CV et ton profil sont envoyés à Claude, d'Anthropic.", 'The AI starts from your general versions, you review, then it goes out. Your resume and profile are sent to Claude, by Anthropic.')}</p></div>
          <button className="btn" disabled={pending} onClick={() => start(async () => { try { await askTailoring(fresh.map(o => o.id)); setError('') } catch { setError(t("L'adaptation n'a pas démarré. Réessaie.", 'Tailoring did not start. Try again.')) } })}>{t(`Adapter ${plural(fresh.length, 'offre', 'offres')}`, `Tailor ${plural(fresh.length, 'job', 'jobs')}`)}</button>
        </div>) : <p className="petit gris" style={{ marginBottom: 16 }}>{ai ? t('Dépose ton CV en PDF pour que l’IA puisse l’adapter à chaque compagnie.', 'Upload your resume as PDF so the AI can tailor it to each airline.') : t("L'adaptation par l'IA n'est pas encore activée sur ce site. Tu peux déjà modifier ton CV et ta lettre pour chaque offre.", 'AI tailoring is not turned on yet on this site. You can already edit your resume and letter for each job.')}</p>)}
      {tracked.length > 0 && <ul className="liste">{tracked.map(pick)}</ul>}
      {own.length > 0 && <section className="groupe"><h2>{t('Tes opérateurs, par e-mail', 'Your operators, by e-mail')}</h2><ul className="liste">{own.map(pick)}</ul></section>}
      {missing.length > 0 && <section className="groupe"><h2>{t('Presque prêtes', 'Almost ready')}</h2><ul className="liste">{missing.map(row)}</ul></section>}
      {near.length > 0 && <section className="groupe"><h2>{t('Bientôt à ta portée', 'Within reach soon')}</h2><ul className="liste">{near.map(row)}</ul></section>}
      {sent.length > 0 && <p className="groupe">{t(`${plural(sent.length, 'offre', 'offres')} déjà dans ton suivi.`, `${plural(sent.length, 'job', 'jobs')} already in your tracking.`)} <Link href="/candidatures">{t('Voir tes candidatures', 'See your applications')}</Link></p>}
      {closed.length > 0 && <details className="groupe"><summary>{t('Offres fermées', 'Closed jobs')} ({closed.length})</summary><ul className="liste">{closed.map(row)}</ul></details>}
      {no.length > 0 && <details className="groupe" open={!!(w || place) || undefined}><summary>{t('Pas encore pour toi', 'Not for you yet')} ({no.length})</summary><ul className="liste">{no.map(row)}</ul></details>}
      {shown && <OfferSheet key={`${shown.id}-${shown.proposal?.status}-${!!shown.cv}-${shown.file?.id}-${shown.ownMail}-${shown.letterFile?.id}`} have={have} o={shown} base={base} ai={ai} onClose={() => setOpen(null)} />}
      {ready.length > 0 && (
        <div className="action">
          <label><input type="checkbox" checked={mandate} onChange={e => setMandate(e.target.checked)} /><span>{unread > 0 && <b className="attente">{t(`${plural(unread, 'proposition à relire', 'propositions à relire')} : sans ton accord, la version actuelle partira. `, `${plural(unread, 'proposal', 'proposals')} to review: without your approval, the current version is sent. `)}</b>}{letters > 0 && <b>{t(`${plural(letters, 'e-mail partira vraiment', 'e-mails partiront vraiment')}. `, `${plural(letters, 'e-mail', 'e-mails')} will really be sent. `)}</b>}{t("J'autorise les agents à créer les comptes à mon nom, accepter les conditions des sites et envoyer mes e-mails et mes pièces. Mon dossier est exact.", 'I allow the agents to create accounts in my name, accept site terms, and send my e-mails and documents. My file is accurate.')}</span></label>
          {error && <span className="ko petit" role="alert">{error}</span>}
          <button className="btn main grand" disabled={!mandate || !picked.length || pending} onClick={() => start(async () => {
            try { setError(t((await apply(picked.map(o => o.id), mandate, real)) ?? '')) } catch (e) { if (String((e as { digest?: string }).digest).startsWith('NEXT_')) throw e; setError(t("L'envoi n'a pas démarré. Réessaie.", 'Sending did not start. Try again.')) }
          })}>{t(`Envoyer ${plural(picked.length, 'candidature', 'candidatures')}`, `Send ${plural(picked.length, 'application', 'applications')}`)}</button>
        </div>)}
    </>
  )
}
