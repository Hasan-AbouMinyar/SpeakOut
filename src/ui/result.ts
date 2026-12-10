// Pure rules of the ResultFrame stats row (08 §2.7, 05 §9): only what was measured in THIS session, at most three,
// fluency compared with the median of the last 4 sessions — up (↑) or level (≈), never red, never "down".

export type Trend = 'up' | 'flat'

export const median = (xs: readonly number[]): number | null => {
  const v = xs.filter(Number.isFinite).slice().sort((a, b) => a - b)
  if (!v.length) return null
  const m = v.length >> 1
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

/** A clear gain over the recent median (3% dead band so noise reads as ≈). No history → no comparison. */
export function trendOf(now: number, recent: readonly number[]): Trend | null {
  const m = median(recent.slice(-4))
  if (m == null || m <= 0) return null
  return now > m * 1.03 ? 'up' : 'flat'
}

export type StatIn = {
  /** Session days this week (the weekly rhythm is 4). */
  days?: number
  /** Words per minute and mean length of run, this session, plus the same numbers from earlier sessions (oldest first). */
  fluency?: { wpm: number; mlr: number; recentWpm?: readonly number[]; recentMlr?: readonly number[] }
  /** Clarity 0–1 (sounds sessions only). */
  clarity?: number
}

export type ResultStat =
  | { kind: 'days'; label: string; value: number; of: 4 }
  | { kind: 'wpm' | 'mlr'; label: string; value: number; unit: string; trend: Trend | null }
  | { kind: 'clarity'; label: string; value: number; unit: '%' }

/** The stats row: in a fixed order, measured values only, capped at three. */
export function resultStats(s: StatIn): ResultStat[] {
  const out: ResultStat[] = []
  if (s.days != null && s.days >= 0) out.push({ kind: 'days', label: 'أيام هذا الأسبوع', value: Math.min(4, Math.round(s.days)), of: 4 })
  if (s.fluency && s.fluency.wpm > 0) {
    out.push({ kind: 'wpm', label: 'سرعتك', value: Math.round(s.fluency.wpm), unit: 'كلمة/دقيقة', trend: trendOf(s.fluency.wpm, s.fluency.recentWpm ?? []) })
    if (s.fluency.mlr > 0) out.push({ kind: 'mlr', label: 'طول الجملة', value: Math.round(s.fluency.mlr * 10) / 10, unit: 'كلمة', trend: trendOf(s.fluency.mlr, s.fluency.recentMlr ?? []) })
  }
  if (s.clarity != null && s.clarity >= 0) out.push({ kind: 'clarity', label: 'الوضوح', value: Math.round(Math.min(1, s.clarity) * 100), unit: '%' })
  return out.slice(0, 3)
}

/** «تقدر تقول توا…»: two pieces at most, no repeats, no blanks. */
export const canSayChips = (pieces: readonly string[] = []) => [...new Set(pieces.map(p => p.trim()).filter(Boolean))].slice(0, 2)
