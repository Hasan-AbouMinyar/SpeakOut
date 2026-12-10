// The progress tab IS «خريطتي» now (R4.5, STRUCTURE-11): one view, no page scroll. The old figure tiles and the
// skills/runs switch are gone — the ring, the fluency pair and the five panes of MyMap say all of it once.
import MyMap from '../learner/MyMap'
import type { State } from '../lib/store'

type Props = {
  state: State
  /** Start the level test (it returns to this tab). */
  onDiagnose: () => void
}

export default function Progress({ state, onDiagnose }: Props) {
  return <MyMap embedded runs={state.history} onDiagnose={onDiagnose} />
}
