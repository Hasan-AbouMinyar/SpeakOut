// The learner model: what the app knows about YOU, built only from your own history on this device.
// • Every word has an FSRS memory card (see memory.ts): it predicts when you'd forget the word.
// • Sound mistakes (p→b, v→f, extra vowels…) and weak spelling/reading rules are counted.
// • From all that, today's session (05 §B: فكّر ← اسمع وجرّب ← احكي ← خذ معاك), shaped by the week (05 §C).
import { isStopword } from '../domain/learner/stopwords'
import { rankSounds } from '../domain/pronunciation/functionalLoad'
import { nextStoryId } from '../content/storyIndex'
import { db, type WordStat } from './db'
import { recallOf } from './memory'
import type { Band } from '../domain/learner/cefr'
import { contentLevel, mastery, measured, overall, weakest, type ContentLevel, type Mastery, type Skill } from '../domain/learner/mastery'
import type { WordSound } from './phonemes'
import { getJSON, safeGet, setJSON } from './prefs'
import { levelSeed, localDay, parseState, STATE_KEY, type State } from './store'
import { CONTRASTS } from '../pron/mouthShapes'
import type { Station } from '../domain/session/thread'
import { dayKind, weekDay, weekOf, type DayKind, type WeekDay } from '../domain/session/week'
// The phonics rules, the review sources and the storymaker load on first use: Home's first paint does not wait for them.
const phonics = () => import('../content/phonics')
const reviewDueCount = (now: number) => import('../review/sources').then(m => m.reviewDueCount(now))
const storymaker = () => import('./storymaker')
/** Lexical range (CEFR-J table + lexis.ts) and grammar range load with the level, never in the first paint. */
const loadRange = () => Promise.all([import('./cefrWords'), import('../domain/learner/lexis'), import('../domain/learner/grammarRange')])
  .then(([c, l, g]) => c.loadCefr().then(t => ({ rangeOf: l.rangeOf(w => c.levelOf(w, t)), grammarOf: g.grammarRangeOf })))

const recall = (w: WordStat, now: Date) => recallOf(w.card, now)

/** Save the sound mistakes from one read line (on-device phoneme model). */
export async function recordSounds(sounds: WordSound[]) {
  const now = Date.now()
  await db.transaction('rw', db.sounds, async () => {
    for (const w of sounds) for (const x of w.issues) {
      const key = `${x.expected}>${x.heard}`
      const cur = (await db.sounds.get(key)) ?? { key, count: 0, words: [], at: now }
      cur.count++
      cur.at = now
      cur.words = [w.word, ...cur.words.filter(v => v !== w.word)].slice(0, 6)
      await db.sounds.put(cur)
    }
  })
}

export type Profile = {
  band: Band | null // THE level: overall(mastery) (ADR-006)
  level: ContentLevel // the same level, clamped to the story shelves (A2–C1) — never a second source
  wordsMet: number
  wordsSolid: number
  due: WordStat[]
  weakWords: string[]
  weakRules: { id: string; title: string; count: number }[]
  soundIssues: { key: string; count: number; words: string[] }[] // highest functional load × slips first (05 §A.20)
  typeAcc: number | null
  readScore: number | null
  wpm: number | null
  storiesDone: number
  nextStoryId: string | null
  mastery: Mastery
  weakest: Skill | null
  diagnosedAt: number | null
  calls: number
  phrasesDue: number
  minedDue?: number // saved immersion sentences waiting for review
}

const DAY = 86_400_000

