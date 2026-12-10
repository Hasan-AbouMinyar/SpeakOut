// The one background queue (06 §4 F15): AI work that failed or was skipped (a busy model, offline) waits here and
// runs later — the call review (Talk) and, later, Retell's analysis. Jobs live in localStorage (small JSON, survives
// a reload); a job that keeps failing backs off and is dropped after MAX_TRIES. Pure core + a thin runner.
import { getJSON, localKV, setJSON, type KV } from './prefs'

export type JobKind = 'talkReview' | 'retell'
export type Job<P = unknown> = {
  /** Unique per kind (e.g. the call's `at`): enqueueing the same id again replaces the job. */
  id: string
  kind: JobKind
  payload: P
  at: number
  tries: number
  /** Not before this time (backoff). */
  nextAt: number
}

const KEY = 'run.queue'
export const MAX_JOBS = 20
export const MAX_TRIES = 5
/** 1 min, 5 min, 25 min, 2 h… */
export const backoff = (tries: number) => Math.min(6 * 3600_000, 60_000 * 5 ** Math.max(0, tries - 1))

// ---------- pure ----------

/** Add or replace (same kind + id); the oldest jobs fall off past MAX_JOBS. */
export function pushJob(jobs: readonly Job[], job: Omit<Job, 'tries' | 'nextAt' | 'at'> & { at?: number }, now = Date.now()): Job[] {
  const rest = jobs.filter(j => !(j.kind === job.kind && j.id === job.id))
  return [...rest, { ...job, at: job.at ?? now, tries: 0, nextAt: now }].slice(-MAX_JOBS)
}

/** Jobs ready to run now, oldest first. */
export const readyJobs = (jobs: readonly Job[], kind: JobKind | null, now = Date.now()) =>
  jobs.filter(j => (!kind || j.kind === kind) && j.nextAt <= now).sort((a, b) => a.at - b.at)

/** After a failed run: one more try later, or gone after MAX_TRIES. */
export function failJob(jobs: readonly Job[], j: Pick<Job, 'kind' | 'id'>, now = Date.now()): Job[] {
  return jobs.flatMap(x => {
    if (x.kind !== j.kind || x.id !== j.id) return [x]
    const tries = x.tries + 1
    return tries >= MAX_TRIES ? [] : [{ ...x, tries, nextAt: now + backoff(tries) }]
  })
}

export const dropJob = (jobs: readonly Job[], j: Pick<Job, 'kind' | 'id'>) => jobs.filter(x => !(x.kind === j.kind && x.id === j.id))

// ---------- storage ----------

const valid = (j: unknown): j is Job =>
  !!j && typeof j === 'object' && typeof (j as Job).id === 'string' && typeof (j as Job).kind === 'string' && Number.isFinite((j as Job).nextAt)

export const loadJobs = (kv: KV | null = localKV()): Job[] => {
  const raw = getJSON<unknown>(KEY, [], kv)
  return Array.isArray(raw) ? raw.filter(valid) : []
}
export const saveJobs = (jobs: readonly Job[], kv: KV | null = localKV()) => setJSON(KEY, jobs, kv)

export function enqueue<P>(kind: JobKind, id: string, payload: P, kv: KV | null = localKV()) {
  saveJobs(pushJob(loadJobs(kv), { kind, id, payload }), kv)
}

export const pendingCount = (kind?: JobKind, kv: KV | null = localKV()) => loadJobs(kv).filter(j => !kind || j.kind === kind).length
export const isQueued = (kind: JobKind, id: string, kv: KV | null = localKV()) => loadJobs(kv).some(j => j.kind === kind && j.id === id)

const draining = new Set<JobKind>()
/**
 * Run the ready jobs of one kind, one at a time. The handler throws to retry later. Returns how many succeeded.
 * One drain at a time per kind and tab; offline it does nothing.
 */
export async function drain<P>(kind: JobKind, run: (payload: P, job: Job<P>) => Promise<void>, kv: KV | null = localKV(), now = () => Date.now()): Promise<number> {
  if (draining.has(kind) || (typeof navigator !== 'undefined' && navigator.onLine === false)) return 0
  draining.add(kind)
  let ok = 0
  try {
    for (const job of readyJobs(loadJobs(kv), kind, now())) {
      try {
        await run(job.payload as P, job as Job<P>)
        saveJobs(dropJob(loadJobs(kv), job), kv)
        ok++
      } catch {
        saveJobs(failJob(loadJobs(kv), job, now()), kv)
      }
    }
  } finally { draining.delete(kind) }
  return ok
}
