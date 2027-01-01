'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { confirmRead, readPiece, updateProfile } from '../app/actions'
import type { ReadState } from '../lib/db'
import { LANG } from '../lib/eligibility'
import { hoursOf, hourWarnings, placed } from '../lib/profile'
import { DOC_KINDS, EXTRAS, HOUR_COLS, HOUR_ROWS, MED_LIMITS, RATINGS, type DocKind, type Extra, type HourCol, type HourRow, type Licence, type LicenceType, type Metric, type Profile, type Rating, type TypeRating } from '../lib/types'
import { Segments } from './ui'

type Country = { code: string; name: string }
export type Piece = { id: string; name: string; kind: DocKind; read: ReadState | null }
const AUTHORITIES = ['EASA', 'UK CAA', 'FAA', 'CASA', 'Transports Canada', 'GCAA', 'SACAA', 'DGCA', 'ANAC', 'Autre']
const AIRCRAFT: [string, '23' | '25'][] = [['A220', '25'], ['A320', '25'], ['A330', '25'], ['A350', '25'], ['ATR 42/72', '25'], ['B737', '25'], ['B747', '25'], ['B757/767', '25'], ['B777/787', '25'], ['CRJ', '25'], ['DHC-8', '25'], ['E170/190', '25'], ['Falcon 2000', '25'], ['Global Express', '25'], ['Challenger 300', '25'], ['C560XL', '25'],
  ['B1900', '23'], ['BE90/200/300', '23'], ['C208', '23'], ['C510', '23'], ['C525', '23'], ['DHC-6', '23'], ['Do 228', '23'], ['EMB-500', '23'], ['EMB-505', '23'], ['HA-420', '23'], ['PC-12', '23'], ['PC-24', '23'], ['SW4 Metro', '23'], ['TBM', '23']]
const DERIVED: [Metric, string][] = [['se', 'SE'], ['me', 'ME'], ['picMe', 'ME, CDB'], ['turbine', 'Turbine'], ['cs23', 'CS-23 et léger'], ['cs25', 'CS-25']]
const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
const GROUPS = [['identite', 'Identité'], ['licences', 'Licences'], ['heures', 'Heures'], ['medical', 'Médical'], ['divers', 'Divers']] as const
type Group = (typeof GROUPS)[number][0]

function Choice<T extends string | boolean>({ label, name, value, options, onPick }: { label: ReactNode; name: string; value: T | null; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="reglage"><span id={`c-${name}`}>{label}</span><div className="segments" role="radiogroup" aria-labelledby={`c-${name}`}>
      {options.map(([v, text]) => <label key={text}><input type="radio" name={name} checked={value === v} onChange={() => onPick(v)} />{text}</label>)}
    </div></div>
  )
}
const YES_NO: [boolean, string][] = [[true, 'Oui'], [false, 'Non']]
/** Nombre d'heures : accepte 205, 205,5 ou 205:30. */
const parseHours = (s: string) => { const m = s.trim().match(/^(\d{1,5})(?::([0-5]\d))?(?:[.,](\d{1,2}))?$/); return m ? Math.round((Number(m[1]) + Number(m[2] ?? 0) / 60 + Number(`0.${m[3] ?? 0}`)) * 100) / 100 : null }
function Hours({ value, label, onSave, className }: { value: number | null | undefined; label: string; onSave: (n: number | null) => void; className?: string }) {
  const shown = value === null || value === undefined ? '' : String(value).replace('.', ','), [text, setText] = useState(shown), [bad, setBad] = useState(false)
  useEffect(() => { setText(shown); setBad(false) }, [shown])
  return <input className={className} inputMode="decimal" aria-label={label} aria-invalid={bad} placeholder="0" value={text} onChange={e => setText(e.target.value)} onBlur={() => {
    const n = text.trim() ? parseHours(text) : null
    if (text.trim() && n === null) return setBad(true)
    setBad(false); if (n !== (value ?? null)) onSave(n)
  }} />
}

