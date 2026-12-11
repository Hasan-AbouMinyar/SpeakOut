// Settings: pastel sticker tiles in three groups, like a phone's settings app. Each tile opens its own page, so no page is long.
import { useEffect, useRef, useState } from 'react'
import { UsagePanel } from '../budget/Usage'
import { CheckIcon, SafeIcon } from '../icons'
import { Illo, type IlloKind } from '../Illo'
import { bankLegacyPhrases } from '../lib/db'
import { exportBackup, importBackup, lastBackupAt, parseBackup, safetyAt, undoImport, type Backup } from '../lib/backup'
import { canVibrate, setVibrateOn, vibrateOn } from '../lib/feedback'
import { setSoundOn, soundOn } from '../lib/sfx'
import { setSoundsOn, soundsOn, useSoundsStatus, warmSounds } from '../lib/pronModel'
import { defaultState, type State } from '../lib/store'
import { clearModel, estimate, fmtBytes, getSpeed, isPersisted, modelSize, requestPersist, setSpeed, SPEEDS, speedToRate, usedShare, type ModelSize, type Speed, type Usage } from '../lib/storage'
import { getVoice, setVoice, speak, stopSpeaking } from '../lib/voice'
import { Page } from '../shell/Shell'
import { Btn, ScreenHeader, SpeakerIcon } from '../ui'

type Sub = 'topics' | 'voice' | 'sounds' | 'usage' | 'storage' | 'backup' | 'how' | 'advanced'
type Row = { id: Sub; title: string; hint: string; kind: IlloKind; tint: string }
// Grouped like a phone's settings, but each row is a pastel tile with its sticker (one colour per row, fixed).
const GROUPS: { title: string; rows: Row[] }[] = [
  { title: 'التعلّم', rows: [
    { id: 'topics', title: 'مواضيعك', hint: 'اللي يشدّك', kind: 'star', tint: 'bg-p-yellow' },
    { id: 'how', title: 'كيف يشتغل', hint: 'في دقيقة', kind: 'bulb', tint: 'bg-p-sky' },
  ] },
  { title: 'الصوت', rows: [
    { id: 'voice', title: 'صوت القراءة', hint: 'الصوت والسرعة', kind: 'headphones', tint: 'bg-p-lilac' },
    { id: 'sounds', title: 'النطق الدقيق', hint: 'على جهازك', kind: 'mouth', tint: 'bg-p-pink' },
  ] },
  { title: 'بياناتك', rows: [
    { id: 'storage', title: 'المساحة', hint: 'اللي محفوظ هنا', kind: 'cloud', tint: 'bg-p-mint' },
    { id: 'backup', title: 'نسخة احتياطية', hint: 'في ملف', kind: 'gift', tint: 'bg-p-peach' },
    { id: 'usage', title: 'الاستهلاك', hint: 'الحدود اليومية', kind: 'compass', tint: 'bg-p-blue' },
    { id: 'advanced', title: 'متقدم', hint: 'الموديلات والمسح', kind: 'brain', tint: 'bg-p-lime' },
  ] },
]
const ROWS = GROUPS.flatMap(g => g.rows)

