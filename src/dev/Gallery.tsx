// Dev-only component gallery (Phase 2 gate, 09-roadmap-v2): every shared piece at the five sizes, light and dark.
// Open /?gallery in dev. Each size is a real iframe (/?gallery=<id>&frame), so media queries and h-dvh behave as on a device.
// Dark mode follows the OS (index.css uses prefers-color-scheme): flip it in DevTools › Rendering, or in Playwright.
// Lanes add their components to SECTIONS below; this file is never in the production bundle (App.tsx gates it on DEV).
import { useState, type ReactNode } from 'react'
import MimoBall from '../companion/MimoBall'
import { ALL_ILLO_KINDS, Illo } from '../Illo'
import { MOOD_AR, type Mood } from '../domain/companion/mood'
import { StrandRing } from '../ui/StrandRing'

type Section = { id: string; title: string; render: () => ReactNode }

/** The five sizes of the gate: small phone, phone, tablet, laptop, desktop. */
export const SIZES = [
  { name: 'phone S', w: 360, h: 640 },
  { name: 'phone', w: 390, h: 844 },
  { name: 'tablet', w: 768, h: 1024 },
  { name: 'laptop', w: 1280, h: 800 },
  { name: 'desktop', w: 1440, h: 900 },
] as const

const SECTIONS: Section[] = [
  {
    id: 'mimo', title: 'MimoBall — كل الأمزجة',
    render: () => (
      <div className="flex flex-wrap gap-4">
        {(Object.keys(MOOD_AR) as Mood[]).map(m => <MimoBall key={m} face={m} size={72} />)}
      </div>
    ),
  },
  {
    id: 'strands', title: 'StrandRing — حلقة الخيوط',
    render: () => <StrandRing minutes={{ input: 12, output: 6, focus: 9, fluency: 2 }} legend />,
  },
  {
    id: 'stickers', title: 'Illo — الملصقات',
    render: () => (
      <div className="flex flex-wrap gap-3">
        {ALL_ILLO_KINDS.map(k => <Illo key={k} kind={k} size={56} />)}
      </div>
    ),
  },
]

export default function Gallery() {
  const q = new URLSearchParams(location.search)
  const only = SECTIONS.find(s => s.id === q.get('gallery'))
  if (only && q.has('frame')) {
    return <main dir="rtl" className="h-dvh overflow-auto bg-sheet p-4">{only.render()}</main>
  }
  return <Index sections={only ? [only] : SECTIONS} />
}

function Index({ sections }: { sections: Section[] }) {
  const [size, setSize] = useState<number | null>(null) // null: all five
  const shown = size === null ? SIZES : [SIZES[size]]
  return (
    <main dir="rtl" className="h-dvh overflow-auto bg-sheet p-4">
      <header className="sticky top-0 z-10 mb-4 flex flex-wrap items-center gap-2 bg-sheet py-2">
        <h1 className="me-auto text-lg font-bold">معرض المكوّنات</h1>
        <div role="radiogroup" aria-label="الحجم" className="flex flex-wrap gap-1">
          {[null, 0, 1, 2, 3, 4].map(i => (
            <button key={String(i)} role="radio" aria-checked={size === i} onClick={() => setSize(i)}
              className={`rounded-full px-3 py-1 text-sm ${size === i ? 'bg-cta text-on-cta' : 'bg-p-blue/40'}`}>
              {i === null ? 'الكل' : <span className="en">{SIZES[i].name}</span>}
            </button>
          ))}
        </div>
      </header>
      {sections.map(s => (
        <section key={s.id} aria-labelledby={`g-${s.id}`} className="mb-8">
          <h2 id={`g-${s.id}`} className="mb-2 font-semibold"><a href={`?gallery=${s.id}`}>{s.title}</a></h2>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {shown.map(z => (
              <figure key={z.name} className="shrink-0">
                <figcaption className="en mb-1 text-xs opacity-70">{z.name} · {z.w}×{z.h}</figcaption>
                <iframe title={`${s.title} ${z.name}`} src={`?gallery=${s.id}&frame`} width={z.w} height={z.h}
                  loading="lazy" className="rounded-xl border border-black/10 bg-white" style={{ zoom: size === null ? 0.4 : 1 }} />
              </figure>
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}
