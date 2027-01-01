'use client'
import { useMemo, useState } from 'react'
import { applyEdits, before, lineDiff, type Edit, type Proposal } from '../lib/edits'
import { useT } from './Lang'

/** Choix du candidat sur une proposition : ce qu'il prend, ce qu'il laisse, ce qu'il corrige. */
export function usePicks(p: Proposal | null) {
  const [picked, setPicked] = useState<Record<string, boolean>>({}), [texts, setTexts] = useState<Record<string, string>>({}), all = p?.edits ?? [], taken = all.filter(e => picked[e.id]).map(e => (texts[e.id] === undefined ? e : { ...e, text: texts[e.id] })), letter = p?.letter && picked.lettre ? texts.lettre ?? p.letter.text : null
  return { picked, texts, taken, letter, count: taken.length + (letter === null ? 0 : 1), cv: taken.length ? applyEdits(p!.base, taken) : null, pick: (id: string, on: boolean) => setPicked(x => ({ ...x, [id]: on })), write: (id: string, s: string) => { setTexts(x => ({ ...x, [id]: s })); setPicked(x => ({ ...x, [id]: true })) }, takeAll: () => setPicked(Object.fromEntries([...all.filter(e => !e.warn), ...(p?.letter && !p.letter.warn ? [{ id: 'lettre' }] : [])].map(e => [e.id, true]))) }
}
type Picks = ReturnType<typeof usePicks>

function Choice({ id, picks, label }: { id: string; picks: Picks; label: string }) {
  const t = useT(), on = picks.picked[id]
  return <div className="segments choix-modif" role="group" aria-label={label}><button type="button" aria-pressed={on === true} onClick={() => picks.pick(id, true)}>{t('Prendre', 'Take')}</button><button type="button" aria-pressed={on === false} onClick={() => picks.pick(id, false)}>{t('Laisser', 'Leave')}</button></div>
}
function Warn({ list }: { list?: string[] }) { const t = useT(); return list?.length ? <p className="petit ko">{t(`${list.length > 1 ? 'Ces nombres ne sont' : 'Ce nombre n’est'} pas dans ton dossier : ${list.join(', ')}. Vérifie avant de prendre.`, `${list.length > 1 ? 'These numbers are' : 'This number is'} not in your file: ${list.join(', ')}. Check before you take it.`)}</p> : null }

function Card({ e, base, picks }: { e: Edit; base: Proposal['base']; picks: Picks }) {
  const t = useT(), [fix, setFix] = useState(false), was = before(base, e), now = picks.texts[e.id] ?? e.text ?? '', diff = useMemo(() => lineDiff(was, now), [was, now]), on = picks.picked[e.id], old = e.at === 'section' ? base.sections[e.i!]?.title : ''
  const name = e.at === 'headline' ? t('Titre du CV', 'Resume headline') : e.at === 'summary' ? t('Présentation', 'Summary') : e.at === 'order' ? t('Ordre des sections', 'Section order') : e.at === 'new' ? t(`Nouvelle section : ${e.title}`, `New section: ${e.title}`) : old !== e.title && e.title ? `${old} → ${e.title}` : old
  return (
    <li className={`carte modif${on ? ' prise' : on === false ? ' laissee' : ''}`}>
      <header><div><b>{name}</b><p className="petit gris">{e.why}</p></div><Choice id={e.id} picks={picks} label={name ?? ''} /></header>
      {on !== false && (e.at === 'order' ? <ol className="ordre">{e.order!.map(i => <li key={i}>{base.sections[i]?.title}</li>)}</ol>
        : fix ? <textarea aria-label={t('Ta version', 'Your version')} value={now} onChange={x => picks.write(e.id, x.target.value)} />
          : <div className="avant-apres">{diff.map((d, i) => d.k === '=' ? <p key={i} className="gris">{d.s}</p> : d.k === '-' ? <del key={i}>{d.s}</del> : <ins key={i}>{d.s}</ins>)}</div>)}
      <Warn list={picks.texts[e.id] === undefined ? e.warn : undefined} />
      {e.at !== 'order' && on !== false && <button type="button" className="lien petit" onClick={() => setFix(x => !x)}>{fix ? t('Voir ce qui change', 'See what changes') : t('Corriger avant de prendre', 'Edit before taking it')}</button>}
    </li>
  )
}
/** Modifications proposées pour une compagnie, une par une. */
export function Suggestions({ p, airline, picks }: { p: Proposal; airline: string; picks: Picks }) {
  const t = useT(), n = p.edits.length
  return <div className="pile">
    <div className="ligne" style={{ justifyContent: 'space-between' }}><div style={{ flex: '1 1 280px' }}><b>{n ? t(`${n} ${n > 1 ? 'modifications proposées' : 'modification proposée'} pour ${airline}`, `${n} suggested ${n > 1 ? 'changes' : 'change'} for ${airline}`) : t(`Rien à changer dans ton CV pour ${airline}`, `Nothing to change in your resume for ${airline}`)}</b><p className="petit gris">{t('Prends celles qui te vont. Ton CV générique ne change pas.', 'Take the ones you like. Your general resume does not change.')}</p></div>{n > 1 && <button type="button" className="btn mini" onClick={picks.takeAll}>{t('Tout prendre', 'Take all')}</button>}</div>
    {p.note && <p className="note"><span>{p.note}</span></p>}
    {n > 0 && <ul className="pile" style={{ gap: 12 }}>{p.edits.map(e => <Card key={e.id} e={e} base={p.base} picks={picks} />)}</ul>}
  </div>
}
export function LetterSuggestion({ p, picks, airline }: { p: NonNullable<Proposal['letter']>; picks: Picks; airline: string }) {
  const t = useT(), on = picks.picked.lettre
  return <div className={`carte modif${on ? ' prise' : on === false ? ' laissee' : ''}`}><header><div><b>{t(`Lettre proposée pour ${airline}`, `Suggested letter for ${airline}`)}</b><p className="petit gris">{p.why}</p></div><Choice id="lettre" picks={picks} label={t('Lettre', 'Letter')} /></header>
    {on !== false && <textarea aria-label={t('Lettre', 'Letter')} style={{ minHeight: 300 }} value={picks.texts.lettre ?? p.text} onChange={e => picks.write('lettre', e.target.value)} />}<Warn list={picks.texts.lettre === undefined ? p.warn : undefined} /></div>
}