/** The evidence behind the one level, and the level itself. Shared by profile() and currentBand(). */
async function evidence(now: Date) {
  const t = now.getTime()
  const [attempts, calls, diag, owned, ranges] = await Promise.all([
    db.attempts.where('at').above(t - 60 * DAY).toArray(),
    db.calls.where('at').above(t - 120 * DAY).toArray(),
    db.diagnostics.orderBy('at').last(),
    db.phrases.where('status').equals('owned').count(),
    loadRange().catch(() => null), // its own chunk; without it lexis and grammar fall back to mistakes only
  ])
  const m = mastery({
    rangeOf: ranges?.rangeOf,
    grammarOf: ranges?.grammarOf,
    now: t,
    calls: calls.map(c => ({ at: c.at, kind: c.kind, turns: c.turns, feedback: c.feedback, targetsUsed: c.targetsUsed, voicedMs: c.voicedMs })),
    // An unjudged read is live colours only (a biased recognizer can call every word right): not level evidence.
    reads: attempts.filter(a => a.mode === 'read' && a.judged !== false).map(a => ({ at: a.at, acc: a.acc })),
    diagnostic: diag ? { at: diag.at, skills: diag.skills } : null,
    phrasesActive: owned,
    seed: levelSeed(),
    runs: (parseState(safeGet(STATE_KEY))?.history ?? []).filter(r => r.date > t - 60 * DAY).map(r => ({ at: r.date, mlr: r.mlr, words: r.words })),
  })
  return { attempts, calls, diag, mastery: m }
}

/** THE level (ADR-006): overall(mastery), or null before any evidence. Every screen reads this, never State.level. */
export const currentBand = async (now = new Date()) => overall((await evidence(now)).mastery)

/** Everything the app has learned about you, in one picture. */
export async function profile(): Promise<Profile> {
  const now = new Date()
  const [words, sounds, progress, phrasesDue, minedDue, ev] = await Promise.all([
    db.words.toArray(),
    db.sounds.toArray(), // a few dozen rows at most: ranked below by functional load × your slips
    db.progress.toArray(),
    Promise.all((['passive', 'active'] as const).map(s => db.phrases.where('[status+due]').between([s, 0], [s, now.getTime()]).count())).then(([a, b]) => a + b),
    db.mined.where('due').belowOrEqual(now.getTime()).count(),
    evidence(now),
  ])
  const { attempts, calls, diag, mastery: m } = ev
  const errors = (w: WordStat) => w.typeErrors + w.sayErrors
  const weak = words.filter(w => errors(w) > 0 && !isStopword(w.word)).sort((a, b) => recall(a, now) - recall(b, now) || errors(b) - errors(a))
  const due = weak.filter(w => w.due <= now.getTime())

  const { rulesFor, ruleById } = await phonics()
  const ruleCount = new Map<string, number>()
  for (const w of weak.slice(0, 40)) for (const r of rulesFor(w.word)) ruleCount.set(r.id, (ruleCount.get(r.id) ?? 0) + errors(w))
  const weakRules = [...ruleCount].sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([id, count]) => ({ id, title: ruleById(id)?.titleAr ?? id, count }))

  const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)
  const recent = attempts.filter(a => a.at > now.getTime() - 14 * 86_400_000)
  const typed = recent.filter(a => a.mode === 'type'), read = recent.filter(a => a.mode === 'read' && a.judged !== false)
  const typeAcc = mean(typed.map(a => a.acc)), readScore = mean(read.map(a => a.acc))
  const wpm = mean(typed.map(a => a.wpm).filter(Boolean))

  // One level (ADR-006): the mastery model decides; no second adapter from typing or story history.
  const band = overall(m)
  const level = contentLevel(band)
  const doneIds = new Set(progress.filter(p => p.done).map(p => p.storyId))
  const inProgress = progress.filter(p => !p.done && p.line > 0).sort((a, b) => b.updatedAt - a.updatedAt)[0]
  const nextStory = nextStoryId(level, doneIds, inProgress?.storyId)

  return {
    band, level,
    wordsMet: words.filter(w => !isStopword(w.word)).length,
    wordsSolid: words.filter(w => recall(w, now) > 0.9 && (w.card?.reps ?? 0) >= 2).length,
    due,
    weakWords: weak.slice(0, 12).map(w => w.word),
    weakRules,
    soundIssues: rankSounds(sounds).slice(0, 5).map(s => ({ key: s.key, count: s.keyCount, words: s.words })),
    typeAcc, readScore, wpm: wpm === null ? null : Math.round(wpm),
    storiesDone: doneIds.size,
    nextStoryId: nextStory,
    mastery: m, weakest: weakest(m), diagnosedAt: diag?.at ?? null, calls: calls.length, phrasesDue, minedDue,
  }
}

