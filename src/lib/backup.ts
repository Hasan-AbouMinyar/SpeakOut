// Backup: one JSON file with all your progress (State + the learning database), to keep or move to another device.
// Imported audio is opt-in (it makes the file big). Importing checks the file, takes a safety snapshot, then replaces.
// The pure part (checkBackup, packRow/unpackRow, keepMedia, backupDue) is unit-tested; the rest is a thin Dexie wrapper.
import Dexie, { type Table } from 'dexie'
import { db } from './db'
import { BACKUP_AT } from './backupNudge'
import { safeSet } from './prefs'
import { parseState, type State } from './store'

export const BACKUP_APP = 'the-run'
export const BACKUP_SCHEMA = 1
/** AI answers: free to fetch again, not progress. Never exported, never touched by an import. */
const SKIP = new Set(['cache'])

export type Backup = {
  app: typeof BACKUP_APP
  schema: number
  db: number // Dexie version that wrote it
  at: number
  media: boolean
  state: State
  tables: Record<string, Record<string, unknown>[]>
}

// ---------- Blobs (imported audio, mined clips) ----------

type Packed = { $blob: string; type: string }
const isPacked = (v: unknown): v is Packed => !!v && typeof v === 'object' && typeof (v as Packed).$blob === 'string'

async function toBase64(b: Blob) {
  const bytes = new Uint8Array(await b.arrayBuffer())
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

function fromBase64(s: string, type: string) {
  const bin = atob(s)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

/** For the file: Blobs become base64 when media is on, and are left out otherwise. 'raw' keeps them (safety snapshot in IndexedDB). */
export async function packRow(row: Record<string, unknown>, media: 'encode' | 'none' | 'raw') {
  if (media === 'raw') return row
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) {
    if (v instanceof Blob) { if (media === 'encode') out[k] = { $blob: await toBase64(v), type: v.type } }
    else out[k] = v
  }
  return out
}

export function unpackRow(row: Record<string, unknown>) {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) out[k] = isPacked(v) ? fromBase64(v.$blob, v.type) : v
  return out
}

/** A backup without media must not wipe the audio of the same item on this device (same key and same createdAt). */
export function keepMedia(incoming: Record<string, unknown>, current: Record<string, unknown> | undefined) {
  if (!current || current.createdAt !== incoming.createdAt) return incoming
  const out = { ...incoming }
  for (const [k, v] of Object.entries(current)) if (v instanceof Blob && out[k] == null) out[k] = v
  return out
}

// ---------- Checking a file ----------

const BAD = 'هذا مش ملف نسخة من التطبيق.'
const NEWER = 'النسخة من إصدار أحدث من التطبيق. حدّث التطبيق وبعدين رجّعها.'
const BROKEN = 'الملف ناقص أو تالف.'

/** null when the file can be imported; otherwise why not, in plain Arabic. */
export function checkBackup(v: unknown, known: string[], dbVersion: number): string | null {
  if (!v || typeof v !== 'object') return BAD
  const b = v as Partial<Backup>
  if (b.app !== BACKUP_APP || typeof b.schema !== 'number' || typeof b.db !== 'number') return BAD
  if (b.schema > BACKUP_SCHEMA || b.db > dbVersion) return NEWER
  if (b.schema !== BACKUP_SCHEMA || b.db < 1 || typeof b.at !== 'number') return BAD
  if (!parseState(JSON.stringify(b.state ?? null))) return BROKEN
  const t = b.tables
  if (!t || typeof t !== 'object' || Array.isArray(t)) return BROKEN
  for (const [name, rows] of Object.entries(t)) {
    if (!known.includes(name) || SKIP.has(name)) return BAD
    if (!Array.isArray(rows) || rows.some(r => !r || typeof r !== 'object' || Array.isArray(r))) return BROKEN
  }
  return null
}

const tables = () => db.tables.filter(t => !SKIP.has(t.name)) as Table<Record<string, unknown>, unknown>[]

/** Read a chosen file: the backup, or why it can't be used. */
export function parseBackup(text: string): { backup: Backup } | { error: string } {
  let v: unknown
  try { v = JSON.parse(text) } catch { return { error: BAD } }
  const error = checkBackup(v, tables().map(t => t.name), db.verno)
  return error ? { error } : { backup: v as Backup }
}

// ---------- Export / import ----------

async function snapshot(state: State, media: 'encode' | 'none' | 'raw'): Promise<Backup> {
  const out: Backup['tables'] = {}
  for (const t of tables()) out[t.name] = await Promise.all((await t.toArray()).map(r => packRow(r, media)))
  return { app: BACKUP_APP, schema: BACKUP_SCHEMA, db: db.verno, at: Date.now(), media: media !== 'none', state, tables: out }
}

export { lastBackupAt } from './backupNudge'

/** Download everything as one JSON file. */
export async function exportBackup(state: State, withMedia: boolean) {
  const b = await snapshot(state, withMedia ? 'encode' : 'none')
  const url = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `the-run-backup-${new Date(b.at).toISOString().slice(0, 10)}.json`
  a.style.display = 'none'
  document.body.append(a) // older Firefox ignores a click on a detached link
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  safeSet(BACKUP_AT, String(b.at))
}

/** Replace the database with a backup's rows (one transaction: all or nothing). Returns its State, ready to save. */
async function restore(b: Backup): Promise<State> {
  const all = tables()
  await db.transaction('rw', all, async () => {
    for (const t of all) {
      const key = t.schema.primKey.keyPath as string
      const current = b.media ? null : new Map((await t.toArray()).map(r => [r[key], r]))
      const rows = (b.tables[t.name] ?? []).map(r => {
        const row = unpackRow(r)
        return current ? keepMedia(row, current.get(row[key])) : row
      })
      await t.clear()
      if (rows.length) await t.bulkPut(rows)
    }
  })
  return parseState(JSON.stringify(b.state))!
}

// The safety snapshot lives in its own small database, with Blobs as they are, so an import can be undone.
type Snap = { id: 'before-import'; backup: Backup }
let safetyDb: (Dexie & { snaps: Table<Snap, string> }) | null = null
function safety() {
  if (!safetyDb) {
    safetyDb = new Dexie('the-run-safety') as Dexie & { snaps: Table<Snap, string> }
    safetyDb.version(1).stores({ snaps: 'id' })
  }
  return safetyDb
}

/** When the last safety snapshot was taken (null: none). */
export const safetyAt = () => safety().snaps.get('before-import').then(s => s?.backup.at ?? null).catch(() => null)

/** Snapshot what's here now, then import. The caller saves the returned State. */
export async function importBackup(b: Backup, current: State): Promise<State> {
  await safety().snaps.put({ id: 'before-import', backup: await snapshot(current, 'raw') })
  return restore(b)
}

/** Put back what was here before the last import. */
export async function undoImport(): Promise<State | null> {
  const s = await safety().snaps.get('before-import')
  if (!s) return null
  const state = await restore({ ...s.backup, media: true })
  await safety().snaps.delete('before-import')
  return state
}

// The gentle monthly reminder lives in ./backupNudge (Home needs it on the first screen; this module loads on demand).
export { REMIND_EVERY, backupDue, backupReminder, snoozeBackup } from './backupNudge'
