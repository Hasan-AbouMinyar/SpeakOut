// The token route's contract (server/live.ts): severity on note_feedback, google_search only in open mode.
import { describe, expect, it } from 'vitest'
import { LIVE_TOOLS, liveConfig, searchAllowed, SEARCH_TOOL } from '../../server/live'

describe('live token config', () => {
  it('asks note_feedback for a 1–3 severity', () => {
    const fn = (LIVE_TOOLS[0] as { functionDeclarations: { name?: string; parameters?: { properties?: Record<string, object>; required?: string[] } }[] }).functionDeclarations.find(f => f.name === 'note_feedback')
    expect(fn?.parameters?.properties?.severity).toMatchObject({ minimum: 1, maximum: 3 })
    expect(fn?.parameters?.required).toContain('severity')
  })
  it('adds google_search only for open mode, unless LIVE_SEARCH=off', () => {
    expect(searchAllowed('open', undefined)).toBe(true)
    expect(searchAllowed('open', 'off')).toBe(false)
    expect(searchAllowed('scene', undefined)).toBe(false)
    expect(searchAllowed('qa', undefined)).toBe(false)
    expect(liveConfig('x', 'Kore', 'en-US', undefined, true).tools).toContain(SEARCH_TOOL)
    expect(liveConfig('x', 'Kore', 'en-US').tools).not.toContain(SEARCH_TOOL)
  })
})
