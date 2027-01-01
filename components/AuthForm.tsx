'use client'
import { useActionState, useState } from 'react'
import { authenticate } from '../app/actions'
import { useT } from './Lang'

export function AuthForm() {
  const t = useT(), [mode, setMode] = useState<'up' | 'in'>('up'), [email, setEmail] = useState('')
  const [error, action, pending] = useActionState(authenticate, null)
  const up = mode === 'up', go = up ? t('Créer mon dossier', 'Create my file') : t('Me connecter', 'Sign in')
  return (
    <form className="acces" action={action} aria-label={go}>
      <h2>{up ? t('Commence ton dossier', 'Start your file') : t('Content de te revoir', 'Welcome back')}</h2><input type="hidden" name="mode" value={mode} />
      <label className="champ">E-mail<input name="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="champ">{up ? t('Mot de passe, 10 caractères ou plus', 'Password, 10 characters or more') : t('Mot de passe', 'Password')}<input name="password" type="password" minLength={up ? 10 : undefined} autoComplete={up ? 'new-password' : 'current-password'} required /></label>
      {error && <p className="ko petit" role="alert">{t(error)}</p>}
      <button className="btn main grand" disabled={pending}>{go}</button>
      <button type="button" className="lien" onClick={() => setMode(up ? 'in' : 'up')}>{up ? t("J'ai déjà un dossier", 'I already have a file') : t('Créer un dossier', 'Create a file')}</button>
    </form>
  )
}
