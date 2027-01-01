'use client'
import { useActionState, useState } from 'react'
import { authenticate } from '../app/actions'
import { useT } from './Lang'

/** depart : réponses données sur la page d'accueil. Elles remplissent le début du profil. */
export function AuthForm({ known, depart, said }: { known: boolean; depart?: string; said?: string[] }) {
  const t = useT(), [mode, setMode] = useState<'up' | 'in'>(known ? 'in' : 'up'), [email, setEmail] = useState('')
  const [error, action, pending] = useActionState(authenticate, null)
  const up = mode === 'up', go = up ? t('Créer mon dossier', 'Create my file') : t('Me connecter', 'Sign in')
  return (
    <form className="acces" action={action} aria-label={go}>
      <div><h1>{up ? t('Crée ton dossier', 'Create your file') : t('Content de te revoir', 'Welcome back')}</h1><p className="gris">{up ? t('Ensuite, dépose ton CV : le reste se remplit avec.', 'Then drop in your resume: it fills in the rest.') : t('Tes offres et ton suivi t’attendent.', 'Your jobs and your tracking are waiting.')}</p></div>
      <input type="hidden" name="mode" value={mode} />{depart && <input type="hidden" name="depart" value={depart} />}
      {up && said && <div className="depart"><span className="petit">{t('Repris dans ton profil', 'Carried into your profile')}</span><ul>{said.map(s => <li key={s}>{s}</li>)}</ul></div>}
      <label className="champ">E-mail<input name="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="champ">{up ? t('Mot de passe, 10 caractères ou plus', 'Password, 10 characters or more') : t('Mot de passe', 'Password')}<input name="password" type="password" minLength={up ? 10 : undefined} autoComplete={up ? 'new-password' : 'current-password'} required /></label>
      {error && <p className="ko petit" role="alert">{t(error)}</p>}
      <button className="btn main grand" disabled={pending}>{go}</button>
      <button type="button" className="lien" onClick={() => setMode(up ? 'in' : 'up')}>{up ? t("J'ai déjà un dossier", 'I already have a file') : t('Créer un dossier', 'Create a file')}</button>
    </form>
  )
}