// ---------- Today's session (R3.1, STRUCTURE-5, ADR-012) ----------

/** Where station 2's input comes from. Chosen with no AI call on the critical path (05 §B). */
export type InputPick =
  | { kind: 'mirror'; lines: string[] }
  | { kind: 'story'; id: string }
  | { kind: 'personal'; id: string }

/** open = the call with Ava; retell = 4/3/2 monologue (SpeakTask preset); free = one spoken turn (2-minute day, no key). */
export type TalkMode = 'open' | 'retell' | 'free'

export type PlanStep = { id: Station; title: string; why: string; minutes: number }

export type SessionPlan = {
  kind: DayKind
  /** «دقيقتين بس»: one Recall item + one free turn. */
  short: boolean
  /** The stations in order; always ends with talk → keep. */
  steps: PlanStep[]
  input: InputPick | null
  talk: TalkMode
  /** The one minimal pair of the optional mini drill (05 §B station 2), when you have a sound to fix. */
  drill: [string, string] | null
  /** The week's theme was not asked yet (first session of the week, or the week began with a comeback): ask it before station 1. */
  askTheme: boolean
  /** The level test is worth offering at the end (never measured, or 60+ days old). */
  calibrate: boolean
}

export type PlanCtx = {
  week: WeekDay
  /** Review items due now (all sources). */
  due: number
  input: InputPick | null
  hasKey: boolean
  short?: boolean
  now?: number
  /** The week's theme was already asked (or skipped) this week. Absent: assumed asked unless this is the first session. */
  themeAsked?: boolean
}

/** The 4 nodes on the path strip; the optional drill belongs to node 2. */
export const NODES = ['recall', 'input', 'talk', 'keep'] as const
export type Node = (typeof NODES)[number]
export const nodeOf = (id: Station): Node => (id === 'drill' ? 'input' : id === 'calibrate' ? 'recall' : id)

const INPUT_WHY: Record<InputPick['kind'], string> = {
  mirror: 'كلامك أمس، بشكل أحلى: اسمعه وقوله',
  story: 'قصة بمستواك، سطر بسطر',
  personal: 'قصة مكتوبة ليك فيها كلماتك الصعبة',
}
const TALK_WHY: Record<TalkMode, string> = {
  open: 'احكي مع إيفا على اللي تبيه، عباراتك معروضة مش مطلوبة',
  retell: 'نفس الحكاية 3 مرات، كل مرة أقصر وأسرع',
  free: 'احكي على راحتك، وإيفا تسمعك',
}

/** The minimal pair for a stored sound issue (`expected>heard`), highest-load pair first. */
export function drillPair(key: string | undefined): [string, string] | null {
  if (!key) return null
  const [a = '', b = ''] = key.split('>')
  const norm = (x: string) => (x === 'ɛ' ? 'e' : x)
  const c = CONTRASTS.filter(c => [c.a, c.b].includes(norm(a)) && (!b || [c.a, c.b].includes(norm(b)))).sort((x, y) => y.load - x.load)[0]
  return c ? [...c.pairs[0]] as [string, string] : null
}

/**
 * Today's session, pure (R3.1 + R4.9). The week decides the shape, your evidence fills it:
 *   normal / theme — فكّر (if due) → اسمع وجرّب (+ a mini sound drill) → احكي → خذ معاك;
 *   retell day     — the same, with احكي as Retell ×3;
 *   comeback (3+ days away) — 1 → 3 → 4, calm, no backlog (Recall is capped anyway);
 *   consolidate (4 days done this week) — open conversation only, then خذ معاك;
 *   short («دقيقتين بس») — one Recall item + one free turn, then خذ معاك.
 */
