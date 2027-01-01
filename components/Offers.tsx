'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { acceptProposal, apply, askTailoring, declare, deleteDoc, rejectProposal, dropOperator, suggestFor, track, updateCv, updateLetter, updateMail, updateMails, updateProfile } from '../app/actions'
import type { Question } from '../lib/catalog'
import { emptyCv, type Cv } from '../lib/cv'
import type { ProposalState } from '../lib/db'
import type { Check as Criterion } from '../lib/eligibility'
import { REGIONS } from '../lib/geo'
import type { Seat } from '../lib/posting'
import { DOC_KINDS, type DocKind, type MailMode, type Offer } from '../lib/types'
import type { Lang, Line, Mail } from '../lib/mail-parts'
import { CvEditor } from './CvEditor'
import { useT } from './Lang'
import { MailDesk, type Extra } from './MailDesk'
import { LetterSuggestion, Suggestions, usePicks } from './Suggestions'
import { Segments, Sheet, Tile } from './ui'
import { Upload } from './Upload'

export type OfferView = Pick<Offer, 'id' | 'code' | 'airline' | 'title' | 'place' | 'url' | 'status' | 'note' | 'checkedAt' | 'email' | 'own'> & {
  /** Candidature ouverte par e-mail : aucun critère annoncé, le candidat choisit d'écrire ou non. */ open: boolean
  mail: Mail | null; ownMail: boolean; asked: DocKind[]
  checks: Criterion[]; missing: DocKind[]; /** Texte propre à cette offre. Sans lui, c'est la lettre générale. */ letter: string | null; role: string; ownLetter: boolean; cv: Cv | null; file: { id: string; name: string; own: boolean } | null; proposal: ProposalState | null
  /** Critères non remplis : ce qui peut s'acquérir, et ce qui ne dépend pas du candidat. Puis les pièces que la compagnie demandera. */
  lacks: string[]; bars: string[]; proofs: DocKind[]
  letterFile: { id: string; name: string; own: boolean } | null; lang: 'fr' | 'en'; region: string; countryName: string
  /** « verifier » : l'annonce en dit trop peu pour la comparer au profil. */
  group: 'pret' | 'manque' | 'verifier' | 'proche' | 'non' | 'fermee' | 'envoyee'
  seat: Seat; live: { fresh: boolean; posted: string | null; guess: boolean; checked: boolean } | null
}
type Tab = 'mail' | 'cv' | 'lettre' | 'criteres'
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const working = (o: OfferView) => o.proposal?.status === 'queued' || o.proposal?.status === 'running'
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Tout ce qui concerne une offre : ce qui part, les modifications proposées, les critères. */
function OfferSheet({ o, base, ai, have, extras, lines, mode, models, first, typed, onTyped, onTab, onClose }: { lines: Record<Lang, Line[]>; /** E-mail en cours d'écriture, gardé quand une pièce ajoutée recharge la fiche. */ typed?: Mail; onTyped: (m: Mail | null) => void; /** Onglet où le candidat se trouvait : il y reste quand l'offre change. */ first: Tab | null; onTab: (t: Tab) => void; models: Record<'fr' | 'en', string>; have: DocKind[]; extras: Extra[]; mode: MailMode; o: OfferView; base: Cv | null; ai: boolean; onClose: () => void }) {
  const t = useT(), draft = o.proposal?.status === 'ready' ? o.proposal.proposal : null, editable = (o.group === 'pret' || o.group === 'manque') && !working(o)
  const general = models[o.lang].replaceAll('{compagnie}', () => o.airline).replaceAll('{poste}', () => o.role), text = o.letter ?? general
  const [tab, setTab] = useState<Tab>(draft || working(o) ? 'cv' : first ?? (o.mail ? 'mail' : 'criteres'))
  const [cv, setCv] = useState<Cv | null>(o.cv), [letter, setLetter] = useState(text), picks = usePicks(draft), [full, setFull] = useState(false), [mail, setMail] = useState(typed ?? o.mail), [keep, setKeep] = useState(false)
  const [pending, start] = useTransition(), [error, setError] = useState(false)
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } })
  const dirty = !draft && ((cv !== null && !same(cv, o.cv)) || letter !== text || !same(mail, o.mail) || keep)
  const [typing, setTyping] = useState(o.ownLetter), save = () => run(async () => { if (cv && !same(cv, o.cv)) await updateCv(o.id, cv); if (letter !== text) await updateLetter(o.id, letter); if (mail && (keep || !same(mail, o.mail))) { await updateMail(o.id, mail, keep); setKeep(false) } onTyped(null) })
  const adapt = ai && base && editable && !draft && o.checks.every(c => c.state === 'ok')
  // Avec l'IA, la proposition arrive un peu plus tard. Sans elle, le site compare tout de suite l'offre, le profil et le CV.
  const propose = () => run(async () => { if (adapt) await askTailoring([o.id]); else setFull(!(await suggestFor(o.id))) })
  return (
    <Sheet large={tab === 'mail'} code={o.code} title={o.airline} subtitle={`${o.title}, ${o.place}`} onClose={onClose} footer={draft
      ? <><button className="btn" disabled={pending} onClick={() => run(() => rejectProposal(o.id))}>{t('Ne rien changer', 'Change nothing')}</button><button className="btn main" disabled={pending || !picks.count} onClick={() => run(() => acceptProposal(o.id, picks.cv, picks.letter))}>{picks.count ? t(`Garder ${plural(picks.count, 'modification', 'modifications')}`, `Keep ${plural(picks.count, 'change', 'changes')}`) : t('Garder', 'Keep')}</button></>
      : editable && tab !== 'criteres' ? <><button className="btn main" disabled={!dirty || pending} onClick={save}>{dirty ? t('Enregistrer', 'Save') : t('À jour', 'Up to date')}</button></> : undefined}>
      <div><Segments label={t('Contenu', 'Content')} value={tab} options={[...(o.own ? [] : [['criteres', t('L’offre', 'The job')] as [Tab, string]]), ...(o.mail ? [['mail', 'E-mail'] as [Tab, string]] : []), ['cv', t('CV')], ['lettre', t('Lettre', 'Letter')]]} onPick={x => { setTab(x); onTab(x) }} /></div>
      {error && <p className="ko" role="alert">{t("Le changement n'a pas été enregistré. Réessaie.", 'The change was not saved. Try again.')}</p>}
      {working(o) && tab !== 'criteres' && tab !== 'mail' && <p className="note" role="status">{t("L'IA adapte ton CV et ta lettre. Tu peux fermer cette fenêtre, la proposition t'attendra ici.", 'The AI is tailoring your resume and letter. You can close this window, the proposal will wait here.')}</p>}
      {o.proposal?.status === 'error' && tab !== 'criteres' && <p className="note alerte" role="alert">{t(o.proposal.error ?? '')}</p>}
      {full && tab === 'cv' && <p className="note" role="status"><span>{t(`Rien à changer : ton CV dit déjà tout ce que ${o.airline} demande et que tu as.`, `Nothing to change: your resume already says everything ${o.airline} asks for and you have.`)}</span></p>}
      {tab === 'mail' && mail && <>
        <p className="petit gris">{mode === 'draft' ? t('Il arrivera dans tes brouillons avec les pièces cochées. Tu l’envoies toi-même.', 'It lands in your drafts with the ticked documents. You send it yourself.') : t('Les réponses arrivent directement sur ton adresse. Seuls ce texte et les pièces cochées partent.', 'Replies come straight to your address. Only this text and the ticked documents are sent.')}</p>
        <MailDesk items={[{ id: o.id, name: o.airline, lang: o.lang, mail, asked: o.asked, to: o.email }]} lines={lines} have={o.file && !have.includes('cv') ? [...have, 'cv'] : have} files={extras} onChange={([m]) => { setMail(m); onTyped(m) }} keep={editable ? { on: keep, set: setKeep } : undefined} />
        <div className="ligne">{o.ownMail && editable && <button className="lien" disabled={pending} onClick={() => run(async () => { await updateMail(o.id, null); onTyped(null); onClose() })}>{t('Revenir au modèle', 'Back to the template')}</button>}{o.own && editable && <button className="lien rouge" disabled={pending} onClick={() => run(async () => { await dropOperator(o.id); onClose() })}>{t('Retirer cet opérateur', 'Remove this operator')}</button>}</div></>}
      {tab === 'cv' && draft && <Suggestions p={draft} airline={o.airline} picks={picks} />}
      {tab === 'cv' && !draft && (cv && !working(o)
        ? <><div className="carte pad pile" style={{ gap: 10 }}><div><b>{t(`Version pour ${o.airline}`, `Version for ${o.airline}`)}</b><p className="petit gris">{t('Elle ne sert qu’à cette offre. Ton CV générique ne change pas.', 'Used for this job only. Your general resume does not change.')}</p></div>
            {editable && <div className="ligne"><button className="btn" disabled={pending || dirty} onClick={propose}>{t('Me proposer des modifications', 'Suggest changes')}</button>{o.cv && <a className="lien-a" href={`/apercu/${o.id}`} target="_blank">{t('Voir le PDF envoyé', 'See the PDF sent')}</a>}<button className="lien" disabled={pending} onClick={() => run(async () => { if (o.cv) await updateCv(o.id, null); setCv(null) })}>{t('Revenir au CV générique', 'Back to the general resume')}</button></div>}</div>
          <CvEditor cv={cv} onChange={setCv} /></>
        : !o.file ? <div className="carte pad pile"><div><b>{t('Commence par ton CV générique', 'Start with your general resume')}</b><p className="petit gris">{t(`Tu pourras ensuite l’adapter à ${o.airline}, ou l’envoyer tel quel.`, `You can then tailor it to ${o.airline}, or send it as is.`)}</p></div><div className="ligne"><Upload kind="cv" label={t('Déposer mon CV', 'Upload my resume')} className="btn main" /><Link className="lien-a" href="/dossier/cv">{t('Le créer ici', 'Build it here')}</Link></div></div>
        : <div className="carte pad pile">
            <div><a href={`/pieces/${o.file.id}`} target="_blank"><b>{o.file.name}</b></a><p className="petit gris">{o.file.own ? t('Fichier choisi pour cette offre', 'File chosen for this job') : t('Ton CV générique, envoyé tel quel', 'Your general resume, sent as is')}</p></div>
            {editable && <div className="ligne">{base && !o.file.own && <><button className="btn main" disabled={pending || working(o)} onClick={propose}>{t('Me proposer des modifications', 'Suggest changes')}</button><button className="btn" onClick={() => setCv(base ?? emptyCv)}>{t('Modifier moi-même', 'Edit it myself')}</button></>}<Upload kind="cv" offerId={o.id} label={t('Envoyer un autre fichier', 'Use another file')} />
              {o.file?.own && <button className="lien" disabled={pending} onClick={() => run(() => deleteDoc(o.file!.id))}>{t('Revenir au CV générique', 'Back to the general resume')}</button>}</div>}
          </div>)}
      {tab === 'lettre' && draft?.letter && <LetterSuggestion p={draft.letter} picks={picks} airline={o.airline} />}
      {tab === 'lettre' && !draft?.letter && (o.letterFile && !draft && !typing
        ? <div className="carte pad pile"><div><a href={`/pieces/${o.letterFile.id}`} target="_blank"><b>{o.letterFile.name}</b></a><p className="petit gris">{o.letterFile.own ? t('Fichier choisi pour cette offre, envoyé tel quel', 'File chosen for this job, sent as is') : t('Ta lettre générale, envoyée telle quelle', 'Your general letter, sent as is')}</p></div>
            {editable && <div className="ligne"><Upload kind="lettre" offerId={o.id} label={t('Une autre pour', 'Another one for') + ` ${o.airline}`} /><button className="lien" onClick={() => setTyping(true)}>{t("L'écrire ici", 'Write it here')}</button>{o.letterFile.own && <button className="lien" disabled={pending} onClick={() => run(async () => { await deleteDoc(o.letterFile!.id); onClose() })}>{t('Revenir à la lettre générale', 'Back to the general letter')}</button>}</div>}</div>
        : <>{editable && !draft && <div className="ligne" style={{ justifyContent: 'space-between' }}><p className="petit gris" style={{ flex: '1 1 260px' }}>{o.letterFile ? t('Dès que tu enregistres ce texte, il remplace ton fichier pour cette offre.', 'Once saved, this text replaces your file for this job.') : o.lang === 'fr' ? t('Lettre en français, mise en page par le site.', 'Letter in French, laid out by the site.') : t('Lettre en anglais, mise en page par le site.', 'Letter in English, laid out by the site.')}</p><Upload kind="lettre" offerId={o.id} label={t('Déposer un fichier', 'Upload a file')} /></div>}
          <textarea aria-label={`${t('Lettre pour', 'Letter for')} ${o.airline}`} value={letter} readOnly={!editable} onChange={e => setLetter(e.target.value)} style={{ background: 'var(--carte)' }} />
          {!draft && o.ownLetter && editable && <div><button className="lien" disabled={pending} onClick={() => run(async () => { await updateLetter(o.id, null); onClose() })}>{t('Revenir à la lettre générale', 'Back to the general letter')}</button></div>}</>)}
      {tab === 'criteres' && <>
        {o.checks.length > 0 && <ul className="liste">{[...o.checks].sort((a, b) => ['ko', 'unknown', 'ok'].indexOf(a.state) - ['ko', 'unknown', 'ok'].indexOf(b.state)).map(c => <li className="reglage" style={{ minHeight: 48 }} key={c.label}><span>{c.label}{c.gap && c.state === 'ko' && <small className="ko" style={{ display: 'block' }}>{c.gap}</small>}</span><span className={`petit ${c.state === 'ok' ? 'ok' : c.state === 'ko' ? 'ko' : 'attente'}`}>{c.state === 'ok' ? t('Rempli', 'Met') : c.state === 'ko' ? t('Non rempli', 'Not met') : t('À préciser', 'To confirm')}</span></li>)}</ul>}
        {o.proofs.length > 0 && <div className="ligne" style={{ gap: 8 }}><span className="petit gris" style={{ flexBasis: '100%' }}>{t('La compagnie te demandera sûrement ces preuves. Ajoute-les une fois pour toutes.', 'The airline will likely ask for this proof. Add it once and for all.')}</span>{o.proofs.map(k => <Upload key={k} kind={k} label={`+ ${t(DOC_KINDS[k])}`} className="btn mini" />)}</div>}
        {o.live && !o.live.checked && <p className="note"><span><b>{t('Critères lus par le site dans l’annonce.', 'Requirements read from the ad by the site.')}</b> {o.live.guess ? t('Elle ne donne pas d’heures : 1 500 h est le seuil habituel pour un commandant de bord. ', 'It gives no hours: 1,500 is the usual minimum for a captain. ') : ''}{t('Jette un œil à l’annonce avant de postuler.', 'Have a quick look at the ad before you apply.')}</span></p>}
        <p className="petit gris">{o.note && `${o.note} `}{o.live ? `${o.live.posted ? `${t('Publiée le', 'Posted on')} ${t.date(o.live.posted)}. ` : ''}${t('Vue en ligne le', 'Seen online on')} ${t.date(o.checkedAt)}.` : `${t('Page consultée le', 'Page checked on')} ${t.date(o.checkedAt)}.`}</p>
        <div className="ligne"><a className="btn" href={o.url} target="_blank" rel="noreferrer">{t("Voir l'annonce officielle", 'See the official ad')}</a>{o.group !== 'envoyee' && <button className="lien" disabled={pending} onClick={() => run(async () => { await track({ offerId: o.id, airline: o.airline, title: o.title, url: o.url, stage: 'sent', next: '', note: '', sentOn: '' }); onClose() })}>{t("J'ai déjà postulé, suivre", 'I already applied, track it')}</button>}</div></>}
    </Sheet>
  )
}

