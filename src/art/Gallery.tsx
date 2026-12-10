// DEV ONLY: every scene and sticker on one screen, for design review. Not routed — mount it from a dev-only
// branch (see docs in the lane handoff). Light/dark follow the device; flip the OS theme to check both.
import { useState } from 'react'
import { ALL_ILLO_KINDS, ILLO_KINDS, Illo, illoName } from '../Illo'
import { Backdrop } from './Backdrop'
import { Confetti } from './Confetti'
import { SCENES, SCENE_NAMES, Scene } from './scenes'

export function Gallery() {
  const [burst, setBurst] = useState(0)
  const core = new Set(ILLO_KINDS)
  return (
    <div dir="rtl" className="relative h-dvh overflow-hidden bg-[var(--color-paper)] text-[var(--color-ink)]">
      <Backdrop tone="blue" accent="lilac" />
      <div className="relative z-10 flex h-full flex-col gap-3 p-4">
        <header className="flex items-center justify-between">
          <h1 className="text-xl font-extrabold">معرض الرسومات</h1>
          <button type="button" className="press rounded-full bg-[var(--color-cta)] px-4 py-2 font-bold text-[var(--color-on-cta)]" onClick={() => setBurst(b => b + 1)}>جرّب الاحتفال</button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <h2 className="mb-2 font-bold">المشاهد ({SCENE_NAMES.length})</h2>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))]">
            {SCENE_NAMES.map(n => (
              <figure key={n} className="m-0">
                <Scene name={n} size="100%" />
                <figcaption className="mt-1 text-sm text-[var(--color-muted)]">{SCENES[n].label} · <span dir="ltr">{n}</span></figcaption>
              </figure>
            ))}
          </div>
          <h2 className="mb-2 mt-5 font-bold">الملصقات ({ALL_ILLO_KINDS.length})</h2>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(92px,1fr))]">
            {ALL_ILLO_KINDS.map(k => (
              <div key={k} className="flex flex-col items-center gap-1 rounded-2xl bg-[var(--color-card)] p-2">
                <Illo kind={k} size={64} />
                <span dir="ltr" className="text-xs text-[var(--color-muted)]">{k}{core.has(k) ? '' : ' ✦'}</span>
                <span dir="ltr" className="sr-only">{illoName(k)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      {burst > 0 && <Confetti key={burst} />}
    </div>
  )
}
