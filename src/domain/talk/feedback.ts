// One silent correction, the same shape from both engines (06 §6.1.4): Live's note_feedback tool call and
// chain-talk's `feedback[]` both go through feedbackFrom(), so the review cannot tell which engine ran.
import type { Feedback, Severity } from '../../ports/speech'

export const FEEDBACK_KINDS = ['grammar', 'word', 'phrasing', 'calque', 'collocation', 'pronunciation'] as const

/** 1–3; anything else (missing, "2", 7) is read as a number and clamped. Unknown → 2 (noticeable). */
export function severityOf(v: unknown): Severity {
  const n = Math.round(Number(v))
  return (Number.isFinite(n) && n > 0 ? Math.min(3, Math.max(1, n)) : 2) as Severity
}

const text = (v: unknown, max = 200) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** A Feedback from loose model output, or null when `said`/`better` are missing or the same. */
export function feedbackFrom(raw: Record<string, unknown> | null | undefined, at: number): Feedback | null {
  if (!raw) return null
  const said = text(raw.said), better = text(raw.better)
  if (!said || !better || said.toLowerCase() === better.toLowerCase()) return null
  const kind = text(raw.kind, 20)
  return {
    kind: (FEEDBACK_KINDS as readonly string[]).includes(kind) ? kind : 'phrasing',
    said, better,
    why_ar: text(raw.why_ar, 160),
    severity: severityOf(raw.severity),
    at,
  }
}
