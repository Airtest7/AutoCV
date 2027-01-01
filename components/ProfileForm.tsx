'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { confirmRead, readPiece, updateProfile } from '../app/actions'
import type { ReadState } from '../lib/db'
import { AIRCRAFT, findAircraft } from '../lib/aircraft'
import { LANG } from '../lib/eligibility'
import { grid, hoursOf, hourWarnings, implied, placed, typeHours, typeRow } from '../lib/profile'
import { AUTHORITIES, DOC_KINDS, EXTRAS, HOUR_COLS, HOUR_ROWS, MED_LIMITS, RATINGS, type DocKind, type Extra, type HourCol, type HourRow, type Licence, type LicenceType, type Metric, type Profile, type Rating, type TypeRating } from '../lib/types'
import { openNotes } from '../lib/hour-paths'
import { HoursRead, type ReadNotes } from './HoursRead'
import { useT } from './Lang'
import { Segments } from './ui'

type Country = { code: string; name: string }
export type Piece = { id: string; name: string; kind: DocKind; read: ReadState | null }
/** Totaux proposés d'un coup d'œil. Chacun se calcule seul dès que les heures par avion sont connues. */
const TOTALS: [Metric, string, string][] = [['se', 'Monomoteur (SE)', 'Single-engine (SE)'], ['me', 'Multimoteur (ME)', 'Multi-engine (ME)'], ['picMe', 'Multimoteur, CDB', 'Multi-engine PIC'], ['turbine', 'Turbine', 'Turbine'], ['picTurbine', 'Turbine, CDB', 'Turbine PIC (TPIC)'], ['jet', 'Jet', 'Jet'], ['cs23', 'CS-23 et léger', 'CS-23 / Part 23'], ['cs25', 'CS-25', 'CS-25 / Part 25']]
const ROLES: [Metric, string, string][] = [['sic', 'Copilote', 'Second in command (SIC)'], ['picus', 'PICUS', 'PICUS'], ['dual', 'Double commande', 'Dual received']]
const USUAL = ['sic', 'dual', 'se', 'me', 'turbine', 'cs23', 'cs25', 'ifr', 'night', 'multiCrew']
const GROUPS = [['identite', 'Identité', 'Identity'], ['licences', 'Licences', 'Licences'], ['heures', 'Heures', 'Hours'], ['medical', 'Médical', 'Medical'], ['divers', 'Langues et dispo', 'Languages and availability']] as const
type Group = (typeof GROUPS)[number][0]

