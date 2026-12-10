// LiveSpeech with a fake browser recognizer: one mic line (a newer listener holds the one under it, then gives it back),
// and a failure stays visible after the stop.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

type Fake = { started: boolean; aborted: boolean; stopped: boolean; onend?: () => void; onerror?: (e: { error: string }) => void }
const recs: Fake[] = []
class FakeSR implements Fake {
  started = false; aborted = false; stopped = false
  onend?: () => void
  onerror?: (e: { error: string }) => void
  lang = ''; continuous = false; interimResults = false
  constructor() { recs.push(this) }
  start() { this.started = true }
  abort() { this.aborted = true; queueMicrotask(() => this.onend?.()) }
  stop() { this.stopped = true; queueMicrotask(() => this.onend?.()) }
}

let LiveSpeech: typeof import('./speech').LiveSpeech
beforeAll(async () => {
  vi.stubGlobal('window', { SpeechRecognition: FakeSR, addEventListener() {}, removeEventListener() {} })
  ;({ LiveSpeech } = await import('./speech'))
})
afterEach(() => { recs.length = 0 })

const live = (rec: Fake) => rec.started && !rec.aborted && !rec.stopped
const tick = () => new Promise(r => setTimeout(r, 0))

describe('LiveSpeech: one mic line', () => {
  it('a newer listener holds the one under it, and gives it back when it stops', async () => {
    const a = new LiveSpeech(() => {})
    a.start()
    const a1 = recs.at(-1)!
    expect(live(a1)).toBe(true)

    const b = new LiveSpeech(() => {})
    b.start()
    const b1 = recs.at(-1)!
    await tick()
    expect(a1.aborted).toBe(true)
    expect(live(b1)).toBe(true)
    expect(recs.filter(live)).toEqual([b1]) // a did not restart under b

    b.stop()
    await tick()
    const a2 = recs.at(-1)!
    expect(a2).not.toBe(a1)
    expect(live(a2)).toBe(true) // a listens again
    a.stop()
  })

  it('a refused mic stays "denied" after the stop; a clean stop says "off"', async () => {
    const seen: string[] = []
    const a = new LiveSpeech(() => {}, { onStatus: s => seen.push(s) })
    a.start()
    recs.at(-1)!.onerror?.({ error: 'not-allowed' })
    a.stop()
    expect(seen.at(-1)).toBe('denied')

    const b = new LiveSpeech(() => {}, { onStatus: s => seen.push(s) })
    b.start()
    b.stop()
    expect(seen.at(-1)).toBe('off')
  })
})
