// The gentle monthly backup reminder: tiny and pure enough for the first screen (Home). The export itself
// (lib/backup.ts, with the safety database) loads only when you tap «احفظ» (ADR-014 bundle budget).
import { safeGet, safeSet } from './prefs'

export const BACKUP_AT = 'run.backup.at'
const NUDGED_AT = 'run.backup.nudged'
export const lastBackupAt = () => Number(safeGet(BACKUP_AT)) || 0

export const REMIND_EVERY = 30 * 86_400_000

/** Due when there is progress to lose and a month has passed since the first progress, the last backup and the last "later". */
export const backupDue = (firstProgress: number, lastBackup: number, nudged: number, now: number) =>
  firstProgress > 0 && now - Math.max(firstProgress, lastBackup, nudged) >= REMIND_EVERY

export const backupReminder = (firstProgress: number, now = Date.now()) =>
  backupDue(firstProgress, lastBackupAt(), Number(safeGet(NUDGED_AT)) || 0, now)

export const snoozeBackup = () => safeSet(NUDGED_AT, String(Date.now()))
