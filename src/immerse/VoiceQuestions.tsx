// After the podcast: 3 questions you answer OUT LOUD (listening → speaking, not multiple choice).
// Each one is a SpeakTask: transcribed by the one judge, checked for the idea (not perfection), then a native version to hear.
import type { ImmersionSource } from '../lib/db'
import { checkAnswer, PODCAST_VOICES } from '../lib/immersion'
import type { State } from '../lib/store'
import SpeakTask from '../speak/SpeakTask'
import type { SpeakAnswer, SpeakVerdict } from '../speak/SpeakTask.types'
import { Card } from '../ui'

type Q = NonNullable<ImmersionSource['questions']>[number]

export function VoiceQuestions({ src, state }: { src: ImmersionSource; state: State }) {
  return (
    <Card className="mt-8 p-6">
      <h2 className="text-xl font-bold">جاوب بصوتك</h2>
      <p className="mt-1 text-sm text-muted">3 أسئلة على الحلقة. جاوب 20–40 ثانية بكلامك، مش لازم مثالي: المهم الفكرة.</p>
      <div className="mt-5 space-y-6">
        {src.questions!.map((q, i) => <OneQuestion key={i} n={i + 1} q={q} src={src} state={state} />)}
      </div>
    </Card>
  )
}

function OneQuestion({ n, q, src, state }: { n: number; q: Q; src: ImmersionSource; state: State }) {
  const evaluate = async (a: SpeakAnswer): Promise<SpeakVerdict> => {
    const r = await checkAnswer(state.model, src, q, a.text)
    return { tier: r.understood ? 'ok' : 'close', noteAr: r.feedbackAr, better: r.better || undefined, voice: PODCAST_VOICES.B }
  }
  return (
    <div className="flex items-start gap-3">
      <span className="num mt-0.5 text-sm text-muted">{n}</span>
      <div className="min-w-0 flex-1">
        <SpeakTask compact prompt={{ en: q.q, ar: q.qAr, listen: true, voice: PODCAST_VOICES.A }} evaluate={evaluate} onDone={() => {}} />
      </div>
    </div>
  )
}
