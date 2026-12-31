import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const dataDir = () => resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || './data')

let cached: Buffer | undefined
function key() {
  if (cached) return cached
  const env = process.env.APP_KEY
  if (env) {
    if (!/^[0-9a-f]{64}$/i.test(env)) throw new Error('APP_KEY doit contenir 64 caractères hexadécimaux')
    return (cached = Buffer.from(env, 'hex'))
  }
  if (process.env.NODE_ENV === 'production') throw new Error('APP_KEY est obligatoire en production')
  const file = join(dataDir(), 'dev.key')
  mkdirSync(dataDir(), { recursive: true })
  if (!existsSync(file)) { try { writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' }) } catch { /* créée entre-temps par l'autre processus */ } }
  return (cached = Buffer.from(readFileSync(file, 'utf8'), 'hex'))
}

export function encrypt(data: Buffer) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(), iv)
  const body = Buffer.concat([c.update(data), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), body])
}
export function decrypt(data: Buffer) {
  const d = createDecipheriv('aes-256-gcm', key(), data.subarray(0, 12))
  d.setAuthTag(data.subarray(12, 28))
  return Buffer.concat([d.update(data.subarray(28)), d.final()])
}

export function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${scryptSync(password, salt, 64).toString('hex')}`
}
export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(scryptSync(password, Buffer.from(salt, 'hex'), 64), Buffer.from(hash, 'hex'))
}
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
export const token = (n = 32) => randomBytes(n).toString('base64url')
/** Mot de passe accepté par la plupart des sites : majuscule, minuscule, chiffre et symbole. */
export const sitePassword = () => `${token(15)}aA7!`
