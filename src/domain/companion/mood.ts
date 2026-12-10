// The companion's face: which feeling it shows, decided from what is happening in the conversation,
// and how each feeling is drawn (one table shared by the live Companion and the static MimoBall).
// Pure logic only.

export type Mood =
  | 'idle' | 'listening' | 'nodding' | 'thinking' | 'speaking'
  | 'happy' | 'proud' | 'concerned' | 'surprised' | 'sleepy'
  | 'curious' | 'laughing' | 'wink' | 'encouraging' | 'skeptical' | 'excited'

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
export function callMood(s: { connecting: boolean; agent: number; you: number; sinceYouSpokeMs: number; beat: Beat | null; now: number; agentLine?: string }): Mood {
  if (s.connecting) return 'thinking'
  if (s.beat && s.now - s.beat.at < BEAT_MS[s.beat.kind]) return BEAT_MOOD[s.beat.kind]
  // While she talks, her face follows what she is saying (a question looks curious, praise looks happy…).
  if (s.agent > 0.04) return (s.agentLine && moodFromLine(s.agentLine)) || 'speaking'
  if (s.you > 0.05) return 'listening'
  if (s.sinceYouSpokeMs < 2500) return 'thinking'
  return 'idle'
}

/** Short Arabic words for the screen reader and the caption under the face. */
export const MOOD_AR: Record<Mood, string> = {
  idle: 'تستنى', listening: 'تسمعك', nodding: 'تهزّ في راسها', thinking: 'تفكّر', speaking: 'تتكلم',
  happy: 'فرحانة', proud: 'فخورة بيك', concerned: 'تبي تعاونك', surprised: 'متفاجئة', sleepy: 'نعسانة شوية',
  curious: 'مستغربة وتبي تعرف', laughing: 'تضحك', wink: 'تغمزلك', encouraging: 'تشجعك', skeptical: 'مش مقتنعة', excited: 'متحمسة',
}