export function ProfileForm({ profile, countries, pieces, ai }: { profile: Profile; countries: Country[]; pieces: Piece[]; ai: boolean }) {
  const router = useRouter(), [p, setP] = useState(profile), [pending, start] = useTransition(), [error, setError] = useState(false), [tab, setTab] = useState<Group>('identite'), [all, setAll] = useState(false)
  const busy = pieces.some(x => x.read?.status === 'queued' || x.read?.status === 'running')
  useEffect(() => { if (!busy) return; const t = setInterval(() => router.refresh(), 1500); return () => clearInterval(t) }, [busy, router])
  // Une lecture terminée apporte de nouvelles valeurs : on les affiche sans recharger la page.
  const read = JSON.stringify(profile.sources), last = useRef(read)
  useEffect(() => { if (last.current !== read) { last.current = read; setP(profile) } }, [read, profile])

  const save = (patch: Record<string, unknown>) => {
    setP(old => {
      const next = structuredClone(old) as any
      for (const [path, v] of Object.entries(patch)) { const keys = path.split('.'), end = keys.pop()!, to = keys.reduce((o, k) => (o[k] ??= {}), next); if (v === null && keys.length && keys[0] !== 'medical') delete to[end]; else to[end] = v; for (const s of Object.keys(next.sources)) if (s === path || s.startsWith(`${path}.`)) delete next.sources[s] }
      return next
    })
    start(async () => { try { await updateProfile(patch); setError(false) } catch { setError(true) } })
  }
  const from = (path: string) => p.sources[path] ?? Object.entries(p.sources).find(([k]) => k.startsWith(`${path}.`))?.[1]
  const name = (label: string, path: string) => { const s = from(path); return <span>{label}{s && <small className="lu">Lu dans {s.name}</small>}</span> }
  const field = (k: 'firstName' | 'lastName' | 'email' | 'phone' | 'birthDate' | 'city' | 'irExpires' | 'englishExpires' | 'available', label: string, type = 'text', auto = 'off') =>
    <label className="reglage">{name(label, k)}<input type={type} placeholder="Ajouter" autoComplete={auto} value={p[k]} onChange={e => setP({ ...p, [k]: e.target.value })} onBlur={() => p[k] !== profile[k] && save({ [k]: p[k].trim() })} /></label>
  const yesNo = (k: 'atplTheory' | 'uprt' | 'relocate', label: string) => <Choice label={name(label, k)} name={k} value={p[k]} options={YES_NO} onPick={v => save({ [k]: v })} />
  const places = (k: 'nationalities' | 'rightToWork', label: string) => (
    <div className="reglage pays"><span id={k}>{label}</span><div className="jetons">
      {p[k].map(c => <button key={c} type="button" onClick={() => save({ [k]: p[k].filter(x => x !== c) })} aria-label={`Retirer ${countries.find(x => x.code === c)?.name}`}>{countries.find(x => x.code === c)?.name} ×</button>)}
      <select aria-labelledby={k} value="" onChange={e => save({ [k]: [...p[k], e.target.value] })}><option value="">Ajouter un pays</option>{countries.filter(c => !p[k].includes(c.code)).map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
    </div></div>)
  const chips = <T extends string>(label: string, options: [T, string, string?][], on: T[], change: (next: T[]) => void) => (
    <div className="puces" role="group" aria-label={label}>{options.map(([k, text, title]) => <button key={k} type="button" title={title} aria-pressed={on.includes(k)} onClick={() => change(on.includes(k) ? on.filter(x => x !== k) : [...on, k])}>{text}</button>)}</div>)

  const licences = p.licences.length ? p.licences : [{ type: '', authority: '' } as unknown as Licence]
  const setLicence = (i: number, patch: Partial<Licence>, keep = false) => {
    const next = licences.map((l, n) => (n === i ? { ...l, ...patch } : l))
    // Une licence n'est enregistrée qu'une fois complète.
    if (!keep && next.every(l => l.type && l.authority)) save({ licences: next }); else setP({ ...p, licences: next })
  }
  const types = p.types ?? [], setType = (i: number, patch: Partial<TypeRating>) => save({ types: types.map((t, n) => (n === i ? { ...t, ...patch } : t)) })
  const rows = (Object.keys(HOUR_ROWS) as HourRow[]).filter(r => all || r === 'sep' || r === 'mep' || Object.values(p.hours[r] ?? {}).some(Boolean))
  const cols = Object.keys(HOUR_COLS) as HourCol[], spread = placed(p), rest = p.totalHours !== null ? Math.round((p.totalHours - spread) * 100) / 100 : 0, warnings = hourWarnings(p), count = Object.keys(p.sources).length
  const langs = Object.keys(LANG).filter(c => ['en', 'fr'].includes(c) || c in p.languages)
  const level = (code: string) => (
    <label className="reglage" key={code}>{name(LANG[code], `languages.${code}`)}<select value={p.languages[code] ?? ''} onChange={e => save({ [`languages.${code}`]: e.target.value === '' ? null : Number(e.target.value) })}>
      <option value="">À préciser</option><option value="0">Pas de niveau OACI</option>{[1, 2, 3].includes(p.languages[code]) && <option value={p.languages[code]}>Niveau {p.languages[code]}</option>}<option value="4">Niveau 4</option><option value="5">Niveau 5</option><option value="6">Niveau 6</option></select></label>)

  return (
    <div className="pile" style={{ gap: 24 }}>
      {pieces.length > 0 && <section className="carte pad pile" style={{ gap: 12 }}>
        <div><h2>Rempli depuis tes pièces</h2><p className="petit gris">Ce qui est lisible remplit les cases vides. Ce que tu as saisi toi-même ne change jamais.</p></div>
        <ul>{pieces.map(x => {
          const r = x.read, found = Object.values(p.sources).filter(s => s.name === x.name).length, wait = r?.status === 'queued' || r?.status === 'running'
          return <li className="fichier" key={x.id} style={{ minHeight: 48 }}><span style={{ flex: 1, minWidth: 0 }}><b>{DOC_KINDS[x.kind]}</b><span className={`petit ${r?.status === 'error' ? 'ko' : 'gris'}`} style={{ display: 'block' }}>{wait ? 'Lecture en cours…' : r?.status === 'error' ? r.error : r?.status === 'done' ? (r.filled ? `${r.filled} ${r.filled > 1 ? 'cases remplies' : 'case remplie'}` : ai && r.mode === 'local' ? "Rien de lisible directement. L'IA peut essayer." : 'Rien de nouveau trouvé') : found ? `${found} ${found > 1 ? 'cases remplies' : 'case remplie'}` : x.name}</span></span>
            <button className="lien" disabled={wait || pending} onClick={() => start(() => readPiece(x.id, ai))}>{ai ? "Lire avec l'IA" : r || found ? 'Relire' : 'Lire'}<span className="sr"> : {x.name}</span></button></li>
        })}</ul>
        <p className="petit gris">{ai ? "La première lecture se fait sur cette machine. « Lire avec l'IA » envoie la pièce à Claude, d'Anthropic : utile pour un carnet manuscrit ou une photo." : "La lecture se fait sur cette machine. Pour un carnet manuscrit ou en tableau, il faudra activer l'IA."}</p>
      </section>}
      {count > 0 && <div className="note ligne" style={{ display: 'flex', justifyContent: 'space-between' }} role="status"><span style={{ flex: '1 1 260px' }}><b>{count} {count > 1 ? 'valeurs viennent' : 'valeur vient'} de tes pièces.</b> Vérifie les cases marquées « Lu dans », une lecture peut se tromper.</span><button className="btn" disabled={pending} onClick={() => { setP({ ...p, sources: {} }); start(() => confirmRead()) }}>Tout est juste</button></div>}
      {error && <p className="ko" role="alert">Ton dernier changement n'a pas été enregistré. Vérifie ta connexion et refais-le.</p>}
      <div className="defile"><Segments label="Parties du profil" value={tab} options={GROUPS.map(([k, l]) => [k, l])} onPick={setTab} /></div>

      {tab === 'identite' && <div className="liste">
        {field('firstName', 'Prénom', 'text', 'given-name')}{field('lastName', 'Nom', 'text', 'family-name')}{field('email', 'E-mail', 'email', 'email')}{field('phone', 'Téléphone', 'tel', 'tel')}
        {field('birthDate', 'Date de naissance', 'date', 'bday')}{field('city', 'Ville', 'text', 'address-level2')}
        <label className="reglage">Pays de résidence<select value={p.country} onChange={e => save({ country: e.target.value })}><option value="">Choisir</option>{countries.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
        {places('nationalities', 'Nationalité')}{places('rightToWork', 'Autres pays où tu peux travailler')}
      </div>}

      {tab === 'licences' && <>
        {licences.map((l, i) => <div className="liste" key={i}>
          <label className="reglage">{i === 0 ? name('Licence', 'licences') : 'Autre licence'}<select value={l.type} onChange={e => setLicence(i, { type: e.target.value as LicenceType })}><option value="" disabled>Choisir</option>{['PPL', 'CPL', 'ATPL', 'MPL'].map(t => <option key={t} value={t}>{t}(A)</option>)}</select></label>
          <label className="reglage">Autorité<select value={l.authority} onChange={e => setLicence(i, { authority: e.target.value })}><option value="" disabled>Choisir</option>{AUTHORITIES.map(a => <option key={a}>{a}</option>)}</select></label>
          <label className="reglage">Numéro<input placeholder="Facultatif" autoComplete="off" value={l.number ?? ''} onChange={e => setLicence(i, { number: e.target.value }, true)} onBlur={() => setLicence(i, {})} /></label>
        </div>)}
        {p.licences.length > 0 && <div className="ligne" style={{ marginTop: -12 }}><button type="button" className="lien" onClick={() => setP({ ...p, licences: [...p.licences, { type: '', authority: '' } as unknown as Licence] })}>Ajouter une licence</button><button type="button" className="lien rouge" onClick={() => save({ licences: p.licences.slice(0, -1).filter(l => l.type && l.authority) })}>Retirer la dernière</button></div>}
        <div className="liste">
          <Choice label={name('Qualification IR', 'ir')} name="ir" value={p.ir} options={[['none', 'Aucune'], ['se', 'IR/SE'], ['me', 'IR/ME']]} onPick={v => save({ ir: v })} />
          {p.ir && p.ir !== 'none' && field('irExpires', 'IR valide jusqu’au', 'date')}
          {yesNo('atplTheory', 'ATPL théorique obtenu')}
          {p.atplTheory && <label className="reglage">Moyenne ATPL (%)<Hours label="Moyenne ATPL" value={p.atplAverage} onSave={n => save({ atplAverage: n && n <= 100 ? n : null })} /></label>}
          <Choice label={name('MCC', 'mcc')} name="mcc" value={p.mcc} options={[['none', 'Non'], ['mcc', 'MCC'], ['aps', 'APS MCC']]} onPick={v => save({ mcc: v })} />
          {yesNo('uprt', 'UPRT avancé')}
          <Choice label={name('Formation', 'training')} name="training" value={p.training} options={[['integrated', 'Intégrée'], ['modular', 'Modulaire']]} onPick={v => save({ training: v })} />
        </div>
        <section><h2 className="sous">{name('Classes et autres qualifications', 'ratings')}</h2>{chips('Qualifications', Object.entries(RATINGS) as [Rating, string][], p.ratings, next => save({ ratings: next }))}</section>
        <section><h2 className="sous">{name('Qualifications de type', 'types')}</h2>
          <div className="liste"><Choice label="As-tu une qualification de type ?" name="types" value={p.types === null ? null : p.types.length > 0} options={YES_NO} onPick={v => save({ types: v ? (types.length ? types : [{ name: '', cs: '', pic: null, sic: null, last: '', valid: true }]) : [] })} /></div>
          <datalist id="avions">{AIRCRAFT.map(([a]) => <option key={a} value={a} />)}</datalist>
          {types.map((t, i) => <div className="liste" style={{ marginTop: 12 }} key={i}>
            <label className="reglage">Avion<input list="avions" placeholder="A320, C525, PC-12…" defaultValue={t.name} key={t.name} onBlur={e => { const v = e.target.value.trim(); if (v !== t.name) setType(i, { name: v, cs: AIRCRAFT.find(([a]) => a === v)?.[1] ?? t.cs }) }} /></label>
            <Choice label="Certification" name={`cs-${i}`} value={t.cs || null} options={[['23', 'CS-23'], ['25', 'CS-25']]} onPick={v => setType(i, { cs: v })} />
            <label className="reglage">Heures CDB sur type<Hours label="Heures CDB sur type" value={t.pic} onSave={n => setType(i, { pic: n })} /></label>
            <label className="reglage">Heures copilote sur type<Hours label="Heures copilote sur type" value={t.sic} onSave={n => setType(i, { sic: n })} /></label>
            <label className="reglage">Dernier vol<input type="date" value={t.last} onChange={e => setType(i, { last: e.target.value })} /></label>
            <div className="reglage"><label className="ligne"><input type="checkbox" checked={t.valid} onChange={e => setType(i, { valid: e.target.checked })} />En cours de validité</label><button type="button" className="lien rouge" onClick={() => save({ types: types.filter((_, n) => n !== i) })}>Retirer</button></div>
          </div>)}
          {types.length > 0 && <button type="button" className="lien" onClick={() => save({ types: [...types, { name: '', cs: '', pic: null, sic: null, last: '', valid: true }] })}>Ajouter un avion</button>}
        </section></>}

      {tab === 'heures' && <>
        <div className="liste">
          <label className="reglage">{name('Total', 'totalHours')}<Hours label="Heures de vol au total" value={p.totalHours} onSave={n => save({ totalHours: n })} /></label>
          <label className="reglage">{name('Commandant de bord (CDB)', 'picHours')}<Hours label="Heures commandant de bord" value={p.picHours} onSave={n => save({ picHours: n })} /></label>
        </div>
        <section><h2 className="sous">Par avion et par fonction</h2>
          <p className="petit gris" style={{ margin: '-6px 4px 12px' }}>Chaque heure dans une seule case. « Autre » sert si tu ne connais que le total de la ligne. Tu peux écrire 32:30.</p>
          <div className="carte heures">
            <div className="tete-h" aria-hidden="true"><span />{cols.map(c => <span key={c}>{HOUR_COLS[c]}</span>)}</div>
            {rows.map(r => <div className="ligne-h" key={r}><span className="nom-h">{HOUR_ROWS[r].label} <small>{HOUR_ROWS[r].short}</small>{from(`hours.${r}`) && <small className="lu">Lu dans {from(`hours.${r}`)!.name}</small>}</span>
              {cols.map(c => <label key={c}><span>{HOUR_COLS[c]}</span><Hours label={`${HOUR_ROWS[r].label} ${HOUR_ROWS[r].short}, ${HOUR_COLS[c]}`} value={p.hours[r]?.[c]} onSave={n => save({ [`hours.${r}.${c}`]: n })} /></label>)}</div>)}
            {!all && rows.length < 7 && <button type="button" className="lien" style={{ padding: '0 20px' }} onClick={() => setAll(true)}>Ajouter turbine et jet</button>}
          </div>
          {spread > 0 && <dl className="calcul">{DERIVED.map(([m, label]) => { const h = hoursOf(p, m); return <div key={m}><dt>{label}</dt><dd>{h && h.min === h.max ? `${fmt(h.min)} h` : h ? `${fmt(h.min)} h au moins` : '–'}</dd></div> })}</dl>}
          {rest > 0 && spread > 0 && <p className="petit attente" style={{ padding: '8px 4px' }}>Il te reste {fmt(rest)} h à répartir.</p>}
          {warnings.map(w => <p className="petit ko" role="alert" style={{ padding: '8px 4px' }} key={w}>{w}</p>)}
        </section>
        <section><h2 className="sous">Conditions de vol</h2><p className="petit gris" style={{ margin: '-6px 4px 12px' }}>Ces heures sont déjà comptées dans ton total, sauf le simulateur.</p>
          <div className="liste">{(Object.keys(EXTRAS) as Extra[]).map(k => <label className="reglage" key={k}>{name(EXTRAS[k], `extras.${k}`)}<Hours label={EXTRAS[k]} value={p.extras[k]} onSave={n => save({ [`extras.${k}`]: n })} /></label>)}</div></section></>}

      {tab === 'medical' && <>
        <div className="liste">
          <label className="reglage">{name('Classe', 'medical.cls')}<select value={p.medical.cls ?? ''} onChange={e => save({ 'medical.cls': e.target.value || null })}><option value="">Choisir</option><option value="1">Classe 1</option><option value="2">Classe 2</option><option value="3">Classe 3 (FAA)</option><option value="lapl">LAPL</option><option value="none">Aucun</option></select></label>
          <label className="reglage">{name('Valide jusqu’au', 'medical.expires')}<input type="date" value={p.medical.expires} onChange={e => save({ 'medical.expires': e.target.value })} /></label>
          {p.medical.cls === '1' && <label className="reglage">{name('Valide en monopilote avec passagers', 'medical.expiresSingle')}<input type="date" value={p.medical.expiresSingle} onChange={e => save({ 'medical.expiresSingle': e.target.value })} /></label>}
        </div>
        <section><h2 className="sous">{name('Restrictions', 'medical.limits')}</h2><p className="petit gris" style={{ margin: '-6px 4px 12px' }}>Coche les codes inscrits sur ton certificat. Aucun code : ne coche rien.</p>
          <div className="liste">{Object.entries(MED_LIMITS).filter(([c]) => p.medical.cls !== '1' || !['OSL', 'OPL', 'ORL'].includes(c)).map(([c, label]) => <label className="reglage" style={{ minHeight: 52, cursor: 'pointer' }} key={c}><span><b>{c}</b> <span className="gris">{label}</span></span><input type="checkbox" checked={p.medical.limits.includes(c)} onChange={e => save({ 'medical.limits': e.target.checked ? [...p.medical.limits, c] : p.medical.limits.filter(x => x !== c) })} /></label>)}</div>
          {p.medical.limits.some(l => l === 'OML' || l === 'OCL') && <p className="petit gris" style={{ padding: '10px 4px' }}>Avec {p.medical.limits.includes('OCL') ? 'OCL' : 'OML'}, les postes monopilotes sont écartés. Les postes en équipage restent ouverts.</p>}
        </section></>}

      {tab === 'divers' && <>
        <section><h2 className="sous">Langues</h2><div className="liste">{langs.map(level)}{p.languages.en >= 4 && field('englishExpires', 'Anglais valide jusqu’au', 'date')}
          <div className="reglage"><select aria-label="Ajouter une langue" value="" onChange={e => save({ [`languages.${e.target.value}`]: 4 })} style={{ textAlign: 'left', textAlignLast: 'left', color: 'var(--bleu)', maxWidth: '100%' }}><option value="">Ajouter une langue</option>{Object.entries(LANG).filter(([c]) => !langs.includes(c)).map(([c, l]) => <option key={c} value={c}>{l}</option>)}</select></div></div></section>
        <section><h2 className="sous">Disponibilité et autres</h2><div className="liste">{field('available', 'Disponible à partir du', 'date')}{yesNo('relocate', 'Prêt à déménager')}
          <Choice label="Études" name="education" value={p.education} options={[['none', 'Sans bac'], ['bac', 'Bac'], ['bachelor', 'Bac+3']]} onPick={v => save({ education: v })} />
          <label className="reglage">Taille (cm)<Hours label="Taille en centimètres" value={p.heightCm} onSave={n => save({ heightCm: n })} /></label></div></section></>}
    </div>
  )
}
