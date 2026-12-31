'use client'
import { useState, useTransition } from 'react'
import { updateProfile } from '../app/actions'
import type { Licence, LicenceType, Profile } from '../lib/types'

type Country = { code: string; name: string }
const AUTHORITIES = ['EASA', 'UK CAA', 'FAA', 'CASA', 'Transports Canada', 'GCAA', 'SACAA', 'DGCA', 'ANAC', 'Autre']

function Choice<T extends string | boolean>({ label, name, value, options, onPick }: { label: string; name: string; value: T | null; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <fieldset className="champ"><legend>{label}</legend><div className="choix">
      {options.map(([v, text]) => <label key={text}><input type="radio" name={name} checked={value === v} onChange={() => onPick(v)} /><span>{text}</span></label>)}
    </div></fieldset>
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
    <label className="champ">{label}<input type={type} autoComplete={auto} value={p[k]} onChange={e => setP({ ...p, [k]: e.target.value })} onBlur={() => p[k] !== profile[k] && save({ [k]: p[k].trim() })} /></label>
  const number = (k: 'totalHours' | 'picHours' | 'heightCm', label: string) =>
    <label className="champ">{label}<input type="number" min={0} inputMode="numeric" value={p[k] ?? ''} onChange={e => setP({ ...p, [k]: e.target.value === '' ? null : Number(e.target.value) })} onBlur={() => p[k] !== profile[k] && save({ [k]: p[k] })} /></label>
  const yesNo = (k: 'meIr' | 'atplTheory' | 'uprt' | 'medical1', label: string) => <Choice label={label} name={k} value={p[k]} options={YES_NO} onPick={v => save({ [k]: v })} />
  const places = (k: 'nationalities' | 'rightToWork', label: string) => (
    <div className="champ large"><span id={k}>{label}</span>
      {p[k].length > 0 && <div className="pays">{p[k].map(c => <button key={c} type="button" onClick={() => save({ [k]: p[k].filter(x => x !== c) })} aria-label={`Retirer ${countries.find(x => x.code === c)?.name}`}>{countries.find(x => x.code === c)?.name} ×</button>)}</div>}
      <select aria-labelledby={k} value="" onChange={e => save({ [k]: [...p[k], e.target.value] })}><option value="">Ajouter un pays</option>{countries.filter(c => !p[k].includes(c.code)).map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
    </div>)
  const licences = p.licences.length ? p.licences : [{ type: '', authority: '' } as unknown as Licence]
  const setLicence = (i: number, patch: Partial<Licence>) => {
    const next = licences.map((l, n) => (n === i ? { ...l, ...patch } : l))
    // Une licence n'est enregistrée qu'une fois complète.
    if (next.every(l => l.type && l.authority)) save({ licences: next }); else setP({ ...p, licences: next })
  }
  const lang = (code: string, label: string) => (
    <label className="champ">{label}<select value={p.languages[code] ?? ''} onChange={e => { const next = { ...p.languages }; if (e.target.value === '') delete next[code]; else next[code] = Number(e.target.value); save({ languages: next }) }}>
      <option value="">À préciser</option><option value="0">Pas de niveau OACI</option><option value="4">Niveau 4</option><option value="5">Niveau 5</option><option value="6">Niveau 6</option></select></label>)

  return (
    <>
      {error && <p className="erreur" role="alert">Ton dernier changement n'a pas été enregistré. Vérifie ta connexion et refais-le.</p>}
      <section className="panneau"><h2>Identité</h2><div className="grille">
        {text('firstName', 'Prénom', 'text', 'given-name')}{text('lastName', 'Nom', 'text', 'family-name')}
        {text('email', 'E-mail', 'email', 'email')}{text('phone', 'Téléphone', 'tel', 'tel')}
        {text('birthDate', 'Date de naissance', 'date', 'bday')}{number('heightCm', 'Taille (cm)')}
        {text('city', 'Ville', 'text', 'address-level2')}
        <label className="champ">Pays de résidence<select value={p.country} onChange={e => save({ country: e.target.value })}><option value="">Choisir</option>{countries.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
        {places('nationalities', 'Nationalité')}{places('rightToWork', 'Autres pays où tu as le droit de travailler')}
      </div></section>
      <section className="panneau"><h2>Licences et qualifications</h2><div className="grille">
        {licences.map((l, i) => (
          <div className="large grille" key={i}>
            <label className="champ">Licence<select value={l.type} onChange={e => setLicence(i, { type: e.target.value as LicenceType })}><option value="" disabled>Choisir</option><option>CPL</option><option>ATPL</option><option>MPL</option></select></label>
            <label className="champ">Autorité<select value={l.authority} onChange={e => setLicence(i, { authority: e.target.value })}><option value="" disabled>Choisir</option>{AUTHORITIES.map(a => <option key={a}>{a}</option>)}</select></label>
          </div>))}
        <div className="large" style={{ display: 'flex', gap: 24 }}>
          {p.licences.length > 0 && <button type="button" className="lien" onClick={() => setP({ ...p, licences: [...p.licences, { type: '', authority: '' } as unknown as Licence] })}>Ajouter une licence</button>}
          {p.licences.length > 0 && <button type="button" className="lien" onClick={() => save({ licences: p.licences.slice(0, -1).filter(l => l.type && l.authority) })}>Retirer la dernière</button>}
        </div>
        {yesNo('meIr', 'IR multimoteur (IR/ME)')}{yesNo('atplTheory', 'ATPL théorique obtenu')}
        <Choice label="MCC" name="mcc" value={p.mcc} options={[['none', 'Non'], ['mcc', 'MCC'], ['aps', 'APS MCC']]} onPick={v => save({ mcc: v })} />
        {yesNo('uprt', 'UPRT avancé')}{yesNo('medical1', 'Médical classe 1 valide')}
        <Choice label="Études" name="education" value={p.education} options={[['none', 'Sans bac'], ['bac', 'Bac'], ['bachelor', 'Bac+3']]} onPick={v => save({ education: v })} />
      </div></section>
      <section className="panneau"><h2>Expérience et langues</h2><div className="grille">
        {number('totalHours', 'Heures de vol au total')}{number('picHours', 'Heures commandant de bord')}
        <div className="large"><Choice label="Formation" name="training" value={p.training} options={[['integrated', 'Intégrée'], ['modular', 'Modulaire']]} onPick={v => save({ training: v })} /></div>
        {lang('en', 'Anglais')}{lang('fr', 'Français')}{lang('de', 'Allemand')}{lang('es', 'Espagnol')}
      </div></section>
    </>
  )
}
