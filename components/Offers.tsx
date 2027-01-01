'use client'
import Link from 'next/link'
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { declare, dropOperator, prepare, tick, track, updateProfile } from '../app/actions'
import type { Question } from '../lib/catalog'
import type { Check as Criterion } from '../lib/eligibility'
import { REGIONS } from '../lib/geo'
import type { Seat } from '../lib/posting'
import { DOC_KINDS, type DocKind, type Offer } from '../lib/types'
import { useT } from './Lang'
import { Sheet, Tile } from './ui'
import { Upload } from './Upload'

export type OfferView = Pick<Offer, 'id' | 'code' | 'airline' | 'title' | 'place' | 'url' | 'status' | 'note' | 'checkedAt' | 'email' | 'own'> & {
  /** Candidature ouverte par e-mail : aucun critère annoncé, le candidat choisit d'écrire ou non. */ open: boolean
  checks: Criterion[]; missing: DocKind[]
  /** Critères non remplis : ce qui peut s'acquérir, et ce qui ne dépend pas du candidat. Puis les pièces que la compagnie demandera. */
  lacks: string[]; bars: string[]; proofs: DocKind[]; region: string; countryName: string
  /** « verifier » : l'annonce en dit trop peu pour la comparer au profil. */
  group: 'pret' | 'manque' | 'verifier' | 'proche' | 'non' | 'fermee' | 'envoyee'
  seat: Seat; live: { fresh: boolean; posted: string | null; guess: boolean; checked: boolean } | null
}
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** L'offre, ses critères, et de quoi la cocher ou la préparer tout de suite. */
function OfferSheet({ o, picked, onPick, onPrepare, onClose }: { o: OfferView; picked: boolean; onPick: () => void; onPrepare: () => Promise<unknown>; onClose: () => void }) {
  const t = useT(), [pending, start] = useTransition(), [error, setError] = useState(false)
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch (e) { if (String((e as { digest?: string }).digest).startsWith('NEXT_')) throw e; setError(true) } })
  return (
    <Sheet code={o.code} title={o.airline} subtitle={`${o.title}, ${o.place}`} onClose={onClose} footer={o.group === 'pret' ? <><button className="btn" onClick={() => { onPick(); onClose() }}>{picked ? t('Décocher', 'Untick') : t('Cocher cette offre', 'Tick this job')}</button><button className="btn main" disabled={pending} onClick={() => run(onPrepare)}>{t('Préparer ma candidature', 'Prepare my application')}</button></> : undefined}>
      {error && <p className="ko" role="alert">{t("Le changement n'a pas été enregistré. Réessaie.", 'The change was not saved. Try again.')}</p>}
      {o.checks.length > 0 && <ul className="liste">{[...o.checks].sort((a, b) => ['ko', 'unknown', 'ok'].indexOf(a.state) - ['ko', 'unknown', 'ok'].indexOf(b.state)).map(c => <li className="reglage" style={{ minHeight: 48 }} key={c.label}><span>{c.label}{c.gap && c.state === 'ko' && <small className="ko" style={{ display: 'block' }}>{c.gap}</small>}</span><span className={`petit ${c.state === 'ok' ? 'ok' : c.state === 'ko' ? 'ko' : 'attente'}`}>{c.state === 'ok' ? t('Rempli', 'Met') : c.state === 'ko' ? t('Non rempli', 'Not met') : t('À préciser', 'To confirm')}</span></li>)}</ul>}
      {o.proofs.length > 0 && <div className="ligne" style={{ gap: 8 }}><span className="petit gris" style={{ flexBasis: '100%' }}>{t('La compagnie te demandera sûrement ces preuves. Ajoute-les une fois pour toutes.', 'The airline will likely ask for this proof. Add it once and for all.')}</span>{o.proofs.map(k => <Upload key={k} kind={k} label={`+ ${t(DOC_KINDS[k])}`} className="btn mini" />)}</div>}
      {o.live && !o.live.checked && <p className="note"><span><b>{t('Critères lus par le site dans l’annonce.', 'Requirements read from the ad by the site.')}</b> {o.live.guess ? t('Elle ne donne pas d’heures : 1 500 h est le seuil habituel pour un commandant de bord. ', 'It gives no hours: 1,500 is the usual minimum for a captain. ') : ''}{t('Jette un œil à l’annonce avant de postuler.', 'Have a quick look at the ad before you apply.')}</span></p>}
      {!o.own && <p className="petit gris">{o.note && `${o.note} `}{o.live ? `${o.live.posted ? `${t('Publiée le', 'Posted on')} ${t.date(o.live.posted)}. ` : ''}${t('Vue en ligne le', 'Seen online on')} ${t.date(o.checkedAt)}.` : `${t('Page consultée le', 'Page checked on')} ${t.date(o.checkedAt)}.`}</p>}
      {o.own && <p className="note"><span>{t(`Tu as ajouté ${o.airline} toi-même. Ta candidature part par e-mail à ${o.email}.`, `You added ${o.airline} yourself. Your application goes by e-mail to ${o.email}.`)}</span></p>}
      <div className="ligne">{o.url && <a className="btn" href={o.url} target="_blank" rel="noreferrer">{t("Voir l'annonce officielle", 'See the official ad')}</a>}{!o.own && o.group !== 'envoyee' && <button className="lien" disabled={pending} onClick={() => run(async () => { await track({ offerId: o.id, airline: o.airline, title: o.title, url: o.url, stage: 'sent', next: '', note: '', sentOn: '' }); onClose() })}>{t("J'ai déjà postulé, suivre", 'I already applied, track it')}</button>}{o.own && o.group !== 'envoyee' && <button className="lien rouge" disabled={pending} onClick={() => run(async () => { await dropOperator(o.id); onClose() })}>{t('Retirer cet opérateur', 'Remove this operator')}</button>}</div>
    </Sheet>
  )
}