export function sessionPlan(p: Profile, c: PlanCtx): SessionPlan {
  const now = c.now ?? Date.now()
  const kind = dayKind(c.week)
  const short = !!c.short
  const steps: PlanStep[] = []
  const talk: TalkMode = short || !c.hasKey ? (kind === 'retell' && !short ? 'retell' : 'free') : kind === 'retell' ? 'retell' : 'open'
  const full = !short && kind !== 'comeback' && kind !== 'consolidate'
  const drill = full && c.input ? drillPair(p.soundIssues[0]?.key) : null

  if (c.due > 0 && kind !== 'consolidate') steps.push({ id: 'recall', title: 'فكّر', why: short ? 'حاجة وحدة ترجعها من ذاكرتك' : `ترجع ${Math.min(c.due, 5)} حاجات قبل ما تنساها`, minutes: short ? 1 : 2 })
  if (full && c.input) steps.push({ id: 'input', title: 'اسمع وجرّب', why: INPUT_WHY[c.input.kind], minutes: 4 })
  if (drill) steps.push({ id: 'drill', title: 'صوت اليوم', why: `${drill[0]} و ${drill[1]}: اسمع الفرق وقوله`, minutes: 1 })
  steps.push({ id: 'talk', title: 'احكي', why: kind === 'consolidate' ? 'أسبوعك كامل: محادثة مفتوحة بس، بلا حاجات جديدة' : TALK_WHY[talk], minutes: short ? 1 : talk === 'retell' ? 4 : 5 })
  steps.push({ id: 'keep', title: 'خذ معاك', why: 'اللي قلته اليوم يمشي معاك', minutes: 1 })

  const calibrate = (!p.diagnosedAt && !measured(p.mastery)) || (!!p.diagnosedAt && now - p.diagnosedAt > 60 * DAY)
  return { kind, short, steps, input: full ? c.input : null, talk, drill, askTheme: !short && kind !== 'comeback' && (c.themeAsked === undefined ? kind === 'theme' : !c.themeAsked), calibrate }
}

/** The next station not done yet; null = today is finished. */
export const nextStep = (plan: SessionPlan, done: readonly Station[]) => plan.steps.find(s => !done.includes(s.id)) ?? null

/** Leaving after station 3 counts the day (ADR-012). */
export const dayCounts = (done: readonly Station[]) => done.includes('talk') || done.includes('keep')

/**
 * Station 2's sources, no AI: yesterday's mirror → an open personal story (prepared earlier) → the next story at your
 * level. The first one is today's; the rest are what «غيّر» switches to (autonomy).
 */
export function inputChoices(mirror: readonly string[] | null, openPersonal: string | null, nextStory: string | null): InputPick[] {
  const out: InputPick[] = []
  const lines = (mirror ?? []).map(l => l.trim()).filter(Boolean)
  if (lines.length) out.push({ kind: 'mirror', lines: lines.slice(0, 4) })
  if (openPersonal) out.push({ kind: 'personal', id: openPersonal })
  if (nextStory) out.push({ kind: 'story', id: nextStory })
  return out
}

// ---------- The small memories of the weekly rhythm (localStorage, all optional) ----------

export const SESSION_DAYS_KEY = 'run.session-days'
export const WEEK_THEME_KEY = 'run.week-theme'
/** Settings writes a Date.getDay() here (or null = the 4th session day). */
export const RETELL_DAY_KEY = 'run.retell-day'
export const FEEL_KEY = 'run.feel'
export const RETELL_LOG_KEY = 'run.retell-log'
export const WORKED_KEY = 'run.worked'
const nums = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)) : [])

/** Timestamps of past sessions that counted (one per session; the week counts distinct days). */
export const sessionStamps = () => nums(getJSON<unknown>(SESSION_DAYS_KEY, []))

/** Count today in the week (once is enough; the stamp is the session's START, so midnight never splits a session). */
export function logSession(at: number) {
  const xs = sessionStamps()
  if (xs.some(t => localDay(t) === localDay(at))) return
  setJSON(SESSION_DAYS_KEY, [...xs, at].filter(t => t > at - 120 * DAY).slice(-200))
}

export function retellWeekday(): number | null {
  const v = getJSON<unknown>(RETELL_DAY_KEY, null)
  return typeof v === 'number' && v >= 0 && v <= 6 ? v : null
}

