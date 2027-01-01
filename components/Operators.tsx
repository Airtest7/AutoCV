'use client'
import Link from 'next/link'
import { useMemo, useState, useTransition } from 'react'
import { addOperator, track } from '../app/actions'
import { REGIONS, regionOf } from '../lib/geo'
import { useT } from './Lang'
import { Sheet, Tile } from './ui'

/** url : page de recrutement relevée sur le site officiel. ask : l'adresse sert aux questions, la candidature passe par la page. */
export type Operator = { name: string; code: string; country: string; countryName: string; url: string; email: string; ask: boolean; /** Offres en ligne en ce moment. */ offers: number; known: 'liste' | null; sent: boolean }
type Draft = { name: string; code: string; country: string; email: string; url: string; listed: boolean; ask: boolean; sent: boolean }
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const STEP = 40

export function Operators({ operators }: { operators: Operator[] }) {
  const t = useT(), [q, setQ] = useState(''), [place, setPlace] = useState(''), [only, setOnly] = useState(false), [shown, setShown] = useState(STEP), [draft, setDraft] = useState<Draft | null>(null), [error, setError] = useState(''), [added, setAdded] = useState(''), [pending, start] = useTransition()
  const countries = useMemo(() => [...new Map(operators.filter(o => o.country).map(o => [o.country, o.countryName])).entries()].sort((a, b) => a[1].localeCompare(b[1], t.lang)), [operators, t])
  const found = useMemo(() => { const w = plain(q.trim()); return operators.filter(o => (!only || o.url || o.email) && (!place || o.country === place || regionOf(o.country) === place) && (!w || plain(`${o.name} ${o.code} ${o.countryName}`).includes(w))) }, [operators, q, place, only])
  const open = (d: Draft) => { setError(''); setAdded(''); setDraft(d) }
  const blank = () => open({ name: found.length ? '' : q.trim(), code: '', country: /^[A-Z]{2}$/.test(place) ? place : '', email: '', url: '', listed: false, ask: false, sent: false })
  const host = (u: string) => { try { return new URL(u).host.replace(/^www\./, '') } catch { return u } }
  return (
    <>
      <div className="ligne recherche"><label className="champ" style={{ flex: '2 1 240px' }}><span className="sr">{t('Rechercher un opérateur', 'Search for an operator')}</span><input type="search" placeholder={t('Nom, code ou pays', 'Name, code or country')} value={q} onChange={e => { setQ(e.target.value); setShown(STEP) }} /></label>
        <label className="champ" style={{ flex: '1 1 180px' }}><span className="sr">{t('Région ou pays', 'Region or country')}</span><select value={place} onChange={e => { setPlace(e.target.value); setShown(STEP) }}><option value="">{t('Monde entier', 'Worldwide')}</option><optgroup label={t('Régions', 'Regions')}>{REGIONS.map(r => <option key={r} value={r}>{t(r)}</option>)}</optgroup><optgroup label={t('Pays', 'Countries')}>{countries.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</optgroup></select></label></div>
      <div aria-live="polite">{added && <p className="note" style={{ marginBottom: 16 }}>{added}</p>}</div>
      <div className="ligne" style={{ justifyContent: 'space-between', marginBottom: 8 }}><label className="ligne petit" style={{ cursor: 'pointer', paddingLeft: 4, flexWrap: 'nowrap' }}><input type="checkbox" checked={only} onChange={e => { setOnly(e.target.checked); setShown(STEP) }} />{t('Avec un lien ou une adresse de recrutement', 'With a recruitment link or address')} ({found.length})</label><button className="lien" onClick={blank}>{t('Ajouter un opérateur absent', 'Add a missing operator')}</button></div>
      {found.length > 0 ? <ul className="liste">{found.slice(0, shown).map(o => <li className="rang offre" key={o.name + o.country}><Tile code={o.code || o.name.replace(/[^\p{L}]/gu, '').slice(0, 2).toUpperCase()} /><div className="titre"><b>{o.name}</b><span className="petit gris">{o.countryName}{o.sent ? t('. Candidature suivie', '. Application tracked') : o.known === 'liste' ? t('. Dans ta liste', '. In your list') : ''}</span>{o.offers > 0 && <Link className="petit" href={`/offres?q=${encodeURIComponent(o.name)}`}>{t(`${o.offers} ${o.offers > 1 ? 'offres' : 'offre'} en ce moment`, `${o.offers} ${o.offers > 1 ? 'jobs' : 'job'} right now`)}</Link>}{o.email && <span className="petit gris" style={{ overflowWrap: 'anywhere' }}>{o.email}</span>}</div>
        <div className="ligne cote">{o.url && <a className="lien-a" href={o.url} target="_blank" rel="noreferrer">{t('Page recrutement', 'Careers page')}<span className="sr">{t.colon}{o.name}</span></a>}<button className="lien" onClick={() => open({ name: o.name, code: o.code, country: o.country, email: o.ask ? '' : o.email, url: o.url, listed: true, ask: o.ask, sent: o.sent })}>{t('Postuler', 'Apply')}<span className="sr">{t.colon}{o.name}</span></button></div></li>)}</ul>
        : <div className="carte pad pile"><p>{t("Cet opérateur n'est pas dans l'annuaire. Une adresse e-mail suffit pour lui écrire.", 'This operator is not in the directory. An e-mail address is all you need to write to it.')}</p><div><button className="btn main" onClick={blank}>{t("L'ajouter", 'Add it')}</button></div></div>}
      {found.length > shown && <div style={{ textAlign: 'center', marginTop: 16 }}><button className="btn" onClick={() => setShown(n => n + 100)}>{t('Voir la suite', 'Show more')}</button></div>}
      <p className="petit gris" style={{ marginTop: 24 }}>{t("Liens et adresses relevés sur les sites officiels le 1er janvier 2027. Un lien ne veut pas dire que la compagnie recrute en ce moment. Liste des opérateurs : OpenTravelData (CC BY 4.0) et nos recherches.", 'Links and addresses taken from official sites on 1 January 2027. A link does not mean the airline is hiring right now. Operator list: OpenTravelData (CC BY 4.0) and our own research.')}</p>
      {draft && <Sheet code={draft.code || undefined} title={draft.listed ? draft.name : t('Nouvel opérateur', 'New operator')} onClose={() => setDraft(null)}
        footer={<button className="btn main" disabled={pending || !draft.name.trim() || !draft.email.trim()} onClick={() => start(async () => { try { const e = await addOperator(draft); if (e) return setError(t(e)); setAdded(t(`${draft.name} est dans ta liste. Relis l'e-mail dans Offres avant de l'envoyer.`, `${draft.name} is in your list. Review the e-mail under Jobs before sending it.`)); setDraft(null) } catch { setError(t("L'ajout a échoué. Réessaie.", 'Could not add it. Try again.')) } })}>{t("Préparer l'e-mail", 'Prepare the e-mail')}</button>}>
        {draft.listed && <section className="carte pad pile"><div><h2>{t('Sur son site', 'On its website')}</h2><p className="petit gris">{draft.url ? host(draft.url) : t("Nous n'avons pas encore trouvé sa page de recrutement.", 'We have not found its careers page yet.')}</p></div>
          <div className="ligne"><a className="btn" href={draft.url || `https://www.google.com/search?q=${encodeURIComponent(`${draft.name} pilot recruitment careers`)}`} target="_blank" rel="noreferrer">{draft.url ? t('Ouvrir la page recrutement', 'Open the careers page') : t('La chercher sur Google', 'Search for it on Google')}</a>
            {draft.sent ? <span className="ok petit">{t('Dans ton suivi', 'In your tracking')}</span> : <button className="lien" disabled={pending} onClick={() => start(async () => { await track({ airline: draft.name, code: draft.code, title: t('Candidature sur son site', 'Application on its website'), url: draft.url, stage: 'sent', next: '', note: '', sentOn: '' }); setAdded(t(`${draft.name} est dans ton suivi.`, `${draft.name} is now in your tracking.`)); setDraft(null) })}>{t("J'ai postulé, suivre", 'I applied, track it')}</button>}</div></section>}
        <section className="carte pad pile">
          {draft.listed && <div><h2>{t('Par e-mail', 'By e-mail')}</h2><p className="petit gris">{t('Candidature spontanée, depuis ton dossier.', 'Open application, from your file.')}</p></div>}
          {!draft.listed && <><label className="champ">{t('Nom', 'Name')}<input value={draft.name} maxLength={100} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
            <label className="champ">{t('Pays', 'Country')}<select value={draft.country} onChange={e => setDraft({ ...draft, country: e.target.value })}><option value="">{t('Non précisé', 'Not specified')}</option>{countries.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label></>}
          <label className="champ">{t('Adresse e-mail de recrutement', 'Recruitment e-mail address')}<input type="email" autoComplete="off" placeholder="recruitment@…" value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} /></label>
          {draft.ask && <p className="petit gris">{t('Son adresse publiée sert aux questions des candidats. Pour postuler, passe plutôt par sa page.', 'Its published address is for candidate questions. To apply, use its careers page instead.')}</p>}
          {error && <p className="ko" role="alert">{error}</p>}
          <p className="petit gris">{t("Rien ne part tout de suite : tu relis l'e-mail et choisis les pièces jointes avant l'envoi.", 'Nothing is sent now: you review the e-mail and choose the attachments first.')}</p>
        </section></Sheet>}
    </>
  )
}
