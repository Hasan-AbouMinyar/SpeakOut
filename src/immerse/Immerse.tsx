// Bring real English into «اسمع واقرأ» (R4.1): a YouTube link, your audio, any text, or a podcast made from your
// document. Imports land on the one shelf (read/Library) and play in the one player (immerse/Player).
// The old «الانغماس» screen is merged away: `Immerse` now opens the shelf on «جبتها»; saved sentences are reviewed in
// the one Recall (ADR-007), not here.
import { lazy, Suspense, useEffect, useState } from 'react'
import { youtubeId } from '../domain/immersion/segments'
import { isBusy } from '../lib/gemini'
import { importAudio, importText, importYouTube, makePodcast, MAX_AUDIO_MB, MAX_PDF_MB } from '../lib/immersion'
import { sfx } from '../lib/sfx'
import type { State } from '../lib/store'
import { Illo, type IlloKind } from '../Illo'
import { Btn } from '../ui'

const Stories = lazy(() => import('../read/Stories'))

/** The old entry point: the same surface, opened on your imports. */
export default function Immerse({ state, onExit }: { state: State; onExit: () => void }) {
  return <Suspense fallback={null}><Stories state={state} onExit={onExit} initial={{ name: 'library', shelf: 'imported' }} /></Suspense>
}

type Tab = 'youtube' | 'podcast' | 'audio' | 'text'
const TABS: { id: Tab; label: string; sticker: IlloKind; bg: string }[] = [
  { id: 'youtube', label: 'يوتيوب', sticker: 'film', bg: 'bg-p-pink' },
  { id: 'podcast', label: 'بودكاست', sticker: 'headphones', bg: 'bg-p-lilac' },
  { id: 'audio', label: 'صوت', sticker: 'music', bg: 'bg-p-mint' },
  { id: 'text', label: 'نص', sticker: 'books', bg: 'bg-p-yellow' },
]
const WAIT: Record<Tab, string> = {
  youtube: 'إيفا تتفرج على الفيديو…',
  audio: 'إيفا تسمع الصوت…',
  text: 'إيفا تقطّع النص…',
  podcast: 'إيفا تكتب الحلقة…',
}

/** The import sheet: pick a kind, give it the thing, get sentences you can hear, say and save. */
export function ImportSheet({ state, level, onDone, onClose }: { state: State; level: string; onDone: (id: number) => void; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('youtube')
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [title, setTitle] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [busy, onClose])

  const vid = youtubeId(url)
  const canGo = !busy && (tab === 'youtube' ? !!vid : tab === 'audio' ? !!file : tab === 'podcast' ? !!file || text.trim().length > 200 : text.trim().length > 20)

  async function go() {
    setBusy(true); setErr('')
    try {
      const id = tab === 'youtube' ? await importYouTube(state.model, vid!, level)
        : tab === 'audio' ? await importAudio(state.model, file!, level)
        : tab === 'text' ? await importText(state.model, text, title.trim(), level)
        : await makePodcast(state.model, file ? { pdf: file } : { text }, level, state.interests)
      sfx('open')
      onDone(id)
    } catch (e) {
      const msg = String((e as Error)?.message ?? e)
      setErr(/[؀-ۿ]/.test(msg) ? msg
        : isBusy(e) ? 'الذكاء الاصطناعي مشغول توا. جرّب بعد شوية.'
        : tab === 'youtube' ? 'ما قدرش يفتح الفيديو. لازم يكون عام (Public) وفيه كلام إنجليزي.'
        : 'صار خطأ. جرّب مرة ثانية.')
    } finally { setBusy(false) }
  }

  const field = 'w-full rounded-[1.25rem] bg-card px-4 py-3 outline-none ring-1 ring-line focus:ring-2 focus:ring-act'
  const fileCls = 'block w-full text-sm file:me-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-act file:px-4 file:py-2 file:text-on-act'
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/30 md:items-center" onClick={() => !busy && onClose()}>
      <section role="dialog" aria-modal="true" aria-label="جيب حاجة تسمعها" onClick={e => e.stopPropagation()}
        className="enter flex max-h-[88dvh] w-full max-w-xl flex-col rounded-t-[1.75rem] bg-sheet p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:rounded-[1.75rem] md:p-6">
        <div className="mb-4 flex shrink-0 items-center justify-between">
          <h2 className="fun text-xl">جيب حاجة تسمعها</h2>
          <button onClick={onClose} disabled={busy} aria-label="سكّر" className="cursor-pointer rounded-full p-2 text-muted hover:bg-card disabled:opacity-40">✕</button>
        </div>
        <div role="tablist" aria-label="النوع" className="grid shrink-0 grid-cols-4 gap-2">
          {TABS.map(t => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); setErr(''); setFile(null) }}
              className={`press relative flex h-20 cursor-pointer flex-col items-center justify-end overflow-hidden rounded-[1.25rem] pb-2 text-sm font-semibold ${t.bg} ${tab === t.id ? 'ring-[3px] ring-act' : 'opacity-80 hover:opacity-100'}`}>
              <span className="absolute top-1"><Illo kind={t.sticker} size={40} /></span>{t.label}
            </button>
          ))}
        </div>

        <div className="mt-4 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          {tab === 'youtube' && (<>
            <input className={`${field} en`} dir="ltr" lang="en" type="url" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="https://www.youtube.com/watch?v=…" value={url} onChange={e => setUrl(e.target.value)} />
            <p className="text-sm text-muted">أي فيديو فيه كلام إنجليزي. أول <span className="num">8</span> دقايق.</p>
            {url && !vid && <p className="text-sm text-miss">هذا مش رابط يوتيوب.</p>}
          </>)}
          {tab === 'audio' && (<>
            <input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.webm" onChange={e => setFile(e.target.files?.[0] ?? null)} className={fileCls} />
            <p className="text-sm text-muted">بودكاست أو رسالة صوتية، لحد <span className="num">{MAX_AUDIO_MB}</span> ميغا. الملف يبقى على جهازك.</p>
          </>)}
          {tab === 'text' && (<>
            <input className={field} placeholder="العنوان (اختياري)" value={title} onChange={e => setTitle(e.target.value)} />
            <textarea className={`${field} en min-h-40 resize-none`} dir="ltr" lang="en" placeholder="Paste an article, an email, a speech…" value={text} onChange={e => setText(e.target.value)} />
          </>)}
          {tab === 'podcast' && (<>
            <input type="file" accept="application/pdf,.pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} className={fileCls} />
            {!file && <textarea className={`${field} en min-h-40 resize-none`} dir="ltr" lang="en" placeholder="…or paste text (200+ characters)" value={text} onChange={e => setText(e.target.value)} />}
            <p className="text-sm text-muted">PDF لحد <span className="num">{MAX_PDF_MB}</span> ميغا أو نص. مذيعين يتناقشوا فيه بكلام تعرف أغلبه.</p>
          </>)}
        </div>

        {err && <p role="alert" className="mt-3 shrink-0 text-sm text-miss">{err}</p>}
        <Btn onClick={go} disabled={!canGo} className="mt-4 w-full shrink-0 py-4">{busy ? WAIT[tab] : tab === 'podcast' ? 'اصنع الحلقة' : 'جهّز الجمل'}</Btn>
      </section>
    </div>
  )
}
