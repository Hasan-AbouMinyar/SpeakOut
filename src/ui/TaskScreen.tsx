// The one frame of every task (08 §2.1, ADR-010): the full dynamic viewport (h-dvh), never a page scroll, safe areas
// on all sides. Top: the bar (LessonBar). Middle: the stage — at most ONE inner scroll area. Bottom: one action zone
// (72px on a phone) where the AnswerFooter slides in over the buttons.
//   read — one focus, 720px (Recall, Retell, sounds);
//   wide — on a laptop two panes up to 1180px: the stage/prompt at the start, the support at the end.
// `mic` comes from the caller's mic line and sets data-mic="open": decoration (.deco) holds still while you speak.
import type { ReactNode } from 'react'

export type TaskVariant = 'read' | 'wide'

export function TaskScreen({ variant = 'read', mic = false, bar, aside, footer, children, label, className = '' }: {
  variant?: TaskVariant
  /** The mic is open right now (recording, a live turn). */
  mic?: boolean
  /** The top row, normally a <LessonBar>. */
  bar?: ReactNode
  /** `wide` only: the support pane (end side on a laptop, under the stage on a phone). */
  aside?: ReactNode
  /** The action zone: a <TaskAction> with the one main button, or an <AnswerFooter>. */
  footer?: ReactNode
  /** The stage. */
  children: ReactNode
  /** The task's name for assistive tech (the region label). */
  label?: string
  className?: string
}) {
  const wide = variant === 'wide'
  return (
    <div data-mic={mic ? 'open' : undefined} aria-label={label} role={label ? 'region' : undefined}
      className={`flex h-dvh w-full flex-col overflow-hidden pt-[env(safe-area-inset-top)] ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] ${className}`}>
      <div className={`mx-auto flex min-h-0 w-full flex-1 flex-col ${wide ? 'max-w-[1180px]' : 'max-w-[720px]'}`}>
        {bar && <div className="shrink-0 px-4">{bar}</div>}
        <div className={`no-bar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 ${wide && aside ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-6' : ''}`}>
          {wide && aside
            ? <>
              <div className="flex min-w-0 flex-col">{children}</div>
              <div className="mt-4 min-w-0 lg:mt-0">{aside}</div>
            </>
            : children}
        </div>
      </div>
      {footer ? <div className="shrink-0">{footer}</div> : <div aria-hidden className="h-[env(safe-area-inset-bottom)] shrink-0" />}
    </div>
  )
}

/** The action zone under the stage: the one main button (and at most a quiet second), 72px tall on a phone. */
export function TaskAction({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`mx-auto flex min-h-[72px] w-full max-w-[720px] items-center justify-center gap-3 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] ${className}`}>
      {children}
    </div>
  )
}
