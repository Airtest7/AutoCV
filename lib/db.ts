import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { dataDir, decrypt, encrypt, sitePassword } from './crypto'
import type { Cv } from './cv'
import type { Proposal } from './tailor'
import { emptyProfile, type Application, type AppStatus, type Ask, type DocKind, type Profile } from './types'

let handle: DatabaseSync | undefined
export function db() {
  if (handle) return handle
  mkdirSync(join(dataDir(), 'pieces'), { recursive: true })
  handle = new DatabaseSync(join(dataDir(), 'app.db'))
  handle.exec(`
    PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL, profile TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, expires_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, offer_id TEXT, kind TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS letters (user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, offer_id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (user_id, offer_id));
    CREATE TABLE IF NOT EXISTS applications (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, offer_id TEXT NOT NULL, status TEXT NOT NULL, asks TEXT NOT NULL DEFAULT '[]', reference TEXT, submit_started INTEGER NOT NULL DEFAULT 0, mandate_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (user_id, offer_id));
    CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications ON DELETE CASCADE, at TEXT NOT NULL, message TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS accounts (user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, site TEXT NOT NULL, login TEXT NOT NULL, secret BLOB NOT NULL, ready INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, site));
    CREATE TABLE IF NOT EXISTS cvs (user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, offer_id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (user_id, offer_id));
    CREATE TABLE IF NOT EXISTS proposals (user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, offer_id TEXT NOT NULL, status TEXT NOT NULL, body TEXT, error TEXT, PRIMARY KEY (user_id, offer_id));
    CREATE TABLE IF NOT EXISTS live (application_id TEXT PRIMARY KEY REFERENCES applications ON DELETE CASCADE, frame BLOB NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS live_inputs (id INTEGER PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications ON DELETE CASCADE, input TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS answers (user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (user_id, key));
  `)
  return handle
}
const now = () => new Date().toISOString()
type Row = Record<string, any>

// Profil
export const getProfile = (userId: string): Profile =>
  ({ ...emptyProfile, ...JSON.parse((db().prepare('SELECT profile FROM users WHERE id = ?').get(userId) as Row).profile) })
export const saveProfile = (userId: string, p: Profile) => { db().prepare('UPDATE users SET profile = ? WHERE id = ?').run(JSON.stringify(p), userId) }

// Pièces : les fichiers sont chiffrés sur le disque.
export type Doc = { id: string; offerId: string | null; kind: DocKind; filename: string; mime: string; size: number; createdAt: string }
const toDoc = (r: Row): Doc => ({ id: r.id, offerId: r.offer_id, kind: r.kind, filename: r.filename, mime: r.mime, size: r.size, createdAt: r.created_at })
const pieceFile = (id: string) => join(dataDir(), 'pieces', id)