// What she is saying → how she looks while saying it. The last sentence counts most (the one being spoken).
// Ordered: the first rule that matches wins. Never a sad face (08 §2.9): bad news is 'concerned' at most.
const LINE_MOODS: [RegExp, Mood][] = [
  [/\b(ha(ha)+|lol|that'?s (so )?funny|hilarious|kidding)\b/i, 'laughing'],
  [/\b(just kidding|between (you and me|us)|our (little )?secret|don'?t tell)\b/i, 'wink'],
  [/\b(wow|whoa|no way|seriously|really\?|unbelievable|i can'?t believe|amazing!)/i, 'surprised'],
  [/\b(let'?s go|can'?t wait|so exciting|exciting|awesome|fantastic|brilliant)\b/i, 'excited'],
  [/\b(well done|great job|good job|excellent|perfect|nailed it|proud of you|impressive|that'?s right|exactly)\b/i, 'proud'],
  [/\b(great|nice|good|lovely|love (it|that)|glad|happy|thanks?|thank you|cool)\b/i, 'happy'],
  [/\b(you can do (it|this)|keep going|try again|one more time|almost|nearly|don'?t worry|you'?ve got this|take your time)\b/i, 'encouraging'],
  [/\b(sorry|unfortunately|oh no|that'?s (hard|tough|sad)|i'?m afraid|difficult)\b/i, 'concerned'],
  [/\b(are you sure|hmm+,? really|i doubt|not so sure|really\?|is that so|prove it)\b/i, 'skeptical'],
  [/\b(hmm+|let me think|i wonder|interesting|well,|maybe|perhaps|i guess)\b/i, 'thinking'],
  [/\?\s*$/, 'curious'],
]

/** The face for a line she is saying, or null for a plain talking face. Pure; looks at the last sentence first. */
export function moodFromLine(text: string): Mood | null {
  const t = text.trim()
  if (!t) return null
  const last = t.split(/(?<=[.!?])\s+/).filter(Boolean).pop() ?? t
  for (const part of [last, t]) for (const [re, m] of LINE_MOODS) if (re.test(part)) return m
  return null
}

/**
 * How a feeling is drawn. There is deliberately no frown in this vocabulary: Ava never shows a sad face
 * (08 §2.9); "concerned" is a level mouth and a soft downward look, she wants to help.
 * gaze is where the pupils rest, -1…1 on each axis (screen space; y down).
 * move is a one-off body move when the feeling arrives (hop / wobble) or a loop while it lasts (nod).
 */
export type FaceSpec = {
  /** open: half-domes · wide: round · joy: happy arcs · sleepy: low domes · squint: thin domes · wink: one arc
   *  · curious: one eye bigger · sparkle: round with a shine */
  eyes: 'open' | 'wide' | 'joy' | 'sleepy' | 'squint' | 'wink' | 'curious' | 'sparkle'
  mouth: 'smile' | 'grin' | 'flat' | 'o' | 'talk' | 'laugh' | 'smirk' | 'small'
  /** Light strokes above the eyes: none · up (both raised) · worried (inner ends up) · focused (inner ends down)
   *  · quirk (one raised) · soft (low, relaxed) */
  brows: 'none' | 'up' | 'worried' | 'focused' | 'quirk' | 'soft'
  gaze: readonly [number, number]
  move?: 'hop' | 'wobble' | 'nod' | 'tilt'
}

export const FACE_OF: Record<Mood, FaceSpec> = {
  idle: { eyes: 'open', mouth: 'smile', brows: 'none', gaze: [0, 0] },
  listening: { eyes: 'wide', mouth: 'small', brows: 'up', gaze: [0, 0.2] },
  nodding: { eyes: 'squint', mouth: 'smile', brows: 'soft', gaze: [0, 0.3], move: 'nod' },
  thinking: { eyes: 'open', mouth: 'flat', brows: 'quirk', gaze: [0.7, -0.9] },
  speaking: { eyes: 'open', mouth: 'talk', brows: 'none', gaze: [0, 0] },
  happy: { eyes: 'joy', mouth: 'grin', brows: 'soft', gaze: [0, 0], move: 'hop' },
  proud: { eyes: 'joy', mouth: 'grin', brows: 'up', gaze: [0, 0], move: 'hop' },
  concerned: { eyes: 'open', mouth: 'flat', brows: 'worried', gaze: [0, 0.5], move: 'wobble' },
  surprised: { eyes: 'wide', mouth: 'o', brows: 'up', gaze: [0, -0.3], move: 'hop' },
  sleepy: { eyes: 'sleepy', mouth: 'smile', brows: 'soft', gaze: [0, 0.4] },
  curious: { eyes: 'curious', mouth: 'small', brows: 'quirk', gaze: [0.4, -0.2], move: 'tilt' },
  laughing: { eyes: 'joy', mouth: 'laugh', brows: 'up', gaze: [0, 0], move: 'hop' },
  wink: { eyes: 'wink', mouth: 'smirk', brows: 'quirk', gaze: [0, 0], move: 'tilt' },
  encouraging: { eyes: 'squint', mouth: 'grin', brows: 'up', gaze: [0, 0], move: 'nod' },
  skeptical: { eyes: 'squint', mouth: 'smirk', brows: 'focused', gaze: [-0.3, 0] },
  excited: { eyes: 'sparkle', mouth: 'laugh', brows: 'up', gaze: [0, -0.2], move: 'hop' },
}

/** Days away after which she greets you sleepy (a welcome back, never a reproach). */
export const SLEEPY_AFTER_DAYS = 3

/** Home greeting: by hour and by whether you came back after a gap (never guilt, only welcome). */
export function greeting(hour: number, daysAway: number | null): { line: string; mood: Mood } {
  const part = hour < 12 ? 'صباح الخير' : hour < 17 ? 'نهارك زين' : 'مساء الخير'
  if (daysAway == null) return { line: `${part}! أنا إيفا، رفيقتك في التمرين. نبدو بأول جولة؟`, mood: 'happy' }
  if (daysAway >= SLEEPY_AFTER_DAYS) return { line: `${part}، وحشتني! نبدو بدقيقتين؟`, mood: 'sleepy' }
  return { line: `${part}. خطتك اليوم جاهزة.`, mood: 'idle' }
}

/**
 * The body's looping CSS motion while a feeling lasts: a nod while she listens, a slow float otherwise.
 * Still (open mic, or asked to hold a pose) means no loop at all.
 */
export function bodyLoop(mood: Mood, still: boolean): '' | 'mimo-nod' | 'mimo-float' {
  if (still) return ''
  const m = FACE_OF[mood].move
  return m === 'nod' || mood === 'listening' ? 'mimo-nod' : 'mimo-float'
}
