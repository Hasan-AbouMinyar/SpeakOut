import { describe, expect, it } from 'vitest'
import { BACKUP_SCHEMA, backupDue, checkBackup, keepMedia, packRow, REMIND_EVERY, unpackRow, type Backup } from './backup'
import { defaultState } from './store'

const KNOWN = ['progress', 'words', 'sources', 'mined', 'cache']
const file = (over: Partial<Backup> = {}): Backup => ({
  app: 'the-run', schema: BACKUP_SCHEMA, db: 6, at: 1, media: false, state: { ...defaultState(), level: 'C1' },
  tables: { words: [{ word: 'run', seen: 2 }], sources: [] }, ...over,
})

describe('checkBackup', () => {
  it('accepts a good file', () => expect(checkBackup(file(), KNOWN, 6)).toBeNull())
  it('accepts an older database version', () => expect(checkBackup(file({ db: 3 }), KNOWN, 6)).toBeNull())
  it('rejects other files, newer schemas and unknown tables', () => {
    expect(checkBackup({ hello: 1 }, KNOWN, 6)).toMatch(/مش ملف/)
    expect(checkBackup(file({ schema: BACKUP_SCHEMA + 1 }), KNOWN, 6)).toMatch(/أحدث/)
    expect(checkBackup(file({ db: 7 }), KNOWN, 6)).toMatch(/أحدث/)
    expect(checkBackup(file({ tables: { secrets: [] } }), KNOWN, 6)).toMatch(/مش ملف/)
    expect(checkBackup(file({ tables: { cache: [] } }), KNOWN, 6)).toMatch(/مش ملف/)
  })
  it('rejects a broken state or rows', () => {
    expect(checkBackup(file({ state: { history: 'x' } as never }), KNOWN, 6)).toMatch(/تالف/)
    expect(checkBackup(file({ tables: { words: [1] as never } }), KNOWN, 6)).toMatch(/تالف/)
  })
})

describe('export → import round trip', () => {
  it('the same rows and state come back through JSON, media included when asked', async () => {
    const audio = new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'audio/wav' })
    const row = { id: 4, title: 'clip', audio, createdAt: 9 }
    const b = file({ media: true, tables: { sources: [await packRow(row, 'encode')] } })
    const back = JSON.parse(JSON.stringify(b)) as Backup
    expect(checkBackup(back, KNOWN, 6)).toBeNull()
    expect(back.state).toEqual(b.state)
    const out = unpackRow(back.tables.sources[0])
    expect(out.title).toBe('clip')
    expect(out.audio).toBeInstanceOf(Blob)
    expect([...new Uint8Array(await (out.audio as Blob).arrayBuffer())]).toEqual([1, 2, 3, 250])
    expect((out.audio as Blob).type).toBe('audio/wav')
  })

  it('media is left out by default', async () => {
    const r = await packRow({ id: 1, audio: new Blob(['x']) }, 'none')
    expect(r).toEqual({ id: 1 })
  })

  it('a file without media keeps the audio of the same item on this device only', () => {
    const audio = new Blob(['a'])
    expect(keepMedia({ id: 1, createdAt: 5 }, { id: 1, createdAt: 5, audio }).audio).toBe(audio)
    expect(keepMedia({ id: 1, createdAt: 6 }, { id: 1, createdAt: 5, audio }).audio).toBeUndefined()
    expect(keepMedia({ id: 1, createdAt: 5 }, undefined)).toEqual({ id: 1, createdAt: 5 })
  })
})

describe('monthly backup reminder', () => {
  const now = 100 * 86_400_000
  it('never without progress', () => expect(backupDue(0, 0, 0, now)).toBe(false))
  it('a month after the first progress, the last backup, or the last "later"', () => {
    expect(backupDue(now - REMIND_EVERY, 0, 0, now)).toBe(true)
    expect(backupDue(now - REMIND_EVERY + 1, 0, 0, now)).toBe(false)
    expect(backupDue(1, now - 5, 0, now)).toBe(false)
    expect(backupDue(1, 0, now - 5, now)).toBe(false)
  })
})
