// The doorway of each station (05 §B, 08 §4 the path strip): the session bar, the station's hero scene, one line of
// WHY, one main button. «غيّر» swaps the source or the mode (autonomy) when there is something to swap to.
// Decoration is the art kit's (aria-hidden, .deco, reduced motion = the still composition).
import { NODE_SCENE, Scene } from '../../art'
import { NODES, nodeOf, type PlanStep } from '../../lib/learner'
import { NextIcon } from '../../icons'
import { TaskAction, TaskScreen } from '../../ui/TaskScreen'
import { LessonBar } from '../LessonBar'

const SCENE_OF = { recall: NODE_SCENE.think, input: NODE_SCENE.listen, talk: NODE_SCENE.speak, keep: NODE_SCENE.takeaway } as const
/** The node names on the strip (05 §B): فكّر ← اسمع وجرّب ← احكي ← خذ معاك. */
export const NODE_AR = { recall: 'فكّر', input: 'اسمع وجرّب', talk: 'احكي', keep: 'خذ معاك' } as const

export function SessionBar({ step, onExit, guard }: { step: PlanStep['id']; onExit: () => void; guard?: boolean }) {
  const at = NODES.indexOf(nodeOf(step))
  return <LessonBar stops={NODES.length} at={at} count={[at + 1, NODES.length]} onExit={onExit} guard={guard} />
}

export function StationIntro({ step, onGo, onExit, change, calm = false }: {
  step: PlanStep
  onGo: () => void
  onExit: () => void
  /** «غيّر»: label of what you'd switch to, and the switch. */
  change?: { label: string; onClick: () => void } | null
  /** The comeback day: softer words. */
  calm?: boolean
}) {
  const node = nodeOf(step.id)
  return (
    <TaskScreen bar={<SessionBar step={step.id} onExit={onExit} />} label={step.title}
      footer={
        <TaskAction>
          {change && (
            <button type="button" onClick={change.onClick} title={change.label}
              className="press min-h-12 max-w-[45%] shrink-0 cursor-pointer truncate rounded-full px-5 font-semibold text-act ring-[1.5px] ring-line hover:bg-act-soft">
              غيّر
            </button>
          )}
          <button type="button" autoFocus onClick={onGo}
            className="press btn-glow flex min-h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-cta px-6 text-lg font-bold text-on-cta md:max-w-sm">
            {calm ? 'يلا بشوية' : 'يلا'} <NextIcon className="size-5" />
          </button>
        </TaskAction>
      }>
      <section className="enter flex min-h-full flex-col items-center justify-center gap-4 py-2 text-center short:gap-2">
        <Scene name={SCENE_OF[node]} size={416} style={{ width: 'min(100%, 26rem, 60dvh)' }} />
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-muted">المحطة <span className="num">{NODES.indexOf(node) + 1}</span> من <span className="num">{NODES.length}</span> · <span className="num">{step.minutes}</span> د</p>
          <h1 className="fun text-3xl short:text-2xl">{step.title}</h1>
          <p className="mx-auto max-w-sm text-muted">{step.why}</p>
          {change && <p className="text-xs text-muted">«غيّر» ← {change.label}</p>}
        </div>
      </section>
    </TaskScreen>
  )
}
