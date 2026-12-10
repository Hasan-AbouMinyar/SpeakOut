import { describe, expect, it, vi } from 'vitest'
import { categoryAr, checkTyped, ltForm, ltGuard, parseLT, pickOne, selfRepair, tutorItems, LT_MAX_BYTES } from './grammar'

const text = 'Yesterday I go to the market. It were very crowded.'
const lt = {
  matches: [
    { offset: 30, length: 7, shortMessage: 'Agreement', replacements: [{ value: 'It was' }], rule: { id: 'IT_WERE', category: { id: 'GRAMMAR' } } },
    { offset: 0, length: 9, message: 'Comma', replacements: [{ value: 'Yesterday,' }], rule: { id: 'COMMA', category: { id: 'PUNCTUATION' } } },
    { offset: 99, length: 3, replacements: [{ value: 'x' }], rule: { category: { id: 'GRAMMAR' } } },
    { offset: 12, length: 2, replacements: [], rule: { category: { id: 'GRAMMAR' } } },
  ],
}

describe('grammar', () => {
  it('parses LanguageTool matches, dropping bad offsets and empty replacements', () => {
    const items = parseLT(lt, text)
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({ wrong: 'It were', right: 'It was', kindAr: 'قواعد', category: 'GRAMMAR' })
    expect(parseLT(null, text)).toEqual([])
  })
  it('picks at most one, never punctuation', () => {
    const items = parseLT(lt, text)
    expect(pickOne(items)?.rule).toBe('IT_WERE')
    expect(pickOne(items.filter(i => i.category === 'PUNCTUATION'))).toBeNull()
  })
  it('builds a self-repair prompt around the sentence', () => {
    const it0 = parseLT(lt, text)[0]
    expect(selfRepair(text, it0).sentence).toBe('It were very crowded.')
  })
  it('labels categories in Arabic', () => {
    expect(categoryAr('typos')).toBe('إملاء')
    expect(categoryAr('???')).toBe('ملاحظة')
  })
  it('form body asks for en-US with Arabic mother tongue', () => {
    const p = new URLSearchParams(ltForm('hi'))
    expect(p.get('language')).toBe('en-US'); expect(p.get('motherTongue')).toBe('ar')
  })
  it('the /api/lt guard refuses other origins, non-JSON and >20 KB', () => {
    const base = { method: 'POST', host: 'localhost:5173', contentType: 'application/json', body: JSON.stringify({ text: 'hello there' }) }
    expect(ltGuard(base).ok).toBe(true)
    expect(ltGuard({ ...base, origin: 'http://localhost:5173' }).ok).toBe(true)
    expect(ltGuard({ ...base, origin: 'https://evil.example' })).toMatchObject({ ok: false, status: 403 })
    expect(ltGuard({ ...base, contentType: 'text/plain' })).toMatchObject({ ok: false, status: 415 })
    expect(ltGuard({ ...base, body: JSON.stringify({ text: 'a'.repeat(LT_MAX_BYTES + 1) }) })).toMatchObject({ ok: false, status: 413 })
    expect(ltGuard({ ...base, body: '{bad' })).toMatchObject({ ok: false, status: 400 })
    expect(ltGuard({ ...base, method: 'GET' })).toMatchObject({ ok: false, status: 405 })
  })
  it('uses LanguageTool when the proxy answers', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(lt), { status: 200 }))
    const r = await checkTyped(text, 'typed', { fetch: f as unknown as typeof fetch, tutor: null })
    expect(r.source).toBe('lt'); expect(r.pick?.right).toBe('It was')
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('falls back silently to the tutor on 429', async () => {
    const f = vi.fn(async () => new Response('', { status: 429 }))
    const tutor = vi.fn(async () => ({ ok: false, issues: [{ wrong: 'I go', right: 'I went', whyAr: 'ماضي' }] }))
    const r = await checkTyped(text, 'typed', { fetch: f as unknown as typeof fetch, tutor })
    expect(r).toMatchObject({ source: 'tutor', pick: { wrong: 'I go', right: 'I went' } })
  })
  it('gives no feedback when everything fails, and never checks speech', async () => {
    const f = vi.fn(async () => { throw new Error('offline') })
    expect((await checkTyped(text, 'typed', { fetch: f as unknown as typeof fetch, tutor: async () => { throw new Error('busy') } })).source).toBe('none')
    expect((await checkTyped(text, 'spoken' as 'typed', { fetch: f as unknown as typeof fetch, tutor: null })).source).toBe('none')
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('skips typed text under six words without calling anything', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(lt), { status: 200 }))
    const tutor = vi.fn(async () => ({ ok: true, issues: [] }))
    expect((await checkTyped('I go to the market', 'typed', { fetch: f as unknown as typeof fetch, tutor })).source).toBe('none')
    expect(f).not.toHaveBeenCalled(); expect(tutor).not.toHaveBeenCalled()
  })
  it('tutor items are located in the text', () => {
    expect(tutorItems(text, [{ wrong: 'nowhere', right: 'x', whyAr: '' }])).toEqual([])
  })
})
