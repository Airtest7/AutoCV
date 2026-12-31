'use client'
import { useActionState, useState } from 'react'
import { authenticate } from '../app/actions'

export function AuthForm() {
  const [mode, setMode] = useState<'up' | 'in'>('up')
  const [email, setEmail] = useState('')
  const [error, action, pending] = useActionState(authenticate, null)
  return (
    <form className="acces" action={action}>
      <h2>{mode === 'up' ? 'Créer mon dossier' : 'Retrouver mon dossier'}</h2>
      <input type="hidden" name="mode" value={mode} />
      <label className="champ">E-mail<input name="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="champ">Mot de passe<input name="password" type="password" minLength={mode === 'up' ? 10 : undefined} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} required />
        {mode === 'up' && <span>10 caractères ou plus</span>}</label>
      {error && <p className="erreur" role="alert">{error}</p>}
      <button className="btn main" disabled={pending}>{mode === 'up' ? 'Créer mon dossier' : 'Me connecter'}</button>
      <button type="button" className="lien" onClick={() => setMode(mode === 'up' ? 'in' : 'up')}>{mode === 'up' ? "J'ai déjà un dossier" : 'Créer un dossier'}</button>
    </form>
  )
}
