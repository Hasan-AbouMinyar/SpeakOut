// «جملك»: every sentence you said, checked on this device by the grammar corrector after a call or a retell.
// How many were right, the kinds of mistakes, the one to work on, and each mistake with a short Arabic reason.
// Nothing leaves the device; when the model can't run here (old phone, data saver) the section simply isn't shown.
import { useEffect, useRef, useState } from 'react'
import { Illo } from '../Illo'
import { checkLines, correctorAble, warmCorrector } from '../lib/corrector'
import { safeGet, safeSet } from '../lib/prefs'
import { TYPE_AR, words } from '../domain/learner/edits'
import { toPractice, type Accuracy } from '../domain/learner/accuracy'
import { recordErrors } from '../lib/db'

const SEEN = 'corrector:loaded'
/** The model was downloaded once already: loading it is local and quick, so it can start with the call. */
export const correctorCached = () => safeGet(SEEN) === '1'

/** Load the corrector at the start of a call, but only when it's already on this device (never a big download mid-call). */
export function warmCorrectorIfCached() {
  if (correctorCached()) void warmCorrector()
}

export type CheckState = { status: 'off' | 'loading' | 'checking' | 'done'; acc: Accuracy | null; done: number; of: number }

/** Check your lines once (the screen's mount). `onResult` runs once with the result (to save it). */
export function useSentenceCheck(lines: readonly string[], enabled: boolean, onResult?: (a: Accuracy) => void): CheckState {
  const [s, setS] = useState<CheckState>({ status: enabled && correctorAble() ? 'loading' : 'off', acc: null, done: 0, of: 0 })
  const cb = useRef(onResult)
  cb.current = onResult
  useEffect(() => {
    if (!enabled || !correctorAble()) return
    let alive = true
    // The first download (~94 MB) can take minutes on a slow line: wait for it, the rest of the screen doesn't.
    checkLines(lines, {
      loadMs: 5 * 60_000,
      onProgress: (done, of) => { if (alive) setS({ status: 'checking', acc: null, done, of }) },
    }).then(acc => {
      if (acc) { safeSet(SEEN, '1'); cb.current?.(acc) }
      if (alive) setS({ status: acc ? 'done' : 'off', acc, done: acc?.checked ?? 0, of: acc?.checked ?? 0 })
    }, () => { if (alive) setS(x => ({ ...x, status: 'off' })) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per screen
  }, [])
  return s
}

/** Arabic text with English inside: each English stretch kept left-to-right, so "I do not swim" never scrambles. */
export function Mixed({ text }: { text: string }) {
  const parts = text.split(/([A-Za-z][A-Za-z0-9 '’/.-]*[A-Za-z0-9)]|[A-Za-z])/)
  return <>{parts.map((p, i) => (i % 2 ? <bdi key={i} dir="ltr" lang="en" className="en">{p}</bdi> : p))}</>
}

/** The sentence with `part` marked (the words that change), or plain when it can't be found word for word. */
export function Marked({ text, part, as: Tag }: { text: string; part: string; as: 'del' | 'ins' }) {
  const want = words(part)
  if (!want.length) return <>{text}</>
  const tokens = text.split(/(\s+)/)
  const plain = tokens.map(t => words(t).join(' '))
  for (let i = 0; i < tokens.length; i++) {
    const got: string[] = []
    let j = i
    while (j < tokens.length && got.length < want.length) { if (plain[j]) got.push(...plain[j].split(' ')); j++ }
    if (got.join(' ') === want.join(' ') && plain[i]) {
      return <>{tokens.slice(0, i).join('')}<Tag className={Tag === 'del' ? 'rounded bg-p-peach px-0.5 decoration-ink/50' : 'rounded bg-p-mint px-0.5 font-semibold no-underline'}>{tokens.slice(i, j).join('')}</Tag>{tokens.slice(j).join('')}</>
    }
  }
  return <>{text}</>
}

export function SentenceCheck({ check: { status, acc, done, of } }: { check: CheckState }) {
  if (status === 'off') return null
  if (status !== 'done' || !acc) {
    return (
      <section aria-labelledby="sentence-check-h" aria-busy="true">
        <h3 id="sentence-check-h" className="mb-1.5 flex items-center gap-1.5 text-sm font-bold"><Illo kind="check" size={24} />جملك</h3>
        <p role="status" className="text-sm text-muted">
          {status === 'loading'
            ? (correctorCached() ? 'المصحّح يجهز…' : 'المصحّح يتحمّل أول مرة (حوالي ٩٤ ميغا)، بعدها يخدم من غير نت…')
            : <>نراجع في جملك على جهازك… <span className="num">{done}</span>/<span className="num">{of}</span></>}
        </p>
      </section>
    )
  }
  const pct = Math.round((acc.clean / Math.max(acc.checked, 1)) * 100)
  const practice = toPractice(acc).length
  const focus = acc.focus ? acc.items.find(i => i.edits.some(e => e.type === acc.focus)) : null
  return (
    <section aria-labelledby="sentence-check-h">
      <h3 id="sentence-check-h" className="mb-1.5 flex items-center gap-1.5 text-sm font-bold"><Illo kind="check" size={24} />جملك</h3>
      <p className="text-sm">
        <span className="num font-bold">{acc.clean}</span> من <span className="num">{acc.checked}</span> جملة بدون أخطاء
        <span className="text-muted"> · <span className="num">{pct}٪</span></span>
      </p>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full rounded-full bg-act" style={{ width: `${pct}%` }} />
      </div>
      {acc.byType.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="أنواع الأخطاء">
          {acc.byType.slice(0, 5).map(t => (
            <li key={t.type} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${t.type === acc.focus ? 'bg-act text-on-cta' : 'bg-sheet ring-1 ring-line'}`}>
              {t.ar} <span className="num">×{t.count}</span>
            </li>
          ))}
        </ul>
      )}
      {acc.focus && focus && (
        <p className="mt-2.5 rounded-[1rem] bg-p-sky px-3 py-2 text-sm">
          <b>ركّز على {TYPE_AR[acc.focus]}:</b> <Mixed text={focus.edits.find(e => e.type === acc.focus)?.whyAr ?? ''} />
        </p>
      )}
      {acc.items.length > 0 ? (
        <ul className="mt-2.5 space-y-1.5">
          {acc.items.slice(0, 5).map(it => (
            <li key={it.said} className="rounded-[1rem] bg-card px-3 py-2 ring-1 ring-line">
              <p className="en text-sm text-muted" dir="ltr" lang="en"><Marked text={it.said} part={it.main.from} as="del" /></p>
              <p className="en text-sm" dir="ltr" lang="en"><Marked text={it.better} part={it.main.to} as="ins" /></p>
              <p className="mt-1 text-xs"><b className="text-act">{TYPE_AR[it.main.type]}:</b> <Mixed text={it.main.whyAr} /></p>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm">ما لقيناش أخطاء في جملك. ممتاز!</p>}
      {acc.items.length > 5 && <p className="mt-1.5 text-xs text-muted">وفيه <span className="num">{acc.items.length - 5}</span> ثانيات في خريطة أخطائك.</p>}
      {practice > 0 && (
        <p className="mt-2.5 flex items-center gap-2 rounded-[1rem] bg-act-soft/60 px-3 py-2 text-sm">
          <Illo kind="loop" size={22} />
          <span>{practice === 1 ? 'غلطة وحدة انضافت' : <>أهم <span className="num">{practice}</span> أخطاء انضافوا</>} لمراجعتك في «صلّح جملتك»: ترجعلك الجملة وتقولها صح.</span>
        </p>
      )}
      <p className="mt-2 text-[.7rem] text-muted">تتحلل على جهازك، من غير نت. المصحّح يقدر يغلط أحياناً.</p>
    </section>
  )
}

/** The section with its own check (a retell): its mistakes still become «صلّح جملتك» cards. */
export function SentenceCheckFor({ lines }: { lines: readonly string[] }) {
  return <SentenceCheck check={useSentenceCheck(lines, lines.some(l => l.trim()), acc => { void recordErrors(toPractice(acc)).catch(() => {}) })} />
}
