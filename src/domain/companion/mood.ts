// The companion's face: which feeling it shows, decided from what is happening in the conversation,
// and how each feeling is drawn (one table shared by the live Companion and the static MimoBall).
// Pure logic only.

export type Mood =
  | 'idle' | 'listening' | 'nodding' | 'thinking' | 'speaking'
  | 'happy' | 'proud' | 'concerned' | 'surprised' | 'sleepy'

/** A moment worth reacting to. It colours the face for a short while, then the face goes back to the flow. */
export type Beat = { kind: 'target' | 'correction' | 'stuck' | 'pressureUp' | 'pressureDown'; at: number }
const BEAT_MS: Record<Beat['kind'], number> = { target: 2600, correction: 1200, stuck: 2200, pressureUp: 1500, pressureDown: 1500 }
// A correction mid-call is a neutral nod (she heard you, the talk goes on): never a worried face (ADR-009, recast only).
const BEAT_MOOD: Record<Beat['kind'], Mood> = { target: 'proud', correction: 'nodding', stuck: 'thinking', pressureUp: 'surprised', pressureDown: 'happy' }

/**
 * Live call → mood.
 * A fresh beat wins (you used a target phrase → proud), then: the agent talking → speaking,
 * you talking → listening, a quiet gap right after you spoke → thinking, otherwise idle.
 */
export function callMood(s: { connecting: boolean; agent: number; you: number; sinceYouSpokeMs: number; beat: Beat | null; now: number }): Mood {
  if (s.connecting) return 'thinking'
  if (s.beat && s.now - s.beat.at < BEAT_MS[s.beat.kind]) return BEAT_MOOD[s.beat.kind]
  if (s.agent > 0.04) return 'speaking'
  if (s.you > 0.05) return 'listening'
  if (s.sinceYouSpokeMs < 2500) return 'thinking'
  return 'idle'
}

/** Short Arabic words for the screen reader and the caption under the face. */
export const MOOD_AR: Record<Mood, string> = {
  idle: 'تستنى', listening: 'تسمعك', nodding: 'تهزّ في راسها', thinking: 'تفكّر', speaking: 'تتكلم',
  happy: 'فرحانة', proud: 'فخورة بيك', concerned: 'تبي تعاونك', surprised: 'متفاجئة', sleepy: 'نعسانة شوية',
}

/**
 * How a feeling is drawn. There is deliberately no frown in this vocabulary: Noor never shows a sad face
 * (08 §2.9); "concerned" is a level mouth and a soft downward look, she wants to help.
 * gaze is where the pupils rest, -1…1 on each axis (screen space; y down).
 * move is a one-off body move when the feeling arrives (hop / wobble) or a loop while it lasts (nod).
 */
export type FaceSpec = {
  eyes: 'open' | 'wide' | 'joy' | 'sleepy'
  mouth: 'smile' | 'grin' | 'flat' | 'o' | 'talk'
  gaze: readonly [number, number]
  cheeks: boolean
  move?: 'hop' | 'wobble' | 'nod'
}

export const FACE_OF: Record<Mood, FaceSpec> = {
  idle: { eyes: 'open', mouth: 'smile', gaze: [0, 0], cheeks: true },
  listening: { eyes: 'wide', mouth: 'smile', gaze: [0, 0.2], cheeks: true },
  nodding: { eyes: 'open', mouth: 'smile', gaze: [0, 0.3], cheeks: true, move: 'nod' },
  thinking: { eyes: 'open', mouth: 'flat', gaze: [0.7, -0.9], cheeks: false },
  speaking: { eyes: 'open', mouth: 'talk', gaze: [0, 0], cheeks: false },
  happy: { eyes: 'joy', mouth: 'grin', gaze: [0, 0], cheeks: true, move: 'hop' },
  proud: { eyes: 'joy', mouth: 'grin', gaze: [0, 0], cheeks: true, move: 'hop' },
  concerned: { eyes: 'open', mouth: 'flat', gaze: [0, 0.5], cheeks: false, move: 'wobble' },
  surprised: { eyes: 'wide', mouth: 'o', gaze: [0, -0.3], cheeks: true, move: 'hop' },
  sleepy: { eyes: 'sleepy', mouth: 'smile', gaze: [0, 0.4], cheeks: true },
}

/** Days away after which she greets you sleepy (a welcome back, never a reproach). */
export const SLEEPY_AFTER_DAYS = 3

/** Home greeting: by hour and by whether you came back after a gap (never guilt, only welcome). */
export function greeting(hour: number, daysAway: number | null): { line: string; mood: Mood } {
  const part = hour < 12 ? 'صباح الخير' : hour < 17 ? 'نهارك زين' : 'مساء الخير'
  if (daysAway == null) return { line: `${part}! أنا نور، رفيقتك في التمرين. نبدو بأول جولة؟`, mood: 'happy' }
  if (daysAway >= SLEEPY_AFTER_DAYS) return { line: `${part}، وحشتني! نبدو بدقيقتين؟`, mood: 'sleepy' }
  return { line: `${part}. خطتك اليوم جاهزة.`, mood: 'idle' }
}

/**
 * The body's looping CSS motion while a feeling lasts: a nod while she listens, a slow float otherwise.
 * Still (open mic, or asked to hold a pose) means no loop at all.
 */
export function bodyLoop(mood: Mood, still: boolean): '' | 'mimo-nod' | 'mimo-float' {
  if (still) return ''
  return FACE_OF[mood].move === 'nod' || mood === 'listening' ? 'mimo-nod' : 'mimo-float'
}