export default function Settings({ state, onSave }: { state: State; onSave: (s: State) => void }) {
  const [sub, setSub] = useState<Sub | null>(null)
  if (sub) {
    const back = () => setSub(null)
    const row = ROWS.find(r => r.id === sub)!
    return (
      <div className="enter flex h-full flex-col md:rounded-[2rem] md:bg-sheet/40 md:p-7">
        <ScreenHeader title={row.title} onBack={back} backLabel="الإعدادات" />
        <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
          {sub === 'topics' && <Topics state={state} onSave={s => { onSave(s); back() }} />}
          {sub === 'voice' && <VoicePicker />}
          {sub === 'sounds' && <SoundsToggle />}
          {sub === 'usage' && <div className="min-h-0 flex-1 overflow-y-auto rounded-[1.75rem]"><UsagePanel /></div>}
          {sub === 'storage' && <StoragePage />}
          {sub === 'backup' && <BackupPage state={state} onSave={onSave} />}
          {sub === 'how' && <How />}
          {sub === 'advanced' && <Advanced state={state} onSave={s => { onSave(s); back() }} />}
        </div>
      </div>
    )
  }
  return (
    <Page title="الإعدادات" right={<span className="sticker r hidden sm:inline-flex" aria-hidden><Illo kind="gift" size={56} tilt={8} /></span>}>
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2">
        <div className="mx-auto w-full max-w-3xl space-y-4 short:space-y-2">
          {GROUPS.map(g => (
            <section key={g.title} aria-label={g.title}>
              <h2 className="mb-2 px-1 text-sm font-semibold text-muted short:mb-1">{g.title}</h2>
              <ul className="stagger grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
                {g.rows.map(r => (
                  <li key={r.id}>
                    <button type="button" onClick={() => setSub(r.id)} className={`fun-card ${r.tint} flex h-[5.5rem] w-full cursor-pointer flex-col justify-start !p-3.5 short:h-[4.5rem] md:h-28`}>
                      <span className="relative z-10 block pe-10 font-bold leading-tight">{r.title}</span>
                      <span className="relative z-10 mt-0.5 block pe-12 text-xs text-ink/70 short:hidden">{r.hint}</span>
                      <span className="illo-pop" aria-hidden><Illo kind={r.kind} size={62} tilt={-6} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <AppSounds />
          {canVibrate() && <Vibrate />}
        </div>
      </div>
    </Page>
  )
}

/** Clicks and chimes in the app. */
function AppSounds() {
  const [on, setOn] = useState(soundOn)
  return (
    <div className="desk flex items-center gap-3 px-4 py-3">
      <span className="grid size-11 place-items-center rounded-[.875rem] bg-p-lime text-ink"><SpeakerIcon /></span>
      <span className="flex-1 font-semibold">أصوات التطبيق</span>
      <Switch on={on} label="أصوات التطبيق" onChange={() => { setSoundOn(!on); setOn(!on) }} />
    </div>
  )
}

/** A short buzz on hit/again/miss (never while the mic or a call is open, lib/feedback). Phones that can vibrate only. */
function Vibrate() {
  const [on, setOn] = useState(vibrateOn)
  return (
    <div className="desk flex items-center gap-3 px-4 py-3">
      <span className="grid size-11 place-items-center rounded-[.875rem] bg-p-peach text-ink" aria-hidden>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <rect x="7" y="3" width="10" height="18" rx="2.5" /><path d="M3 9v6M21 9v6" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">اهتزاز</span>
        <span className="block text-xs text-muted">هزّة خفيفة مع الصح والغلط، وتسكت وانت تحكي.</span>
      </span>
      <Switch on={on} label="اهتزاز" onChange={() => { setVibrateOn(!on); setOn(!on) }} />
    </div>
  )
}

function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange}
      className={`press relative h-8 w-14 shrink-0 cursor-pointer rounded-full transition-colors ${on ? 'bg-act' : 'bg-line'}`}>
      <span className={`absolute top-1 size-6 rounded-full bg-white shadow transition-[inset-inline-start] duration-200 ${on ? 'start-7' : 'start-1'}`} />
    </button>
  )
}

const field = 'mt-1.5 w-full rounded-[.875rem] bg-sheet px-4 py-3 ring-[1.5px] ring-line focus:outline-none focus:ring-2 focus:ring-act focus:shadow-[0_0_0_4px_rgb(74_99_238/.15)]'

function Topics({ state, onSave }: { state: State; onSave: (s: State) => void }) {
  const [s, setS] = useState(state)
  return (
    <div className="desk space-y-5 p-5 md:p-6">
      <label className="block font-medium">مواضيع تشدّك
        <textarea className={`${field} en`} rows={3} value={s.interests} placeholder="tech, startups, football, money…" onChange={e => setS({ ...s, interests: e.target.value })} />
      </label>
      <p className="text-sm text-muted">مستواك يتحسب وحده من كلامك وقرايتك، ما يلزمكش تختاره.</p>
      <Btn onClick={() => onSave(s)} className="w-full">حفظ</Btn>
    </div>
  )
}

const VOICES: [id: string, name: string, accent: string][] = [
  ['en-US-AvaNeural', 'Ava', 'أمريكية'], ['en-US-AndrewNeural', 'Andrew', 'أمريكي'], ['en-US-EmmaNeural', 'Emma', 'أمريكية'],
  ['en-US-BrianNeural', 'Brian', 'أمريكي'], ['en-GB-SoniaNeural', 'Sonia', 'بريطانية'], ['en-GB-RyanNeural', 'Ryan', 'بريطاني'],
]
const SPEED_LABEL: Record<Speed, string> = { 0.8: 'بطيء', 0.9: 'هادئ', 1: 'عادي', 1.1: 'سريع' }
const SAMPLE = 'Hello! I will read every line for you, word by word.'

/** Neural voices with per-word timing, plus reading speed. Every tap plays a preview with the word lighting up. */
function VoicePicker() {
  const [v, setV] = useState(getVoice)
  const [sp, setSp] = useState<Speed>(getSpeed)
  const [lit, setLit] = useState(-1)
  const words = SAMPLE.split(' ')
  const turn = useRef(0)
  useEffect(() => () => { turn.current++; stopSpeaking() }, []) // leaving the page stops the preview
  const preview = (voice = v, speed = sp) => {
    const my = ++turn.current
    stopSpeaking(); setLit(-1)
    // Only the latest preview may light or clear words (an older one finishing must not wipe the new one).
    speak(SAMPLE, { voice, rate: speedToRate(speed), onWord: i => { if (turn.current === my) setLit(i) } })
      .catch(() => {}).finally(() => { if (turn.current === my) setLit(-1) })
  }
  return (
    <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
      <div className="desk relative overflow-hidden p-4">
        <span className="illo-pop absolute -bottom-3 end-0" aria-hidden><Illo kind="headphones" size={70} tilt={8} /></span>
        <p dir="ltr" lang="en" className="en relative z-10 pe-16 text-start text-lg leading-snug">
          {words.map((w, i) => <span key={i} className={`rounded px-0.5 transition-colors ${i === lit ? 'bg-p-yellow text-ink' : ''}`}>{w} </span>)}
        </p>
        <button type="button" onClick={() => preview()} className="press relative z-10 mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-act px-4 py-2 text-sm font-semibold text-on-act btn-glow">
          <SpeakerIcon /> اسمع
        </button>
      </div>
      <div role="radiogroup" aria-label="صوت القراءة" className="desk grid grid-cols-2 gap-2 p-3 md:grid-cols-3">
        {VOICES.map(([id, name, accent]) => (
          <button key={id} type="button" role="radio" aria-checked={v === id} onClick={() => { setVoice(id); setV(id); preview(id) }}
            className={`press cursor-pointer rounded-[1.25rem] px-4 py-3 text-start ${v === id ? 'bg-act text-on-act btn-glow' : 'bg-card hover:bg-act/10'}`}>
            <span dir="ltr" className="en block font-semibold">{name}</span>
            <span className="block text-xs opacity-80">{accent}</span>
          </button>
        ))}
      </div>
      <div className="desk p-4">
        <p className="mb-2 font-semibold">السرعة</p>
        <div role="radiogroup" aria-label="سرعة القراءة" className="grid grid-cols-4 gap-1.5 rounded-full bg-card p-1">
          {SPEEDS.map(x => (
            <button key={x} type="button" role="radio" aria-checked={sp === x} onClick={() => { setSpeed(x); setSp(x); preview(v, x) }}
              className={`press cursor-pointer rounded-full py-2 text-sm font-semibold ${sp === x ? 'bg-sheet text-act shadow' : 'text-muted'}`}>
              {SPEED_LABEL[x]}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** What lives on this device: one honest status line, a promise-to-keep button, and "free the space" for the model only. */
function StoragePage() {
  const [u, setU] = useState<Usage | null>(null)
  const [kept, setKept] = useState<boolean | null>(null)
  const [model, setModel] = useState<ModelSize | null>(null)
  const [ask, setAsk] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const load = () => { estimate().then(setU); isPersisted().then(setKept); modelSize().then(setModel) }
  useEffect(load, [])
  const keep = async () => { const ok = await requestPersist(); setKept(ok); setMsg(ok ? 'تمام، المتصفح ما يمسحش بياناتك.' : 'المتصفح رفض توا. النسخة الاحتياطية تحميك.') }
  const free = async () => {
    const n = await clearModel()
    if (n) { setSoundsOn(false) }
    setAsk(false); setMsg(n ? 'فرّغنا مساحة الموديل. تقدّمك في أمان.' : 'ما فيش ملفات موديل محفوظة.'); load()
  }
  const share = u ? usedShare(u) : 0
  return (
    <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
      <div className="fun-card bg-p-mint !p-5">
        <p className="relative z-10 pe-20 font-bold">على جهازك</p>
        {u ? <>
          <p className="relative z-10 mt-1 pe-20 text-sm"><span className="num">{fmtBytes(u.used)}</span> من <span className="num">{fmtBytes(u.quota)}</span></p>
          <div className="bar relative z-10 mt-3 me-20 !bg-white/70" role="meter" aria-label="المساحة المستعملة" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-valuetext={`${fmtBytes(u.used)} من ${fmtBytes(u.quota)}`}>
            <i style={{ width: `${Math.max(2, share * 100)}%` }} />
          </div>
        </> : <p className="relative z-10 mt-1 text-sm">المتصفح ما يقولش قداش.</p>}
        <span className="illo-pop" aria-hidden><Illo kind="cloud" size={86} tilt={-6} /></span>
      </div>
      <ul className="desk divide-y divide-line">
        <li className="flex items-center gap-3 px-4 py-3">
          <span className="flex-1">
            <span className="block font-semibold">تقدّمك وعباراتك</span>
            <span className="block text-sm text-muted">{u?.idb != null ? <span className="num">{fmtBytes(u.idb)}</span> : 'محفوظة هنا'}</span>
          </span>
          {kept ? <span className="text-sm text-hit"><CheckIcon /> مثبّتة</span>
            : kept === false ? <Btn kind="ghost" onClick={keep}>ثبّتها</Btn> : null}
        </li>
        <li className="flex items-center gap-3 px-4 py-3">
          <span className="flex-1">
            <span className="block font-semibold">موديل النطق الدقيق</span>
            <span className="block text-sm text-muted">{model == null ? '...' : model.files ? <span className="num">{fmtBytes(model.bytes)}</span> : 'مش منزّل'}</span>
          </span>
          {!!model?.files && !ask && <Btn kind="ghost" onClick={() => setAsk(true)}>فرّغ المساحة</Btn>}
        </li>
      </ul>
      {ask && (
        <div className="desk enter space-y-3 p-4" role="alertdialog" aria-label="تأكيد تفريغ المساحة">
          <p>نمسحو ملفات الموديل بس؟ تقدّمك وعباراتك ما يتمسّوش. لو تبيه بعدين ينزل من جديد.</p>
          <div className="flex gap-2"><Btn kind="danger" onClick={free}>فرّغ</Btn><Btn kind="ghost" onClick={() => setAsk(false)}>لا</Btn></div>
        </div>
      )}
      {msg && <p role="status" className="text-center text-sm text-muted">{msg}</p>}
    </div>
  )
}

/** Opt-in on-device phoneme model: hears the real sounds you make, not just the words. */
function SoundsToggle() {
  const [on, setOn] = useState(soundsOn)
  const st = useSoundsStatus()
  return (
    <div className="desk p-5 md:p-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-muted">يسمع الأصوات الحقيقية على جهازك: b بدل p، وf بدل v. ينزل مرة وحدة (حوالي <span className="num">240</span> ميغا).</p>
        <Switch on={on} label="تحليل النطق الدقيق" onChange={() => { setSoundsOn(!on); setOn(!on) }} />
      </div>
      {on && st.state === 'loading' && <div className="mt-4"><div className="bar"><i style={{ width: `${st.progress * 100}%` }} /></div><div className="num mt-1 text-xs text-muted">{Math.round(st.progress * 100)}%</div></div>}
      {on && st.state === 'ready' && <p className="mt-3 text-sm text-hit"><CheckIcon /> جاهز</p>}
      {on && st.state === 'error' && <p className="mt-3 text-sm text-miss">ما قدرش ينزل. <button className="cursor-pointer underline" onClick={warmSounds}>جرّب مرة ثانية</button></p>}
    </div>
  )
}

const day = (t: number) => new Date(t).toLocaleDateString('ar-LY-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })

/** Export everything to one file (imported audio opt-in), or bring a file back: checked, confirmed, safety snapshot first. */
function BackupPage({ state, onSave }: { state: State; onSave: (s: State) => void }) {
  const [media, setMedia] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, setPending] = useState<Backup | null>(null)
  const [undoAt, setUndoAt] = useState<number | null>(null)
  const [last, setLast] = useState(lastBackupAt)
  useEffect(() => { safetyAt().then(setUndoAt) }, [])
  // The confirmation replaces the page: move focus to it so screen readers announce the question.
  const ask = useRef<HTMLDivElement>(null)
  useEffect(() => { if (pending) ask.current?.focus() }, [pending])

  const run = async (f: () => Promise<string>) => {
    setBusy(true); setMsg(null)
    try { setMsg({ ok: true, text: await f() }) } catch { setMsg({ ok: false, text: 'ما زبطتش. تقدّمك ما تغيّرش، جرّب مرة ثانية.' }) } finally { setBusy(false) }
  }
  const save = () => run(async () => { await exportBackup(state, media); setLast(lastBackupAt()); return 'تمام، الملف نزل عندك.' })
  const pick = async (file: File | undefined) => {
    setMsg(null)
    if (!file) return
    let text: string
    try { text = await file.text() } catch { setMsg({ ok: false, text: 'ما قدرناش نقرا الملف.' }); return }
    const r = parseBackup(text)
    if ('error' in r) setMsg({ ok: false, text: r.error }); else setPending(r.backup)
  }
  const replace = (b: Backup) => run(async () => {
    const s = await importBackup(b, state)
    await bankLegacyPhrases(s).catch(() => { /* the next start retries */ }) // an old backup's run bag joins the bank now
    onSave(s); setPending(null); setUndoAt(Date.now())
    return 'رجع تقدّمك من النسخة.'
  })
  const undo = () => run(async () => {
    const s = await undoImport()
    if (s) { await bankLegacyPhrases(s).catch(() => {}); onSave(s) }
    setUndoAt(null)
    return 'رجّعنا اللي كان قبل الاستيراد.'
  })

  if (pending) return (
    <div ref={ask} tabIndex={-1} className="desk enter space-y-4 p-5 outline-none md:p-6" role="alertdialog" aria-label="تأكيد الاستيراد">
      <p className="fun text-xl">نبدّلو تقدّمك بالنسخة؟</p>
      <p className="text-sm text-muted">نسخة يوم <span className="num">{day(pending.at)}</span>: <span className="num">{pending.state.runsTotal ?? pending.state.history.length}</span> جولة و<span className="num">{pending.tables.words?.length ?? 0}</span> كلمة{pending.media ? ' مع الصوت' : ''}.</p>
      <p className="text-sm">قبل ما نبدّلو ناخذو لقطة أمان من اللي عندك توا، وتقدر ترجّعها من هنا.</p>
      <div className="flex gap-2"><Btn kind="danger" disabled={busy} onClick={() => replace(pending)}>بدّل</Btn><Btn kind="ghost" disabled={busy} onClick={() => setPending(null)}>لا</Btn></div>
    </div>
  )

  return (
    <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
      <div className="desk space-y-3 p-5 md:p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-[.875rem] bg-p-mint text-ink"><SafeIcon className="size-5" /></span>
          <div className="min-w-0">
            <p className="font-semibold">احفظ نسخة في ملف</p>
            <p className="text-sm text-muted">{last ? <>آخر نسخة: <span className="num">{day(last)}</span></> : 'ما عندكش نسخة لين توا.'}</p>
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={media} onChange={e => setMedia(e.target.checked)} className="size-4 accent-[var(--color-act)]" />
          مع الصوتيات اللي جبتها (الملف يكبر)
        </label>
        <Btn onClick={save} disabled={busy} className="w-full">صدّر</Btn>
      </div>
      <div className="desk space-y-3 p-5 md:p-6">
        <p className="font-semibold">رجّع من ملف</p>
        <label className={`press flex min-h-12 cursor-pointer items-center justify-center rounded-full bg-sheet px-6 font-semibold text-act ring-[1.5px] ring-act/30 hover:bg-act-soft focus-within:ring-2 focus-within:ring-act ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          اختار الملف
          <input type="file" accept="application/json,.json" className="sr-only" onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {undoAt && <button onClick={undo} disabled={busy} className="w-full cursor-pointer text-sm text-muted underline">رجّع اللي كان قبل آخر استيراد (<span className="num">{day(undoAt)}</span>)</button>}
      </div>
      {msg && <p role="status" className={`text-center text-sm ${msg.ok ? 'text-hit' : 'text-miss'}`}>{msg.text}</p>}
    </div>
  )
}

function How() {
  return (
    <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
    <ol className="desk list-decimal space-y-2 p-5 ps-10 text-[0.95rem] leading-relaxed md:p-6 md:ps-11">
      <li>المنهج من كلامك أنت: كل وقفة تصير عبارة في بنكك.</li>
      <li>العبارة تمشي من «نفهمها» إلى «نقدر نقولها» إلى «ملكي».</li>
      <li>نعرضو عليك عبارتين أو ثلاثة وانت تحكي، تجرّبهم لو تبي. لما تستعملها بروحك مرتين تصير ملكك.</li>
      <li>اللي تملكها ترجع كتحدّي صغير بعد أيام، ثم أسابيع.</li>
      <li>ما فيش عقاب لو غبت يوم.</li>
      <li>اضغط أي كلمة إنجليزية: تسمعها وتشوف معناها.</li>
    </ol>
    <Credits />
    </div>
  )
}

/** Open data the app is built on, with its licence (attribution required). */
function Credits() {
  return (
    <section aria-label="المصادر" className="desk space-y-2 p-5 text-sm md:p-6">
      <h2 className="font-semibold">المصادر</h2>
      <ul className="space-y-1.5 text-muted">
        <li>الصور: <span className="en" dir="ltr" lang="en">Ava: three.js (MIT) · icons: Phosphor (MIT)</span></li>
        <li>قوائم الكلمات: <span className="en" dir="ltr" lang="en">NGSL / NAWL (Browne, Culligan &amp; Phillips), <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></span></li>
        <li>مستويات الكلمات: <span className="en" dir="ltr" lang="en"><a className="underline" href="https://github.com/openlanguageprofiles/olp-en-cefrj" target="_blank" rel="noreferrer">The CEFR-J Wordlist Version 1.5</a>, compiled by Yukio Tono, Tokyo University of Foreign Studies · CEFR-J Grammar Profile (2018) · Octanove Vocabulary Profile C1/C2, <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></span></li>
        <li>جمل الأمثلة: <span className="en" dir="ltr" lang="en"><a className="underline" href="https://tatoeba.org" target="_blank" rel="noreferrer">Tatoeba</a>, <a className="underline" href="https://creativecommons.org/licenses/by/2.0/fr/" target="_blank" rel="noreferrer">CC BY 2.0 FR</a></span></li>
      </ul>
    </section>
  )
}

function Advanced({ state, onSave }: { state: State; onSave: (s: State) => void }) {
  const [s, setS] = useState(state)
  const [confirm, setConfirm] = useState(false)
  return (
    <div className="flex flex-col gap-4">
      <div className="desk space-y-4 p-5 md:p-6">
        <label className="block font-medium">موديل التفكير<input className={`${field} en`} value={s.model} onChange={e => setS({ ...s, model: e.target.value })} /></label>
        <label className="block font-medium">موديل السماع الدقيق<input className={`${field} en`} value={s.transcribeModel} onChange={e => setS({ ...s, transcribeModel: e.target.value })} /></label>
        <p className="text-sm text-muted">محرك احتياطي مجاني: أضف <span className="en">GROQ_API_KEY</span> في <span className="en">.env.local</span>.</p>
        <Btn onClick={() => onSave(s)} className="w-full">حفظ</Btn>
      </div>
      {!confirm
        ? <Btn kind="danger" onClick={() => setConfirm(true)}>مسح كل التقدم</Btn>
        : <div className="desk space-y-3 p-5"><p className="text-miss">سجل الجولات والإعدادات ينمسح ولا يرجع.</p>
            <div className="flex gap-2"><Btn kind="danger" onClick={() => onSave({ ...defaultState(), interests: s.interests })}>امسح</Btn><Btn kind="ghost" onClick={() => setConfirm(false)}>لا</Btn></div></div>}
    </div>
  )
}
