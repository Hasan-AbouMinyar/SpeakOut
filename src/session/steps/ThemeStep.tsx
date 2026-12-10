// The first session of the week asks for the week's theme (05 §C, autonomy). One tap on an interest, a few words of
// your own, or «كمّل بلا موضوع». The theme steers the targets (pickTargets) and Noor's topics all week.
import { useState } from 'react'
import { Scene } from '../../art'
import { TaskAction, TaskScreen } from '../../ui/TaskScreen'
import { LessonBar } from '../LessonBar'

export function ThemeStep({ interests, onPick, onExit }: { interests: string; onPick: (theme: string | null) => void; onExit: () => void }) {
  const chips = [...new Set(interests.split(/[,،\n]/).map(s => s.trim()).filter(Boolean))].slice(0, 6)
  const [own, setOwn] = useState('')
  return (
    <TaskScreen bar={<LessonBar stops={4} at={0} onExit={onExit} />} label="موضوع الأسبوع"
      footer={
        <TaskAction>
          <button type="button" onClick={() => onPick(null)}
            className="press min-h-12 shrink-0 cursor-pointer rounded-full px-5 font-semibold text-act ring-[1.5px] ring-line hover:bg-act-soft">بلا موضوع</button>
          <button type="button" disabled={!own.trim()} onClick={() => onPick(own)}
            className="press btn-glow min-h-12 min-w-0 flex-1 cursor-pointer rounded-full bg-cta px-6 text-lg font-bold text-on-cta disabled:cursor-not-allowed disabled:opacity-50 md:max-w-sm">يلا</button>
        </TaskAction>
      }>
      <section className="enter flex min-h-full flex-col items-center justify-center gap-4 py-2 text-center">
        <Scene name="today" size={360} style={{ width: 'min(100%, 22rem, 50dvh)' }} />
        <div className="space-y-1">
          <h1 className="fun text-2xl">أسبوع جديد! على شن نحكيو؟</h1>
          <p className="text-muted">موضوع واحد للأسبوع: عباراتك ومكالماتك تدور حواليه.</p>
        </div>
        {chips.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-2">
            {chips.map(c => (
              <li key={c}>
                <button type="button" onClick={() => onPick(c)}
                  className="press chip-in min-h-11 cursor-pointer rounded-full bg-sheet px-4 font-semibold ring-[1.5px] ring-line hover:bg-act-soft">{c}</button>
              </li>
            ))}
          </ul>
        )}
        <label className="w-full max-w-sm text-start">
          <span className="mb-1 block text-sm font-semibold text-muted">ولا اكتب موضوعك</span>
          <input value={own} onChange={e => setOwn(e.target.value)} maxLength={60} placeholder="مثلاً: الخدمة، السفر، الكورة"
            onKeyDown={e => { if (e.key === 'Enter' && own.trim()) onPick(own) }}
            className="min-h-12 w-full rounded-[1rem] bg-sheet px-4 ring-[1.5px] ring-line focus:outline-none focus:ring-act" />
        </label>
      </section>
    </TaskScreen>
  )
}