function Row({ o, picked, onPick, onOpen, bare, noCv }: { /** Sans dossier, la liste ne montre que les offres. */ bare?: boolean; /** Le CV se demande une fois en haut, pas à chaque ligne. */ noCv?: boolean; o: OfferView; picked?: boolean; onPick?: () => void; onOpen: () => void }) {
  const t = useT(), [pending, start] = useTransition(), [error, setError] = useState(false)
  const unknown = o.checks.filter(c => c.state === 'unknown').map(c => c.label), more = unknown.length - 3
  const lacks = [...o.lacks, ...(o.group === 'proche' || o.group === 'non' ? o.missing.map(k => t(DOC_KINDS[k])) : [])]
  return (
    <li className="rang offre" style={onPick ? { gridTemplateColumns: 'auto auto minmax(0, 1fr) auto' } : undefined}>
      {onPick && <input type="checkbox" checked={picked} onChange={onPick} aria-label={`${t('Postuler chez', 'Apply to')} ${o.airline}`} />}
      <Tile code={o.code} />
      <div className="titre"><button type="button" className="ouvre" onClick={onOpen}>{o.title}</button>{o.live?.fresh && <span className="neuf">{t('Nouvelle', 'New')}</span>}<span className="petit gris">{o.airline}{o.place && `, ${o.place}`}{o.status === 'a_confirmer' && t('. Ouverture à confirmer', '. Opening to be confirmed')}{o.email && t('. Par e-mail', '. By e-mail')}</span>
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
export function Offers({ offers, have, test, asks, online, checked, countries, start: query, blank, ticked }: { /** Rien dans le dossier : on ne peut encore rien dire au candidat. */ blank: boolean; start: string; countries: { code: string; name: string }[]; asks: Question[]; online: number; checked: string | null; have: DocKind[]; offers: OfferView[]; /** Offres déjà cochées : elles le restent d'une visite à l'autre. */ ticked: string[]; test: ReactNode }) {
  const t = useT(), [q, setQ] = useState(query), [place, setPlace] = useState(''), [role, setRole] = useState(''), w = plain(q.trim()), seats = SEATS.find(s => s[0] === role)![3]
  const seen = offers.filter(o => (!place || o.region === place) && (!role || seats.includes(o.seat)) && (!w || plain(`${o.airline} ${o.title} ${o.place} ${o.countryName}`).includes(w))), by = (g: OfferView['group']) => seen.filter(o => o.group === g)
  const noCv = !have.includes('cv'), count = offers.filter(o => !o.own && o.group !== 'fermee').length, ready = by('pret'), tracked = ready.filter(o => !o.own && !o.open), opens = ready.filter(o => o.open), own = ready.filter(o => o.own), missing = by('manque'), vague = by('verifier'), near = by('proche'), no = by('non'), closed = by('fermee'), sent = by('envoyee')
  const [ids, setIds] = useState(ticked), [pending, start] = useTransition(), [error, setError] = useState(''), [open, setOpen] = useState<string | null>(null), shown = offers.find(o => o.id === open)
  // Rien n'est coché d'office : le candidat choisit, une par une ou d'un coup. Un filtre cache des offres, il ne les décoche pas.
  const all = offers.filter(o => o.group === 'pret'), picked = all.filter(o => ids.includes(o.id)), on = (o: OfferView) => ids.includes(o.id), set = (l: OfferView[], v: boolean) => setIds(x => [...x.filter(i => !l.some(o => o.id === i)), ...(v ? l.map(o => o.id) : [])])
  const mine = picked.map(o => o.id), key = mine.join(' '), saved = useRef(key)
  useEffect(() => { if (saved.current === key) return; const timer = setTimeout(() => { saved.current = key; void tick(key ? key.split(' ') : []).catch(() => { saved.current = '' }) }, 700); return () => clearTimeout(timer) }, [key])
  const go = async (list: string[], first?: string) => { try { await prepare(list, first) } catch (e) { if (String((e as { digest?: string }).digest).startsWith('NEXT_')) throw e; setError(t('La page ne s’est pas ouverte. Réessaie.', 'The page did not open. Try again.')) } }
  const pick = (o: OfferView) => <Row key={o.id} o={o} picked={on(o)} onPick={() => set([o], !on(o))} onOpen={() => setOpen(o.id)} />
  const every = (l: OfferView[]) => { const full = l.every(on); return <button className={full ? 'lien petit' : 'btn mini'} onClick={() => set(l, !full)}>{full ? t('Tout décocher', 'Untick all') : t(`Tout cocher (${l.length})`, `Tick all (${l.length})`)}</button> }
  const row = (o: OfferView) => <Row key={o.id} o={o} bare={blank} noCv={noCv} onOpen={() => setOpen(o.id)} />
  return (
    <>
      <div className="tete"><h1>{tracked.length ? t(`${plural(tracked.length, 'offre', 'offres')} pour toi`, `${plural(tracked.length, 'job', 'jobs')} for you`) : blank ? t(`${count} offres dans le monde`, `${count} jobs worldwide`) : t('Aucune offre prête', 'No job ready')}</h1>
        <p>{tracked.length ? t('Tu remplis tous les critères. Coche celles qui t’intéressent : tu choisis ton CV juste après.', 'You meet every requirement. Tick the ones you want: you choose your resume right after.') : blank ? t('Dépose ton CV : le site te montre celles où tu es éligible.', 'Add your CV and the site shows the ones you qualify for.') : missing.length ? t('Complète les infos ci-dessous pour débloquer tes premières offres.', 'Complete the details below to unlock your first jobs.') : sent.length ? t('Tes candidatures sont déjà entre les mains des agents.', 'Your applications are already with the agents.') : t('Chaque offre te dit ce qu’il te manque. Tu peux aussi écrire à n’importe quelle compagnie.', 'Each job tells you what is missing. You can also write to any operator.')}</p></div>
      {test}
      {noCv && offers.length > 0 && <Link className="btn main grand" style={{ display: 'inline-flex', margin: '0 0 28px' }} href="/dossier">{t('Déposer mon CV', 'Add my CV')}</Link>}
      <div className="ligne recherche"><label className="champ" style={{ flex: '2 1 220px' }}><span className="sr">{t('Rechercher une offre', 'Search jobs')}</span><input type="search" placeholder={t('Compagnie, avion ou lieu', 'Operator, aircraft or place')} value={q} onChange={e => setQ(e.target.value)} /></label>
        <label className="champ" style={{ flex: '1 1 160px' }}><span className="sr">{t('Région', 'Region')}</span><select value={place} onChange={e => setPlace(e.target.value)}><option value="">{t('Monde entier', 'Worldwide')}</option>{REGIONS.filter(r => offers.some(o => o.region === r)).map(r => <option key={r} value={r}>{t(r)}</option>)}</select></label>
        <label className="champ" style={{ flex: '1 1 160px' }}><span className="sr">{t('Poste', 'Role')}</span><select value={role} onChange={e => setRole(e.target.value)}>{SEATS.map(([k, l, e]) => <option key={k} value={k}>{t(l, e)}</option>)}</select></label></div>
      <p className="petit gris" style={{ margin: '-8px 4px 20px' }}>{t(`${count} offres suivies dans le monde, dont ${online} annonces en ligne.`, `${count} jobs tracked worldwide, ${online} of them live ads.`)} {checked ? t(`Dernière recherche le ${t.date(checked.slice(0, 10))}.`, `Last search on ${t.date(checked.slice(0, 10))}.`) : t('Une recherche est en cours, de nouvelles offres vont apparaître.', 'A search is running, new jobs will show up.')}</p>
      {/* Une question qui ne change qu'une offre ou deux attend d'être sur leur fiche. */}
      {!blank && <Asks asks={asks.filter(a => a.count > 2 || !ready.length)} countries={countries} />}
      {seen.length === 0 && <p className="note"><span>{t('Aucune offre suivie ne correspond.', 'No job matches.')} <Link href="/offres/operateurs">{t("Chercher dans l'annuaire des compagnies", 'Search the operator directory')}</Link></span></p>}
      {tracked.length > 0 && <>{tracked.length > 1 && <div className="cocher">{every(tracked)}</div>}<More items={tracked} render={pick} /></>}
      {own.length > 0 && <section className="groupe"><h2>{t('Tes candidatures spontanées, par e-mail', 'Your open applications, by e-mail')} ({own.length})</h2>{own.length > 1 && <div className="cocher">{every(own)}</div>}<More items={own} render={pick} /></section>}
      {opens.length > 0 && <section className="groupe"><h2>{t('Elles acceptent les candidatures par e-mail', 'They take applications by e-mail')} ({opens.length})</h2><p className="petit gris" style={{ margin: '-6px 4px 12px' }}>{t('Ces compagnies invitent les pilotes à écrire, sans donner de critères précis. Coche celles qui t’intéressent.', 'These operators invite pilots to write, without giving precise requirements. Tick the ones you want.')}</p>{opens.length > 1 && <div className="cocher">{every(opens)}</div>}<More items={opens} render={pick} step={10} /></section>}
      {missing.length > 0 && <section className="groupe"><h2>{blank ? t('Toutes les offres', 'All jobs') : t('Presque prêtes', 'Almost ready')} ({missing.length})</h2><More items={missing} render={row} /></section>}
      {near.length > 0 && <section className="groupe"><h2>{t('Bientôt à ta portée', 'Within reach soon')} ({near.length})</h2><More items={near} render={row} step={10} /></section>}
      {vague.length > 0 && <section className="groupe"><h2>{t('À vérifier toi-même', 'Check these yourself')} ({vague.length})</h2><p className="petit gris" style={{ margin: '-6px 4px 12px' }}>{t('Ces annonces ne donnent pas assez de critères pour te dire si tu corresponds.', 'These ads do not give enough requirements to tell whether you match.')}</p><More items={vague} render={row} step={10} /></section>}
      {sent.length > 0 && <p className="groupe">{t(`${plural(sent.length, 'offre', 'offres')} déjà dans ton suivi.`, `${plural(sent.length, 'job', 'jobs')} already in your tracking.`)} <Link href="/candidatures">{t('Voir tes candidatures', 'See your applications')}</Link></p>}
      {closed.length > 0 && <details className="groupe"><summary>{t('Offres fermées', 'Closed jobs')} ({closed.length})</summary><More items={closed} render={row} /></details>}
      {no.length > 0 && <details className="groupe" open={!!(w || place) || undefined}><summary>{t('Pas encore pour toi', 'Not for you yet')} ({no.length})</summary><More items={no} render={row} /></details>}
      {shown && <OfferSheet key={shown.id} o={shown} picked={on(shown)} onPick={() => set([shown], !on(shown))} onPrepare={() => go([...mine.filter(i => i !== shown.id), shown.id], shown.id)} onClose={() => setOpen(null)} />}
      {all.length > 0 && <div className="action"><span className="petit">{error ? <span role="alert">{error}</span> : picked.length ? t(`${plural(picked.length, 'offre cochée', 'offres cochées')} sur ${all.length}`, `${picked.length} of ${all.length} ticked`) : t('Coche les offres qui t’intéressent', 'Tick the jobs you want')}</span><button className="btn main grand" disabled={!picked.length || pending} onClick={() => start(() => go(mine))}>{t('Continuer', 'Continue')}</button></div>}
    </>
  )
}
