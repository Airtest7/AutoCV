'use client'
import { useActionState, useState } from 'react'
import { authenticate } from '../app/actions'

export function AuthForm() {
  const [mode, setMode] = useState<'up' | 'in'>('up'), [email, setEmail] = useState('')
  const [error, action, pending] = useActionState(authenticate, null)
  const up = mode === 'up'
  return (
    <form className="acces" action={action} aria-label={up ? 'Créer mon dossier' : 'Me connecter'}>
      <input type="hidden" name="mode" value={mode} />
      <label className="champ">E-mail<input name="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="champ">{up ? 'Mot de passe, 10 caractères ou plus' : 'Mot de passe'}<input name="password" type="password" minLength={up ? 10 : undefined} autoComplete={up ? 'new-password' : 'current-password'} required /></label>
      {error && <p className="ko petit" role="alert">{error}</p>}
      <button className="btn main grand" disabled={pending}>{up ? 'Créer mon dossier' : 'Me connecter'}</button>
      <button type="button" className="lien" onClick={() => setMode(up ? 'in' : 'up')}>{up ? "J'ai déjà un dossier" : 'Créer un dossier'}</button>
    </form>
  )
}
