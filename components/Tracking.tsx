'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition, type FormEvent } from 'react'
import { answer, markSent, redoDraft, settle, track, untrack } from '../app/actions'
import type { SentMail } from '../lib/db'
import { STAGES, type Application, type AppStatus, type Stage, type Track } from '../lib/types'
import { useT } from './Lang'
import { Live } from './Live'
import { Sheet, Tile } from './ui'
import { Upload } from './Upload'

export type View = Application & { mail: boolean; code: string; airline: string; title: string; url: string; sent: SentMail | null }
/** Une ligne du suivi : partie par un agent (app) ou notée par le candidat. */
export type Item = Track & { app: View | null }
const STATE: Record<AppStatus, [string, string, string]> = { queued: ['gris', 'En file', 'Queued'], running: ['actif', 'Agent en cours', 'Agent working'], needs_you: ['attente', 'Ta réponse est attendue', 'Waiting for your answer'], drafted: ['attente', 'Dans tes brouillons', 'In your drafts'], submitted: ['ok', 'Envoyée', 'Sent'], failed: ['ko', 'Bloquée', 'Blocked'] }
const TONE: Record<Stage, string> = { sent: 'gris', reply: 'actif', selection: 'actif', interview: 'actif', sim: 'actif', offer: 'ok', rejected: 'ko', closed: 'gris' }
const isLive = (a: View) => a.asks[0]?.type === 'live'
const DAY = 86400000, RELAUNCH = 21
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)

function Row({ a, onOpen }: { a: View; onOpen: () => void }) {
  const t = useT(), [pending, start] = useTransition(), [given, setGiven] = useState<string[]>([]), [error, setError] = useState(false)
  const [cls, fr, en] = STATE[a.status], last = a.events.at(-1)
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } })
  const docs = a.asks.filter(x => x.type === 'document')
  return (
    <li className="rang">
      <Tile code={a.code} />
      <div className="titre"><b>{a.airline}</b><span className="petit gris">{a.title}</span><span className={`petit ${cls}`}>{t(fr, en)}{a.status === 'running' && last ? `${t.colon}${t(last.message)}` : ''}</span></div>
      <button className="lien" onClick={onOpen}>{t('Journal', 'Log')}<span className="sr">{t.colon}{a.airline}</span></button>
      {a.status === 'needs_you' && !isLive(a) && (
        <form className="suite pile" style={{ gap: 12, paddingBlock: 8 }} onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => answer(a.id, f)) }}>
          {a.asks.map(x => x.type === 'question'
            ? <label className="champ" key={x.key}>{t(x.label)}{x.options ? <select name={x.key} required defaultValue=""><option value="" disabled>{t('Choisir', 'Choose')}</option>{x.options.map(o => <option key={o} value={o}>{t(o)}</option>)}</select> : <input name={x.key} required />}</label>
            : x.type === 'document' ? <div className="ligne" style={{ justifyContent: 'space-between' }} key={x.kind + x.label}><span>{t('Pièce demandée', 'Document requested')}{t.colon}{t(x.label)}</span>{given.includes(x.kind) ? <span className="ok">{t('Ajoutée', 'Added')}</span> : <Upload kind={x.kind} label={t('Ajouter', 'Add')} what={t(x.label)} onDone={() => setGiven(g => [...g, x.kind])} />}</div>
            : <p key={x.label}>{t(x.label)} {a.uncertain && a.url && <a href={a.url} target="_blank" rel="noreferrer">{t('Ouvrir le site de', 'Open the site of')} {a.airline}</a>}</p>)}
          {a.uncertain
            ? <div className="ligne"><button type="button" className="btn main" disabled={pending} onClick={() => run(() => settle(a.id, true))}>{t('Elle est bien arrivée', 'It arrived')}</button><button type="button" className="btn" disabled={pending} onClick={() => run(() => settle(a.id, false))}>{t('Rien reçu, renvoyer', 'Not received, send again')}</button></div>
            : <div><button className="btn main" disabled={pending || docs.some(d => !given.includes(d.kind))}>{t('Reprendre', 'Resume')}</button></div>}
        </form>)}
      {a.status === 'drafted' && <div className="suite ligne"><button className="btn mini" disabled={pending} onClick={() => run(() => markSent([a.id]))}>{t('Je l’ai envoyé', 'I sent it')}<span className="sr">{t.colon}{a.airline}</span></button><button className="lien" disabled={pending} onClick={() => run(() => redoDraft(a.id))}>{t('À refaire', 'Redo it')}<span className="sr">{t.colon}{a.airline}</span></button></div>}
      {a.status === 'failed' && <div className="suite ligne"><span className="petit gris">{last && t(last.message)}</span><button className="btn" disabled={pending} onClick={() => run(() => answer(a.id, new FormData()))}>{t('Relancer', 'Try again')}</button></div>}
      {error && <p className="suite ko petit" role="alert">{t("Ça n'a pas marché. Réessaie.", 'It did not work. Try again.')}</p>}
    </li>
  )
}

