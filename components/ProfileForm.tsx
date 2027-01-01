'use client'
import { Fragment, useState, useTransition } from 'react'
import { updateProfile } from '../app/actions'
import type { Licence, LicenceType, Profile } from '../lib/types'

type Country = { code: string; name: string }
const AUTHORITIES = ['EASA', 'UK CAA', 'FAA', 'CASA', 'Transports Canada', 'GCAA', 'SACAA', 'DGCA', 'ANAC', 'Autre']

function Choice<T extends string | boolean>({ label, name, value, options, onPick }: { label: string; name: string; value: T | null; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="reglage"><span id={`c-${name}`}>{label}</span><div className="segments" role="radiogroup" aria-labelledby={`c-${name}`}>
      {options.map(([v, text]) => <label key={text}><input type="radio" name={name} checked={value === v} onChange={() => onPick(v)} />{text}</label>)}
    </div></div>
  )
}
const YES_NO: [boolean, string][] = [[true, 'Oui'], [false, 'Non']]

export function ProfileForm({ profile, countries }: { profile: Profile; countries: Country[] }) {
  const [p, setP] = useState(profile), [, start] = useTransition(), [error, setError] = useState(false)
  const save = (patch: Partial<Profile>) => {
    setP(x => ({ ...x, ...patch }))
    start(async () => { try { await updateProfile(patch); setError(false) } catch { setError(true) } })
  }
  const text = (k: 'firstName' | 'lastName' | 'email' | 'phone' | 'birthDate' | 'city', label: string, type = 'text', auto = 'off') =>
    <label className="reglage">{label}<input type={type} placeholder="Ajouter" autoComplete={auto} value={p[k]} onChange={e => setP({ ...p, [k]: e.target.value })} onBlur={() => p[k] !== profile[k] && save({ [k]: p[k].trim() })} /></label>
  const number = (k: 'totalHours' | 'picHours' | 'heightCm', label: string) =>
    <label className="reglage">{label}<input type="number" placeholder="Ajouter" min={0} inputMode="numeric" value={p[k] ?? ''} onChange={e => setP({ ...p, [k]: e.target.value === '' ? null : Number(e.target.value) })} onBlur={() => p[k] !== profile[k] && save({ [k]: p[k] })} /></label>
  const yesNo = (k: 'meIr' | 'atplTheory' | 'uprt' | 'medical1', label: string) => <Choice label={label} name={k} value={p[k]} options={YES_NO} onPick={v => save({ [k]: v })} />
  const places = (k: 'nationalities' | 'rightToWork', label: string) => (
    <div className="reglage pays"><span id={k}>{label}</span><div className="jetons">
      {p[k].map(c => <button key={c} type="button" onClick={() => save({ [k]: p[k].filter(x => x !== c) })} aria-label={`Retirer ${countries.find(x => x.code === c)?.name}`}>{countries.find(x => x.code === c)?.name} ×</button>)}
      <select aria-labelledby={k} value="" onChange={e => save({ [k]: [...p[k], e.target.value] })}><option value="">Ajouter un pays</option>{countries.filter(c => !p[k].includes(c.code)).map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
    </div></div>)
  const licences = p.licences.length ? p.licences : [{ type: '', authority: '' } as unknown as Licence]
  const setLicence = (i: number, patch: Partial<Licence>) => {
    const next = licences.map((l, n) => (n === i ? { ...l, ...patch } : l))
    // Une licence n'est enregistrée qu'une fois complète.
    if (next.every(l => l.type && l.authority)) save({ licences: next }); else setP({ ...p, licences: next })
  }
  const lang = (code: string, label: string) => (
    <label className="reglage">{label}<select value={p.languages[code] ?? ''} onChange={e => { const next = { ...p.languages }; if (e.target.value === '') delete next[code]; else next[code] = Number(e.target.value); save({ languages: next }) }}>
      <option value="">À préciser</option><option value="0">Pas de niveau OACI</option><option value="4">Niveau 4</option><option value="5">Niveau 5</option><option value="6">Niveau 6</option></select></label>)

  return (
    <>
      {error && <p className="ko" role="alert">Ton dernier changement n'a pas été enregistré. Vérifie ta connexion et refais-le.</p>}
      <section><h2 style={{ margin: '0 0 12px 4px' }}>Identité</h2><div className="liste">
        {text('firstName', 'Prénom', 'text', 'given-name')}{text('lastName', 'Nom', 'text', 'family-name')}
        {text('email', 'E-mail', 'email', 'email')}{text('phone', 'Téléphone', 'tel', 'tel')}
        {text('birthDate', 'Date de naissance', 'date', 'bday')}{text('city', 'Ville', 'text', 'address-level2')}
        <label className="reglage">Pays de résidence<select value={p.country} onChange={e => save({ country: e.target.value })}><option value="">Choisir</option>{countries.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
        {places('nationalities', 'Nationalité')}{places('rightToWork', 'Autres pays où tu peux travailler')}
        {number('heightCm', 'Taille (cm)')}
      </div></section>
      <section className="groupe"><h2>Licences et qualifications</h2><div className="liste">
        {licences.map((l, i) => <Fragment key={i}>
          <label className="reglage">Licence<select value={l.type} onChange={e => setLicence(i, { type: e.target.value as LicenceType })}><option value="" disabled>Choisir</option><option>CPL</option><option>ATPL</option><option>MPL</option></select></label>
          <label className="reglage">Autorité<select value={l.authority} onChange={e => setLicence(i, { authority: e.target.value })}><option value="" disabled>Choisir</option>{AUTHORITIES.map(a => <option key={a}>{a}</option>)}</select></label>
        </Fragment>)}
        {p.licences.length > 0 && <div className="reglage"><button type="button" className="lien" onClick={() => setP({ ...p, licences: [...p.licences, { type: '', authority: '' } as unknown as Licence] })}>Ajouter une licence</button><button type="button" className="lien rouge" onClick={() => save({ licences: p.licences.slice(0, -1).filter(l => l.type && l.authority) })}>Retirer la dernière</button></div>}
        {yesNo('meIr', 'IR multimoteur (IR/ME)')}{yesNo('atplTheory', 'ATPL théorique obtenu')}
        <Choice label="MCC" name="mcc" value={p.mcc} options={[['none', 'Non'], ['mcc', 'MCC'], ['aps', 'APS MCC']]} onPick={v => save({ mcc: v })} />
        {yesNo('uprt', 'UPRT avancé')}{yesNo('medical1', 'Médical classe 1 valide')}
      </div></section>
      <section className="groupe"><h2>Expérience et formation</h2><div className="liste">
        {number('totalHours', 'Heures de vol au total')}{number('picHours', 'Heures commandant de bord')}
        <Choice label="Formation" name="training" value={p.training} options={[['integrated', 'Intégrée'], ['modular', 'Modulaire']]} onPick={v => save({ training: v })} />
        <Choice label="Études" name="education" value={p.education} options={[['none', 'Sans bac'], ['bac', 'Bac'], ['bachelor', 'Bac+3']]} onPick={v => save({ education: v })} />
      </div></section>
      <section className="groupe"><h2>Langues</h2><div className="liste">{lang('en', 'Anglais')}{lang('fr', 'Français')}{lang('de', 'Allemand')}{lang('es', 'Espagnol')}</div></section>
    </>
  )
}
