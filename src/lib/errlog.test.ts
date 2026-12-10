import { describe, expect, it } from 'vitest'
import { ERR_MAX, isChunkError, isQuiet, pushRow, toRow, type ErrRow } from './errlog'

describe('error ring log', () => {
  it('never holds more than 50 rows and keeps the newest', () => {
    let rows: ErrRow[] = []
    for (let i = 0; i < 120; i++) rows = pushRow(rows, toRow('t', `e${i}`, i))
    expect(ERR_MAX).toBe(50)
    expect(rows).toHaveLength(50)
    expect(rows[0].msg).toBe('e70')
    expect(rows[49].msg).toBe('e119')
  })

  it('does not mutate the input', () => {
    const rows: ErrRow[] = [toRow('a', 'x', 1)]
    pushRow(rows, toRow('b', 'y', 2))
    expect(rows).toHaveLength(1)
  })

  it('turns any thrown value into a short row', () => {
    const r = toRow('Run', new TypeError('boom'), 5)
    expect(r).toMatchObject({ at: 5, where: 'Run', msg: 'TypeError: boom' })
    expect(r.stack?.split('\n').length).toBeLessThanOrEqual(6)
    expect(toRow('p', { code: 3 }).msg).toBe('{"code":3}')
    expect(toRow('p', undefined).msg).toBe('undefined')
    expect(toRow('p', 'x'.repeat(1000)).msg).toHaveLength(300)
    const loop: Record<string, unknown> = {}; loop.self = loop
    expect(toRow('p', loop).msg).toBe('[object Object]')
  })

  it('spots a lazy screen that failed to download, in each browser wording', () => {
    expect(isChunkError(new TypeError('Failed to fetch dynamically imported module: /assets/Run-x.js'))).toBe(true)
    expect(isChunkError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isChunkError(new TypeError('error loading dynamically imported module: /assets/Run-x.js'))).toBe(true)
    expect(isChunkError(new TypeError('x is undefined'))).toBe(false)
    expect(isChunkError(null)).toBe(false)
  })

  it('keeps cancelled work out of the toast', () => {
    expect(isQuiet(new DOMException('stop', 'AbortError'))).toBe(true)
    expect(isQuiet(new Error('boom'))).toBe(false)
    expect(isQuiet(undefined)).toBe(false)
    expect(isQuiet('AbortError')).toBe(false)
  })
})
