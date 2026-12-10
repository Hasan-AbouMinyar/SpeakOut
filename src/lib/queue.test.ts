import { describe, expect, it } from 'vitest'
import { backoff, drain, failJob, loadJobs, MAX_JOBS, MAX_TRIES, pushJob, readyJobs, enqueue, type Job } from './queue'
import type { KV } from './prefs'

const memKV = (): KV => { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v) }, removeItem: k => { m.delete(k) } } }

describe('queue core', () => {
  it('push replaces the same id and caps the length', () => {
    let q: Job[] = []
    q = pushJob(q, { kind: 'talkReview', id: '1', payload: 'a' }, 10)
    q = pushJob(q, { kind: 'talkReview', id: '1', payload: 'b' }, 11)
    expect(q).toHaveLength(1)
    expect(q[0].payload).toBe('b')
    for (let i = 0; i < MAX_JOBS + 5; i++) q = pushJob(q, { kind: 'retell', id: `r${i}`, payload: i }, 20 + i)
    expect(q).toHaveLength(MAX_JOBS)
  })
  it('a failed job backs off and is dropped after MAX_TRIES', () => {
    let q = pushJob([], { kind: 'talkReview', id: 'x', payload: 0 }, 0)
    q = failJob(q, q[0], 0)
    expect(q[0].nextAt).toBe(backoff(1))
    expect(readyJobs(q, 'talkReview', 1)).toHaveLength(0)
    expect(readyJobs(q, 'talkReview', backoff(1))).toHaveLength(1)
    for (let i = 1; i < MAX_TRIES; i++) q = failJob(q, { kind: 'talkReview', id: 'x' }, 0)
    expect(q).toHaveLength(0)
  })
})

describe('drain', () => {
  it('runs ready jobs, drops the done ones and keeps the failed ones for later', async () => {
    const kv = memKV()
    enqueue('talkReview', 'ok', 1, kv)
    enqueue('talkReview', 'bad', 2, kv)
    enqueue('retell', 'other', 3, kv)
    const seen: number[] = []
    const n = await drain<number>('talkReview', async p => { seen.push(p); if (p === 2) throw new Error('busy') }, kv)
    expect(n).toBe(1)
    expect(seen).toEqual([1, 2])
    const left = loadJobs(kv)
    expect(left.map(j => j.id).sort()).toEqual(['bad', 'other'])
    expect(left.find(j => j.id === 'bad')?.tries).toBe(1)
  })
  it('one kind draining does not block another kind', async () => {
    const kv = memKV()
    enqueue('talkReview', 'slow', 1, kv)
    enqueue('retell', 'r', 2, kv)
    let release = () => {}
    const slow = drain<number>('talkReview', () => new Promise<void>(res => { release = res }), kv)
    const other = await drain<number>('retell', async () => {}, kv)
    expect(other).toBe(1)
    release()
    expect(await slow).toBe(1)
    expect(loadJobs(kv)).toHaveLength(0)
  })
})