/** Ce que l'agent a fait, et l'e-mail parti. */
function Log({ a }: { a: View }) {
  const t = useT()
  return <><ol className="liste">{a.events.map((e, i) => <li className="reglage" style={{ minHeight: 48 }} key={i}><span>{t(e.message)}</span><time className="petit gris" dateTime={e.at} suppressHydrationWarning>{new Date(e.at).toLocaleTimeString(t.lang === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</time></li>)}</ol>
    {a.sent && <section className="carte pad pile"><div><b>{a.sent.subject}</b><p className="petit gris">{t(`À ${a.sent.to}. Réponses vers ${a.sent.replyTo}.`, `To ${a.sent.to}. Replies to ${a.sent.replyTo}.`)}</p></div><p className="texte">{a.sent.body}</p><p className="petit gris">{t('Pièces jointes', 'Attachments')}{t.colon}{a.sent.files.join(', ') || t('aucune', 'none')}</p></section>}</>
}

const BLANK = (today: string): Item => ({ id: '', offerId: null, airline: '', code: '', title: '', url: '', stage: 'sent', next: '', note: '', sentOn: today, history: [], app: null })
function Detail({ item, onClose }: { item: Item; onClose: () => void }) {
  const t = useT(), fresh = !item.id, [v, setV] = useState(item), [pending, start] = useTransition(), [error, setError] = useState(false), free = fresh || (!item.app && !item.offerId)
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); onClose() } catch { setError(true) } })
  const submit = (e: FormEvent) => { e.preventDefault(); run(() => track({ ...v, id: v.id || undefined })) }
  return (
    <Sheet code={item.code || undefined} title={fresh ? t('Ajouter une candidature', 'Add an application') : item.airline} subtitle={fresh ? t('Faite ailleurs, pour tout suivre au même endroit', 'Made elsewhere, to track everything in one place') : item.title} onClose={onClose}
      footer={<><button className="btn main" form="suivi" disabled={pending || !v.airline.trim()}>{t('Enregistrer', 'Save')}</button></>}>
      <form id="suivi" className="pile" onSubmit={submit}>
        {free && <div className="liste">
          <label className="reglage"><span>{t('Compagnie', 'Operator')}</span><input required maxLength={100} placeholder={t('Nom', 'Name')} value={v.airline} onChange={e => setV({ ...v, airline: e.target.value })} /></label>
          <label className="reglage"><span>{t('Poste', 'Position')}</span><input maxLength={150} placeholder={t('Copilote A320', 'A320 First Officer')} value={v.title} onChange={e => setV({ ...v, title: e.target.value })} /></label>
          <label className="reglage"><span>{t('Lien', 'Link')}</span><input type="url" placeholder="https://" value={v.url} onChange={e => setV({ ...v, url: e.target.value })} /></label></div>}
        <div className="liste">
          <label className="reglage"><span>{t('Étape', 'Stage')}</span><select value={v.stage} onChange={e => setV({ ...v, stage: e.target.value as Stage })}>{Object.entries(STAGES).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select></label>
          <label className="reglage"><span>{t('Envoyée le', 'Sent on')}</span><input type="date" value={v.sentOn} onChange={e => setV({ ...v, sentOn: e.target.value })} /></label>
          <label className="reglage"><span>{t('Prochaine date', 'Next date')}<small className="gris" style={{ display: 'block', fontSize: '.8125rem' }}>{t('Entretien, simulateur ou relance', 'Interview, simulator or follow-up')}</small></span><input type="date" value={v.next} onChange={e => setV({ ...v, next: e.target.value })} /></label></div>
        <label className="champ">{t('Notes', 'Notes')}<textarea value={v.note} maxLength={5000} placeholder={t('Contact, questions posées, préparation…', 'Contact, questions asked, preparation…')} onChange={e => setV({ ...v, note: e.target.value })} /></label>
      </form>
      {error && <p className="ko" role="alert">{t("Le changement n'a pas été enregistré. Réessaie.", 'The change was not saved. Try again.')}</p>}
      {item.url && <p><a href={item.url} target="_blank" rel="noreferrer">{t('Ouvrir la page de la compagnie', 'Open the operator page')}</a></p>}
      {item.history.length > 1 && <section><h3 className="sous">{t('Historique', 'History')}</h3><ol className="liste">{item.history.map((h, i) => <li className="reglage" style={{ minHeight: 48 }} key={i}><span>{t(STAGES[h.stage])}</span><time className="petit gris">{t.date(h.at)}</time></li>)}</ol></section>}
      {item.app && <section><h3 className="sous">{t("Journal de l'agent", 'Agent log')}</h3><div className="pile"><Log a={item.app} /></div></section>}
      {!fresh && !item.app && <div><button type="button" className="lien rouge" disabled={pending} onClick={() => run(() => untrack(item.id))}>{t('Retirer du suivi', 'Remove from tracking')}</button></div>}
    </Sheet>
  )
}

