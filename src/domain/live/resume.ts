// Gemini Live session resumption (ADR-003). A Live connection lives ~10 min and can drop any time;
// the server keeps sending resumption handles, and one handle lets a NEW connection continue the
// SAME conversation. Pure rules only: the adapter owns the sockets.

/** Handles are opaque server tokens: bounded, printable ASCII without spaces. */
const HANDLE = /^[\x21-\x7e]{1,4096}$/

/** Most resumes in one call: a 12-min call crosses ~1 goAway; more means the resume keeps failing (each one costs a token). */
export const MAX_RESUMES = 3

/** Server-side guard for a handle sent back by the browser. */
export function cleanHandle(h: unknown): string | undefined {
  return typeof h === 'string' && HANDLE.test(h) ? h : undefined
}

/** Keep the newest handle the server says is resumable; a non-resumable update keeps the last good one. */
export function nextHandle(prev: string | null, u: { newHandle?: string; resumable?: boolean } | undefined): string | null {
  return u?.resumable && u.newHandle ? u.newHandle : prev
}

/** One reconnect attempt per drop, only with a handle, never after the learner hung up, and a bounded number per call. */
export function canResume(s: { handle: string | null; retrying: boolean; hungUp: boolean; resumes?: number }): boolean {
  return !!s.handle && !s.retrying && !s.hungUp && (s.resumes ?? 0) < MAX_RESUMES
}