function Row({ o, picked, onPick, onOpen, bare, noCv }: { /** Sans dossier, la liste ne montre que les offres. */ bare?: boolean; /** Le CV se demande une fois en haut, pas à chaque ligne. */ noCv?: boolean; o: OfferView; picked?: boolean; onPick?: () => void; onOpen: () => void }) {
  const t = useT(), [pending, start] = useTransition(), [error, setError] = useState(false)
  const unknown = o.checks.filter(c => c.state === 'unknown').map(c => c.label), more = unknown.length - 3
  const [cls, state] = working(o) ? ['actif', t("L'IA écrit…", 'AI writing…')] : o.proposal?.status === 'ready' ? ['attente', t('Modifications à relire', 'Changes to review')] : o.proposal?.status === 'error' ? ['ko', t('Adaptation échouée', 'Tailoring failed')]
    : o.group === 'pret' && (o.cv || o.ownLetter || o.file?.own || o.letterFile?.own || o.ownMail) ? ['ok', t('Version adaptée', 'Tailored version')] : ['', '']
  const lacks = [...o.lacks, ...(o.group === 'proche' || o.group === 'non' ? o.missing.map(k => t(DOC_KINDS[k])) : [])]
  return (
    <li className="rang offre" style={onPick ? { gridTemplateColumns: 'auto auto minmax(0, 1fr) auto' } : undefined}>
      {onPick && <input type="checkbox" checked={picked} onChange={onPick} aria-label={`${t('Postuler chez', 'Apply to')} ${o.airline}`} />}
      <Tile code={o.code} />
      <div className="titre"><button type="button" className="ouvre" onClick={onOpen}>{o.title}</button>{o.live?.fresh && <span className="neuf">{t('Nouvelle', 'New')}</span>}<span className="petit gris">{o.airline}{o.place && `, ${o.place}`}{o.status === 'a_confirmer' && t('. Ouverture à confirmer', '. Opening to be confirmed')}{o.email && t('. Par e-mail', '. By e-mail')}</span>{state && <span className={`petit ${cls}`}>{state}</span>}
        {lacks.length > 0 && <span className="petit attente">{t('Il te manque', 'You are missing')}{t.colon}{lacks.join(', ')}</span>}{o.bars.length > 0 && <span className="petit ko">{t('Ne correspond pas', 'Does not match')}{t.colon}{o.bars.join(', ')}</span>}</div>
      <svg className="chevron" viewBox="0 0 8 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1 1 6 6-6 6" /></svg>
      {o.group === 'manque' && !bare && <div className="suite ligne" style={{ gap: 8, gridColumn: '1 / -1' }}>
        {unknown.length > 0 && <span className="petit gris" style={{ flex: '1 1 240px' }}>{t('À préciser', 'To confirm')}{t.colon}{unknown.slice(0, 3).join(', ')}{more > 0 && t(` et ${more} ${more > 1 ? 'autres points' : 'autre point'}`, ` and ${more} more`)}</span>}
        {o.missing.filter(k => !(noCv && k === 'cv')).map(k => <Upload key={k} kind={k} label={`+ ${t(DOC_KINDS[k])}`} className="btn mini" />)}
      </div>}
    </li>
  )
}