function Followed({ x, today, onOpen }: { x: Item; today: string; onOpen: () => void }) {
  const t = useT(), [pending, start] = useTransition(), [stage, setStage] = useState(x.stage), [error, setError] = useState(false), trial = x.app && !x.app.real, age = days(x.sentOn, today), late = x.stage === 'sent' && !x.next && !trial && age >= RELAUNCH, left = x.next ? days(today, x.next) : null
  useEffect(() => setStage(x.stage), [x.stage])
  const pick = (s: Stage) => { setStage(s); start(async () => { try { await track({ ...x, stage: s }); setError(false) } catch { setStage(x.stage); setError(true) } }) }
  const when = left === null ? '' : left === 0 ? t("aujourd'hui", 'today') : left === 1 ? t('demain', 'tomorrow') : left < 0 ? t(`passé, le ${t.date(x.next)}`, `past, ${t.date(x.next)}`) : t(`le ${t.date(x.next)}, dans ${left} jours`, `${t.date(x.next)}, in ${left} days`)
  return (
    <li className="rang offre">
      <Tile code={x.code} />
      <div className="titre"><b>{x.airline}</b><span className="petit gris">{[x.title, `${t('envoyée le', 'sent')} ${t.date(x.sentOn)}${trial ? t(' (essai)', ' (trial)') : ''}`, x.app?.reference && `${t('référence', 'reference')} ${x.app.reference}`].filter(Boolean).join(', ')}</span>
        {when && <span className="petit attente">{t('Prochaine date', 'Next date')}{t.colon}{when}</span>}
        {late && <span className="petit attente">{t(`Sans réponse depuis ${age} jours, c'est le moment de relancer.`, `No reply for ${age} days, time to follow up.`)}</span>}
        {x.note && <span className="petit gris coupe">{x.note}</span>}{error && <span className="petit ko" role="alert">{t("Le changement n'a pas été enregistré. Réessaie.", 'The change was not saved. Try again.')}</span>}</div>
      <div className="ligne cote"><select className={`etape ${TONE[stage]}`} aria-label={`${t('Étape', 'Stage')}${t.colon}${x.airline}`} value={stage} disabled={pending} onChange={e => pick(e.target.value as Stage)}>{Object.entries(STAGES).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select>
        <button className="lien" onClick={onOpen}>{t('Ouvrir', 'Open')}<span className="sr">{t.colon}{x.airline}</span></button></div>
    </li>
  )
}

/** Les e-mails tout prêts dans la boîte du candidat : il ne reste qu'à appuyer sur Envoyer. */
function Drafts({ list, box, onOpen }: { list: View[]; box: { address: string; web: string | null } | null; onOpen: (id: string) => void }) {
  const t = useT(), [pending, start] = useTransition(), [n, setN] = useState(10)
  if (!list.length) return null
  return <section className="groupe"><h2>{t('Prêts dans tes brouillons', 'Ready in your drafts')}<span className="gris"> {list.length}</span></h2>
    <div className="carte pad ligne" style={{ justifyContent: 'space-between', marginBottom: 12 }}><p className="petit gris" style={{ flex: '1 1 280px' }}>{box ? t(`Ouvre les brouillons de ${box.address}, relis, puis appuie sur Envoyer. Ensuite, dis-le ici pour les suivre.`, `Open the drafts in ${box.address}, read them and press Send. Then tell us here to track them.`) : t('Ouvre tes brouillons, relis, puis appuie sur Envoyer. Ensuite, dis-le ici pour les suivre.', 'Open your drafts, read them and press Send. Then tell us here to track them.')}</p>
      <div className="ligne">{box?.web && <a className="btn main" href={box.web} target="_blank" rel="noreferrer">{t('Ouvrir ma boîte', 'Open my mailbox')}</a>}{list.length > 1 && <button className="btn" disabled={pending} onClick={() => start(() => markSent(list.map(a => a.id)))}>{t('J’ai tout envoyé', 'I sent them all')}</button>}</div></div>
    <ul className="liste">{list.slice(0, n).map(a => <Row key={a.id} a={a} onOpen={() => onOpen(a.id)} />)}</ul>{list.length > n && <div style={{ textAlign: 'center', marginTop: 12 }}><button className="btn" onClick={() => setN(x => x + 40)}>{t('Voir la suite', 'Show more')}</button></div>}</section>
}

export function Tracking({ apps, items, today, box }: { box: { address: string; web: string | null } | null; apps: View[]; items: Item[]; today: string }) {
  const t = useT(), router = useRouter(), [log, setLog] = useState<string | null>(null), [open, setOpen] = useState<string | null>(null), [live, setLive] = useState(false), [finished, setFinished] = useState<string[]>([]), [q, setQ] = useState('')
  const checks = apps.filter(a => isLive(a) && !finished.includes(a.id)), active = apps.some(a => a.status === 'queued' || a.status === 'running' || isLive(a)), shown = apps.find(a => a.id === log), now = checks[0], item = open === 'new' ? BLANK(today) : items.find(x => x.id === open)
  useEffect(() => { if (!active) return; const timer = setInterval(() => router.refresh(), 2000); return () => clearInterval(timer) }, [active, router])
  // Une vérification peut revenir plus tard sur la même candidature : on l'oublie dès que l'agent a repris.
  useEffect(() => { setFinished(f => { const keep = f.filter(id => apps.some(a => a.id === id && isLive(a))); return keep.length === f.length ? f : keep }) }, [apps])
  const group = (title: string, list: View[]) => list.length > 0 && <section className="groupe"><h2>{title}</h2><ul className="liste">{list.map(a => <Row key={a.id} a={a} onOpen={() => setLog(a.id)} />)}</ul></section>
  const found = items.filter(x => `${x.airline} ${x.title}`.toLowerCase().includes(q.trim().toLowerCase())), at = (...s: Stage[]) => found.filter(x => s.includes(x.stage)), count = (...s: Stage[]) => items.filter(x => s.includes(x.stage)).length
  // Les rendez-vous les plus proches d'abord, puis les candidatures les plus anciennes, à relancer.
  const sort = (l: Item[]) => [...l].sort((a, b) => (a.next || '9').localeCompare(b.next || '9') || a.sentOn.localeCompare(b.sentOn))
  const list = (title: string, l: Item[], n = true) => l.length > 0 && <section className="groupe"><h2>{title}{n && <span className="gris"> {l.length}</span>}</h2><ul className="liste">{sort(l).map(x => <Followed key={x.id} x={x} today={today} onOpen={() => setOpen(x.id)} />)}</ul></section>
  const done = at('rejected', 'closed')
  return (
    <>
      {checks.length > 0 && <div className="carte pad ligne" style={{ justifyContent: 'space-between' }} role="status"><div style={{ flex: '1 1 280px' }}><b>{checks.length > 1 ? t(`${checks.length} vérifications à faire`, `${checks.length} checks to do`) : t('Une vérification à faire', 'One check to do')}</b><p className="petit gris">{checks.map(a => a.airline).join(', ')} {t(`${checks.length > 1 ? 'veulent' : 'veut'} s'assurer que tu n'es pas un robot. Quelques secondes suffisent.`, `${checks.length > 1 ? 'want' : 'wants'} to make sure you are not a robot. It takes a few seconds.`)}</p></div><button className="btn main" onClick={() => setLive(true)}>{checks.length > 1 ? t('Tout valider', 'Do them all') : t('Valider', 'Do it')}</button></div>}
      {group(t('À toi de jouer', 'Your turn'), apps.filter(a => (a.status === 'needs_you' && !isLive(a)) || a.status === 'failed'))}
      <Drafts list={apps.filter(a => a.status === 'drafted')} box={box} onOpen={setLog} />
      {group(t('Les agents y travaillent', 'Agents at work'), apps.filter(a => a.status === 'running' || a.status === 'queued' || isLive(a)))}
      {items.length > 0 && <dl className="chiffres groupe">{([[t('Suivies', 'Tracked'), items.length], [t('Réponses', 'Replies'), items.length - count('sent', 'closed')], [t('En sélection', 'In selection'), count('selection', 'interview', 'sim')], [t('Offres reçues', 'Offers'), count('offer')]] as [string, number][]).map(([l, n]) => <div key={l}><dt>{l}</dt><dd>{n}</dd></div>)}</dl>}
      <div className="ligne recherche" style={{ marginTop: 20, justifyContent: 'space-between' }}>{items.length > 5 && <label className="champ" style={{ flex: '1 1 220px' }}><span className="sr">{t('Rechercher', 'Search')}</span><input type="search" placeholder={t('Compagnie ou poste', 'Operator or position')} value={q} onChange={e => setQ(e.target.value)} /></label>}<button className="btn" onClick={() => setOpen('new')}>{t('Ajouter une candidature', 'Add an application')}</button></div>
      {list(t('Offres reçues', 'Offers received'), at('offer'))}
      {list(t('Ça avance', 'Moving forward'), at('reply', 'selection', 'interview', 'sim'))}
      {list(t('En attente de réponse', 'Waiting for a reply'), at('sent'))}
      {done.length > 0 && <details className="groupe"><summary>{t('Terminées', 'Finished')} ({done.length})</summary>{list('', done, false)}</details>}
      {live && now && <Live key={now.id} id={now.id} code={now.code} airline={now.airline} left={checks.length} onClose={() => setLive(false)} onDone={() => { setFinished(f => [...f, now.id]); if (checks.length === 1) setLive(false); router.refresh() }} />}
      {shown && <Sheet code={shown.code} title={shown.airline} subtitle={shown.title} onClose={() => setLog(null)}><Log a={shown} /></Sheet>}
      {item && <Detail key={open} item={item} onClose={() => setOpen(null)} />}
    </>
  )
}
