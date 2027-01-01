import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import operators from './operators.json'
import { companyKey, mergeCompanies, type Company } from './contacts'
import { dataDir, decrypt, encrypt, sitePassword } from './crypto'
import type { Cv } from './cv'
import { newPick, type Pick as OfferPick } from './batch-parts'
import { countryName } from './geo'
import type { Mail } from './mail'
import { offerById } from './offers'
import type { HourNote } from './hours'
import { sift } from './posting'
import type { Proposal } from './edits'
import { providerOf, SERVERS } from './providers'
import { normalizeProfile } from './profile'
import { cleanStyle, type Style } from './style'
import { type Application, type AppStatus, type Ask, type DocKind, type Offer, type Profile, type MailMode, type Track } from './types'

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
    CREATE TABLE IF NOT EXISTS designs (user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, kind TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (user_id, kind));
    CREATE TABLE IF NOT EXISTS proposals (user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, offer_id TEXT NOT NULL, status TEXT NOT NULL, body TEXT, error TEXT, PRIMARY KEY (user_id, offer_id));
    CREATE TABLE IF NOT EXISTS picks (user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, offer_id TEXT NOT NULL, body TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, offer_id));
    CREATE TABLE IF NOT EXISTS live (application_id TEXT PRIMARY KEY REFERENCES applications ON DELETE CASCADE, frame BLOB NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS live_inputs (id INTEGER PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications ON DELETE CASCADE, input TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reads (doc_id TEXT PRIMARY KEY REFERENCES documents ON DELETE CASCADE, mode TEXT NOT NULL, status TEXT NOT NULL, filled INTEGER NOT NULL DEFAULT 0, error TEXT);
    CREATE TABLE IF NOT EXISTS contacts (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, code TEXT NOT NULL, country TEXT NOT NULL, email TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE (user_id, email));
    CREATE TABLE IF NOT EXISTS mails (user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, offer_id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (user_id, offer_id));
    CREATE TABLE IF NOT EXISTS mailboxes (user_id TEXT PRIMARY KEY REFERENCES users ON DELETE CASCADE, address TEXT NOT NULL, host TEXT NOT NULL, port INTEGER NOT NULL, login TEXT NOT NULL, secret BLOB NOT NULL, live INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS sent (application_id TEXT PRIMARY KEY REFERENCES applications ON DELETE CASCADE, body BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS tracks (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, offer_id TEXT, airline TEXT NOT NULL, code TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL, stage TEXT NOT NULL, next TEXT NOT NULL DEFAULT '', note BLOB NOT NULL, sent_on TEXT NOT NULL, history TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS postings (id TEXT PRIMARY KEY, source TEXT NOT NULL, body TEXT NOT NULL, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, gone INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS companies (key TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sources (key TEXT PRIMARY KEY, name TEXT NOT NULL, checked_at TEXT NOT NULL, found INTEGER NOT NULL, error TEXT);
    CREATE TABLE IF NOT EXISTS answers (user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (user_id, key));
  `)
  // « real » dit si un e-mail part chez l'opérateur. Fixé à la création : une candidature d'essai ne devient jamais réelle toute seule.
  // « made » : CV mis en page par le site, redessiné à chaque envoi. « info » : ce que la lecture a reconnu. « part » : pièces sorties d'un même PDF.
  // « lang » dit à qui va une lettre déposée en fichier : compagnies françaises, autres, ou les deux si on ne sait pas.
  for (const column of ['applications ADD COLUMN real INTEGER NOT NULL DEFAULT 0', 'documents ADD COLUMN lang TEXT', "documents ADD COLUMN label TEXT", 'documents ADD COLUMN made INTEGER NOT NULL DEFAULT 0', 'documents ADD COLUMN info TEXT', 'documents ADD COLUMN part TEXT', "mailboxes ADD COLUMN imap TEXT NOT NULL DEFAULT ''"]) try { handle.exec(`ALTER TABLE ${column}`) } catch (e) { if (!/duplicate column/.test((e as Error).message)) throw e }
  return handle
}
const now = () => new Date().toISOString()
type Row = Record<string, any>

// Profil
export const getProfile = (userId: string): Profile =>
  normalizeProfile(JSON.parse((db().prepare('SELECT profile FROM users WHERE id = ?').get(userId) as Row).profile))
export const saveProfile = (userId: string, p: Profile) => { db().prepare('UPDATE users SET profile = ? WHERE id = ?').run(JSON.stringify(p), userId) }
/** Lecture et écriture d'un seul tenant : le site et l'agent modifient le même profil. */
export function editProfile(userId: string, change: (p: Profile) => Profile) {
  db().exec('BEGIN IMMEDIATE')
  try { const next = change(getProfile(userId)); saveProfile(userId, next); db().exec('COMMIT'); return next } catch (e) { db().exec('ROLLBACK'); throw e }
}

// Lectures automatiques des pièces, faites par l'agent en arrière-plan.
export type ReadJob = { docId: string; userId: string; /** « tri » : la pièce vient d'un dépôt en vrac, la lecture peut choisir son type et séparer un PDF qui en réunit plusieurs. */ mode: 'local' | 'tri' | 'ai' }
export type ReadState = { mode: ReadJob['mode']; status: 'queued' | 'running' | 'done' | 'error'; filled: number; error: string | null }
export const requestRead = (userId: string, docId: string, mode: ReadJob['mode']) => { db().prepare("INSERT INTO reads (doc_id, mode, status) SELECT id, ?, 'queued' FROM documents WHERE id = ? AND user_id = ? ON CONFLICT DO UPDATE SET mode = excluded.mode, status = 'queued', filled = 0, error = NULL WHERE status IN ('done','error')").run(mode, docId, userId) }
export function claimRead(): ReadJob | null {
  const r = db().prepare("UPDATE reads SET status = 'running' WHERE rowid = (SELECT rowid FROM reads WHERE status = 'queued' ORDER BY rowid LIMIT 1) RETURNING doc_id, mode").get() as Row | undefined
  const d = r && db().prepare('SELECT user_id FROM documents WHERE id = ?').get(r.doc_id) as Row | undefined
  return r && d ? { docId: r.doc_id, userId: d.user_id, mode: r.mode } : null
}
/** Relit une fois les pièces dont les heures ont été lues par une version précédente. Une lecture par l'IA, ou déjà vérifiée par le candidat, reste. */
export function rereadHours(version: number) {
  for (const r of db().prepare("SELECT d.id, d.user_id, d.kind, d.info, d.filename FROM documents d JOIN reads r ON r.doc_id = d.id WHERE d.kind IN ('cv','carnet','heures') AND d.offer_id IS NULL AND d.made = 0 AND r.status = 'done' AND r.mode != 'ai'").all() as Row[]) {
    if (((r.info ? JSON.parse(r.info) : {}) as DocInfo).v === version) continue
    // Le contenu lu dans ce CV l'a été par l'ancienne version : il est relu aussi. Un CV modifié ici n'est pas touché.
    if (r.kind === 'cv' && !listDocs(r.user_id).some(d => d.made && !d.offerId && d.kind === 'cv')) saveCv(r.user_id, '', null)
    if (!Object.values(getProfile(r.user_id).sources).some(s => s.name === r.filename)) continue
    requestRead(r.user_id, r.id, 'local')
  }
}
export const finishRead = (docId: string, status: 'done' | 'error', filled: number, error: string | null = null) => { db().prepare('UPDATE reads SET status = ?, filled = ?, error = ? WHERE doc_id = ?').run(status, filled, error, docId) }
export const getReads = (userId: string): Record<string, ReadState> =>
  Object.fromEntries((db().prepare('SELECT r.* FROM reads r JOIN documents d ON d.id = r.doc_id WHERE d.user_id = ?').all(userId) as Row[]).map(r => [r.doc_id, { mode: r.mode, status: r.status, filled: r.filled, error: r.error }]))

// Mise en page choisie pour le CV et pour la lettre.
export const getDesigns = (userId: string): { cv?: Style; lettre?: Style } => Object.fromEntries((db().prepare("SELECT kind, body FROM designs WHERE user_id = ? AND kind <> 'texte'").all(userId) as Row[]).map(r => [r.kind, cleanStyle(JSON.parse(r.body))]))
export const saveDesign = (userId: string, kind: 'cv' | 'lettre', style: Style | null) => { if (!style) db().prepare('DELETE FROM designs WHERE user_id = ? AND kind = ?').run(userId, kind); else db().prepare('INSERT INTO designs VALUES (?,?,?) ON CONFLICT DO UPDATE SET body = excluded.body').run(userId, kind, JSON.stringify(style)) }
/** Contenu du CV créé ici. Il reste en mémoire même quand le candidat repasse à son propre fichier. */
export const getDraft = (userId: string): Cv | null => { const r = db().prepare("SELECT body FROM designs WHERE user_id = ? AND kind = 'texte'").get(userId) as Row | undefined; return r ? JSON.parse(r.body) : null }
export const saveDraft = (userId: string, cv: Cv) => { db().prepare("INSERT INTO designs VALUES (?,'texte',?) ON CONFLICT DO UPDATE SET body = excluded.body").run(userId, JSON.stringify(cv)) }

// Opérateurs ajoutés par le candidat, avec l'adresse où il veut écrire.
const toOffer = (r: Row): Offer => ({
  id: `perso-${r.id}`, code: r.code || r.name.replace(/[^\p{L}]/gu, '').slice(0, 3).toUpperCase(), airline: r.name, title: 'Candidature spontanée', titleEn: 'Pilot', place: r.country ? countryName(r.country) : 'Pays non précisé', country: r.country,
  url: '', checkedAt: r.created_at.slice(0, 10), status: 'ouverte', criteria: [], documents: [], email: r.email, own: true,
})
export const listContacts = (userId: string) => (db().prepare('SELECT * FROM contacts WHERE user_id = ? ORDER BY created_at, rowid').all(userId) as Row[]).map(toOffer)
export function addContact(userId: string, c: { name: string; code: string; country: string; email: string }) {
  const id = randomUUID()
  db().prepare('INSERT INTO contacts VALUES (?,?,?,?,?,?,?)').run(id, userId, c.name, c.code, c.country, c.email, now())
  return `perso-${id}`
}
/** Un opérateur déjà contacté reste, pour garder la trace de l'envoi. */
export const removeContact = (userId: string, offerId: string) => { db().prepare('DELETE FROM contacts WHERE user_id = ? AND id = ? AND NOT EXISTS (SELECT 1 FROM applications WHERE user_id = ? AND offer_id = ?)').run(userId, offerId.slice(6), userId, offerId) }
/** Offre suivie par le site, ou opérateur ajouté par ce candidat. */
export const offerFor = (userId: string, id: string) => offerById(id) ?? postingById(id) ?? listContacts(userId).find(o => o.id === id)

// Annonces trouvées en ligne. Elles sont les mêmes pour tous les candidats.
const DAY = 86_400_000, ago = (days: number) => new Date(Date.now() - days * DAY).toISOString()
/** Une annonce retirée par la compagnie reste lisible ici, pour les candidatures déjà parties. */
function postingById(id: string): Offer | undefined { const r = db().prepare('SELECT body, gone FROM postings WHERE id = ?').get(id) as Row | undefined; return r && { ...JSON.parse(r.body), ...(r.gone && { status: 'fermee' }) } }
/** Annonces en ligne. Au-delà de trois semaines sans avoir été revue, une annonce n'est plus proposée. */
export const listPostings = (): Offer[] => (db().prepare('SELECT body FROM postings WHERE gone = 0 AND last_seen > ? ORDER BY first_seen DESC, rowid').all(ago(21)) as Row[]).map(r => JSON.parse(r.body))
/** Les mêmes, avec leur source, pour les emporter sur une autre installation. */
export const exportPostings = () => (db().prepare('SELECT source, body FROM postings WHERE gone = 0 AND last_seen > ?').all(ago(21)) as Row[]).map(r => ({ source: r.source as string, offer: JSON.parse(r.body) as Offer }))
/** Range ce qu'une source vient de donner. Ce qu'elle ne montre plus est retiré des offres. */
export function savePostings(source: string, name: string, offers: Offer[], partial = false, at = now()) {
  const put = db().prepare('INSERT INTO postings (id, source, body, first_seen, last_seen) VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET source = excluded.source, body = excluded.body, last_seen = excluded.last_seen, gone = 0')
  db().exec('BEGIN')
  try {
    if (!partial) db().prepare('UPDATE postings SET gone = 1 WHERE source = ?').run(source)
    for (const o of offers) put.run(o.id, source, JSON.stringify(o), at, at)
    noteSource(source, name, offers.length, null, at); db().exec('COMMIT')
  } catch (e) { db().exec('ROLLBACK'); throw e }
}
export function prunePostings() {
  const gone = db().prepare('UPDATE postings SET gone = 1 WHERE id = ?'), tidy = db().prepare('UPDATE postings SET body = ? WHERE id = ?')
  for (const r of db().prepare('SELECT id, body FROM postings WHERE gone = 0').all() as Row[]) { const o: Offer = JSON.parse(r.body), kept = sift(o); if (!kept) gone.run(r.id); else if (kept !== o) tidy.run(JSON.stringify(kept), r.id) }
}
/** Pages écartées par un tri plus ancien que celui-ci : elles ont droit à une seconde lecture. */
export const secondChance = (judged: number): Offer[] => (db().prepare('SELECT body FROM postings WHERE gone = 1 AND last_seen > ?').all(ago(21)) as Row[]).map(r => JSON.parse(r.body) as Offer).filter(o => (o.live?.judged ?? 0) < judged && sift(o))
export const revivePosting = (o: Offer) => { db().prepare('UPDATE postings SET gone = 0, body = ? WHERE id = ?').run(JSON.stringify(o), o.id) }
export const dropPosting = (id: string) => { db().prepare('UPDATE postings SET gone = 1 WHERE id = ?').run(id) }
export const tidyPosting = (o: Offer) => { db().prepare('UPDATE postings SET body = ? WHERE id = ?').run(JSON.stringify(o), o.id) }
export const noteSource = (key: string, name: string, found: number, error: string | null, at = now()) => { db().prepare('INSERT INTO sources VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET name = excluded.name, checked_at = excluded.checked_at, found = excluded.found, error = excluded.error').run(key, name, at, found, error) }
export const listSources = () => (db().prepare('SELECT * FROM sources ORDER BY found DESC, name').all() as Row[]).map(r => ({ key: r.key as string, name: r.name as string, at: r.checked_at as string, found: r.found as number, error: r.error as string | null }))
// Annuaire des compagnies, complété par l'agent : listes officielles, puis site, page de recrutement et adresse relevés sur place.
const FIXED: Company[] = (operators as [string, string, string, string?, string?, (0 | 1)?][]).map(([name, code, country, url, email, ask]) => ({ name, code, country, ...(url && { url }), ...(email && { email, ask: ask ?? 0 }) }))
export const savedCompanies = (): Company[] => (db().prepare('SELECT body FROM companies ORDER BY rowid').all() as Row[]).map(r => JSON.parse(r.body))
export const directory = (): Company[] => mergeCompanies(FIXED, savedCompanies())
/** Ajoute ce qu'on vient d'apprendre sur une compagnie. Une valeur vide n'efface rien. */
export function saveCompanies(list: Company[]) {
  const get = db().prepare('SELECT body FROM companies WHERE key = ?'), put = db().prepare('INSERT INTO companies VALUES (?,?,?) ON CONFLICT DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at')
  db().exec('BEGIN')
  try { for (const c of list) { const k = companyKey(c), old = get.get(k) as Row | undefined, known = Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined && v !== '')); put.run(k, JSON.stringify({ code: '', ...(old ? JSON.parse(old.body) : {}), ...known }), now()) } db().exec('COMMIT') } catch (e) { db().exec('ROLLBACK'); throw e }
}
/** Relevé fait sur une autre base : annonces et compagnies, rangées comme si l'agent venait de les trouver. */
export function importRecord(r: { at: string; postings: { source: string; offer: Offer }[]; companies: Company[]; sources: { key: string; name: string; at: string; found: number; error: string | null }[] }) {
  const done = db().prepare("SELECT checked_at FROM sources WHERE key = 'releve'").get() as Row | undefined; if (done && done.checked_at >= r.at) return 0
  // L'annuaire du relevé contient déjà tout ce que celui-ci savait : il le remplace, erreurs comprises.
  db().exec('DELETE FROM companies'); saveCompanies(r.companies)
  const put = db().prepare('INSERT INTO postings (id, source, body, first_seen, last_seen) VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET body = excluded.body, last_seen = excluded.last_seen, gone = 0')
  const list = r.postings.flatMap(p => { const offer = sift(p.offer); return offer ? [{ ...p, offer }] : [] }), read = new Set(r.sources.filter(s => !s.error).map(s => s.key)), here = new Set(list.map(p => p.offer.id))
  db().exec('BEGIN')
  // Une annonce que ce relevé n'a plus trouvée, sur une source qu'il a bien lue, a disparu.
  for (const o of db().prepare('SELECT id, source FROM postings WHERE gone = 0 AND last_seen < ?').all(r.at) as Row[]) if (read.has(o.source) && !here.has(o.id)) db().prepare('UPDATE postings SET gone = 1 WHERE id = ?').run(o.id)
  for (const { source, offer } of list) put.run(offer.id, source, JSON.stringify(offer), r.at, r.at)
  db().exec('COMMIT')
  for (const s of r.sources) noteSource(s.key, s.name, s.found, s.error, s.at)
  noteSource('releve', 'releve', list.length, null, r.at); return list.length
}
/** Dernier passage complet du collecteur. */
export const lastCollect = () => ((db().prepare("SELECT checked_at FROM sources WHERE key = 'collecte'").get() as Row | undefined)?.checked_at as string | undefined) ?? null

// E-mails : offer_id '' contient le modèle français, 'en' le modèle anglais.
export const getMails = (userId: string): Record<string, Mail> =>
  Object.fromEntries((db().prepare('SELECT offer_id, body FROM mails WHERE user_id = ?').all(userId) as Row[]).map(r => [r.offer_id, JSON.parse(r.body)]))
export function saveMail(userId: string, offerId: string, mail: Mail | null) {
  if (mail === null) db().prepare('DELETE FROM mails WHERE user_id = ? AND offer_id = ?').run(userId, offerId)
  else db().prepare('INSERT INTO mails VALUES (?,?,?) ON CONFLICT DO UPDATE SET body = excluded.body').run(userId, offerId, JSON.stringify(mail))
}

// Boîte du candidat. Le mot de passe est chiffré et ne quitte le serveur que vers cette boîte.
export type Mailbox = { address: string; host: string; port: number; login: string; password: string; /** Serveur où ranger les brouillons. */ imap: string; /** Envoi direct par le site. Sinon, chaque e-mail attend dans les brouillons. */ live: boolean }
export function getMailbox(userId: string): Mailbox | null {
  const r = db().prepare('SELECT * FROM mailboxes WHERE user_id = ?').get(userId) as Row | undefined
  return r ? { address: r.address, host: r.host, port: r.port, login: r.login, password: decrypt(Buffer.from(r.secret)).toString(), imap: r.imap || SERVERS[providerOf(r.address) ?? 'autre']?.imap || r.host.replace(/^smtp\./, 'imap.'), live: !!r.live } : null
}
/** Une boîte nouvellement reliée n'envoie rien : elle reçoit des brouillons, tant que le candidat n'active pas l'envoi direct. */
export const saveMailbox = (userId: string, b: Omit<Mailbox, 'live'>) => { db().prepare('INSERT OR REPLACE INTO mailboxes (user_id, address, host, port, login, secret, live, imap) VALUES (?,?,?,?,?,?,0,?)').run(userId, b.address, b.host, b.port, b.login, encrypt(Buffer.from(b.password)), b.imap) }
export const setMailboxLive = (userId: string, live: boolean) => { db().prepare('UPDATE mailboxes SET live = ? WHERE user_id = ?').run(live ? 1 : 0, userId) }
export const dropMailbox = (userId: string) => { db().prepare('DELETE FROM mailboxes WHERE user_id = ?').run(userId) }

export type SentMail = { to: string; replyTo: string; subject: string; body: string; files: string[] }
export const keepSent = (applicationId: string, m: SentMail) => { db().prepare('INSERT INTO sent VALUES (?,?) ON CONFLICT DO UPDATE SET body = excluded.body').run(applicationId, encrypt(Buffer.from(JSON.stringify(m)))) }
export const getSent = (userId: string): Record<string, SentMail> =>
  Object.fromEntries((db().prepare('SELECT s.* FROM sent s JOIN applications a ON a.id = s.application_id WHERE a.user_id = ?').all(userId) as Row[]).map(r => [r.application_id, JSON.parse(decrypt(Buffer.from(r.body)).toString())]))

// Pièces : les fichiers sont chiffrés sur le disque.
/** Ce que la lecture a reconnu dans une pièce. */
/** Ce que la lecture a vu sur la pièce, sans phrase : l'écran le dit dans la langue du candidat. */
export type DocInfo = { expires?: string; cls?: string; level?: number; hours?: number; country?: string; /** Licences, avions ou limitations. */ names?: string[]; /** Lue sur une image. */ ocr?: boolean; /** Nombres d'heures lus, avec leur ligne. Retirés une fois vérifiés par le candidat. */ notes?: HourNote[]; /** Version de la lecture des heures. */ v?: number }
export type Doc = { id: string; offerId: string | null; kind: DocKind; filename: string; mime: string; size: number; createdAt: string; lang?: 'fr' | 'en' | null; /** Nom donné par le candidat à un fichier personnel. */ label?: string | null; made?: boolean; info?: DocInfo | null; part?: string | null }
const toDoc = (r: Row): Doc => ({ id: r.id, offerId: r.offer_id, kind: r.kind, filename: r.filename, mime: r.mime, size: r.size, createdAt: r.created_at, lang: r.lang ?? null, label: r.label ?? null, made: !!r.made, info: r.info ? JSON.parse(r.info) : null, part: r.part ?? null })
const pieceFile = (id: string) => join(dataDir(), 'pieces', id)

export const listDocs = (userId: string) => (db().prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY created_at, rowid').all(userId) as Row[]).map(toDoc)
export function addDoc(userId: string, d: { kind: DocKind; filename: string; mime: string; offerId?: string | null; lang?: 'fr' | 'en' | null; label?: string | null; made?: boolean; info?: DocInfo | null; part?: string | null }, data: Buffer) {
  const id = randomUUID()
  writeFileSync(pieceFile(id), encrypt(data), { mode: 0o600 })
  db().prepare('INSERT INTO documents (id, user_id, offer_id, kind, filename, mime, size, created_at, lang, label, made, info, part) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id, userId, d.offerId ?? null, d.kind, d.filename, d.mime, data.length, now(), d.lang ?? null, d.label ?? null, d.made ? 1 : 0, d.info ? JSON.stringify(d.info) : null, d.part ?? null)
  return id
}
export function readDoc(userId: string, id: string) {
  const row = db().prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?').get(id, userId) as Row | undefined
  return row ? { doc: toDoc(row), data: decrypt(readFileSync(pieceFile(id))) } : null
}
export function removeDoc(userId: string, id: string) {
  if (!db().prepare('DELETE FROM documents WHERE id = ? AND user_id = ?').run(id, userId).changes) return
  rmSync(pieceFile(id), { force: true })
  // Un fichier supprimé ne reste pas coché dans les e-mails.
  for (const [offer, m] of Object.entries(getMails(userId))) if (m.files?.includes(id)) saveMail(userId, offer, { ...m, files: m.files.filter(f => f !== id) })
}
/** Nom d'un fichier personnel, repris comme nom de la pièce jointe. */
export const setDocLabel = (userId: string, id: string, label: string) => { db().prepare("UPDATE documents SET label = ? WHERE id = ? AND user_id = ? AND kind = 'perso'").run(label, id, userId) }
export const setDocInfo = (userId: string, id: string, info: DocInfo | null) => { db().prepare('UPDATE documents SET info = ? WHERE id = ? AND user_id = ?').run(info && Object.keys(info).length ? JSON.stringify(info) : null, id, userId) }
export const setDocLang = (userId: string, id: string, lang: 'fr' | 'en' | null) => { db().prepare('UPDATE documents SET lang = ? WHERE id = ? AND user_id = ?').run(lang, id, userId) }
export const setDocKind = (userId: string, id: string, kind: DocKind) => { db().prepare('UPDATE documents SET kind = ? WHERE id = ? AND user_id = ?').run(kind, id, userId) }
/** Second CV, dans une autre langue que le premier : il ne sert qu'aux compagnies qui recrutent dans cette langue. */
export const isSecondCv = (d: Pick<Doc, 'kind' | 'offerId' | 'lang'>) => d.kind === 'cv' && !d.offerId && !!d.lang
/** La version propre à l'offre passe avant celle du dossier ; à défaut, la plus récente. */
export const pickDoc = (docs: Doc[], kind: DocKind, offerId: string) =>
  docs.findLast(d => d.kind === kind && d.offerId === offerId) ?? docs.findLast(d => d.kind === kind && !d.offerId && !isSecondCv(d))
/** Le CV qui part pour une offre : celui déposé pour elle, celui dans sa langue, sinon le CV générique. */
export const pickCv = (docs: Doc[], offerId: string, lang: 'fr' | 'en') =>
  docs.findLast(d => d.kind === 'cv' && d.offerId === offerId) ?? docs.findLast(d => isSecondCv(d) && d.lang === lang) ?? pickDoc(docs, 'cv', offerId)

/**
 * Lettre déposée en fichier, envoyée telle quelle. Un texte écrit pour cette offre passe avant le fichier général.
 * Un fichier dans la mauvaise langue n'est jamais envoyé.
 */
export const pickLetter = (docs: Doc[], letters: Record<string, string>, offerId: string, lang: 'fr' | 'en') =>
  docs.findLast(d => d.kind === 'lettre' && d.offerId === offerId) ?? (offerId in letters ? undefined : docs.findLast(d => d.kind === 'lettre' && !d.offerId && d.lang === lang) ?? docs.findLast(d => d.kind === 'lettre' && !d.offerId && !d.lang))

// Lettres : offer_id '' contient le modèle français, 'en' le modèle anglais.
export const getLetters = (userId: string): Record<string, string> =>
  Object.fromEntries((db().prepare('SELECT offer_id, body FROM letters WHERE user_id = ?').all(userId) as Row[]).map(r => [r.offer_id, r.body]))
export function saveLetter(userId: string, offerId: string, body: string | null) {
  if (body === null) db().prepare('DELETE FROM letters WHERE user_id = ? AND offer_id = ?').run(userId, offerId)
  else db().prepare('INSERT INTO letters VALUES (?,?,?) ON CONFLICT DO UPDATE SET body = excluded.body').run(userId, offerId, body)
}

// CV : offer_id '' contient le contenu du CV général, 'fr' ou 'en' celui du second CV, les autres sont des versions propres à une offre.
export const getCvs = (userId: string): Record<string, Cv> =>
  Object.fromEntries((db().prepare('SELECT offer_id, body FROM cvs WHERE user_id = ?').all(userId) as Row[]).map(r => [r.offer_id, JSON.parse(r.body)]))
export function saveCv(userId: string, offerId: string, cv: Cv | null) {
  if (cv === null) db().prepare('DELETE FROM cvs WHERE user_id = ? AND offer_id = ?').run(userId, offerId)
  else db().prepare('INSERT INTO cvs VALUES (?,?,?) ON CONFLICT DO UPDATE SET body = excluded.body').run(userId, offerId, JSON.stringify(cv))
}
/** Fichier de CV ou de lettre déposé pour une seule offre. */
export const dropOfferFile = (userId: string, offerId: string, kind: 'cv' | 'lettre') => { for (const d of listDocs(userId)) if (d.kind === kind && d.offerId === offerId) removeDoc(userId, d.id) }

// Propositions de l'IA : rien ne part tant que le candidat ne les a pas validées.
export type ProposalState = { status: 'queued' | 'running' | 'ready' | 'error'; proposal: Proposal | null; error: string | null }
export const getProposals = (userId: string): Record<string, ProposalState> =>
  Object.fromEntries((db().prepare('SELECT * FROM proposals WHERE user_id = ?').all(userId) as Row[]).flatMap(r => {
    // Une proposition d'une version précédente n'a pas la même forme : elle est à redemander.
    const proposal = r.status === 'ready' && r.body ? JSON.parse(r.body) : null; return r.status === 'ready' && !proposal?.edits ? [] : [[r.offer_id, { status: r.status, proposal, error: r.error }]]
  }))
/** lang : langue des explications. Elle attend dans « body » que l'agent écrive la proposition. */
export const requestProposal = (userId: string, offerId: string, lang: 'fr' | 'en' = 'fr') => { db().prepare("INSERT INTO proposals (user_id, offer_id, status, body) VALUES (?,?,'queued',?) ON CONFLICT DO UPDATE SET status = 'queued', body = excluded.body, error = NULL WHERE status IN ('ready','error')").run(userId, offerId, JSON.stringify({ lang })) }
/** Proposition faite par le site, prête tout de suite. */
export const saveProposal = (userId: string, offerId: string, p: Proposal) => { db().prepare("INSERT INTO proposals (user_id, offer_id, status, body) VALUES (?,?,'ready',?) ON CONFLICT DO UPDATE SET status = 'ready', body = excluded.body, error = NULL").run(userId, offerId, JSON.stringify(p)) }
export const dropProposal = (userId: string, offerId: string) => { db().prepare('DELETE FROM proposals WHERE user_id = ? AND offer_id = ?').run(userId, offerId) }
export function claimProposal() {
  const r = db().prepare("UPDATE proposals SET status = 'running' WHERE rowid = (SELECT rowid FROM proposals WHERE status = 'queued' ORDER BY rowid LIMIT 1) RETURNING user_id, offer_id, body").get() as Row | undefined
  return r ? { userId: r.user_id as string, offerId: r.offer_id as string, lang: ((r.body ? JSON.parse(r.body).lang : null) ?? 'fr') as 'fr' | 'en' } : null
}
export const finishProposal = (userId: string, offerId: string, p: Proposal | null, error: string | null) => { db().prepare("UPDATE proposals SET status = ?, body = ?, error = ? WHERE user_id = ? AND offer_id = ? AND status = 'running'").run(p ? 'ready' : 'error', p && JSON.stringify(p), error, userId, offerId) }

// Offres cochées, avec ce que le candidat a décidé pour chacune. Elles restent là jusqu'à l'envoi.
export const getPicks = (userId: string): Record<string, OfferPick> => Object.fromEntries((db().prepare('SELECT offer_id, body FROM picks WHERE user_id = ? ORDER BY at, rowid').all(userId) as Row[]).map(r => [r.offer_id, { ...newPick, ...JSON.parse(r.body) }]))
export const savePick = (userId: string, offerId: string, p: OfferPick) => { db().prepare('INSERT INTO picks VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET body = excluded.body').run(userId, offerId, JSON.stringify(p), now()) }
export const dropPicks = (userId: string, ids: string[]) => { const q = db().prepare('DELETE FROM picks WHERE user_id = ? AND offer_id = ?'); for (const id of ids) q.run(userId, id) }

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
    id: r.id, offerId: r.offer_id, status: r.status, asks: JSON.parse(r.asks), reference: r.reference, real: !!r.real, mode: MODES[r.real], uncertain: r.status === 'needs_you' && !!r.submit_started,
    createdAt: r.created_at, updatedAt: r.updated_at, events: (events.all(r.id) as Row[]).map(e => ({ at: e.at, message: e.message })),
  }))
}
const MODES: MailMode[] = ['test', 'send', 'draft']
export function createApplication(userId: string, offerId: string, mode: MailMode = 'test') {
  const id = randomUUID(), t = now()
  // Un essai terminé laisse la place à l'envoi réel.
  if (mode !== 'test') db().prepare("DELETE FROM applications WHERE user_id = ? AND offer_id = ? AND real = 0 AND status NOT IN ('queued','running')").run(userId, offerId)
  const res = db().prepare("INSERT INTO applications (id, user_id, offer_id, status, mandate_at, created_at, updated_at, real) VALUES (?,?,?,'queued',?,?,?,?) ON CONFLICT DO NOTHING").run(id, userId, offerId, t, t, t, MODES.indexOf(mode))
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

/** Le candidat a envoyé lui-même ces brouillons depuis sa messagerie. */
export function draftsSent(userId: string, ids: string[]) {
  for (const id of ids) if (db().prepare("UPDATE applications SET status = 'submitted', updated_at = ? WHERE id = ? AND user_id = ? AND status = 'drafted'").run(now(), id, userId).changes) logEvent(id, 'Envoyé par toi depuis ta boîte')
}
/** Brouillon jeté : l'offre redevient disponible. */
export const dropDraft = (userId: string, id: string) => { db().prepare("DELETE FROM applications WHERE id = ? AND user_id = ? AND status = 'drafted'").run(id, userId) }

export type Job = { id: string; userId: string; offerId: string; mode: MailMode }
export function claimJob(): Job | null {
  const r = db().prepare("UPDATE applications SET status = 'running', updated_at = ? WHERE id = (SELECT id FROM applications WHERE status = 'queued' ORDER BY created_at, rowid LIMIT 1) AND status = 'queued' RETURNING id, user_id, offer_id, real").get(now()) as Row | undefined
  return r ? { id: r.id, userId: r.user_id, offerId: r.offer_id, mode: MODES[r.real] } : null
}
/** Après un arrêt brutal : on reprend ce qui n'était pas parti, on signale ce qui l'était peut-être. */
export function recoverJobs() {
  db().exec("DELETE FROM live; DELETE FROM live_inputs; UPDATE proposals SET status = 'queued' WHERE status = 'running'; UPDATE reads SET status = 'queued' WHERE status = 'running'")
  // Une vérification en direct ne survit pas à la fermeture du navigateur : la candidature repart de zéro.
  db().exec(`UPDATE applications SET status = 'running' WHERE status = 'needs_you' AND asks LIKE '%"type":"live"%'`)
  for (const r of db().prepare("SELECT id, submit_started FROM applications WHERE status = 'running'").all() as Row[]) {
    if (!r.submit_started) { setStatus(r.id, 'queued'); continue }
    logEvent(r.id, "Interruption pendant l'envoi")
    setStatus(r.id, 'needs_you', { asks: [{ type: 'human', label: "L'agent s'est arrêté pendant l'envoi. Vérifie sur le site de la compagnie si la candidature est bien arrivée." }] })
  }
}

// Suivi : une ligne par candidature partie, que ce soit par un agent ou par le candidat lui-même.
const toTrack = (r: Row): Track => ({ id: r.id, offerId: r.offer_id, airline: r.airline, code: r.code, title: r.title, url: r.url, stage: r.stage, next: r.next, note: decrypt(Buffer.from(r.note)).toString(), sentOn: r.sent_on, history: JSON.parse(r.history) })
export const listTracks = (userId: string) => (db().prepare('SELECT * FROM tracks WHERE user_id = ? ORDER BY sent_on DESC, created_at DESC').all(userId) as Row[]).map(toTrack)
export function saveTrack(userId: string, t: Omit<Track, 'history'>) {
  const old = db().prepare('SELECT * FROM tracks WHERE id = ?').get(t.id) as Row | undefined
  if (old && old.user_id !== userId) return
  const history: Track['history'] = old ? JSON.parse(old.history) : [{ at: t.sentOn, stage: 'sent' }]
  if (history.at(-1)!.stage !== t.stage) history.push({ at: now().slice(0, 10), stage: t.stage })
  db().prepare('INSERT INTO tracks VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO UPDATE SET airline = excluded.airline, title = excluded.title, url = excluded.url, stage = excluded.stage, next = excluded.next, note = excluded.note, sent_on = excluded.sent_on, history = excluded.history')
    .run(t.id, userId, t.offerId, t.airline, t.code, t.title, t.url, t.stage, t.next, encrypt(Buffer.from(t.note)), t.sentOn, JSON.stringify(history), now())
}
export const removeTrack = (userId: string, id: string) => { db().prepare('DELETE FROM tracks WHERE id = ? AND user_id = ?').run(id, userId) }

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