/** Where today sits in the week, from the stored sessions. */
export const today = (now = Date.now()) => weekDay(sessionStamps(), now, retellWeekday())

/** This week's theme (null = skipped, undefined = not asked yet this week). */
export function weekTheme(now = Date.now()): string | null | undefined {
  const v = getJSON<{ week?: number; theme?: string | null } | null>(WEEK_THEME_KEY, null)
  return v && v.week === weekOf(now).start ? (v.theme ?? null) : undefined
}
export const setWeekTheme = (theme: string | null, now = Date.now()) => setJSON(WEEK_THEME_KEY, { week: weekOf(now).start, theme: theme?.trim() || null })

/** «كيف حسّيتها؟» — one tap, stored, never drawn (05 §B station 4). */
export type Feel = 'easy' | 'ok' | 'hard'
export function noteFeel(feel: Feel, at = Date.now()) {
  const xs = getJSON<unknown[]>(FEEL_KEY, [])
  setJSON(FEEL_KEY, [...(Array.isArray(xs) ? xs : []), { at, feel }].slice(-60))
}

export type RetellLog = { at: number; wpm: number; mlr: number }
export function lastRetell(): RetellLog | null {
  const xs = getJSON<unknown>(RETELL_LOG_KEY, [])
  const ok = (Array.isArray(xs) ? xs : []).filter((x): x is RetellLog => !!x && typeof x === 'object' && typeof (x as RetellLog).wpm === 'number' && typeof (x as RetellLog).mlr === 'number')
  return ok.at(-1) ?? null
}
export function logRetell(r: RetellLog) {
  const xs = getJSON<unknown>(RETELL_LOG_KEY, [])
  setJSON(RETELL_LOG_KEY, [...(Array.isArray(xs) ? xs : []), r].slice(-20))
}

/** Successes per Talk mode, for fading Ava's worked example (05 §A.19, R4.9). */
export const workedSuccesses = () => {
  const v = getJSON<unknown>(WORKED_KEY, {})
  return (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, number>
}
export function noteWorkedSuccess(mode: string) {
  const v = workedSuccesses()
  setJSON(WORKED_KEY, { ...v, [mode]: (typeof v[mode] === 'number' ? v[mode] : 0) + 1 })
}

// ---------- Loading today (Home and the runner read the same thing) ----------

export type Today = { profile: Profile; week: WeekDay; due: number; plan: SessionPlan; inputs: InputPick[] }

/** Everything the path strip and the runner need. Reads the database; never waits for an AI. */
export async function loadToday(state: Pick<State, 'mirror'>, opts: { hasKey: boolean; short?: boolean; now?: number }): Promise<Today> {
  const now = opts.now ?? Date.now()
  const [p, due, mine, progress] = await Promise.all([profile(), reviewDueCount(now).catch(() => 0), storymaker().then(m => m.personalStories()), db.progress.toArray()])
  const done = new Set(progress.filter(x => x.done).map(x => x.storyId))
  const openPersonal = mine.find(s => !done.has(s.id))?.id ?? null
  const inputs = inputChoices(state.mirror, openPersonal, p.nextStoryId)
  const week = weekDay(sessionStamps(), now, retellWeekday())
  const plan = sessionPlan(p, { week, due, input: inputs[0] ?? null, hasKey: opts.hasKey, short: opts.short, now, themeAsked: weekTheme(now) !== undefined })
  return { profile: p, week, due, plan, inputs }
}

const WARM_KEY = 'run.story-warm'
/**
 * Prepare tomorrow's personal story in the background when Home loads (05 §B: storymaker never on the critical path).
 * Once a day at most, only with a key, enough weak words, and no open personal story. Failures are silent.
 */
export async function warmPersonalStory(p: Profile, interests: string, model: string, hasOpen: boolean) {
  if (hasOpen || p.weakWords.length < 4) return
  const day = localDay()
  if (getJSON<string>(WARM_KEY, '') === day) return
  setJSON(WARM_KEY, day)
  await storymaker().then(m => m.makePersonalStory(p, interests, model)).catch(() => { /* busy: tomorrow */ })
}
