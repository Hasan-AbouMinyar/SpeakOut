// Error boundary: a crash inside a screen shows Mimo with a calm card instead of a blank page.
// Progress is saved by every screen as it goes (store.save), so nothing is lost; "رجوع" leaves the broken screen.
// Sits outside its Suspense, so a failed lazy chunk lands here too.
import { Component, createRef, type ErrorInfo, type ReactNode } from 'react'
// Imported directly, not lazily: the crash card must not depend on fetching another chunk.
import Companion from '../companion/Companion'
import { ERR_SAVED, isChunkError, logError } from '../lib/errlog'
import { Btn } from '../ui'

/** `panel`: inside the Shell's content area (fills it); otherwise a full screen. */
type Props = { where: string; onBack: () => void; panel?: boolean; children: ReactNode }
type State = { failed: boolean; chunk: boolean }

export class Boundary extends Component<Props, State> {
  state: State = { failed: false, chunk: false }
  private card = createRef<HTMLDivElement>()

  static getDerivedStateFromError(err: unknown): State { return { failed: true, chunk: isChunkError(err) } }

  componentDidCatch(err: unknown, info: ErrorInfo) {
    logError(this.props.where, err)
    if (info.componentStack) console.error(info.componentStack)
  }

  // Keyboard and screen-reader users land on the card, not on a removed element.
  componentDidUpdate(_: Props, prev: State) { if (this.state.failed && !prev.failed) this.card.current?.focus() }

  back = () => { this.setState({ failed: false, chunk: false }); this.props.onBack() }

  render() {
    if (!this.state.failed) return this.props.children
    // A screen that failed to download stays failed until a reload (React.lazy caches the failure).
    const chunk = this.state.chunk
    return (
      <div role="alert" className={`grid place-items-center overflow-hidden p-6 ${this.props.panel ? 'h-full' : 'h-dvh'}`}>
        <div ref={this.card} tabIndex={-1} className="fun-card enter flex w-full max-w-sm flex-col items-center bg-p-blue px-6 py-8 text-center outline-none">
          <Companion mood="concerned" size={96} framing="bust" />
          <p className="fun mt-4 text-2xl">{ERR_SAVED}</p>
          <p className="mt-1.5 text-sm text-muted">{chunk ? 'الشاشة ما تحمّلتش. تأكّد من النت وحدّث الصفحة.' : 'ارجع وجرّب مرة ثانية.'}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {chunk && <Btn onClick={() => location.reload()}>حدّث</Btn>}
            <Btn kind={chunk ? 'ghost' : 'primary'} onClick={this.back}>رجوع</Btn>
          </div>
        </div>
      </div>
    )
  }
}