function Choice<T extends string | boolean>({ label, name, value, options, onPick }: { label: ReactNode; name: string; value: T | null; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="reglage"><span id={`c-${name}`}>{label}</span><div className="segments" role="radiogroup" aria-labelledby={`c-${name}`}>
      {options.map(([v, text]) => <label key={text}><input type="radio" name={name} checked={value === v} onChange={() => onPick(v)} />{text}</label>)}
    </div></div>
  )
}
/** Nombre d'heures : accepte 205, 205,5, 1 205 ou 205:30. */
const parseHours = (raw: string) => {
  // « 3 412,5 » comme « 3,412.5 » : une virgule suivie de trois chiffres sépare les milliers.
  const s = raw.replace(/[\s\u00a0\u202f']/g, '').replace(/,(?=\d{3}(?!\d))/g, ''), m = s.match(/^(\d{1,5})(?::([0-5]\d))?(?:[.,](\d{1,2}))?$/)
  return m ? Math.round((Number(m[1]) + Number(m[2] ?? 0) / 60 + Number(`0.${m[3] ?? 0}`)) * 100) / 100 : null
}
function Hours({ value, label, onSave, className }: { value: number | null | undefined; label: string; onSave: (n: number | null) => void; className?: string }) {
  const t = useT(), shown = value === null || value === undefined ? '' : t.n(value), [text, setText] = useState(shown), [bad, setBad] = useState(false)
  useEffect(() => { setText(shown); setBad(false) }, [shown])
  return <input className={className} inputMode="decimal" aria-label={label} aria-invalid={bad} placeholder="0" value={text} onChange={e => setText(e.target.value)} onBlur={() => {
    const n = text.trim() ? parseHours(text) : null
    if (text.trim() && n === null) return setBad(true)
    setBad(false); if (n !== (value ?? null)) { onSave(n); if (n === null) setText(shown) }
  }} />
}

const MAIN_RATINGS: Rating[] = ['sepLand', 'mepLand', 'night', 'pbn', 'fi', 'iri', 'cri', 'tri', 'sfi'], MAIN_LIMITS = ['OML', 'TML', 'VDL', 'VML', 'VNL', 'OCL', 'SIC']
/** needs : ce que les offres ouvertes à ce profil demandent vraiment. Le reste n'est pas affiché, l'agent le demandera si un formulaire l'exige. */
export function ProfileForm({ profile, countries, pieces, ai, needs, notes, start: first }: { /** Heures lues, à vérifier par le candidat. */ notes: ReadNotes[]; start?: string; needs: string[]; profile: Profile; countries: Country[]; pieces: Piece[]; ai: boolean }) {
  const t = useT(), YES_NO: [boolean, string][] = [[true, t('Oui', 'Yes')], [false, t('Non', 'No')]], router = useRouter(), [p, setP] = useState(profile), [pending, start] = useTransition(), [error, setError] = useState(false), [tab, setTab] = useState<Group>(GROUPS.some(g => g[0] === first) ? first as Group : 'identite'), [wide, setWide] = useState(false), [codes, setCodes] = useState(false), [all, setAll] = useState(false), [more, setMore] = useState(false)
  const busy = pieces.some(x => x.read?.status === 'queued' || x.read?.status === 'running')
  useEffect(() => { if (!busy) return; const timer = setInterval(() => router.refresh(), 1500); return () => clearInterval(timer) }, [busy, router])
  // Une lecture terminée apporte de nouvelles valeurs : on les affiche sans recharger la page.
  const read = JSON.stringify([profile.sources, notes]), last = useRef(read)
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
  const name = (label: string, path: string) => { const s = from(path); return <span>{label}{s && <small className="lu">{t('Lu dans', 'Read in')} {s.name}</small>}</span> }
  const cases = (n: number) => t(`${n} ${n > 1 ? 'cases remplies' : 'case remplie'}`, `${n} ${n > 1 ? 'fields' : 'field'} filled`)
  const field = (k: 'firstName' | 'lastName' | 'email' | 'phone' | 'birthDate' | 'city' | 'irExpires' | 'englishExpires' | 'available', label: string, type = 'text', auto = 'off') =>
    <label className="reglage">{name(label, k)}<input type={type} placeholder={t('Ajouter', 'Add')} autoComplete={auto} value={p[k]} onChange={e => setP({ ...p, [k]: e.target.value })} onBlur={() => p[k] !== profile[k] && save({ [k]: p[k].trim() })} /></label>
  const yesNo = (k: 'atplTheory' | 'uprt' | 'relocate', label: string) => <Choice label={name(label, k)} name={k} value={p[k]} options={YES_NO} onPick={v => save({ [k]: v })} />
  const places = (k: 'nationalities' | 'rightToWork', label: string) => (
    <div className="reglage pays"><span id={k}>{label}</span><div className="jetons">
      {p[k].map(c => <button key={c} type="button" onClick={() => save({ [k]: p[k].filter(x => x !== c) })} aria-label={`${t('Retirer', 'Remove')} ${countries.find(x => x.code === c)?.name}`}>{countries.find(x => x.code === c)?.name} ×</button>)}
      <select aria-labelledby={k} value="" onChange={e => save({ [k]: [...p[k], e.target.value] })}><option value="">{t('Ajouter un pays', 'Add a country')}</option>{countries.filter(c => !p[k].includes(c.code)).map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
    </div></div>)
  const chips = <T extends string>(label: string, options: [T, string, string?][], on: T[], change: (next: T[]) => void) => (
    <div className="puces" role="group" aria-label={label}>{options.map(([k, text, title]) => <button key={k} type="button" title={title} aria-pressed={on.includes(k)} onClick={() => change(on.includes(k) ? on.filter(x => x !== k) : [...on, k])}>{text}</button>)}</div>)

  const licences = p.licences.length ? p.licences : [{ type: '', authority: '' } as unknown as Licence]
  const setLicence = (i: number, patch: Partial<Licence>, keep = false) => {
    const next = licences.map((l, n) => (n === i ? { ...l, ...patch } : l))
    // Une licence n'est enregistrée qu'une fois complète.
    if (!keep && next.every(l => l.type && l.authority)) save({ licences: next }); else setP({ ...p, licences: next })
  }
  const types = p.types ?? [], setType = (i: number, patch: Partial<TypeRating>) => save({ types: types.map((x, n) => (n === i ? { ...x, ...patch } : x)) })
  const full = grid(p), byType = typeHours(p), facts = implied(p), rows = (Object.keys(HOUR_ROWS) as HourRow[]).filter(r => all || r === 'sep' || r === 'mep' || Object.values(full[r] ?? {}).some(Boolean))
  const cols = Object.keys(HOUR_COLS) as HourCol[], spread = placed(p), rest = p.totalHours !== null ? Math.round((p.totalHours - spread) * 100) / 100 : 0, warnings = hourWarnings(p, t), unclear = notes.reduce((n, d) => { const o = openNotes(d.notes); return n + o.asks.length + o.twice.length }, 0), count = Object.keys(p.sources).length
  // Un total se remplit seul dès qu'on peut le déduire. La saisie du candidat reste possible.
  const known = (m: Metric) => { const h = hoursOf(p, m); return h && h.min > 0 ? h.min : null }
  const typed = (m: Metric) => (m === 'total' ? p.totalHours : m === 'pic' ? p.picHours : p.totals?.[m] ?? null)
  const total = (m: Metric, label: string) => {
    const path = m === 'total' ? 'totalHours' : m === 'pic' ? 'picHours' : `totals.${m}`, mine = typed(m), value = known(m) ?? mine, auto = value !== null && value !== mine
    const planes = auto ? [...new Set(Object.entries(byType).filter(([r]) => { const i = HOUR_ROWS[r as HourRow]; return m === 'total' || m === 'pic' || m === 'sic' || (m === 'me' || m === 'picMe' ? i.me : m === 'turbine' || m === 'picTurbine' ? i.turbine : m === 'jet' ? i.jet : m === 'cs25' ? i.cs25 : m === 'cs23' ? !i.cs25 : m === 'se' && !i.me) }).flatMap(([, x]) => x!.names))] : []
    return <label className="reglage" key={m}><span>{label}{auto ? <small className="auto">{planes.length ? t(`Calculé avec tes heures ${planes.join(', ')}`, `Worked out from your ${planes.join(', ')} hours`) : t('Calculé', 'Worked out')}</small> : from(path) && <small className="lu">{t('Lu dans', 'Read in')} {from(path)!.name}</small>}</span><Hours label={label} value={value} onSave={n => save({ [path]: n })} /></label>
  }
  // Les heures que tout le monde demande restent visibles. Les autres apparaissent si elles sont remplies, ou si une offre à ta portée s'en sert.
  const shows = (m: string, filled: boolean) => more || filled || USUAL.includes(m) || needs.includes(`h.${m}`), sums = TOTALS.filter(([m]) => shows(m, !!(known(m) ?? typed(m)))), roles = ROLES.filter(([m]) => shows(m, !!(known(m) ?? typed(m)))), extras = (Object.keys(EXTRAS) as Extra[]).filter(k => shows(k, !!p.extras[k] || !!known(k as Metric)))
  const hidden = TOTALS.length + ROLES.length + Object.keys(EXTRAS).length - sums.length - roles.length - extras.length
  const why = (k: 'atplTheory' | 'mcc' | 'ir', label: string) => (facts.why[k] ? <span>{label}<small className="auto">{t(`Déduit de ta licence ${facts.why[k]}`, `Implied by your ${facts.why[k]} licence`)}</small></span> : name(label, k))
  const planes = [...new Set(Object.values(byType).flatMap(x => x!.names))], fills = [...new Set(Object.keys(byType).flatMap(r => { const i = HOUR_ROWS[r as HourRow]; return [i.cs25 ? t('CS-25', 'CS-25 / Part 25') : t('CS-23', 'CS-23 / Part 23'), i.jet && 'jet', i.turbine && 'turbine', i.me && t('multimoteur', 'multi-engine'), i.cs25 && t('équipage multiple', 'multi-crew')].filter(Boolean) as string[] }))]
  const langs = Object.keys(LANG).filter(c => ['en', 'fr'].includes(c) || c in p.languages)
  const level = (code: string) => (
    <label className="reglage" key={code}>{name(t(LANG[code]), `languages.${code}`)}<select value={facts.profile.languages[code] ?? ''} onChange={e => save({ [`languages.${code}`]: e.target.value === '' ? null : Number(e.target.value) })}>
      <option value="">{t('À préciser', 'Not set')}</option><option value="0">{t('Pas de niveau OACI', 'No ICAO level')}</option>{[1, 2, 3].includes(p.languages[code]) && <option value={p.languages[code]}>{t('Niveau', 'Level')} {p.languages[code]}</option>}{[4, 5, 6].map(n => <option key={n} value={n}>{t('Niveau', 'Level')} {n}</option>)}</select></label>)

  return (
    <div className="pile" style={{ gap: 24 }}>
      {count > 0 && <div className="note ligne" style={{ display: 'flex', justifyContent: 'space-between' }} role="status"><span style={{ flex: '1 1 260px' }}><b>{t(`${count} ${count > 1 ? 'valeurs viennent' : 'valeur vient'} de tes pièces.`, `${count} ${count > 1 ? 'values come' : 'value comes'} from your documents.`)}</b> {unclear > 0 ? <button type="button" className="lien" style={{ minHeight: 0, padding: 0 }} onClick={() => setTab('heures')}>{t(`Il reste ${unclear} ${unclear > 1 ? 'nombres d’heures à préciser' : 'nombre d’heures à préciser'}`, `${unclear} hour ${unclear > 1 ? 'figures' : 'figure'} left to clear up`)}</button> : t('Vérifie les cases marquées « Lu dans », une lecture peut se tromper.', 'Check the fields marked “Read in”, reading can make mistakes.')}</span><button className="btn" disabled={pending} onClick={() => { setP({ ...p, sources: {} }); start(() => confirmRead()) }}>{t('Tout est juste', 'All correct')}</button></div>}
      {error && <p className="ko" role="alert">{t("Ton dernier changement n'a pas été enregistré. Vérifie ta connexion et refais-le.", 'Your last change was not saved. Check your connection and do it again.')}</p>}
      <div className="defile"><Segments label={t('Parties du profil', 'Profile sections')} value={tab} options={GROUPS.map(([k, l, e]) => [k, t(l, e)])} onPick={setTab} /></div>

      {tab === 'identite' && <div className="liste">
        {field('firstName', t('Prénom', 'First name'), 'text', 'given-name')}{field('lastName', t('Nom', 'Last name'), 'text', 'family-name')}{field('email', t('E-mail', 'E-mail'), 'email', 'email')}{field('phone', t('Téléphone', 'Phone'), 'tel', 'tel')}
        {field('birthDate', t('Date de naissance', 'Date of birth'), 'date', 'bday')}{field('city', t('Ville', 'City'), 'text', 'address-level2')}
        <label className="reglage">{t('Pays de résidence', 'Country of residence')}<select value={p.country} onChange={e => save({ country: e.target.value })}><option value="">{t('Choisir', 'Choose')}</option>{countries.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
        {places('nationalities', t('Nationalité', 'Nationality'))}{places('rightToWork', t('Autres pays où tu peux travailler', 'Other countries where you can work'))}
      </div>}

      {tab === 'licences' && <>
        {licences.map((l, i) => <div className="liste" key={i}>
          <label className="reglage">{i === 0 ? name(t('Licence'), 'licences') : t('Autre licence', 'Other licence')}<select value={l.type} onChange={e => setLicence(i, { type: e.target.value as LicenceType })}><option value="" disabled>{t('Choisir', 'Choose')}</option>{['PPL', 'CPL', 'ATPL', 'MPL'].map(x => <option key={x} value={x}>{l.authority === 'FAA' ? { PPL: 'Private', CPL: 'Commercial', ATPL: 'ATP', MPL: 'MPL' }[x] : `${x}(A)`}</option>)}</select></label>
          <label className="reglage">{t('Autorité', 'Issuing authority')}<select value={l.authority} onChange={e => setLicence(i, { authority: e.target.value })}><option value="" disabled>{t('Choisir', 'Choose')}</option>{[...new Set([...AUTHORITIES, l.authority])].filter(Boolean).map(a => <option key={a} value={a}>{t(a)}</option>)}</select></label>
          {l.number && <label className="reglage">{t('Numéro', 'Number')}<input placeholder={t('Facultatif', 'Optional')} autoComplete="off" value={l.number ?? ''} onChange={e => setLicence(i, { number: e.target.value }, true)} onBlur={() => setLicence(i, {})} /></label>}
        </div>)}
        {p.licences.length > 0 && <div className="ligne" style={{ marginTop: -12 }}><button type="button" className="lien" onClick={() => setP({ ...p, licences: [...p.licences, { type: '', authority: '' } as unknown as Licence] })}>{t('Ajouter une licence', 'Add a licence')}</button><button type="button" className="lien rouge" onClick={() => save({ licences: p.licences.slice(0, -1).filter(l => l.type && l.authority) })}>{t('Retirer la dernière', 'Remove the last one')}</button></div>}
        <div className="liste">
          <Choice label={why('ir', t('Qualification IR', 'Instrument rating'))} name="ir" value={facts.profile.ir} options={[['none', t('Aucune', 'None')], ['se', 'IR/SE'], ['me', 'IR/ME']]} onPick={v => save({ ir: v })} />
          {p.ir && p.ir !== 'none' && field('irExpires', t('IR valide jusqu’au', 'Instrument rating valid until'), 'date')}
          <Choice label={why('atplTheory', t('ATPL théorique obtenu', 'ATPL theory or ATP written passed'))} name="atplTheory" value={facts.profile.atplTheory} options={YES_NO} onPick={v => save({ atplTheory: v })} />
          {p.atplAverage !== null && <label className="reglage">{t('Moyenne ATPL (%)', 'ATPL average (%)')}<Hours label={t('Moyenne ATPL', 'ATPL average')} value={p.atplAverage} onSave={n => save({ atplAverage: n && n <= 100 ? n : null })} /></label>}
          <Choice label={why('mcc', 'MCC')} name="mcc" value={facts.profile.mcc} options={[['none', t('Non', 'No')], ['mcc', 'MCC'], ['aps', 'APS MCC']]} onPick={v => save({ mcc: v })} />
          {yesNo('uprt', t('UPRT avancé', 'Advanced UPRT'))}
          {(p.training || needs.includes('training')) && <Choice label={name(t('Formation', 'Training'), 'training')} name="training" value={p.training} options={[['integrated', t('Intégrée', 'Integrated')], ['modular', t('Modulaire', 'Modular')]]} onPick={v => save({ training: v })} />}
        </div>
        <section><h2 className="sous">{name(t('Classes et autres qualifications', 'Classes and other ratings'), 'ratings')}</h2>{chips(t('Qualifications', 'Ratings'), (Object.entries(RATINGS) as [Rating, string][]).filter(([k]) => wide || MAIN_RATINGS.includes(k) || p.ratings.includes(k)).map(([k, l]): [Rating, string] => [k, t(l)]), p.ratings, next => save({ ratings: next }))}{!wide && <button type="button" className="lien" onClick={() => setWide(true)}>{t('Autres qualifications', 'Other ratings')}</button>}</section>
        <section><h2 className="sous">{name(t('Qualifications de type', 'Type ratings'), 'types')}</h2>
          <div className="liste"><Choice label={<span>{t('As-tu une qualification de type ?', 'Do you hold a type rating?')}{facts.why.types && <small className="auto">{t('Aucune trouvée dans tes heures. Corrige si besoin.', 'None found in your hours. Change it if needed.')}</small>}</span>} name="types" value={facts.profile.types === null ? null : facts.profile.types.length > 0} options={YES_NO} onPick={v => save({ types: v ? (types.length ? types : [{ name: '', cs: '', pic: null, sic: null, last: '', valid: true }]) : [] })} /></div>
          <datalist id="avions">{AIRCRAFT.filter(a => a.typed).map(a => <option key={a.name} value={a.name} />)}</datalist>
          {types.map((x, i) => { const plane = findAircraft(x.name), row = typeRow(x), sum = (x.pic ?? 0) + (x.sic ?? 0); return <div className="liste" style={{ marginTop: 12 }} key={i}>
            <label className="reglage"><span>{t('Avion', 'Aircraft')}{plane && row && <small className="auto">{t(HOUR_ROWS[row].label)}, CS-{plane.cs}</small>}</span><input list="avions" placeholder="A320, C525, PC-12…" defaultValue={x.name} key={x.name} onBlur={e => { const v = e.target.value.trim(); if (v !== x.name) setType(i, { name: v, cs: findAircraft(v)?.cs ?? x.cs }) }} /></label>
            {!plane && x.name && <Choice label={t('Certification', 'Certification')} name={`cs-${i}`} value={x.cs || null} options={[['23', 'CS-23'], ['25', 'CS-25']]} onPick={v => setType(i, { cs: v })} />}
            <label className="reglage">{t('Heures sur type, au total', 'Hours on type, total')}<Hours label={t('Heures sur type, au total', 'Hours on type, total')} value={Math.max(x.total ?? 0, sum) || null} onSave={n => setType(i, { total: n })} /></label>
            <label className="reglage">{t('dont CDB', 'as PIC')}<Hours label={t('Heures CDB sur type', 'PIC hours on type')} value={x.pic} onSave={n => setType(i, { pic: n })} /></label>
            <label className="reglage">{t('dont copilote', 'as SIC')}<Hours label={t('Heures copilote sur type', 'SIC hours on type')} value={x.sic} onSave={n => setType(i, { sic: n })} /></label>
            <label className="reglage">{t('Dernier vol', 'Last flight')}<input type="date" value={x.last} onChange={e => setType(i, { last: e.target.value })} /></label>
            <div className="reglage"><label className="ligne"><input type="checkbox" checked={x.valid} onChange={e => setType(i, { valid: e.target.checked })} />{t('En cours de validité', 'Current')}</label><button type="button" className="lien rouge" onClick={() => save({ types: types.filter((_, n) => n !== i) })}>{t('Retirer', 'Remove')}</button></div>
          </div> })}
          {types.length > 0 && <button type="button" className="lien" onClick={() => save({ types: [...types, { name: '', cs: '', pic: null, sic: null, last: '', valid: true }] })}>{t('Ajouter un avion', 'Add an aircraft')}</button>}
          {fills.length > 0 && <p className="note" style={{ marginTop: 12 }}><span>{t(`Tes heures sur ${planes.join(', ')} remplissent déjà : ${fills.join(', ')}. Rien à ressaisir dans l'onglet Heures.`, `Your ${planes.join(', ')} hours already fill in: ${fills.join(', ')}. Nothing to retype under Hours.`)}</span></p>}
        </section></>}

      {tab === 'heures' && <>
        {notes.length > 0 && <HoursRead docs={notes} profile={p} />}
        {fills.length > 0 && <p className="note"><span>{t(`Tes heures sur ${planes.join(', ')} remplissent déjà : ${fills.join(', ')}.`, `Your ${planes.join(', ')} hours already fill in: ${fills.join(', ')}.`)}</span></p>}
        <div><div className="liste">{total('total', t('Total', 'Total time'))}{total('pic', t('Commandant de bord (CDB)', 'Pilot in command (PIC)'))}{roles.map(([m, l, e]) => total(m, t(l, e)))}</div>
          {warnings.map(w => <p className="petit ko" role="alert" style={{ padding: '8px 4px' }} key={w}>{w}</p>)}</div>
        <section><h2 className="sous">{t('Par catégorie', 'By category')}</h2><p className="petit gris" style={{ margin: '-6px 4px 12px' }}>{t('Remplis ce que tu connais, le reste se calcule. Tu peux écrire 32:30.', 'Fill in what you know, the rest is worked out. You can type 32:30.')}</p>
          <div className="liste">{sums.map(([m, l, e]) => total(m, t(l, e)))}</div></section>
        <section><h2 className="sous">{t('Conditions de vol', 'Flight conditions')}</h2><p className="petit gris" style={{ margin: '-6px 4px 12px' }}>{t('Ces heures sont déjà comptées dans ton total, sauf le simulateur.', 'These hours are already part of your total, except simulator time.')}</p>
          <div className="liste">{extras.map(k => k === 'multiCrew' && (known(k) ?? 0) > (p.extras[k] ?? 0)
            ? <label className="reglage" key={k}><span>{t(EXTRAS[k])}<small className="auto">{t(`Calculé avec tes heures ${planes.join(', ') || 'CS-25'}`, `Worked out from your ${planes.join(', ') || 'CS-25'} hours`)}</small></span><Hours label={t(EXTRAS[k])} value={known(k)} onSave={n => save({ [`extras.${k}`]: n })} /></label>
            : <label className="reglage" key={k}>{name(t(EXTRAS[k]), `extras.${k}`)}<Hours label={t(EXTRAS[k])} value={p.extras[k]} onSave={n => save({ [`extras.${k}`]: n })} /></label>)}</div>
          {hidden > 0 && <button type="button" className="lien" style={{ padding: '12px 4px 0' }} onClick={() => setMore(true)}>{t('Afficher tous les types d’heures', 'Show every kind of hours')}</button>}</section>
        <details className="detail"><summary>{t('Détail par avion et par fonction, comme dans ton carnet', 'Breakdown by aircraft and role, as in your logbook')}</summary>
          <p className="petit gris" style={{ margin: '0 4px 12px' }}>{t('Chaque heure dans une seule case. « Autre » sert si tu ne connais que le total de la ligne.', 'Each hour goes in one box only. Use “Other” if you only know the total of the row.')}</p>
          <div className="carte heures">
            <div className="tete-h" aria-hidden="true"><span />{cols.map(c => <span key={c}>{t(HOUR_COLS[c])}</span>)}</div>
            {rows.map(r => <div className="ligne-h" key={r}><span className="nom-h">{t(HOUR_ROWS[r].label)} <small>{HOUR_ROWS[r].short}</small>{byType[r] ? <small className="auto">{t('Depuis', 'From')} {byType[r]!.names.join(', ')}</small> : from(`hours.${r}`) && <small className="lu">{t('Lu dans', 'Read in')} {from(`hours.${r}`)!.name}</small>}</span>
              {cols.map(c => <label key={c}><span>{t(HOUR_COLS[c])}</span><Hours label={`${t(HOUR_ROWS[r].label)} ${HOUR_ROWS[r].short}, ${t(HOUR_COLS[c])}`} value={full[r]?.[c]} onSave={n => save({ [`hours.${r}.${c}`]: n })} /></label>)}</div>)}
            {!all && rows.length < 7 && <button type="button" className="lien" style={{ padding: '0 20px' }} onClick={() => setAll(true)}>{t('Ajouter turbine et jet', 'Add turbine and jet')}</button>}
          </div>
          {rest > 0 && spread > 0 && <p className="petit attente" style={{ padding: '8px 4px' }}>{t(`Il te reste ${t.n(rest)} h à répartir.`, `${t.n(rest)} h left to place.`)}</p>}
        </details></>}

      {tab === 'medical' && <>
        <div className="liste">
          <label className="reglage">{name(t('Classe', 'Class'), 'medical.cls')}<select value={p.medical.cls ?? ''} onChange={e => save({ 'medical.cls': e.target.value || null })}><option value="">{t('Choisir', 'Choose')}</option><option value="1">{t('Classe 1', 'Class 1 / First Class')}</option><option value="2">{t('Classe 2', 'Class 2 / Second Class')}</option><option value="3">{t('Classe 3 (FAA)', 'Third Class (FAA)')}</option><option value="lapl">LAPL</option><option value="none">{t('Aucun', 'None')}</option></select></label>
          <label className="reglage">{name(t('Valide jusqu’au', 'Valid until'), 'medical.expires')}<input type="date" value={p.medical.expires} onChange={e => save({ 'medical.expires': e.target.value })} /></label>
          {p.medical.cls === '1' && <label className="reglage">{name(t('Valide en monopilote avec passagers', 'Valid single-pilot with passengers'), 'medical.expiresSingle')}<input type="date" value={p.medical.expiresSingle} onChange={e => save({ 'medical.expiresSingle': e.target.value })} /></label>}
        </div>
        <section><h2 className="sous">{name(t('Restrictions', 'Limitations'), 'medical.limits')}</h2><p className="petit gris" style={{ margin: '-6px 4px 12px' }}>{t('Coche les codes inscrits sur ton certificat. Aucun code : ne coche rien.', 'Tick the codes printed on your certificate. No code, tick nothing. FAA certificates: skip this.')}</p>
          <div className="liste">{Object.entries(MED_LIMITS).filter(([c]) => (p.medical.cls !== '1' || !['OSL', 'OPL', 'ORL'].includes(c)) && (codes || MAIN_LIMITS.includes(c) || p.medical.limits.includes(c))).map(([c, label]) => <label className="reglage" style={{ minHeight: 52, cursor: 'pointer' }} key={c}><span><b>{c}</b> <span className="gris">{t(label)}</span></span><input type="checkbox" checked={p.medical.limits.includes(c)} onChange={e => save({ 'medical.limits': e.target.checked ? [...p.medical.limits, c] : p.medical.limits.filter(x => x !== c) })} /></label>)}</div>
          {!codes && <button type="button" className="lien" onClick={() => setCodes(true)}>{t('Autres codes', 'Other codes')}</button>}
          {p.medical.limits.some(l => l === 'OML' || l === 'OCL') && <p className="petit gris" style={{ padding: '10px 4px' }}>{t(`Avec ${p.medical.limits.includes('OCL') ? 'OCL' : 'OML'}, les postes monopilotes sont écartés. Les postes en équipage restent ouverts.`, `With ${p.medical.limits.includes('OCL') ? 'OCL' : 'OML'}, single-pilot jobs are ruled out. Multi-crew jobs stay open.`)}</p>}
        </section></>}

      {tab === 'divers' && <>
        <section><h2 className="sous">{t('Langues')}</h2><div className="liste">{langs.map(level)}{p.englishExpires && field('englishExpires', t('Anglais valide jusqu’au', 'English valid until'), 'date')}
          <div className="reglage"><select aria-label={t('Ajouter une langue', 'Add a language')} value="" onChange={e => save({ [`languages.${e.target.value}`]: 4 })} style={{ textAlign: 'left', textAlignLast: 'left', color: 'var(--bleu)', maxWidth: '100%' }}><option value="">{t('Ajouter une langue', 'Add a language')}</option>{Object.entries(LANG).filter(([c]) => !langs.includes(c)).map(([c, l]) => <option key={c} value={c}>{t(l)}</option>)}</select></div></div></section>
        <section><h2 className="sous">{t('Disponibilité', 'Availability')}</h2><div className="liste">{field('available', t('Disponible à partir du', 'Available from'), 'date')}{yesNo('relocate', t('Prêt à déménager', 'Willing to relocate'))}
          {(p.education || needs.includes('education')) && <Choice label={t('Études', 'Education')} name="education" value={p.education} options={[['none', t('Sans bac', 'No diploma')], ['bac', t('Bac', 'High school')], ['bachelor', t('Bac+3', 'Bachelor’s')]]} onPick={v => save({ education: v })} />}
          {(p.heightCm !== null || needs.includes('height')) && <label className="reglage">{t('Taille (cm)', 'Height (cm)')}<Hours label={t('Taille en centimètres', 'Height in centimetres')} value={p.heightCm} onSave={n => save({ heightCm: n })} /></label>}</div></section></>}
      {pieces.length > 0 && <details className="carte pad pile lecture" open={pieces.some(x => x.read && x.read.status !== 'done') || undefined}>
        <summary>{t('Relire une pièce', 'Read a document again')}</summary><p className="petit gris">{t('Ce qui est lisible remplit les cases vides. Ce que tu as saisi toi-même ne change jamais.', 'Anything readable fills the empty fields. What you typed yourself never changes.')}</p>
        <ul>{pieces.map(x => {
          const r = x.read, found = Object.values(p.sources).filter(s => s.name === x.name).length, wait = r?.status === 'queued' || r?.status === 'running'
          return <li className="fichier" key={x.id} style={{ minHeight: 48 }}><span style={{ flex: 1, minWidth: 0 }}><b>{t(DOC_KINDS[x.kind])}</b><span className={`petit ${r?.status === 'error' ? 'ko' : 'gris'}`} style={{ display: 'block' }}>{wait ? t('Lecture en cours…', 'Reading…') : r?.status === 'error' ? t(r.error ?? '') : r?.status === 'done' ? (r.filled ? cases(r.filled) : ai && r.mode === 'local' ? t("Rien de lisible directement. L'IA peut essayer.", 'Nothing readable directly. The AI can try.') : t('Rien de nouveau trouvé', 'Nothing new found')) : found ? cases(found) : x.name}</span></span>
            <button className="lien" disabled={wait || pending} onClick={() => start(() => readPiece(x.id, ai))}>{ai ? t("Lire avec l'IA", 'Read with AI') : r || found ? t('Relire', 'Read again') : t('Lire', 'Read')}<span className="sr">{t.colon}{x.name}</span></button></li>
        })}</ul>
        <p className="petit gris">{ai ? t("La première lecture se fait sur cette machine. « Lire avec l'IA » envoie la pièce à Claude, d'Anthropic : utile pour un carnet manuscrit ou une photo.", 'The first reading happens on this machine. “Read with AI” sends the document to Claude, by Anthropic: useful for a handwritten logbook or a photo.') : t("La lecture se fait sur cette machine. Pour un carnet manuscrit, il faudra activer l'IA.", 'Reading happens on this machine. A handwritten logbook needs the AI to be turned on.')}</p>
      </details>}
    </div>
  )
}