/** Une liste longue se lit par morceaux. */
function More({ items, render, step = 15 }: { items: OfferView[]; render: (o: OfferView) => ReactNode; step?: number }) {
  const t = useT(), [n, setN] = useState(step)
  return <><ul className="liste">{items.slice(0, n).map(render)}</ul>{items.length > n && <div style={{ textAlign: 'center', marginTop: 12 }}><button className="btn" onClick={() => setN(x => x + 40)}>{t(`Voir les ${items.length - n} autres`, `Show ${items.length - n} more`)}</button></div>}</>
}

/** Une question à la fois, posée une seule fois, avec ce qu'elle débloque. */
function Asks({ asks, countries }: { asks: Question[]; countries: { code: string; name: string }[] }) {
  const t = useT(), [pending, start] = useTransition(), [error, setError] = useState(false), [value, setValue] = useState(''), q = asks[0]
  useEffect(() => { setValue('') }, [q?.key])
  if (!q) return null
  const save = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } })
  return (
    <section className="carte pad demande" aria-live="polite"><div><p className="petit ok">{t(`Concerne ${plural(q.count, 'offre', 'offres')}`, `Affects ${plural(q.count, 'job', 'jobs')}`)}</p><h2>{q.label}</h2></div>
      <div className="ligne" style={{ gap: 8 }}>{q.kind === 'choix' ? q.options.map(o => <button key={o.label} className="btn" disabled={pending} onClick={() => save(() => (o.patch ? updateProfile(o.patch) : declare(q.key, !!o.declare)))}>{o.label}</button>)
        : q.kind === 'profil' ? null : q.kind === 'pays' ? <select className="saisie" aria-label={q.label} value="" disabled={pending} onChange={e => save(() => updateProfile({ nationalities: [e.target.value] }))}><option value="">{t('Choisir un pays', 'Choose a country')}</option>{countries.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select> : <form className="ligne" style={{ gap: 8 }} onSubmit={e => { e.preventDefault(); const n = Number(value.replace(/\s/g, '').replace(',', '.')); if (value && (q.kind === 'date' || n >= 0)) save(() => updateProfile({ [q.path]: q.kind === 'date' ? value : n })) }}><input className="saisie" aria-label={q.label} type={q.kind === 'date' ? 'date' : 'text'} inputMode={q.kind === 'nombre' ? 'decimal' : undefined} value={value} onChange={e => setValue(e.target.value)} /><button className="btn main" disabled={pending || !value}>{t('Valider', 'Save')}</button></form>}
        <Link className={q.kind === 'profil' || (q.kind === 'choix' && q.options.length === 1) ? 'btn' : 'lien-a'} href="/dossier/profil">{q.kind === 'choix' && q.options.length === 1 ? t('Oui, je l’ajoute', 'Yes, add it') : t('Ouvrir mon profil', 'Open my profile')}</Link></div>
      {error && <p className="ko petit" role="alert">{t('Réponse non enregistrée. Réessaie.', 'Answer not saved. Try again.')}</p>}
    </section>)
}

