// The real Dexie database on an in-memory IndexedDB: the v6 → v7 upgrade, the old bag joining the bank at open,
// and the write paths that must leave a `reviews` row (ADR-004/005/007). Catches what the pure tests can't:
// a wrong schema string, a hook that breaks an add, or an on('ready') step that never lets the database open.
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const DAY = 86_400_000
const NOW = Date.now()

const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, String(v)) },
  removeItem: (k: string) => { store.delete(k) },
})

const OLD_STATE = JSON.stringify({
  level: 'C1', levelChangedAt: 0, interests: 'football', model: 'gemini-3.5-flash', transcribeModel: 'gemini-3.5-transcribe',
  bag: [{ phrase: 'it boils down to', hint: 'the main point is', uses: ['r1'], added: NOW - 9 * DAY }],
  pending: [{ phrase: 'the', hint: '', uses: [], added: NOW }],
  graduated: [{ phrase: 'as far as I know', hint: 'from what I heard', interval: 4, due: NOW - DAY }],
  mirror: null, history: [{ id: 'r1', date: NOW - 9 * DAY, mlr: 6, upgrade: 0.5, words: 80, level: 'C1' }], runsTotal: 1, sparks: [], pendingAnalyses: [],
})

type DbModule = typeof import('./db')
let m: DbModule

beforeAll(async () => {
  // A v6 database, exactly as the app left it before this upgrade.
  const old = new Dexie('the-run-learn')
  old.version(6).stores({
    progress: 'storyId, updatedAt, done', attempts: '++id, storyId, [storyId+line], mode, at',
    words: 'word, due, strength, sayErrors, typeErrors', answers: '++id, storyId, at', sounds: 'key, count, at', stories: 'id, createdAt',
    phrases: '++id, &text, status, due, createdAt, [status+due]', errors: 'key, type, count, lastSeen', calls: '++id, kind, at',
    diagnostics: '++id, at', sources: '++id, kind, createdAt, openedAt', mined: '++id, &key, due, sourceId, createdAt', cache: 'key, until',
  })
  await old.table('words').add({ word: 'decide', seen: 5, typeErrors: 3, sayErrors: 1, heardAs: [], strength: 1, due: NOW })
  await old.table('phrases').bulkAdd([
    { text: 'it depends on', ar: 'يعتمد على', context: '', source: 'live', status: 'active', uses: 2, due: NOW, createdAt: NOW },
    { text: 'it boils down to', ar: '', context: '', source: 'live', status: 'passive', uses: 0, due: NOW, createdAt: NOW },
  ])
  old.close()
  store.set('the-run-v1', OLD_STATE)
  m = await import('./db')
  await m.db.open()
})

