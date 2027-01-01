import { randomUUID } from 'node:crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { hashPassword, sha256, token, verifyPassword } from './crypto'
import { db } from './db'
import { emptyProfile, type Profile } from './types'

const COOKIE = 'session', DAYS = 30

export async function currentUser() {
  const value = (await cookies()).get(COOKIE)?.value
  if (!value) return null
  const row = db().prepare('SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?').get(sha256(value), new Date().toISOString()) as { id: string; email: string } | undefined
  return row ?? null
}
export async function requireUser() { return (await currentUser()) ?? redirect('/connexion') }

async function openSession(userId: string) {
  const value = token(), expires = new Date(Date.now() + DAYS * 864e5)
  db().prepare('INSERT INTO sessions VALUES (?,?,?)').run(sha256(value), userId, expires.toISOString())
  ;(await cookies()).set(COOKIE, value, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', expires })
}
export async function closeSession() {
  const jar = await cookies(), value = jar.get(COOKIE)?.value
  if (value) db().prepare('DELETE FROM sessions WHERE token = ?').run(sha256(value))
  jar.delete(COOKIE)
}

// Cinq essais ratés bloquent l'adresse un quart d'heure.
const failures = new Map<string, { n: number; until: number }>()

/** start : ce que le candidat a déjà répondu avant de créer son dossier. */
export async function signUp(email: string, password: string, start: (p: Profile) => Profile = p => p): Promise<string | null> {
  if (!/^\S+@\S+\.\S+$/.test(email)) return "L'adresse e-mail n'est pas valide."
  if (password.length < 10) return 'Choisis un mot de passe de 10 caractères ou plus.'
  if (db().prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return 'Un dossier existe déjà avec cette adresse. Connecte-toi.'
  const id = randomUUID()
  db().prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(id, email, hashPassword(password), JSON.stringify(start({ ...emptyProfile, email })), new Date().toISOString())
  await openSession(id)
  return null
}
export async function signIn(email: string, password: string): Promise<string | null> {
  const f = failures.get(email)
  if (f && f.n >= 5 && f.until > Date.now()) return 'Trop d’essais. Réessaie dans 15 minutes.'
  const row = db().prepare('SELECT id, password FROM users WHERE email = ?').get(email) as { id: string; password: string } | undefined
  if (!row || !verifyPassword(password, row.password)) {
    failures.set(email, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 9e5 })
    return 'Adresse ou mot de passe incorrect.'
  }
  failures.delete(email)
  await openSession(row.id)
  return null
}
