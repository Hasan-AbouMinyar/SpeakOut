// Word matching between a target text and what the recognizer heard.

export const norm = (w: string) =>
  w.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9']/g, '').replace(/^'+|'+$/g, '')

export const toWords = (s: string) => s.split(/\s+/).map(norm).filter(Boolean)

function lev(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

export function similar(a: string, b: string) {
  if (a === b) return true
  const A = a.replace(/'/g, ''), B = b.replace(/'/g, '')
  if (A === B) return true
  if (A.length >= 4 && B.length >= 4 && lev(A, B) <= 1) return true
  return false
}

/** For each target word: was it heard, in order? Greedy, tolerant of a few extra spoken words. */
export function align(target: string[], spoken: string[]): boolean[] {
  const res: boolean[] = []
  let j = 0
  for (const t of target) {
    let found = -1
    for (let k = j; k < Math.min(spoken.length, j + 5); k++) {
      if (similar(t, spoken[k])) { found = k; break }
    }
    if (found >= 0) { res.push(true); j = found + 1 } else res.push(false)
  }
  return res
}

export const coverage = (target: string[], spoken: string[]) => {
  if (!target.length) return 1
  return align(target, spoken).filter(Boolean).length / target.length
}

/** Did the speaker say this phrase (≥75% of its words, close together) anywhere? */
export function phraseUsed(phrase: string, transcript: string) {
  const p = toWords(phrase.replace(/\[\[|\]\]/g, ''))
  const t = toWords(transcript)
  if (!p.length) return false
  for (let i = 0; i < t.length; i++) {
    const win = t.slice(i, i + p.length + 3)
    if (similar(p[0], t[i]) || similar(p[1] ?? '', t[i])) {
      if (coverage(p, win) >= 0.75) return true
    }
  }
  return false
}

export const FILLERS = new Set(['um', 'uh', 'erm', 'er', 'hmm', 'ah', 'uhm', 'mm', 'eh', 'umm'])

// Words an intermediate speaker leans on instead of a precise expression.
export const CRUTCHES = ['good', 'bad', 'very', 'thing', 'things', 'stuff', 'problem', 'big', 'nice', 'really', 'lot', 'like', 'think', 'important', 'make', 'get']

export function crutchHits(transcript: string) {
  const counts: Record<string, number> = {}
  for (const w of toWords(transcript)) if (CRUTCHES.includes(w)) counts[w] = (counts[w] || 0) + 1
  return counts
}

/** Mirror lines mark key phrases as [[phrase]]. Split a line into plain text and phrase pieces. */
export function splitMarked(line: string): { text: string; phrase: boolean }[] {
  const out: { text: string; phrase: boolean }[] = []
  const re = /\[\[(.+?)\]\]/g
  let last = 0, m: RegExpExecArray | null
  while ((m = re.exec(line))) {
    if (m.index > last) out.push({ text: line.slice(last, m.index), phrase: false })
    out.push({ text: m[1], phrase: true })
    last = m.index + m[0].length
  }
  if (last < line.length) out.push({ text: line.slice(last), phrase: false })
  return out
}

export const stripMarks = (line: string) => line.replace(/\[\[|\]\]/g, '')
