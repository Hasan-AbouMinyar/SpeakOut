// A slip is not forgetting (ADR-007): one wrong, missing, extra or swapped letter is a typo,
// counted on its own and never graded "again" on the word's memory card.

/** true when b is a at most one edit away (insert, delete, substitute, or swap two neighbours). Linear time. */
export function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true
  const la = a.length, lb = b.length
  if (Math.abs(la - lb) > 1) return false
  let i = 0
  while (i < la && i < lb && a[i] === b[i]) i++
  if (la === lb) {
    // substitute (rest equal) or swap of neighbours
    if (a.slice(i + 1) === b.slice(i + 1)) return true
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}

/** What you typed for a word was a typo, not a gap in memory. An empty answer is never a slip. */
export const isSlip = (target: string, typed: string | undefined) =>
  !!typed && typed.toLowerCase() !== target.toLowerCase() && withinOneEdit(target.toLowerCase(), typed.toLowerCase())
