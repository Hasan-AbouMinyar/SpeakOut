// Adaptive roleplay agents: unscripted scenes whose voice, accent, speed and pressure adapt to you,
// and that keep slipping your own weak points (target phrases, past mistakes) back into the conversation.

export type Pressure = 1 | 2 | 3
export type ScenarioId = 'interview' | 'negotiation' | 'meeting' | 'debate' | 'daily' | 'pitch'

export type Scenario = {
  id: ScenarioId
  titleAr: string
  descAr: string
  role: string // who the agent plays (English, for the model)
  goal: string // what the learner must achieve in the scene
  voice: string
  accent: 'en-US' | 'en-GB' | 'en-AU' | 'en-IN'
}

export const SCENARIOS: Scenario[] = [
  { id: 'interview', titleAr: 'مقابلة عمل تقنية', descAr: 'مدير توظيف صعب يسألك عن خبرتك ويضغط على كل إجابة.', role: 'a sharp hiring manager at a fast-growing tech company interviewing the learner for a mid-level role', goal: 'convince you they are the right hire, with concrete examples', voice: 'Alnilam', accent: 'en-US' },
  { id: 'negotiation', titleAr: 'مفاوضة على راتب أو صفقة', descAr: 'الطرف الثاني يبي يدفع أقل. لازم تدافع عن قيمتك بأدب.', role: 'a tough but fair client/employer negotiating price, salary or scope', goal: 'reach a deal they are happy with without giving everything away', voice: 'Algieba', accent: 'en-GB' },
  { id: 'meeting', titleAr: 'اجتماع فريق', descAr: 'زملاء يناقشوا مشكلة في المشروع. قول رأيك وقاطع بأدب.', role: 'a project lead running a team meeting about a delayed launch; you voice two colleagues as well (say their names)', goal: 'propose a clear plan and defend it', voice: 'Kore', accent: 'en-GB' },
  { id: 'debate', titleAr: 'مناظرة', descAr: 'رأي مستفز، وخصم ذكي يرد على كل حجة.', role: 'a witty debate opponent who takes the opposite side of a modern, slightly provocative topic you choose', goal: 'hold their position with reasons and examples', voice: 'Puck', accent: 'en-AU' },
  { id: 'pitch', titleAr: 'عرض فكرة لمستثمر', descAr: 'عندك دقيقتين تقنع مستثمر مستعجل.', role: 'an impatient investor hearing a startup pitch, interrupting with hard questions about market and money', goal: 'pitch an idea clearly and survive the questions', voice: 'Charon', accent: 'en-US' },
  { id: 'daily', titleAr: 'موقف يومي', descAr: 'مقهى، مطار، دكتور، جيران… مواقف حقيقية بسرعة طبيعية.', role: 'a friendly but busy local in an everyday situation (café, airport desk, pharmacy, neighbour) — pick one and set the scene', goal: 'get what they need and make small talk', voice: 'Achird', accent: 'en-IN' },
]

export type LearnerContext = {
  level: string
  interests: string
  targets: string[] // phrases you must use (passive → active)
  pastMistakes: { said: string; better: string }[]
  weakWords: string[]
}

const PRESSURE: Record<Pressure, string> = {
  1: 'PRESSURE 1 (warm-up): speak a little slower than normal, use common words, give the learner time, ask one clear question at a time, never interrupt.',
  2: 'PRESSURE 2 (real): natural native speed and idioms, ask follow-up "why/how exactly" questions, challenge vague answers, occasionally cut in politely if they ramble.',
  3: 'PRESSURE 3 (high stakes): fast, natural, idiomatic; interrupt when answers drift, push back hard, introduce a surprising complication, ask two-part questions. Stay realistic, never rude.',
}

/** The agent's full instruction: role, pressure, the learner's level and weak points, and the rules of the game. */
export function buildInstruction(s: Scenario, p: Pressure, l: LearnerContext) {
  return [
    `You are ${s.role}. This is a live spoken roleplay with an English learner (Libyan Arabic speaker, about ${l.level}, aiming for C1–C2). The learner's goal: ${s.goal}.`,
    l.interests ? `The learner is into: ${l.interests}. Use these to make the scene feel personal.` : '',
    PRESSURE[p],
    'RULES:',
    '- Stay in character. Spoken style: short turns (1–3 sentences), contractions, natural fillers only where a native would use them.',
    '- Never lecture or explain grammar aloud. When the learner makes a mistake, keep the flow and naturally recast the correct form in your reply (e.g. they say "I am work here since 2020", you say "Oh, you\'ve been working there since 2020? ...").',
    '- ALWAYS answer aloud in character FIRST. A tool call never replaces your spoken reply.',
    '- In the SAME turn, also call note_feedback for each clear mistake or unnatural/literal-translation phrasing from their last turn (why_ar: one short Arabic sentence). Do not call it for tiny slips.',
    '- If they are silent or stuck for a while, help with a short prompt or two options, then continue.',
    l.targets.length ? `- TARGET PHRASES the learner is practising: ${l.targets.map(t => `"${t}"`).join(', ')}. Steer the conversation so each one is natural to use. When they use one correctly, call target_used.` : '',
    l.pastMistakes.length ? `- Past mistakes to test again (create moments where they need these forms): ${l.pastMistakes.slice(0, 5).map(m => `"${m.said}" → "${m.better}"`).join('; ')}.` : '',
    l.weakWords.length ? `- Words they struggle to pronounce; use some in your questions so they repeat them: ${l.weakWords.slice(0, 8).join(', ')}.` : '',
    '- Begin by setting the scene in one or two sentences and asking your first question.',
  ].filter(Boolean).join('\n')
}

export type TurnSignal = { words: number; feedbacks: number; fillers: number; seconds: number }

/**
 * The Pressure Dial: after each of your turns, decide if the scene should get harder or easier.
 * Two strong turns in a row (long enough, clean, few fillers) → up. Two struggling turns → down.
 */
export function nextPressure(current: Pressure, recent: TurnSignal[]): Pressure {
  const last = recent.slice(-2)
  if (last.length < 2) return current
  const strong = (t: TurnSignal) => t.words >= 15 && t.feedbacks === 0 && t.fillers / Math.max(t.words, 1) < 0.05
  const weak = (t: TurnSignal) => t.words < 6 || t.feedbacks >= 2 || t.fillers / Math.max(t.words, 1) > 0.15
  if (last.every(strong) && current < 3) return (current + 1) as Pressure
  if (last.every(weak) && current > 1) return (current - 1) as Pressure
  return current
}
