import { describe, expect, it } from 'vitest'
import { FACES, faceForKey } from './FaceRate'

describe('FaceRate', () => {
  it('keys 1–3 (and Arabic-Indic digits) pick a face, others do nothing', () => {
    expect(faceForKey('1')).toBe('lost')
    expect(faceForKey('٣')).toBe('got')
    expect(faceForKey('4')).toBeNull()
    expect(faceForKey('a')).toBeNull()
  })
  it('never a sad face; same values as the review self-rating', () => {
    expect(FACES.map(f => f.face)).toEqual(['thinking', 'idle', 'happy'])
    expect(FACES.map(f => f.value)).toEqual(['lost', 'unsure', 'got'])
  })
})