export const listDocs = (userId: string) => (db().prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY created_at, rowid').all(userId) as Row[]).map(toDoc)
export function addDoc(userId: string, d: { kind: DocKind; filename: string; mime: string; offerId?: string | null }, data: Buffer) {
  const id = randomUUID()
  writeFileSync(pieceFile(id), encrypt(data), { mode: 0o600 })
  db().prepare('INSERT INTO documents VALUES (?,?,?,?,?,?,?,?)').run(id, userId, d.offerId ?? null, d.kind, d.filename, d.mime, data.length, now())
  return id
}
export function readDoc(userId: string, id: string) {
  const row = db().prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?').get(id, userId) as Row | undefined
  return row ? { doc: toDoc(row), data: decrypt(readFileSync(pieceFile(id))) } : null
}
export function removeDoc(userId: string, id: string) {
  if (db().prepare('DELETE FROM documents WHERE id = ? AND user_id = ?').run(id, userId).changes) rmSync(pieceFile(id), { force: true })
}
export const setDocKind = (userId: string, id: string, kind: DocKind) => { db().prepare('UPDATE documents SET kind = ? WHERE id = ? AND user_id = ?').run(kind, id, userId) }
/** La version propre à l'offre passe avant celle du dossier ; à défaut, la plus récente. */
export const pickDoc = (docs: Doc[], kind: DocKind, offerId: string) =>
  docs.findLast(d => d.kind === kind && d.offerId === offerId) ?? docs.findLast(d => d.kind === kind && !d.offerId)

// Lettres : offer_id '' contient le modèle français, 'en' le modèle anglais.
export const getLetters = (userId: string): Record<string, string> =>
  Object.fromEntries((db().prepare('SELECT offer_id, body FROM letters WHERE user_id = ?').all(userId) as Row[]).map(r => [r.offer_id, r.body]))
export function saveLetter(userId: string, offerId: string, body: string | null) {
  if (body === null) db().prepare('DELETE FROM letters WHERE user_id = ? AND offer_id = ?').run(userId, offerId)
  else db().prepare('INSERT INTO letters VALUES (?,?,?) ON CONFLICT DO UPDATE SET body = excluded.body').run(userId, offerId, body)
}

// CV : offer_id '' contient le contenu du CV général, les autres sont des versions propres à une offre.
export const getCvs = (userId: string): Record<string, Cv> =>
  Object.fromEntries((db().prepare('SELECT offer_id, body FROM cvs WHERE user_id = ?').all(userId) as Row[]).map(r => [r.offer_id, JSON.parse(r.body)]))
export function saveCv(userId: string, offerId: string, cv: Cv | null) {
  if (cv === null) db().prepare('DELETE FROM cvs WHERE user_id = ? AND offer_id = ?').run(userId, offerId)
  else db().prepare('INSERT INTO cvs VALUES (?,?,?) ON CONFLICT DO UPDATE SET body = excluded.body').run(userId, offerId, JSON.stringify(cv))
}
/** Fichier de CV déposé pour une seule offre. */
export const dropOfferCvFile = (userId: string, offerId: string) => { for (const d of listDocs(userId)) if (d.kind === 'cv' && d.offerId === offerId) removeDoc(userId, d.id) }

// Propositions de l'IA : rien ne part tant que le candidat ne les a pas validées.
export type ProposalState = { status: 'queued' | 'running' | 'ready' | 'error'; proposal: Proposal | null; error: string | null }
export const getProposals = (userId: string): Record<string, ProposalState> =>
  Object.fromEntries((db().prepare('SELECT * FROM proposals WHERE user_id = ?').all(userId) as Row[]).map(r => [r.offer_id, { status: r.status, proposal: r.body ? JSON.parse(r.body) : null, error: r.error }]))
export const requestProposal = (userId: string, offerId: string) => { db().prepare("INSERT INTO proposals (user_id, offer_id, status) VALUES (?,?,'queued') ON CONFLICT DO UPDATE SET status = 'queued', body = NULL, error = NULL WHERE status IN ('ready','error')").run(userId, offerId) }
export const dropProposal = (userId: string, offerId: string) => { db().prepare('DELETE FROM proposals WHERE user_id = ? AND offer_id = ?').run(userId, offerId) }
export function claimProposal() {
  const r = db().prepare("UPDATE proposals SET status = 'running' WHERE rowid = (SELECT rowid FROM proposals WHERE status = 'queued' ORDER BY rowid LIMIT 1) RETURNING user_id, offer_id").get() as Row | undefined
  return r ? { userId: r.user_id as string, offerId: r.offer_id as string } : null
}
export const finishProposal = (userId: string, offerId: string, p: Proposal | null, error: string | null) => { db().prepare("UPDATE proposals SET status = ?, body = ?, error = ? WHERE user_id = ? AND offer_id = ? AND status = 'running'").run(p ? 'ready' : 'error', p && JSON.stringify(p), error, userId, offerId) }

// Vérification en direct : l'agent publie l'image de sa page, le candidat renvoie ses gestes.
export type LiveInput = { t: 'click'; x: number; y: number } | { t: 'drag'; x: number; y: number; x2: number; y2: number } | { t: 'type'; text: string } | { t: 'key'; key: 'Enter' | 'Backspace' | 'Tab' } | { t: 'scroll'; dy: number }
export const publishFrame = (id: string, frame: Buffer) => { db().prepare('INSERT INTO live VALUES (?,?,?) ON CONFLICT DO UPDATE SET frame = excluded.frame, updated_at = excluded.updated_at').run(id, encrypt(frame), now()) }
export function readFrame(userId: string, id: string) {
  const r = db().prepare('SELECT l.frame FROM live l JOIN applications a ON a.id = l.application_id WHERE l.application_id = ? AND a.user_id = ?').get(id, userId) as Row | undefined
  return r ? decrypt(Buffer.from(r.frame)) : null
}
export function pushInput(userId: string, id: string, input: LiveInput) {
  if (db().prepare('SELECT 1 FROM live l JOIN applications a ON a.id = l.application_id WHERE a.id = ? AND a.user_id = ?').get(id, userId)) db().prepare('INSERT INTO live_inputs (application_id, input) VALUES (?,?)').run(id, JSON.stringify(input))
}
export const takeInputs = (id: string) => (db().prepare('DELETE FROM live_inputs WHERE application_id = ? RETURNING id, input').all(id) as Row[]).sort((a, b) => a.id - b.id).map(r => JSON.parse(r.input) as LiveInput)
export const closeLive = (id: string) => { db().prepare('DELETE FROM live_inputs WHERE application_id = ?').run(id); db().prepare('DELETE FROM live WHERE application_id = ?').run(id) }

// Candidatures
export function listApplications(userId: string): Application[] {
  const events = db().prepare('SELECT at, message FROM events WHERE application_id = ? ORDER BY id')
  return (db().prepare('SELECT * FROM applications WHERE user_id = ? ORDER BY created_at DESC, rowid DESC').all(userId) as Row[]).map(r => ({
    id: r.id, offerId: r.offer_id, status: r.status, asks: JSON.parse(r.asks), reference: r.reference, uncertain: r.status === 'needs_you' && !!r.submit_started,
    createdAt: r.created_at, updatedAt: r.updated_at, events: (events.all(r.id) as Row[]).map(e => ({ at: e.at, message: e.message })),
  }))
}
export function createApplication(userId: string, offerId: string) {
  const id = randomUUID(), t = now()
  const res = db().prepare("INSERT INTO applications (id, user_id, offer_id, status, mandate_at, created_at, updated_at) VALUES (?,?,?,'queued',?,?,?) ON CONFLICT DO NOTHING").run(id, userId, offerId, t, t, t)
  if (res.changes) logEvent(id, 'Candidature confiée à un agent')
}
export const logEvent = (id: string, message: string) => { db().prepare('INSERT INTO events (application_id, at, message) VALUES (?,?,?)').run(id, now(), message) }
export function setStatus(id: string, status: AppStatus, extra: { asks?: Ask[]; reference?: string | null } = {}) {
  db().prepare('UPDATE applications SET status = ?, asks = ?, reference = COALESCE(?, reference), updated_at = ? WHERE id = ?').run(status, JSON.stringify(extra.asks ?? []), extra.reference ?? null, now(), id)
}
/** Relance une candidature bloquée. Refusé si l'envoi avait déjà commencé : on risquerait un doublon. */
export const requeue = (userId: string, id: string) =>
  Number(db().prepare("UPDATE applications SET status = 'queued', asks = '[]', updated_at = ? WHERE id = ? AND user_id = ? AND status IN ('needs_you','failed') AND submit_started = 0").run(now(), id, userId).changes) > 0
/** Une réponse sert partout : on relance les candidatures qui n'attendaient plus que des éléments désormais connus. */
export function requeueAnswered(userId: string) {
  const answers = getAnswers(userId), docs = listDocs(userId)
  for (const a of listApplications(userId)) {
    if (a.status !== 'needs_you' || a.uncertain) continue
    if (a.asks.every(x => (x.type === 'question' ? x.key in answers : x.type === 'document' && !!pickDoc(docs, x.kind, a.offerId)))) requeue(userId, a.id)
  }
}
export const markSubmitStarted = (id: string, started: boolean) => { db().prepare('UPDATE applications SET submit_started = ? WHERE id = ?').run(started ? 1 : 0, id) }

export function settleSubmission(userId: string, id: string, arrived: boolean) {
  const r = db().prepare("UPDATE applications SET status = ?, asks = '[]', submit_started = ?, updated_at = ? WHERE id = ? AND user_id = ? AND status = 'needs_you' AND submit_started = 1").run(arrived ? 'submitted' : 'queued', arrived ? 1 : 0, now(), id, userId)
  if (r.changes) logEvent(id, arrived ? 'Envoi confirmé par toi' : 'Envoi à refaire, à ta demande')
}

export type Job = { id: string; userId: string; offerId: string }
export function claimJob(): Job | null {
  const r = db().prepare("UPDATE applications SET status = 'running', updated_at = ? WHERE id = (SELECT id FROM applications WHERE status = 'queued' ORDER BY created_at, rowid LIMIT 1) AND status = 'queued' RETURNING id, user_id, offer_id").get(now()) as Row | undefined
  return r ? { id: r.id, userId: r.user_id, offerId: r.offer_id } : null
}
/** Après un arrêt brutal : on reprend ce qui n'était pas parti, on signale ce qui l'était peut-être. */
export function recoverJobs() {
  db().exec("DELETE FROM live; DELETE FROM live_inputs; UPDATE proposals SET status = 'queued' WHERE status = 'running'")
  // Une vérification en direct ne survit pas à la fermeture du navigateur : la candidature repart de zéro.
  db().exec(`UPDATE applications SET status = 'running' WHERE status = 'needs_you' AND asks LIKE '%"type":"live"%'`)
  for (const r of db().prepare("SELECT id, submit_started FROM applications WHERE status = 'running'").all() as Row[]) {
    if (!r.submit_started) { setStatus(r.id, 'queued'); continue }
    logEvent(r.id, "Interruption pendant l'envoi")
    setStatus(r.id, 'needs_you', { asks: [{ type: 'human', label: "L'agent s'est arrêté pendant l'envoi. Vérifie sur le site de la compagnie si la candidature est bien arrivée." }] })
  }
}

// Comptes créés sur les sites carrière
export function siteAccount(userId: string, site: string, login: string) {
  db().prepare('INSERT INTO accounts (user_id, site, login, secret) VALUES (?,?,?,?) ON CONFLICT DO NOTHING').run(userId, site, login, encrypt(Buffer.from(sitePassword())))
  const r = db().prepare('SELECT * FROM accounts WHERE user_id = ? AND site = ?').get(userId, site) as Row
  return { login: r.login as string, password: decrypt(Buffer.from(r.secret)).toString(), ready: !!r.ready }
}
export const markAccountReady = (userId: string, site: string) => { db().prepare('UPDATE accounts SET ready = 1 WHERE user_id = ? AND site = ?').run(userId, site) }

// Réponses données aux agents, réutilisées pour les candidatures suivantes
export const getAnswers = (userId: string): Record<string, string> =>
  Object.fromEntries((db().prepare('SELECT key, value FROM answers WHERE user_id = ?').all(userId) as Row[]).map(r => [r.key, r.value]))
export const saveAnswer = (userId: string, key: string, value: string) => { db().prepare('INSERT INTO answers VALUES (?,?,?) ON CONFLICT DO UPDATE SET value = excluded.value').run(userId, key, value) }