describe('Dexie v7 on a real v6 database', () => {
  it('upgrades words and phrases, and opens (the on-ready bank step does not dead-lock the open)', async () => {
    expect(m.db.verno).toBe(7)
    const w = await m.db.words.get('decide')
    expect(w).toMatchObject({ typeErrors: 0, legacyTypeErrors: 3, slips: 0 })
    const dep = await m.db.phrases.where('text').equals('it depends on').first()
    expect(dep).toMatchObject({ status: 'owned', kind: 'chunk' })
  })

  it('brings the old bag into the bank once, only moving phrases up, and keeps the old key', async () => {
    const boils = await m.db.phrases.where('text').equals('it boils down to').first()
    expect(boils).toMatchObject({ status: 'active', uses: 1, hint: 'the main point is', source: 'live' }) // the bank row kept, moved up
    const far = await m.db.phrases.where('text').equals('as far as I know').first()
    expect(far).toMatchObject({ status: 'owned', source: 'run' })
    expect(await m.db.phrases.where('text').equals('the').count()).toBe(0)
    expect(store.get('the-run-v1')).toBe(OLD_STATE)
    const before = await m.db.phrases.toArray()
    expect(await m.bankLegacyPhrases()).toBe(0)
    expect(await m.db.phrases.toArray()).toEqual(before)
  })

  it('recordWords: no function words, a slip is not "again", a misread never touches the card, one review row per grade', async () => {
    const reviews0 = await m.db.reviews.count()
    await m.recordWords(['the', 'brake', 'window'], new Set(['brake']), 'type', { brake: 'brkae' })
    expect(await m.db.words.get('the')).toBeUndefined()
    const brake = (await m.db.words.get('brake'))!
    expect(brake).toMatchObject({ slips: 1, typeErrors: 0 })
    const logs = await m.db.reviews.where('at').aboveOrEqual(0).offset(reviews0).toArray()
    expect(logs.map(l => [l.key, l.grade]).sort()).toEqual([['brake', 'good'], ['window', 'good']])

    const card = JSON.stringify(brake.card)
    await m.recordWords(['brake'], new Set(['brake']), 'say', { brake: 'break' })
    const said = (await m.db.words.get('brake'))!
    expect(said).toMatchObject({ sayErrors: 1, heardAs: ['break'] })
    expect(JSON.stringify(said.card)).toBe(card)
    expect(await m.db.reviews.count()).toBe(reviews0 + 2)

    await m.recordWords(['window'], new Set(['window']), 'type', { window: 'wnd' })
    expect((await m.db.reviews.orderBy('id').last())).toMatchObject({ key: 'window', grade: 'again', src: 'type' })
  })

  it('the bank: duplicates ignored in any case, two unprompted uses make a phrase owned, each grade logged', async () => {
    expect(await m.addPhrases([{ text: 'Make Up My Mind.', ar: '', source: 'live' }, { text: 'make up my mind', ar: '', source: 'live' }, { text: 'of', ar: '', source: 'live' }])).toBe(1)
    expect(await m.addPhrases([{ text: 'make up my mind', ar: '', source: 'help' }])).toBe(0)
    const n = await m.db.reviews.count()
    await m.markPhrasesUsed(['make up my mind'])
    expect(await m.db.phrases.where('text').equalsIgnoreCase('make up my mind').first()).toMatchObject({ status: 'active', uses: 1 })
    await m.markPhrasesUsed(['make up my mind']) // the same call again: one session counts once
    expect(await m.db.phrases.where('text').equalsIgnoreCase('make up my mind').first()).toMatchObject({ status: 'active', uses: 1 })
    const later = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + DAY)
    await m.markPhrasesUsed(['MAKE UP MY MIND'])
    later.mockRestore()
    expect(await m.db.phrases.where('text').equalsIgnoreCase('make up my mind').first()).toMatchObject({ status: 'owned', uses: 2 })
    expect(await m.db.reviews.count()).toBe(n + 2) // the same-session repeat is not graded again
    expect((await m.phraseCounts()).owned).toBeGreaterThanOrEqual(3)
  })

  it('pickTargets offers at most 3 due phrases', async () => {
    const t = await m.pickTargets('B2', null)
    expect(t.length).toBeGreaterThan(0)
    expect(t.length).toBeLessThanOrEqual(3)
  })

  it('a v6-shaped row restored from an old backup is migrated on the way in', async () => {
    await m.db.words.add({ word: 'tomorrow', seen: 2, typeErrors: 2, sayErrors: 0, heardAs: [], strength: 0, due: NOW } as never)
    expect(await m.db.words.get('tomorrow')).toMatchObject({ typeErrors: 0, legacyTypeErrors: 2 })
  })

  it('an unjudged read (live colours only) is not evidence for the level; a judged one is', async () => {
    const at = Date.now()
    await m.db.attempts.bulkAdd([
      { storyId: 's', line: 0, mode: 'read', acc: 1, wpm: 0, wrong: [], at, judged: false },
      { storyId: 's', line: 1, mode: 'read', acc: 0.5, wpm: 0, wrong: [], at, judged: true },
    ])
    const { profile } = await import('./learner')
    const p = await profile()
    expect(p.readScore).toBe(0.5)
  })

  it('«صلّح جملتك»: a mistake becomes a card, a good answer sends it away, the same mistake brings it back', async () => {
    const { loadReview, gradeItem, fixDueCount } = await import('../review/sources')
    const said = 'Yesterday I go to the market with my sister.'
    await m.recordErrors([{ kind: 'grammar', said, better: 'Yesterday I went to the market with my sister.', why_ar: 'زمن', edit: { type: 'tense', from: 'go', to: 'went' } }])
    const q = await loadReview(Date.now(), 12, ['fixes'])
    const item = q.find(i => i.fix?.said === said)!
    expect(item).toMatchObject({ prompt: 'fix', isNew: true, fix: { from: 'go', to: 'went', typeAr: 'زمن الفعل' } })
    const before = await fixDueCount()
    await gradeItem(item, { grade: 'good', hints: 0, ms: 3000, mode: 'say' })
    expect(await fixDueCount()).toBe(before - 1)
    expect(await m.db.reviews.where('kind').equals('fix').count()).toBe(1)
    await m.recordErrors([{ kind: 'grammar', said, better: 'Yesterday I went to the market with my sister.', why_ar: 'زمن' }])
    expect(await fixDueCount()).toBe(before)
  })
})
