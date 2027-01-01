'use client'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { LICENCES, START, STEPS, writeAnswers, type Answers } from '../lib/answers'
import type { Row } from '../lib/landing'
import { NAME } from '../lib/brand'
import { AUTHORITIES } from '../lib/types'
import { LangSwitch, useT } from './Lang'
import { Logo } from './Logo'
import { Segments } from './ui'

/** Le haut de la page d'accueil : quelques réponses, et le tableau des départs se met à jour avec les vraies offres. */
export function Takeoff({ first, stats, inside }: { first: { total: number; maybe: number; rows: Row[] }; stats: { jobs: number; airlines: number; mails: number }; /** Déjà connecté. */ inside: boolean }) {
  const t = useT(), [a, setA] = useState<Answers>(START), [found, setFound] = useState(first), query = writeAnswers(a), last = useRef(query), said = query !== writeAnswers(START), /* Les réponses de départ sont un exemple : elles ne vont dans le profil que si le pilote les a changées. */ up = inside ? '/offres' : said ? `/connexion?${query}` : '/connexion'
  useEffect(() => {
    if (last.current === query) return
    const stop = new AbortController(), timer = setTimeout(async () => { try { const r = await fetch(`/compatibles?${query}`, { signal: stop.signal }); if (r.ok) { setFound(await r.json()); last.current = query } } catch { /* Une autre réponse est déjà partie, ou le réseau manque : l'ancien résultat reste. */ } }, 160)
    return () => { clearTimeout(timer); stop.abort() }
  }, [query])
  const set = (p: Partial<Answers>) => setA(x => ({ ...x, ...p })), at = Math.max(0, STEPS.findIndex(s => s >= a.hours)), when = (d: number | null) => (d === null || d > 45 ? t('Ouverte', 'Open') : d === 0 ? t('Aujourd’hui', 'Today') : d === 1 ? t('Hier', 'Yesterday') : t(`Il y a ${d} j`, `${d} days ago`))
  const tick = (key: 'ir' | 'mcc' | 'theory', label: string) => <label><input type="checkbox" checked={a[key]} onChange={e => set({ [key]: e.target.checked })} />{label}</label>
  return <>
    <section className="hero">
      <header className="haut"><Logo size={36} /><nav aria-label={t('Sur cette page', 'On this page')}><a href="#parcours">{t('Comment ça marche', 'How it works')}</a><a href="#questions">{t('Questions', 'Questions')}</a></nav><div className="haut-fin"><LangSwitch /><Link className="btn" href={inside ? '/dossier' : '/connexion?mode=in'}>{inside ? t('Ouvrir mon dossier', 'Open my file') : t('Me connecter', 'Sign in')}</Link></div></header>
      <div className="duo-hero">
        <div><h1>{t('Un dossier. Toutes les compagnies.', 'One file. Every airline.')}</h1>
          <p className="intro">{t(`Dépose tes pièces une fois. ${NAME} trouve les postes où tu es éligible, adapte ton CV à chaque compagnie et prépare tes candidatures.`, `Upload your documents once. ${NAME} finds the jobs you qualify for, tailors your resume to each airline and prepares your applications.`)}</p>
          <Link className="btn ambre grand" href={up}>{inside ? t('Voir mes offres', 'See my jobs') : t('Créer mon dossier', 'Create my file')}</Link></div>
        <div className="calcul-offres" role="group" aria-label={t('Combien d’offres pour toi', 'How many jobs for you')}>
          <p className="total" aria-live="polite"><b key={found.total}>{t.n(found.total)}</b><span>{found.total > 1 ? t('offres ouvertes vont avec ces réponses', 'open jobs match these answers') : t('offre ouverte va avec ces réponses', 'open job matches these answers')}</span></p>
          {found.maybe > 0 && <p className="autres">{t(`Et ${found.maybe} annonce${found.maybe > 1 ? 's' : ''} à vérifier : ${found.maybe > 1 ? 'elles ne disent' : 'elle ne dit'} pas tous ${found.maybe > 1 ? 'leurs' : 'ses'} minimums.`, `Plus ${found.maybe} to check: ${found.maybe > 1 ? 'these ads do' : 'this ad does'} not state every minimum.`)}</p>}
          <div className="ligne"><Segments label={t('Licence', 'Licence')} value={a.licence} options={LICENCES.map(l => [l, l])} onPick={licence => set({ licence })} /><label className="autorite"><span className="sr">{t('Autorité', 'Authority')}</span><select value={a.authority} onChange={e => set({ authority: e.target.value })}>{AUTHORITIES.filter(x => x !== 'Autre').map(x => <option key={x} value={x}>{t(x)}</option>)}</select></label></div>
          <label className="heures-vol"><span>{t('Heures de vol', 'Flight hours')}<output>{t.n(a.hours)}{a.hours === STEPS.at(-1) && '+'} h</output></span><input type="range" min={0} max={STEPS.length - 1} step={1} value={at} aria-valuetext={`${a.hours} h`} onChange={e => set({ hours: STEPS[Number(e.target.value)] })} /></label>
          <div className="acquis">{tick('ir', 'IR/ME')}{tick('mcc', 'MCC')}{a.licence !== 'ATPL' && tick('theory', t('ATPL théorique'))}</div>
          <p className="petit">{t('Calculé sur les annonces ouvertes, avec un médical classe 1, l’anglais niveau 4 et sans qualification de type. Ton dossier précise le reste.', 'Based on open ads, assuming a Class 1 medical, English level 4 and no type rating. Your file fills in the rest.')}</p>
        </div>
      </div>
      {/* Une aile et son winglet, vus du hublot. */}
      <svg className="aile" viewBox="0 0 1440 400" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><path d="M1440 214 760 262c-14 1-24-4-31-16l-40-74c-3-6-9-9-15-9l-13 0 44 96c8 17 20 25 38 26l697 74z" fill="#081422" /><path d="M1440 214 760 262c-14 1-24-4-31-16l-40-74" fill="none" stroke="#ffcf73" strokeWidth="2.5" opacity=".75" /></svg>
    </section>
    <section className="departs" aria-label={t('Offres en ce moment', 'Jobs right now')}><div>
      <div className="departs-tete"><h2>{t('En ce moment, pour ce profil', 'Right now, for this profile')}</h2><Link href={up}>{t('Voir toutes les offres', 'See all jobs')}</Link></div>
      {found.rows.length ? <ul>{found.rows.map((r, i) => <li key={`${i}-${r.id}`} style={{ animationDelay: `${i * 45}ms` }}><span className="code">{r.code}</span><b>{r.airline}</b><span className="poste">{r.title}</span><span className="lieu">{r.place}</span><span className={r.sure ? 'quand' : 'quand verifier'}>{r.sure ? when(r.days) : t('À vérifier', 'To check')}</span></li>)}</ul>
        : <p>{t('Aucune offre ouverte ne va avec ces réponses pour le moment. Change les heures pour voir ce qui se débloque.', 'No open job matches these answers right now. Change the hours to see what opens up.')}</p>}
      <dl><div><dt>{t('offres suivies', 'jobs tracked')}</dt><dd>{t.n(stats.jobs)}</dd></div><div><dt>{t('compagnies dans l’annuaire', 'airlines in the directory')}</dt><dd>{t.n(stats.airlines)}</dd></div><div><dt>{t('adresses de recrutement', 'recruitment addresses')}</dt><dd>{t.n(stats.mails)}</dd></div></dl>
    </div></section>
  </>
}
