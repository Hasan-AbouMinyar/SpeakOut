// Your sentence melody (ink) over the native speaker's (blue, dashed), word by word.
// Both are in semitones around each speaker's own voice, so a deep and a high voice compare fairly.
import { useEffect, useRef } from 'react'
import type { ProsodyResult } from '../domain/pronunciation/prosody'

const POINTS = 12
const ARROW = { rise: '↗', fall: '↘', flat: '→' } as const
const ENDING_AR = { rise: 'طالع', fall: 'نازل', flat: 'مستوي' } as const

function line(m: number[], x: (i: number) => number, y: (v: number) => number) {
  let d = '', pen = false
  m.forEach((v, i) => {
    if (!Number.isFinite(v)) { pen = false; return }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)} `
    pen = true
  })
  return d
}

export function MelodyChart({ r, words }: { r: ProsodyResult; words: string[] }) {
  const W = 640, H = 150, pad = 10
  const n = r.you.length
  const all = [...r.you, ...r.native].filter(Number.isFinite)
  const lo = Math.min(-6, ...all), hi = Math.max(6, ...all)
  const x = (i: number) => pad + ((W - 2 * pad) * (i + 0.5)) / n
  const y = (v: number) => H - pad - ((H - 2 * pad) * (v - lo)) / (hi - lo)
  const pct = Math.round(r.score * 100)
  return (
    <div className="pop mt-6 w-full rounded-[1.25rem] border border-line bg-card p-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-semibold">لحن الجملة</span>
        <span className={`num font-bold ${pct >= 70 ? 'text-hit' : pct >= 50 ? 'text-ambush' : 'text-miss'}`}>{pct}%</span>
        <span className="text-sm text-muted">
          <span className="inline-block w-5 border-t-2 border-ink align-middle" /> أنت
          <span className="ms-3 inline-block w-5 border-t-2 border-dashed border-listen align-middle" /> المتحدث الأصلي
        </span>
      </div>
      <div dir="ltr"><svg viewBox={`0 0 ${W} ${H + 22}`} className="mt-2 w-full" role="img" aria-label="مقارنة لحن الجملة">
        {words.map((_, k) => k > 0 && <line key={k} x1={x(k * POINTS) - (W - 2 * pad) / n / 2} x2={x(k * POINTS) - (W - 2 * pad) / n / 2} y1={pad} y2={H - pad} stroke="var(--color-line)" />)}
        <path d={line(r.native, x, y)} fill="none" stroke="var(--color-listen)" strokeWidth={2.5} strokeDasharray="6 5" strokeLinecap="round" />
        <path d={line(r.you, x, y)} fill="none" stroke="var(--color-ink)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        {r.pauses.map(p => <circle key={p.afterWord} cx={x((p.afterWord + 1) * POINTS) - (W - 2 * pad) / n / 2} cy={H - pad} r={5} fill="var(--color-ambush)" />)}
        {words.map((w, k) => <text key={k} x={x(k * POINTS + POINTS / 2 - 0.5)} y={H + 16} textAnchor="middle" fontSize={14} fill="var(--color-muted)" className="en">{w}</text>)}
      </svg></div>
      <ul className="mt-2 space-y-1 text-sm">
        <li>
          آخر الجملة: أنت <b>{ENDING_AR[r.ending.you]} {ARROW[r.ending.you]}</b>، الأصلي <b>{ENDING_AR[r.ending.native]} {ARROW[r.ending.native]}</b>
          {r.ending.ok ? <span className="text-hit"> — مضبوط</span> : <span className="text-miss"> — {r.ending.native === 'rise' ? 'هذا سؤال: ارفع صوتك في الآخر' : 'نزّل صوتك في آخر الجملة الخبرية'}</span>}
        </li>
        {r.correlation < 0.3 && <li>صوتك مستوي واجد: الإنجليزي يطلع وينزل على الكلمات المهمة — قلّد الخط الأزرق.</li>}
        {r.pauses.length > 0 && <li><span className="text-ambush">وقفت</span> بعد {r.pauses.map(p => <span key={p.afterWord} className="en font-semibold"> {words[p.afterWord]} </span>)} — الأصلي ما وقفش هنا. اربط الكلمات.</li>}
        {r.pace > 1.6 && <li>سرعتك أبطأ من الأصلي بـ {r.pace.toFixed(1)}×. عادي في البداية — حاول تقرب.</li>}
      </ul>
    </div>
  )
}

// ---------- Syllable melody: stress + pitch, model vs learner ----------
// For one word or a short phrase. Stressed syllables are big; the model line is dashed violet (what you hear),
// the learner line is ink. Pitch arrays are Hz samples evenly spread over the utterance (e.g. from pitchy; 0/NaN = unvoiced).
// With no model pitch the model line is drawn from the stress pattern (stressed = high, then the sentence ending).

export type Syllable = { text: string; stress: 0 | 1 | 2 } // 2 = main stress, 1 = secondary
export type Ending = 'rise' | 'fall' | 'flat'

const PER_SYL = 6

/** Hz → semitones around the speaker's own median; unvoiced → NaN. */
export function toSemitones(hz: readonly number[]): number[] {
  const voiced = hz.filter(f => Number.isFinite(f) && f > 0).sort((a, b) => a - b)
  if (!voiced.length) return hz.map(() => NaN)
  const med = voiced[Math.floor(voiced.length / 2)]
  return hz.map(f => (Number.isFinite(f) && f > 0 ? 12 * Math.log2(f / med) : NaN))
}

/** Average into n points (NaN-aware); an empty window stays NaN. */
export function resample(v: readonly number[], n: number): number[] {
  if (!v.length || n <= 0) return Array(Math.max(0, n)).fill(NaN)
  return Array.from({ length: n }, (_, k) => {
    const a = Math.floor((k * v.length) / n), b = Math.max(a + 1, Math.floor(((k + 1) * v.length) / n))
    const w = v.slice(a, b).filter(Number.isFinite)
    return w.length ? w.reduce((s, x) => s + x, 0) / w.length : NaN
  })
}

/** A model contour (semitones, PER_SYL points per syllable) from stress alone. */
export function stressContour(syl: readonly Syllable[], ending: Ending = 'fall'): number[] {
  const target = syl.map(s => (s.stress === 2 ? 4 : s.stress === 1 ? 1.5 : -1))
  const n = syl.length * PER_SYL
  const out = Array.from({ length: n }, (_, k) => {
    const pos = (k + 0.5) / PER_SYL - 0.5, i = Math.max(0, Math.min(syl.length - 1, Math.floor(pos))), j = Math.min(syl.length - 1, i + 1)
    const t = Math.max(0, Math.min(1, pos - i))
    return target[i] + (target[j] - target[i]) * t
  })
  if (ending !== 'flat') {
    const tail = Math.min(n, PER_SYL)
    for (let k = 0; k < tail; k++) out[n - tail + k] += (ending === 'rise' ? 7 : -5) * ((k + 1) / tail)
  }
  return out
}

/** Which way the voice goes at the end: the last point against the lowest / highest point of the last third. */
export function endingOf(c: readonly number[]): Ending {
  const v = c.slice(Math.floor((c.length * 2) / 3)).filter(Number.isFinite)
  if (v.length < 2) return 'flat'
  const end = v[v.length - 1], up = end - Math.min(...v), down = Math.max(...v) - end
  if (Math.max(up, down) <= 1.5) return 'flat'
  return up > down ? 'rise' : 'fall'
}

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function SyllableMelody({ syllables, model, learner, ending = 'fall', className = '' }: {
  syllables: Syllable[]
  model?: readonly number[] // Hz samples of the model voice
  learner?: readonly number[] // Hz samples of the learner
  ending?: Ending // used only when there is no model pitch
  className?: string
}) {
  const n = Math.max(1, syllables.length) * PER_SYL
  const m = model?.length ? resample(toSemitones(model), n) : stressContour(syllables, ending)
  const you = learner?.length ? resample(toSemitones(learner), n) : null
  const W = 320, H = 120, pad = 12
  const all = [...m, ...(you ?? [])].filter(Number.isFinite)
  const lo = Math.min(-6, ...all), hi = Math.max(6, ...all)
  const x = (i: number) => pad + ((W - 2 * pad) * (i + 0.5)) / n
  const y = (v: number) => H - pad - ((H - 2 * pad) * (v - lo)) / (hi - lo)
  const sw = (W - 2 * pad) / Math.max(1, syllables.length)
  const youRef = useRef<SVGPathElement>(null)
  const youKey = learner?.length ? learner.length + ':' + learner[0] : ''
  useEffect(() => {
    const el = youRef.current
    if (!el || reduced() || typeof el.animate !== 'function') return
    el.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 700, easing: 'ease-out' })
  }, [youKey])
  const mEnd = endingOf(m), yEnd = you ? endingOf(you) : null
  return (
    <figure className={`fun-card bg-p-lilac ${className}`}>
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold">لحن الكلمة</span>
        <span><span className="inline-block w-5 border-t-2 border-dashed border-listen align-middle" /> الصح</span>
        {you && <span><span className="inline-block w-5 border-t-2 border-ink align-middle" /> أنت</span>}
      </figcaption>
      <div dir="ltr">
        <svg viewBox={`0 0 ${W} ${H + 28}`} className="mt-1 w-full" role="img"
          aria-label={`النبر على ${syllables.filter(s => s.stress === 2).map(s => s.text).join(' ') || '—'}`}>
          {syllables.map((s, k) => s.stress > 0 && (
            <rect key={`b${k}`} x={pad + k * sw + 2} y={pad} width={sw - 4} height={H - 2 * pad} rx={10}
              fill="var(--color-card)" fillOpacity={s.stress === 2 ? 0.75 : 0.4} />
          ))}
          <path d={line(m, x, y)} fill="none" stroke="var(--color-listen)" strokeWidth={3} strokeDasharray="6 5" strokeLinecap="round" />
          {you && <path ref={youRef} d={line(you, x, y)} pathLength={1} strokeDasharray="1 0" fill="none" stroke="var(--color-ink)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />}
          {syllables.map((s, k) => (
            <text key={k} x={pad + (k + 0.5) * sw} y={H + 20} textAnchor="middle" className="en"
              fontSize={s.stress === 2 ? 20 : s.stress === 1 ? 16 : 14} fontWeight={s.stress === 2 ? 800 : 500}
              fill={s.stress === 2 ? 'var(--color-ink)' : 'var(--color-muted)'}>{s.text}</text>
          ))}
        </svg>
      </div>
      {yEnd && (
        <p className="text-sm">
          الآخر: الصح <b>{ENDING_AR[mEnd]} {ARROW[mEnd]}</b>، أنت <b>{ENDING_AR[yEnd]} {ARROW[yEnd]}</b>
          {yEnd === mEnd ? <span className="text-hit"> — مضبوط</span> : <span className="text-ambush"> — قلّد الخط المنقّط</span>}
        </p>
      )}
    </figure>
  )
}
