import { describe, expect, it } from 'vitest'
import { getJSON, onStorageFull, safeGet, safeSet, type KV } from './prefs'

const full: KV = {
  getItem: () => { throw new Error('blocked') },
  setItem: () => { throw Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' }) },
  removeItem: () => {},
}

describe('prefs', () => {
  it('a full quota never throws and tells the listeners once per write', () => {
    let n = 0
    const off = onStorageFull(() => n++)
    expect(safeSet('k', 'v', full)).toBe(false)
    expect(n).toBe(1)
    off()
    safeSet('k', 'v', full)
    expect(n).toBe(1)
  })

  it('blocked reads give null / the fallback', () => {
    expect(safeGet('k', full)).toBeNull()
    expect(getJSON('k', { a: 1 }, full)).toEqual({ a: 1 })
  })

  it('no storage at all is fine', () => {
    expect(safeSet('k', 'v', null)).toBe(false)
    expect(safeGet('k', null)).toBeNull()
  })
})