const SEATS: [string, string, string, Seat[]][] = [['', 'Tous les postes', 'All roles', []], ['fo', 'Copilote et débutant', 'First officer and entry level', ['fo', 'cadet', 'pilot']], ['captain', 'Commandant de bord', 'Captain', ['captain']], ['instructor', 'Instructeur', 'Instructor', ['instructor']]]
export function Offers({ offers, base, ai, have, test, mode, extras, lines, models, asks, online, checked, countries, start: query, blank }: { /** Rien dans le dossier : on ne peut encore rien dire au candidat. */ blank: boolean; start: string; countries: { code: string; name: string }[]; asks: Question[]; online: number; checked: string | null; mode: MailMode; extras: Extra[]; lines: Record<Lang, Line[]>; models: Record<'fr' | 'en', string>; have: DocKind[]; offers: OfferView[]; base: Cv | null; ai: boolean; test: ReactNode }) {
  const t = useT(), router = useRouter(), [q, setQ] = useState(query), [place, setPlace] = useState(''), [role, setRole] = useState(''), w = plain(q.trim()), seats = SEATS.find(s => s[0] === role)![3]
  // Le tri s'applique aussi à l'envoi : une offre masquée ne part jamais.
  const seen = offers.filter(o => (!place || o.region === place) && (!role || seats.includes(o.seat)) && (!w || plain(`${o.airline} ${o.title} ${o.place} ${o.countryName}`).includes(w))), by = (g: OfferView['group']) => seen.filter(o => o.group === g)
  const noCv = !have.includes('cv'), count = offers.filter(o => !o.own && o.group !== 'fermee').length, ready = by('pret'), tracked = ready.filter(o => !o.own && !o.open), opens = ready.filter(o => o.open), own = ready.filter(o => o.own), missing = by('manque'), vague = by('verifier'), near = by('proche'), no = by('non'), closed = by('fermee'), sent = by('envoyee')
  const [flips, setFlips] = useState<string[]>([]), [mandate, setMandate] = useState(false), [sending, setSending] = useState(false), [pending, start] = useTransition(), [error, setError] = useState(''), [open, setOpen] = useState<string | null>(null), [last, setLast] = useState<Tab | null>(null), typed = useRef<Record<string, Mail>>({}), [changed, setChanged] = useState<Record<string, Mail>>({}), [keep, setKeep] = useState(false)
  // Cochées d'office, sauf un e-mail qui partirait pour de vrai et une compagnie qui n'annonce aucun critère.
  const first = (o: OfferView) => !o.open && !(mode === 'send' && o.email), on = (o: OfferView) => first(o) !== flips.includes(o.id), set = (l: OfferView[], v: boolean) => setFlips(x => [...x.filter(i => !l.some(o => o.id === i)), ...l.filter(o => first(o) !== v).map(o => o.id)])
  const picked = ready.filter(on), written = picked.filter(o => o.mail), lost = [...new Set(written.flatMap(o => (changed[o.id] ?? o.mail!).docs.filter(k => k !== 'lettre' && !have.includes(k) && !(k === 'cv' && o.file))))], letters = mode === 'test' ? 0 : picked.filter(o => o.email).length, alone = mode === 'draft' && letters === picked.length, fresh = picked.filter(o => !o.cv && !o.proposal), unread = picked.filter(o => o.proposal?.status === 'ready').length, busy = offers.some(working), shown = offers.find(o => o.id === open)
  useEffect(() => { if (!busy) return; const timer = setInterval(() => router.refresh(), 2500); return () => clearInterval(timer) }, [busy, router])
  const pick = (o: OfferView) => <Row key={o.id} o={o} picked={picked.includes(o)} onPick={() => set([o], !on(o))} onOpen={() => setOpen(o.id)} />
  const all = (l: OfferView[]) => { const some = l.some(on); return <div style={{ textAlign: 'right' }}><button className="lien petit" onClick={() => set(l, !some)}>{some ? t('Tout décocher', 'Untick all') : t('Tout cocher', 'Tick all')}</button></div> }
  const row = (o: OfferView) => <Row key={o.id} o={o} bare={blank} noCv={noCv} onOpen={() => setOpen(o.id)} />
  return (
    <>
      <div className="tete"><h1>{tracked.length ? t(`${plural(tracked.length, 'offre', 'offres')} pour toi`, `${plural(tracked.length, 'job', 'jobs')} for you`) : blank ? t(`${count} offres dans le monde`, `${count} jobs worldwide`) : t('Aucune offre prête', 'No job ready')}</h1>
        <p>{tracked.length ? mode === 'send' ? t('Tu remplis tous les critères. Un e-mail ne part que si tu le coches.', 'You meet every requirement. An e-mail only goes out if you tick it.') : t('Tu remplis tous les critères. Décoche celles qui ne t’intéressent pas.', 'You meet every requirement. Untick the ones you do not want.') : blank ? t('Dépose ton CV : le site te montre celles où tu es éligible.', 'Add your CV and the site shows the ones you qualify for.') : missing.length ? t('Complète les infos ci-dessous pour débloquer tes premières offres.', 'Complete the details below to unlock your first jobs.') : sent.length ? t('Tes candidatures sont déjà entre les mains des agents.', 'Your applications are already with the agents.') : t('Chaque offre te dit ce qu’il te manque. Tu peux aussi écrire à n’importe quelle compagnie.', 'Each job tells you what is missing. You can also write to any operator.')}</p></div>
      {test}
      {noCv && offers.length > 0 && <Link className="btn main grand" style={{ display: 'inline-flex', margin: '0 0 28px' }} href="/dossier">{t('Déposer mon CV', 'Add my CV')}</Link>}
      <div className="ligne recherche"><label className="champ" style={{ flex: '2 1 220px' }}><span className="sr">{t('Rechercher une offre', 'Search jobs')}</span><input type="search" placeholder={t('Compagnie, avion ou lieu', 'Operator, aircraft or place')} value={q} onChange={e => setQ(e.target.value)} /></label>
        <label className="champ" style={{ flex: '1 1 160px' }}><span className="sr">{t('Région', 'Region')}</span><select value={place} onChange={e => setPlace(e.target.value)}><option value="">{t('Monde entier', 'Worldwide')}</option>{REGIONS.filter(r => offers.some(o => o.region === r)).map(r => <option key={r} value={r}>{t(r)}</option>)}</select></label>
        <label className="champ" style={{ flex: '1 1 160px' }}><span className="sr">{t('Poste', 'Role')}</span><select value={role} onChange={e => setRole(e.target.value)}>{SEATS.map(([k, l, e]) => <option key={k} value={k}>{t(l, e)}</option>)}</select></label></div>
      <p className="petit gris" style={{ margin: '-8px 4px 20px' }}>{t(`${count} offres suivies dans le monde, dont ${online} annonces en ligne.`, `${count} jobs tracked worldwide, ${online} of them live ads.`)} {checked ? t(`Dernière recherche le ${t.date(checked.slice(0, 10))}.`, `Last search on ${t.date(checked.slice(0, 10))}.`) : t('Une recherche est en cours, de nouvelles offres vont apparaître.', 'A search is running, new jobs will show up.')}</p>
      {/* Une question qui ne change qu'une offre ou deux attend d'être sur leur fiche. */}
      {!blank && <Asks asks={asks.filter(a => a.count > 2 || !ready.length)} countries={countries} />}
      {seen.length === 0 && <p className="note"><span>{t('Aucune offre suivie ne correspond.', 'No job matches.')} <Link href="/offres/operateurs">{t("Chercher dans l'annuaire des compagnies", 'Search the operator directory')}</Link></span></p>}
      {ready.length > 0 && (ai && base ? fresh.length > 0 && (
        <div className="carte pad ligne" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ flex: '1 1 300px' }}><b>{t('Un CV et une lettre par compagnie', 'One resume and letter per airline')}</b><p className="petit gris">{t("L'IA part de tes versions générales, tu relis, puis ça part. Ton CV et ton profil sont envoyés à Claude, d'Anthropic.", 'The AI starts from your general versions, you review, then it goes out. Your resume and profile are sent to Claude, by Anthropic.')}</p></div>
          <button className="btn" disabled={pending} onClick={() => start(async () => { try { await askTailoring(fresh.map(o => o.id)); setError('') } catch { setError(t("L'adaptation n'a pas démarré. Réessaie.", 'Tailoring did not start. Try again.')) } })}>{t(`Adapter ${plural(fresh.length, 'offre', 'offres')}`, `Tailor ${plural(fresh.length, 'job', 'jobs')}`)}</button>
        </div>) : null)}
      {tracked.length > 0 && <>{tracked.length > 4 && all(tracked)}<More items={tracked} render={pick} /></>}
      {own.length > 0 && <section className="groupe"><h2>{t('Tes candidatures spontanées, par e-mail', 'Your open applications, by e-mail')} ({own.length})</h2>{own.length > 4 && all(own)}<More items={own} render={pick} /></section>}
      {opens.length > 0 && <section className="groupe"><h2>{t('Elles acceptent les candidatures par e-mail', 'They take applications by e-mail')} ({opens.length})</h2><p className="petit gris" style={{ margin: '-6px 4px 12px' }}>{t('Ces compagnies invitent les pilotes à écrire, sans donner de critères précis. Coche celles qui t’intéressent.', 'These operators invite pilots to write, without giving precise requirements. Tick the ones you want.')}</p>{opens.length > 4 && all(opens)}<More items={opens} render={pick} step={10} /></section>}
      {missing.length > 0 && <section className="groupe"><h2>{blank ? t('Toutes les offres', 'All jobs') : t('Presque prêtes', 'Almost ready')} ({missing.length})</h2><More items={missing} render={row} /></section>}
      {near.length > 0 && <section className="groupe"><h2>{t('Bientôt à ta portée', 'Within reach soon')} ({near.length})</h2><More items={near} render={row} step={10} /></section>}
      {vague.length > 0 && <section className="groupe"><h2>{t('À vérifier toi-même', 'Check these yourself')} ({vague.length})</h2><p className="petit gris" style={{ margin: '-6px 4px 12px' }}>{t('Ces annonces ne donnent pas assez de critères pour te dire si tu corresponds.', 'These ads do not give enough requirements to tell whether you match.')}</p><More items={vague} render={row} step={10} /></section>}
      {sent.length > 0 && <p className="groupe">{t(`${plural(sent.length, 'offre', 'offres')} déjà dans ton suivi.`, `${plural(sent.length, 'job', 'jobs')} already in your tracking.`)} <Link href="/candidatures">{t('Voir tes candidatures', 'See your applications')}</Link></p>}
      {closed.length > 0 && <details className="groupe"><summary>{t('Offres fermées', 'Closed jobs')} ({closed.length})</summary><More items={closed} render={row} /></details>}
      {no.length > 0 && <details className="groupe" open={!!(w || place) || undefined}><summary>{t('Pas encore pour toi', 'Not for you yet')} ({no.length})</summary><More items={no} render={row} /></details>}
      {shown && <OfferSheet extras={extras} lines={lines} typed={typed.current[shown.id]} onTyped={m => { if (m) typed.current[shown.id] = m; else delete typed.current[shown.id] }} models={models} mode={mode} key={`${shown.id}-${shown.proposal?.status}-${!!shown.cv}-${shown.file?.id}-${shown.ownMail}-${shown.letterFile?.id}`} have={have} o={shown} base={base} ai={ai} first={last} onTab={setLast} onClose={() => { typed.current = {}; setOpen(null); setLast(null) }} />}
      {ready.length > 0 && <div className="action"><span className="petit">{picked.length ? t(`${plural(picked.length, 'offre cochée', 'offres cochées')} sur ${ready.length}`, `${picked.length} of ${ready.length} ticked`) : t('Coche les offres qui t’intéressent', 'Tick the jobs you want')}</span><button className="btn main grand" disabled={!picked.length} onClick={() => { setChanged({}); setKeep(false); setSending(true) }}>{t('Postuler', 'Apply')}</button></div>}
      {sending && picked.length > 0 && <Sheet large={written.length > 0} title={mode === 'draft' ? t(`Préparer ${plural(picked.length, 'candidature', 'candidatures')}`, `Prepare ${plural(picked.length, 'application', 'applications')}`) : t(`Envoyer ${plural(picked.length, 'candidature', 'candidatures')}`, `Send ${plural(picked.length, 'application', 'applications')}`)} subtitle={mode === 'test' ? t('Mode test : aucune compagnie ne reçoit ton dossier.', 'Test mode: no airline receives your file.') : mode === 'draft' && letters ? t('Les e-mails arrivent dans tes brouillons. Rien ne part sans toi.', 'The e-mails land in your drafts. Nothing goes out without you.') : undefined} onClose={() => setSending(false)}
        footer={<>{!mandate && !alone && <button className="lien pied-note" onClick={() => document.getElementById('accord')?.scrollIntoView({ block: 'center', behavior: 'smooth' })}>{t('Il reste ton autorisation à cocher', 'Your permission still needs a tick')}</button>}<button className="btn main grand" disabled={(!mandate && !alone) || pending || lost.length > 0} onClick={() => start(async () => {
          try { if (written.length && (keep || Object.keys(changed).length)) await updateMails(keep ? { [written[0].id]: changed[written[0].id] ?? written[0].mail!, ...changed } : changed, keep); setError(t((await apply(picked.map(o => o.id), true, mode)) ?? '')) } catch (e) { if (String((e as { digest?: string }).digest).startsWith('NEXT_')) throw e; setError(t("L'envoi n'a pas démarré. Réessaie.", 'Sending did not start. Try again.')) }
        })}>{alone ? t('Mettre dans mes brouillons', 'Put them in my drafts') : mode === 'draft' ? t('Préparer', 'Prepare') : t('Envoyer', 'Send')}</button></>}>
        {written.length > 1 && <p className="petit gris">{t(`${written.length} candidatures partent par e-mail. Une case cochée ici vaut pour toutes.`, `${written.length} applications go by e-mail. A box ticked here applies to all of them.`)}</p>}
        {written.length > 0 && <MailDesk items={written.map(o => ({ id: o.id, name: o.airline, lang: o.lang, mail: changed[o.id] ?? o.mail!, asked: o.asked, to: o.email }))} picker={t('E-mail affiché', 'E-mail shown')} lines={lines} have={have} files={extras} onChange={list => setChanged(x => { const next = { ...x }; written.forEach((o, i) => { if (!same(list[i], x[o.id] ?? o.mail)) next[o.id] = list[i] }); return next })} keep={{ on: keep, set: setKeep }} />}
        {picked.length > written.length && <details className="carte sites" open={picked.length - written.length < 7}><summary>{t(`${plural(picked.length - written.length, 'candidature', 'candidatures')} sur les sites des compagnies`, `${plural(picked.length - written.length, 'application', 'applications')} on the operators' websites`)}</summary><ul className="liste">{picked.filter(o => !o.mail).slice(0, 200).map(o => <li className="rang" style={{ minHeight: 56, gridTemplateColumns: 'auto minmax(0, 1fr)' }} key={o.id}><Tile code={o.code} /><div className="titre"><b>{o.title}</b><span className="petit gris">{o.airline}</span></div></li>)}</ul></details>}
        {lost.length > 0 && <p className="note alerte" role="status"><span>{t(`Il te manque : ${lost.map(k => t(DOC_KINDS[k])).join(', ')}. Ajoute ou décoche.`, `You are missing: ${lost.map(k => t(DOC_KINDS[k])).join(', ')}. Add or untick.`)}</span></p>}
        {unread > 0 && <p className="note alerte"><span>{t(`${plural(unread, 'offre a des modifications que tu n’as pas relues', 'offres ont des modifications que tu n’as pas relues')} : sans ton accord, la version actuelle partira.`, `${plural(unread, 'job has', 'jobs have')} changes you have not reviewed: without your approval, the current version is sent.`)}</span></p>}
        {mode === 'test' && picked.some(o => o.email) && <p className="note"><span><Link href="/offres/boite">{t('Relie ta boîte', 'Link your mailbox')}</Link> {t('et ces e-mails t’attendront dans tes brouillons, prêts à envoyer.', 'and these e-mails will wait in your drafts, ready to send.')}</span></p>}
        {mode === 'send' && letters > 0 && <p className="note alerte"><b>{t(`${plural(letters, 'e-mail partira vraiment', 'e-mails partiront vraiment')}.`, `${plural(letters, 'e-mail', 'e-mails')} will really be sent.`)}</b></p>}
        {!alone && <label id="accord" className="carte reglage" style={{ justifyContent: 'flex-start', gap: 14, cursor: 'pointer', paddingBlock: 14 }}><input type="checkbox" checked={mandate} onChange={e => setMandate(e.target.checked)} /><span>{t("J'autorise les agents à créer les comptes à mon nom, accepter les conditions des sites et envoyer mes e-mails et mes pièces. Mon dossier est exact.", 'I allow the agents to create accounts in my name, accept site terms and send my e-mails and documents. My file is accurate.')}</span></label>}
        {error && <p className="ko petit" role="alert">{error}</p>}
      </Sheet>}
    </>
  )
}
