'use client'
import { useState, useTransition } from 'react'
import { sortHour } from '../app/actions'
import { HOUR_PATHS, hourAt, hourLabel, isHourPath, openNotes } from '../lib/hour-paths'
import type { HourNote } from '../lib/hours'
import type { Profile } from '../lib/types'
import { useT } from './Lang'

export type ReadNotes = { id: string; name: string; notes: HourNote[] }
/** Ce que le site a compris des heures d'une pièce, ligne par ligne. Ce qui peut vouloir dire deux choses est demandé, jamais deviné. */
export function HoursRead({ docs, profile }: { docs: ReadNotes[]; profile: Profile }) {
  const t = useT(), [pending, start] = useTransition(), [error, setError] = useState(false)
  const set = (id: string, i: number, to: string) => start(async () => { try { await sortHour(id, i, to); setError(false) } catch { setError(true) } })
  const Pick = ({ d, i, note, ask }: { d: ReadNotes; i: number; note: HourNote; ask?: boolean }) => (
    <select className={ask ? 'a-dire' : undefined} disabled={pending} aria-label={`${t('À quoi correspondent', 'What are')} ${t.n(note.n)} h${t('', '')}, ${note.line}`} value={note.path && isHourPath(note.path) ? note.path : note.ok ? 'rien' : ''} onChange={e => set(d.id, i, e.target.value)}>
      {!note.ok && !note.path && <option value="" disabled>{t('C’est quoi ?', 'What is it?')}</option>}
      {HOUR_PATHS.map(([g, list]) => <optgroup key={g[0]} label={t(...g)}>{list.map(([p, l, e]) => <option key={p} value={p}>{t(l, e)}</option>)}</optgroup>)}
      <option value="rien">{t('Ne pas compter', 'Do not count')}</option>
    </select>)
  const Said = ({ line, n }: { line: string; n: number }) => { const at = line.search(new RegExp(String(Math.floor(n)).replace(/\B(?=(\d{3})+$)/g, '[\\s\\u00a0\\u202f.,\u2019\']?'))); const len = at < 0 ? 0 : line.slice(at).match(/^[\d\s\u00a0\u202f.,:'’]*\d/)?.[0].length ?? 0; return <q className="dit">{at < 0 ? line : <>{line.slice(0, at)}<mark>{line.slice(at, at + len)}</mark>{line.slice(at + len)}</>}</q> }
  const why = (x: HourNote) => (x.why === 'trop' ? t('C’est plus que ton total.', 'This is more than your total.') : x.why === 'vague' ? t('Ça peut vouloir dire plusieurs choses.', 'This could mean several things.') : t('Le site ne sait pas de quelles heures il s’agit.', 'The site cannot tell which hours these are.'))
  return <>{docs.map(d => {
    const { asks, twice } = openNotes(d.notes), open = asks.length + twice.length, done = new Set([...asks.map(a => a.i), ...twice.flatMap(([, l]) => l.map(x => x.i))]), rest = d.notes.map((note, i) => ({ note, i })).filter(x => !done.has(x.i) && (x.note.path || x.note.ok))
    return (
      <section className="carte lu-heures" key={d.id}>
        <header><b>{open ? t(`${open} ${open > 1 ? 'nombres à préciser' : 'nombre à préciser'}`, `${open} ${open > 1 ? 'numbers' : 'number'} to clear up`) : t('Tes heures sont lues', 'Your hours are read')}</b><span className="petit gris">{t('Dans', 'In')} <a href={`/pieces/${d.id}`} target="_blank">{d.name}</a></span></header>
        {open > 0 && <ul>
          {twice.map(([path, list]) => <li key={path}><div><b className="petit">{t(`Deux nombres pour « ${hourLabel(path, 'fr')} ». Lequel est le bon ?`, `Two numbers for “${hourLabel(path, 'en')}”. Which one is right?`)}</b>{list.map(x => <Said key={x.i} line={x.note.line} n={x.note.n} />)}</div><span className="gestes">{list.map(x => <button type="button" className="btn mini" key={x.i} disabled={pending} onClick={() => set(d.id, x.i, path)}>{t.n(x.note.n)} h</button>)}</span></li>)}
          {asks.map(({ note, i }) => <li key={i}><div><Said line={note.line} n={note.n} /><small>{why(note)}</small></div><Pick d={d} i={i} note={note} ask /></li>)}
        </ul>}
        {rest.length > 0 && <details open={!open && rest.length < 7 || undefined}><summary>{t(`${rest.length} ${rest.length > 1 ? 'nombres compris' : 'nombre compris'}, ligne par ligne`, `${rest.length} ${rest.length > 1 ? 'numbers' : 'number'} understood, line by line`)}</summary>
          <ul>{rest.map(({ note, i }) => { const now = note.path ? hourAt(profile, note.path) : null, sum = note.why === 'somme'; return <li key={i}><div><Said line={note.line} n={note.n} />{sum ? <small>{t('Additionné avec les autres lignes', 'Added to the other lines')}</small> : note.why === 'simu' ? <small>{t('Simulateur retiré du total', 'Simulator time taken out of the total')}</small> : now !== null && now !== note.n && <small>{t(`Ton profil indique ${t.n(now)} h`, `Your profile says ${t.n(now)} h`)}</small>}</div>
            {note.path && (!isHourPath(note.path) || sum) ? <span className="petit vers">{hourLabel(note.path, t.lang)}</span> : <Pick d={d} i={i} note={note} />}</li> })}</ul></details>}
        {error && <p className="petit ko" role="alert" style={{ padding: '0 20px 14px' }}>{t('Ton choix n’a pas été enregistré. Réessaie.', 'Your choice was not saved. Try again.')}</p>}
      </section>)
  })}</>
}
