// The app frame. Phone: a native-style screen (large title, content, a tab bar at the bottom with the call button raised).
// Laptop: a board (a navigation rail on the side, the screen as one panel). Nothing scrolls: every tab fits one view.
// Short (≤640px tall: a phone on its side gets the rail at ≥768px wide) the rail drops the brand and the pitch so the call button stays on screen.
// Four places (06 §4): اليوم · تمرّن (the 4 doors) · خريطتي · الإعدادات, and «احكي مع إيفا» in the middle — one tap, no choices.
// The 'progress' tab id is kept for App; it is the «خريطتي» place.
import { type ReactNode } from 'react'
import { BookIcon, GearIcon, HomeIcon, MapIcon, PhoneIcon } from '../icons'
// A static ball: the screen's own Companion is the one animated Ava (08 §2.9).
import MimoBall from '../companion/MimoBall'

export type Tab = 'home' | 'practice' | 'progress' | 'settings'
const TABS: { id: Tab; label: string; icon: (c: string) => ReactNode }[] = [
  { id: 'home', label: 'اليوم', icon: c => <HomeIcon className={c} /> },
  { id: 'practice', label: 'تمرّن', icon: c => <BookIcon className={c} /> },
  { id: 'progress', label: 'خريطتي', icon: c => <MapIcon className={c} /> },
  { id: 'settings', label: 'الإعدادات', icon: c => <GearIcon className={c} /> },
]

export function Shell({ tab, onTab, onCall, canCall, children }: { tab: Tab; onTab: (t: Tab) => void; onCall: () => void; canCall: boolean; children: ReactNode }) {
  return (
    <div className="flex h-dvh overflow-hidden md:gap-5 md:p-5 md:short:gap-3 md:short:p-3">
      {/* Laptop: a white rail */}
      <nav aria-label="التنقل" className="hidden w-60 shrink-0 flex-col rounded-[1.75rem] bg-sheet p-4 shadow-[var(--desk-shadow)] short:p-3 md:flex">
        <div className="flex items-center gap-2.5 px-2 pb-6 pt-1 short:hidden">
          <MimoBall size={44} label={null} />
          <div>
            <div className="en text-xl font-semibold leading-tight tracking-tight">SpeakOut</div>
            <div className="text-xs font-medium text-muted">مع إيفا</div>
          </div>
        </div>
        <ul className="space-y-1">
          {TABS.map(t => (
            <li key={t.id}>
              <button onClick={() => onTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}
                className={`press flex h-12 w-full short:h-10 cursor-pointer items-center gap-3 rounded-[.875rem] px-3.5 text-start font-semibold transition-colors ${tab === t.id ? 'bg-act-soft text-act' : 'text-muted hover:bg-card hover:text-ink'}`}>
                {t.icon('size-5')}{t.label}
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-auto rounded-[1.5rem] bg-p-blue p-4 short:p-3">
          <p className="fun text-lg leading-snug short:hidden">نتكلموا شوية؟</p>
          <p className="mt-0.5 text-sm text-muted short:hidden">احكي على أي حاجة، إيفا تسمع</p>
          <button onClick={onCall} disabled={!canCall}
            className="press btn-glow mt-3 flex min-h-11 short:mt-0 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-cta px-4 font-semibold text-on-cta disabled:opacity-45">
            <PhoneIcon className="size-5" /> احكي مع إيفا
          </button>
        </div>
      </nav>

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden md:rounded-[1.75rem]">
        <div className="min-h-0 flex-1 overflow-hidden px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-28 max-md:short:pt-[max(.5rem,env(safe-area-inset-top))] max-md:short:pb-24 md:p-0">{children}</div>
      </main>

      {/* Phone: a floating pill, the current tab in a dark circle, the call in the middle */}
      <nav aria-label="التنقل" className="fixed inset-x-5 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 short:bottom-[max(.5rem,env(safe-area-inset-bottom))] md:hidden">
        <ul className="mx-auto flex h-[4.25rem] short:h-[3.75rem] max-w-md items-center justify-around rounded-full bg-sheet/90 px-2 shadow-[var(--float-shadow)] backdrop-blur-xl">
          {TABS.slice(0, 2).map(t => <TabItem key={t.id} t={t} on={tab === t.id} onClick={() => onTab(t.id)} />)}
          <li>
            <button onClick={onCall} disabled={!canCall} aria-label="احكي مع إيفا" title="احكي مع إيفا"
              className="press btn-glow grid size-[3.25rem] cursor-pointer place-items-center rounded-full bg-cta text-on-cta disabled:opacity-50">
              <PhoneIcon className="size-6" />
            </button>
          </li>
          {TABS.slice(2).map(t => <TabItem key={t.id} t={t} on={tab === t.id} onClick={() => onTab(t.id)} />)}
        </ul>
      </nav>
    </div>
  )
}

function TabItem({ t, on, onClick }: { t: (typeof TABS)[number]; on: boolean; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} aria-current={on ? 'page' : undefined} aria-label={t.label} title={t.label}
        className={`press grid size-[3.25rem] cursor-pointer place-items-center rounded-full transition-colors duration-200 ${on ? 'bg-ink text-sheet' : 'text-muted hover:text-ink'}`}>
        {t.icon('size-6')}
      </button>
    </li>
  )
}

/** A tab's page: a big title like a native app, then the content filling what's left. */
export function Page({ title, sub, right, children, className = '' }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`enter flex h-full flex-col md:rounded-[1.75rem] md:bg-sheet/50 md:p-7 ${className}`}>
      <header className="mb-4 flex shrink-0 items-end justify-between gap-4 short:mb-2 md:mb-6">
        <div className="min-w-0">
          {sub && <p className="text-sm font-medium text-muted short:hidden">{sub}</p>}
          <h1 className="fun text-[2.25rem] leading-[1.1] short:text-[1.75rem] md:text-[2.75rem]">{title}</h1>
        </div>
        {right}
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
