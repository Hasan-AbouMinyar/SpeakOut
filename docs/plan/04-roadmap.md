# 04 — خارطة الطريق التنفيذية

## مبادئ الترتيب

1. **الأمان قبل الميزات:** لا نبني على إشارة أو بيانات يمكن أن تضيع.
2. **الأساس المشترك قبل الشاشات:** المايك، والعتبات، والإطار البصري، وترقية Dexie.
3. **قرار ورد من فريقين أو أكثر يُدمج في خطوة واحدة.** الفرق المصدر مذكورة بين قوسين، مثل PM#1، والرقم يشير إلى رقم القرار في `02-debates.md`.
4. **بوابة المراجعة:** لكل خطوة ناقد الفريق صاحب القرار + QA. لا تبدأ المرحلة التالية قبل اجتياز بوابة المرحلة الحالية.
5. ترحيل الشاشات: شاشة واحدة لكل commit، مع فحص h-dvh بلا تمرير عند 375x667 و 360x640 والوضع الأفقي.

اختصارات الفرق:

| الاختصار | الفريق |
|---|---|
| PM | إدارة المنتج والاستراتيجية |
| EdTech | تعليم اللغات |
| UX | تجربة المستخدم والتدفق |
| UI | واجهة المستخدم ونظام التصميم |
| Motion | الحركة والصوت |
| FE | هندسة الواجهة الأمامية |
| BE | الخادم وذكاء الكلام |
| QA | الجودة وحالات الحافة |

---

## Phase 0: شبكة الأمان والأخطاء النازفة

هدف المرحلة: لا يضيع تقدّم ولا مكالمة ولا شاشة.

### 0.1 حل مؤقت لسقف المكالمة (PM#1)
- **الهدف:** إيقاف موت المكالمات فوراً قبل إصلاح الاستئناف.
- **الملفات:** `src/domain/budget/budget.ts`.
- **القبول:** `CALL_CAP_SEC` أقل من عمر اتصال Live (مثلاً 540 ثانية). مكالمة تصل إلى السقف تنتهي بمراجعة عادية لا بخطأ.
- **المراجعة:** ناقد PM + QA.

### 0.2 أمان التقدّم والنسخ الاحتياطي (QA#3 + BE#3 + FE#7) — ADR-004
- **الهدف:** لا يُكتب فوق تقدّم لا يُقرأ، والمتعلم قادر على التصدير والاستعادة.
- **الملفات:** `src/lib/store.ts`، `src/lib/prefs.ts` (جديد)، `src/lib/backup.ts` (جديد)، `src/lib/db.ts`، `src/main.tsx`، `src/screens/Settings.tsx`، `src/screens/Home.tsx` (تذكير شهري)، والملفات التسعة التي تستخدم localStorage.
- **القبول:**
  - اختبارات وحدة لـ`load()` بثلاث حالات: JSON فاسد، ونص فارغ، وكائن جزئي. البيانات تنتقل إلى quarantine و last-good يُستعاد.
  - امتلاء الحصة يُظهر toast ولا ينهار التطبيق.
  - `persist()` يُطلب مرة واحدة عند أول تقدّم.
  - تصدير ثم استيراد يعيدان الحالة نفسها.
  - الاستيراد يرفض نسخة مخطط غريبة، ويأخذ لقطة أمان، ويطلب تأكيداً.
  - `State.history` مسقوف بـ200 جولة.
  - كل `setItem` يمر عبر `safeSet`.
- **المراجعة:** ناقد BE + QA.

### 0.3 حدود الأخطاء (QA#4)
- **الهدف:** لا شاشة فارغة أبداً.
- **الملفات:** `src/App.tsx`، `src/shell/Boundary.tsx` (جديد).
- **القبول:**
  - رمي خطأ داخل أي مسار كسول يُظهر بطاقة ميمو فيها «صار خطأ، تقدّمك محفوظ» وزر «رجوع».
  - `unhandledrejection` يُظهر toast.
  - حلقة سجل لا تتجاوز 50 صفاً.
- **المراجعة:** ناقد FE + QA.

### 0.4 حذف مخزن صوت المكالمة (BE#2)
- **الملفات:** `src/adapters/audio/pcm.ts`، `src/adapters/gemini-live.ts`، `src/ports/speech.ts`.
- **القبول:**
  - grep لا يجد `yourAudio` ولا `chunks`.
  - ذاكرة التبويب مستقرة في مكالمة مدتها 10 دقائق.
- **المراجعة:** ناقد BE + QA.

### 0.5 استئناف Gemini Live (PM#1 + FE#4 + BE#1 + QA#5) — ADR-003
- **الهدف:** المكالمة تنجو من `goAway` ومن الانقطاع.
- **الملفات:** `src/adapters/gemini-live.ts`، `src/ports/speech.ts`، `server/live.ts`، `src/live/LiveTalk.tsx`، `src/domain/budget/budget.ts` (إرجاع السقف إلى 12 دقيقة بعد النجاح).
- **القبول:**
  - مكالمة مدتها 12 دقيقة تكتمل وتعبر `goAway` واحداً على الأقل بلا خطأ.
  - قتل المقبس يدوياً يُظهر حالة «يعيد الاتصال» ثم يستأنف المكالمة.
  - لا تتكرر الافتتاحية، وآخر تعليمات يُعاد إرسالها.
  - فشل إعادة الاتصال يؤدي إلى إنهاء لطيف و`callreview` على النص الجزئي.
  - محاولة واحدة فقط لكل انقطاع.
- **المراجعة:** ناقد BE + QA.

### 0.6 MicHealth (QA#1) — ADR-001 (الجزء 2)
- **الملفات:** `src/lib/mic.ts`، `src/lib/speech.ts`، `src/Run.tsx`، `src/ui.tsx`، `src/live/LiveTalk.tsx`، `src/adapters/audio/pcm.ts`.
- **القبول:**
  - فصل السماعة أو إنهاء المسار يتبعه طلب جديد للمايك.
  - فشل `Recorder.start()` يُظهر بطاقة الاستعادة ولا يُرسل Blob فارغاً.
  - حالة المايك مشتركة بين الشاشات.
  - Safari يفضّل `audio/mp4`.
  - مراقبة `mute` وحالة `interrupted` على iOS.
- **المراجعة:** ناقد QA + ناقد FE.

**بوابة Phase 0:** تشغيل سيناريوهات القبول السابقة يدوياً على Chrome Android و Safari iOS و Chrome Desktop. توقيع QA.

---

## Phase 1: أسس الإشارة (المايك، العتبات، الذاكرة، المستوى)

### 1.1 خط المايك الواحد + أخطاء Web Speech + وضع بلا Web Speech (FE#3 + QA#2 + BE#6 + PM#12) — ADR-001
- **الملفات:** `src/lib/speech.ts`، `src/lib/track.ts`، `src/ui.tsx`، `src/WordSheet.tsx`، `src/read/Stories.tsx`، `src/live/LiveTalk.tsx`، `src/App.tsx`، `src/Run.tsx`، `src/read/SayLine.tsx`.
- **القبول:**
  - grep لا يجد `new LiveSpeech` خارج الخطّاف.
  - backoff بحد 5 محاولات، ثم رسالة «الألوان متوقفة».
  - على Firefox: الجولة تعمل حتى النهاية، والإحماء يتقدّم بزر «قلتها».
  - لا لافتة Chrome عامة.
  - `processLocally` يُستخدم فقط إن كان `available()` يقول «مثبّت».
  - `phrases` تؤثر على المؤشر فقط. اختبار وحدة يثبت أن التلوين لا يقرأ النتيجة المنحازة.
  - لا استثناء يُرمى من APIs تجريبية.
- **المراجعة:** ناقد FE + ناقد BE + QA.

### 1.2 حارس الأصوات ومعاني الأصوات والمكالمة الهادئة (Motion#1 + Motion#2 + PM#5 + EdTech#2 جزئياً) — ADR-009
- **الملفات:** `src/lib/sfx.ts`، `src/live/LiveTalk.tsx`، `src/domain/companion/mood.ts`، `src/lib/callreview.ts`، `src/screens/Home.tsx`، `src/read/Stories.tsx`، `src/learner/Diagnostic.tsx`، `src/App.tsx`، `src/immerse/Immerse.tsx`.
- **القبول:**
  - صفر استدعاءات sfx أثناء مكالمة Live.
  - `correction` تُظهر إيماءة محايدة لا وجه «concerned».
  - لوحة التصحيح مطوية إلى عدّاد.
  - hit و earn يُعادان في المراجعة.
  - أصوات النتائج مكتومة والمايك مفتوح، أما الكتابة و micOn/Off فمستثناة.
  - `setListening` يُعاد ضبطه في كل مسار إيقاف (اختبار وحدة).
  - `earn` فقط عند امتلاك عبارة.
  - لا `miss` عند فشل الخادم.
  - لا swoosh في التنقّل الروتيني.
  - AudioContext يُفتح عند أول pointerdown.
- **المراجعة:** ناقد Motion + QA.

### 1.3 مصدر العتبات `tier()` (Motion#3 + EdTech#2) — ADR-008
- **الملفات:** `src/lib/phonemes.ts`، `src/lib/sfx.ts` (صوت `close`)، `src/read/SayLine.tsx`، `src/Run.tsx`، `src/immerse/Player.tsx`، `src/immerse/VoiceQuestions.tsx`.
- **القبول:**
  - `PASS` الخاص في Run محذوف.
  - 0.89 تعطي «قريبة! مرة ثانية؟» بلون كهرماني وصوت صاعد.
  - 0.5 تعطي miss.
  - بوابة الجولة تبقى عند 0.8.
  - الدرجة تُسجّل في `db.attempts`.
- **المراجعة:** ناقد Motion + ناقد EdTech + QA.

### 1.4 ترقية Dexie v7 + سجل المراجعات + نظافة الذاكرة (BE#4 + EdTech#1) — ADR-004 و ADR-007
- **الملفات:** `src/lib/db.ts`، `src/lib/memory.ts`، `src/domain/learner/stopwords.ts` (جديد)، `src/read/Stories.tsx`، `src/read/SayLine.tsx`.
- **القبول:**
  - ترقية واحدة تضم `reviews` وحقول `phrases`.
  - كل `grade()` و`rate()` يكتب صفاً في `reviews`.
  - الكلمات الوظيفية لا تدخل المراجعة.
  - خطأ بمسافة تحرير 1 لا يعطي Again.
  - فشل الصوت وحده لا يلمس FSRS الكلمة.
  - `r.judged=false` لا يسجّل خطأ.
  - ترحيل idempotent ينظّف `typeErrors` القديمة.
- **المراجعة:** ناقد EdTech + ناقد BE + QA.

### 1.5 بنك العبارات الواحد (PM#2) — ADR-005
- **يعتمد على:** 1.4.
- **الملفات:** `src/lib/store.ts`، `src/lib/db.ts`، `src/lib/memory.ts`، `src/Run.tsx`، `src/live/LiveTalk.tsx`، `src/Write.tsx`، `src/lib/storymaker.ts`.
- **القبول:**
  - الترحيل idempotent، والمفتاح القديم محفوظ.
  - `pickTargets()` هي المصدر الوحيد للأهداف.
  - الدمج اليدوي في LiveTalk محذوف.
  - عبارة استُخدمت في مكالمة تظهر في الجولة التالية.
  - اختبار على نسخة حقيقية من الحالة.
- **المراجعة:** ناقد PM + QA.

### 1.6 مستوى واحد (PM#3) — ADR-006
- **الملفات:** `src/lib/store.ts`، `src/screens/Settings.tsx`، `src/lib/learner.ts`، `src/domain/learner/mastery.ts`، `src/Run.tsx`، `src/Write.tsx`، `src/read/Stories.tsx`.
- **القبول:**
  - grep لا يجد `state.level`.
  - شريحة المستوى غير موجودة في الإعدادات.
  - التحويل الأولي يحفظ الصعوبة الحالية.
  - نتائج الجولة تحدّث الإتقان.
- **المراجعة:** ناقد PM + ناقد EdTech + QA.

### 1.7 منفذ Judge (BE#5) — ADR-011
- **الملفات:** `src/ports/speech.ts`، `src/lib/gemini.ts`، `src/Run.tsx`، `src/read/SayLine.tsx`، `src/immerse/VoiceQuestions.tsx`، `src/learner/Diagnostic.tsx`، `src/lib/immersion.ts`.
- **القبول:** grep لا يجد `transcribe(state.transcribeModel` خارج المحوّل. البديل Groq يعمل عند 429.
- **المراجعة:** ناقد BE + QA.

### 1.8 كتابة السياسة وتصحيح الوثائق (PM#10 + UI#7، الجزء النصي)
- **الملفات:** `PRODUCT.md`، `DESIGN.md`، `docs/RFC-001-c1-c2-platform.md`.
- **القبول:**
  - ميمو بدل «robot head».
  - سياسة توقيت التصحيح مكتوبة.
  - RFC يقول إن الضغط والاستئناف مضبوطان في الخادم.
- **المراجعة:** ناقد PM + ناقد UI.

**بوابة Phase 1:** كل الاختبارات تمر (`npm run check`). جلسة يدوية كاملة على Chrome و Firefox. QA يؤكد أن المايك لا ينزف أصواتاً.

---

## Phase 2: نظام التصميم والإطار

### 2.1 إصلاح التباين + اختبار آلي (UI#1)
- **الملفات:** `src/index.css`، `src/design/contrast.test.ts` (جديد)، `src/shell/Shell.tsx`، `src/screens/Home.tsx`، `DESIGN.md`.
- **القبول:** كل زوج مستخدم ≥4.5 (≥3.0 للكبير)، و hit على الأبيض ناجح. الفحص بصري في الوضعين الفاتح والداكن.
- **المراجعة:** ناقد UI + QA.

### 2.2 حمية الحزمة (FE#1) — ADR-014
- **الملفات:** `src/content/storyIndex.ts` (جديد)، `src/lib/learner.ts`، `src/App.tsx`، `src/WordSheet.tsx`، `package.json`.
- **القبول:**
  - `STORIES` ليس في الـchunk الرئيسي.
  - أول نقرة على كلمة لا تضيع.
  - رقم القياس مسجّل، والميزانية في `npm run check`.
- **المراجعة:** ناقد FE + QA.

### 2.3 TaskScreen + ScreenHeader + متغيّر short (UI#2 + FE#2) — ADR-010
- **الملفات:** `src/ui.tsx`، `src/index.css`، `src/shell/Shell.tsx`، `src/Run.tsx`، `src/Write.tsx`، `src/read/Stories.tsx`، `src/immerse/Immerse.tsx`، `src/live/LiveTalk.tsx`، `src/learner/Diagnostic.tsx`، `src/learner/MyMap.tsx`، `src/screens/useBoxSize.ts`.
- **القبول:**
  - غلاف واحد بدل 9.
  - `BackLink` محذوف.
  - h1 واحد في LiveTalk.
  - الزر الرئيسي ظاهر عند 360x640 وفي الوضع الأفقي.
  - لقطات قبل وبعد لكل شاشة.
- **المراجعة:** ناقد UI + ناقد FE + QA.

### 2.4 بطاقة Feedback + `feedback()` + منطقة aria-live + بدائل reduced motion (UI#3 + Motion#4 + Motion#5 + FE#5 + EdTech#2) — ADR-009
- **الملفات:** `src/ui.tsx`، `src/lib/feedback.ts` (جديد)، `src/shell/Shell.tsx`، `src/index.css`، `src/Run.tsx`، `src/read/Stories.tsx`، `src/read/SayLine.tsx`، `src/read/TypeLine.tsx`، `src/read/QuickQuiz.tsx`، `src/read/DictationLine.tsx`، `src/WordSheet.tsx`، `src/immerse/MinedReview.tsx`، `src/immerse/VoiceQuestions.tsx`.
- **القبول:**
  - قارئ الشاشة يعلن النتيجة النهائية مرة واحدة فقط، لا كل نتيجة مرحلية.
  - التغذية تبدأ بالكلمات التي تحتاج عملاً، والنسبة ثانوية.
  - مع reduced motion: `shake` يصبح إطاراً، و `ring-ok` إطاراً أخضر، و `earn` شفافية.
  - لا ثنائيات `sfx(x?'ok':'miss')` متبقية في مواقع النتائج.
- **المراجعة:** ناقد UI + ناقد Motion + QA.

### 2.5 ResultFrame + Stat موحّد (UI#4) — ADR-010
- **الملفات:** `src/ui.tsx`، `src/Run.tsx`، `src/read/Stories.tsx`، `src/Write.tsx`، `src/learner/Diagnostic.tsx`، `src/live/LiveTalk.tsx`.
- **القبول:**
  - Stat المحلي في LiveTalk محذوف.
  - نتيجة الجولة بلا تمرير، والرسم البياني خلف «التفاصيل».
  - الـdelta ظاهر.
- **المراجعة:** ناقد UI + QA.

**بوابة Phase 2:** فحص بصري لكل الشاشات بالوضعين وبالأحجام الثلاثة. اختبار التباين أخضر.

---

## Phase 3: الجلسة اليومية الموجّهة

### 3.1 الإنجاز وعقد الخروج و«خلصت اليوم» (UX#1) — ADR-012
- **يعتمد على:** 2.5.
- **الملفات:** `src/App.tsx`، `src/lib/learner.ts`، `src/lib/store.ts`، `src/screens/Home.tsx`، `src/Run.tsx`، `src/read/Stories.tsx`، `src/live/LiveTalk.tsx`، `src/learner/Diagnostic.tsx`، `src/immerse/MinedReview.tsx`.
- **القبول:**
  - كل خطوة تختفي بعد إنجازها اليوم، أياً كان المدخل.
  - القصة من الخطة تخرج إلى «التالي» لا إلى المكتبة.
  - منتصف الليل لا يكسر الحالة.
  - حالة «خلصت اليوم» تظهر.
- **المراجعة:** ناقد UX + QA.

### 3.2 مكالمة بلا قرار + سك مسبق للـtoken + بداية هادئة بعد الغياب + مفتاح «هادئ» (UX#2 + UX#3 + BE#8 + PM#11)
- **الملفات:** `src/App.tsx`، `src/live/LiveTalk.tsx`، `src/lib/learner.ts`، `src/adapters/gemini-live.ts`، `src/domain/companion/mood.ts`، `src/domain/roleplay/scenarios.ts`، `src/screens/Home.tsx`.
- **القبول:**
  - من الخطة إلى الاتصال مباشرة، مع رابط «غيّر المشهد» ظاهر.
  - token واحد في الطريق، ويُعاد سكّه بعد 50 ثانية.
  - عنوان المراجعة يعرض `min(due, 12)`.
  - بعد 3 أيام غياب أو أكثر يبدأ الضغط عند 1.
  - مفتاح «هادئ» يثبّت المؤشر.
- **المراجعة:** ناقد UX + ناقد BE + QA.

### 3.3 تمرين الصوت SoundDrill (PM#4 + UX#4) — انظر التعارض C-2
- **الملفات:** `src/pron/SoundDrill.tsx` (جديد)، `src/screens/Home.tsx`، `src/WordSheet.tsx`، `src/pron/MouthGuide.tsx`، `src/lib/learner.ts`، `src/App.tsx`.
- **القبول:**
  - يعيد استخدام مقيّم WordSheet بلا مقيّم جديد.
  - 3 إلى 5 كلمات من `soundIssues[0].words`.
  - ينتهي بعد 3 محاولات «جيد» على الصوت الهدف أو بعد 90 ثانية.
  - ينتهي بزر «التالي».
  - الخطوة تختفي من الخطة.
- **المراجعة:** ناقد PM + ناقد UX + QA.

### 3.4 الإعداد الأول FirstRun (PM#9 + UX#5)
- **الملفات:** `src/screens/FirstRun.tsx` (جديد)، `src/App.tsx`، `src/lib/learner.ts`، `src/lib/mic.ts`، `src/lib/offline.ts`.
- **القبول:**
  - شاشة واحدة: حالة المفتاح والمتصفح، ومقياس المايك، وإجابة 20 ثانية بعدد الكلمات وأطول مقطع متواصل.
  - الاختبار ثانياً في اليوم الأول.
  - لا تظهر لمستخدم لديه أي بيانات، مع علم `seen`.
- **المراجعة:** ناقد UX + QA.

### 3.5 تبويب التمارين بأربع بطاقات (PM#6) — انظر التعارض C-1
- **الملفات:** `src/screens/Practice.tsx`، `src/Run.tsx`، `src/App.tsx`.
- **القبول:**
  - 4 بطاقات مع إبراز اختيار الخطة.
  - رابط «حضّر أولاً» إلى Write في بدء الجولة، مخفي بلا اتصال.
- **المراجعة:** ناقد PM + ناقد UX + QA.

**بوابة Phase 3:** جلسة يومية كاملة من Home إلى «خلصت اليوم» بلا ملاحة يدوية، على الهاتف والحاسوب.

---

## Phase 4: جوهر التعلّم

### 4.1 مراجعة الاستدعاء الإنتاجي (EdTech#3) — ADR-007
- **يعتمد على:** 1.4.
- **الملفات:** `src/review/Recall.tsx` (جديد)، `src/read/Stories.tsx`، `src/lib/memory.ts`، `src/lib/speech.ts`.
- **القبول:**
  - المعنى في السياق ثم القول أو الكتابة.
  - سلّم التلميحات: صوت أول مقطع، ثم أول حرف.
  - الدرجة: Good بلا تلميح، و Hard مع تلميح، و Again عند الخطأ، والخطأ يعود في آخر الجلسة.
  - الزمن يُسجّل في `reviews` ولا يُقيَّم.
  - الشاشة h-dvh.
  - الكتابة افتراضية بلا Web Speech.
- **المراجعة:** ناقد EdTech + QA.

### 4.2 مدخل مراجعة واحد، المرحلة 1 (EdTech#5) — انظر التعارض C-4
- **الملفات:** `src/lib/learner.ts`، `src/immerse/MinedReview.tsx`، `src/read/Stories.tsx`.
- **القبول:**
  - خطوة «مراجعة» واحدة: الكلمات ثم الجمل المستخرجة، بشريط تقدّم واحد.
  - YouTube و blob في MinedReview سليمان.
  - لا تداخل بين الأنواع، ولا مرآة.
- **المراجعة:** ناقد EdTech + ناقد UX + QA.

### 4.3 القصص: القول أولاً + الترجمة بعد المحاولة + WordSheet من B2 (PM#7 + EdTech#4 + EdTech#7)
- **الملفات:** `src/read/Stories.tsx`، `src/read/SayLine.tsx`، `src/read/TypeLine.tsx`، `src/read/DictationLine.tsx`، `src/screens/Practice.tsx`، `src/WordSheet.tsx`، `src/lib/tutor.ts`، `src/lib/aicache.ts`.
- **القبول:**
  - القول هو المرحلة الأولى، والكتابة والإملاء مفتاحان. الإملاء مفعّل افتراضياً من B2.
  - الترجمة تظهر بعد المحاولة، مع شريحة «المعنى»، وتبقى ظاهرة عند A2.
  - من B2: simpleEn أولاً والعربية تحتها.
  - «بسّطها» نص ثانوي في منطقة النتيجة ومخزّن في aicache.
- **المراجعة:** ناقد EdTech + ناقد PM + QA.

### 4.4 تغطية الكلمات المعروفة (PM#8 + EdTech#6)
- **الملفات:** `src/domain/reading/coverage.ts` (جديد، مع اختبارات)، قائمة تردد مُرخّصة بحرية، `src/read/Stories.tsx`، `src/lib/storymaker.ts`، `src/immerse/Immerse.tsx`.
- **القبول:**
  - المستخدم الجديد لا يرى نسباً قريبة من 0%.
  - lemmatization خفيف، والكلمات الوظيفية مستبعدة.
  - الشارة تظهر فقط عند كفاية البيانات.
  - storymaker: 8 كلمات جديدة كحد أقصى، وكلمة واحدة لكل سطر.
  - الحساب أقل من 5ms لكل نص.
  - ترخيص القائمة موثّق.
- **المراجعة:** ناقد EdTech + QA.

**بوابة Phase 4:** أسبوع استخدام فعلي. QA و EdTech يتحققان من أن طابور المراجعة يعرض كلمات منسية حقاً (عيّنة يدوية).

---

## Phase 5: التقوية والصقل (P1 متبقٍّ ثم P2)

### P1
| # | الخطوة | الفرق | الملفات الرئيسية | القبول | المراجعة |
|---|---|---|---|---|---|
| 5.1 | تقوية الـAPI المحلي | QA#6 + BE#10 (الجزء الثاني) | `vite.config.ts`، `server/live.ts`، `src/lib/gemini.ts` | POST بـtext/plain من أصل آخر يُرفض. حد للجسم. `serverStatus()` بـTTL قدره 30 ثانية | ناقد QA + ناقد BE |
| 5.2 | `RATE` + `useSpeak()` + TTS بـBlob URL وسقف `proCache` | FE#6 + BE#9 | `src/lib/voice.ts`، `src/immerse/Player.tsx`، `src/immerse/MinedReview.tsx`، `src/read/DictationLine.tsx`، `src/coach/Rephrase.tsx` | لا أرقام سرعة ملصوقة. زر التشغيل يُظهر حالة «يشغّل» ويوقف | ناقد FE + QA |
| 5.3 | Toggle و Steps (Steps بـ`ltr` للسطر الإنجليزي) | UI#5 | `src/ui.tsx`، `src/read/Stories.tsx`، `src/screens/Settings.tsx`، `src/Run.tsx` | 3 مفاتيح تصبح مكوّناً واحداً. تدقيق اتجاه bidi | ناقد UI + QA |
| 5.4 | توكنات radius و shadow + تحويل العناوين إلى `.fun` + تحذير lint | UI#6 + FE#5 (الجزء الثاني) | `src/index.css`، `src/ui.tsx`، `src/icons.tsx`، وغيرها | لا `rounded-[.875rem]` أو `rounded-[1.25rem]` متبقية | ناقد UI + QA |
| 5.5 | جرد مكوّنات DESIGN.md وجدول التباين المولَّد | UI#7 | `DESIGN.md` | يطابق الكود | ناقد UI |

### P2
| # | الخطوة | الفرق | ملاحظة |
|---|---|---|---|
| 5.6 | خروج الورقة + تلاشٍ متقاطع عند تبديل التبويب والمهمة | UI#8 + Motion#8 + FE#9 + UX#7 | CSS فقط، مع feature detection، ويحل محل الـswoosh المحذوف |
| 5.7 | «فرق الحَكَم» | Motion#6 | CSS فقط، بلا صوت |
| 5.8 | Haptics أندرويد + مفتاح «اهتزاز» | Motion#7 | داخل `feedback()`، ومكتوم مع المايك |
| 5.9 | Shadowing بثلاث خطوات بلا بوابات | EdTech#9 + PM#13 | انظر التعارض C-5 |
| 5.10 | طابور إعادة تعلّم بدل وضع الإتقان | EdTech#8 | ثم حذف المفتاح |
| 5.11 | بطاقة تقدّم: وسيط زمن الاستدعاء + أيام نشطة / 4 + استبدال بلاطتي Figure في Home | EdTech#10 + UX#6 | يعتمد على 4.1 |
| 5.12 | مدخل المراجعة، المرحلة 2: إدخال العبارات السلبية | EdTech#5 | يعتمد على 1.5 و 4.2 |
| 5.13 | تجربة Kokoro صوتاً غير متصل | BE#11 | يُقاس الحجم والجودة قبل الاعتماد |
| 5.14 | e2e على Chromium بخمسة سيناريوهات | QA#8 | تُنقل إلى Phase 1 إن أمكن (انظر السؤال المفتوح 5) |
| 5.15 | تفكيك تدريجي إلى session hooks | FE#10 | فقط مع ميزة تلمس الملف |
| 5.16 | نظافة: `sounds.ts` إلى `pronModel.ts`، وحذف `preloadCompanion` | FE#8 + Motion#9 | — |
| 5.17 | BiquadFilter منخفض التمرير | BE#10 (الجزء الأول) | فقط بعد اختبار A/B على GOP (شرط QA) |
| 5.18 | مفتاح رسم Write | UX#8 | يُلغى إن أُخذ بالحل في C-1 |

---

## التعارضات بين الفرق وكيف حُلّت

| # | التعارض | الأطراف | الحل |
|---|---|---|---|
| C-1 | Write: يخرج من تبويب التمارين (PM) أم يبقى بطاقة فيه (UX) | PM مقابل UX | اعتمدنا PM: 4 بطاقات ورابط اختياري، لأنه يزيل قراراً قبل البدء، وكلا الفريقين رفض دمجه في الجولة. **سؤال مفتوح للمالك.** |
| C-2 | تمرين الصوت: شاشة جديدة بأزواج دنيا (PM) أم غلاف رقيق على WordSheet (UX) | PM مقابل UX | الغلاف الرقيق أولاً، مع شروط إنهاء PM (3 محاولات «جيد» أو 90 ثانية). الأزواج الدنيا إضافة لاحقة على المقيّم نفسه |
| C-3 | أولوية الاستئناف: P0 (PM و FE و BE) أم P1 (QA) | QA مقابل البقية | **P0**: السقف أطول من عمر الاتصال، فكل مكالمة طويلة تموت. أخذنا من QA حد المحاولة الواحدة والمراجعة على النص الجزئي |
| C-4 | دمج طوابير المراجعة: مرحلياً (EdTech) أم مرفوض (UX) | EdTech مقابل UX | الرفضان يتفقان على منع التداخل وعلى إبعاد المرآة. اعتُمدت مرحلة EdTech الأولى (متتالية بلا تداخل، بمكوّنات موجودة)، والعبارات لاحقاً، والمرآة خارجاً دائماً |
| C-5 | Shadowing: درجتان ببوابة إيقاع (PM) أم 3 بلا بوابة (EdTech) | PM مقابل EdTech | 3 بلا بوابات: مطابقة pitch على صوت YouTube غير موثوقة. والدرجة الأولى (استماع وتمتمة) بلا تقييم، فالعبء الفعلي قريب من اقتراح PM |
| C-6 | aria-live: داخل البطاقة (UI و FE) أم منطقة مشتركة (Motion) | UI و FE مقابل Motion | منطقة مشتركة واحدة عبر `feedback()`، والبطاقة بصرية فقط، تجنباً للإعلان المزدوج. ResultCard من FE يُدمج في Feedback |
| C-7 | عتبة صوت الخطأ: 0.6 (EdTech) أم 0.7 (Motion) | EdTech مقابل Motion | 0.7 عبر `tier()`، مع تسجيل ومعايرة بعد نحو 200 محاولة |
| C-8 | AudioContext مشترك (BE) أم لا دمج (QA) | BE مقابل QA | لا دمج الآن. resume + إغلاق المحلل + الكتم. الدمج المحدود فقط عند ظهور خطأ مقاس (ADR-002) |
| C-9 | مرشح منخفض التمرير: BiquadFilter (BE) أم سياق 16 kHz (QA) | BE مقابل QA | لا سياق بـ16 kHz (يكسر Firefox). BiquadFilter أصلي بعد اختبار A/B فقط (5.17) |
| C-10 | سك الـtoken: عند النقر (UX) أم بعد تثبيت المشهد (BE) | UX مقابل BE | متوافقان: من الخطة المشهد ثابت فيُسك عند النقر، ومن المنتقي بعد الاختيار، ويُعاد السك بعد 50 ثانية |
| C-11 | `phrases`: للمسار كله (FE و PM) أم للمؤشر فقط (BE) | FE مقابل BE | للمؤشر فقط. التلوين والتقييم بلا انحياز |
| C-12 | `safeSet` (QA) و `prefs.ts` (FE) | QA و FE | دُمجا في `lib/prefs.ts` واحد (0.2) |
| C-13 | ترقيات Dexie من ثلاثة فرق | BE و PM و EdTech | ترقية v7 واحدة في 1.4، ومالك واحد لـ`db.ts` |
| C-14 | `linear()` spring: اختياري (UI) أم مرفوض (Motion) | UI مقابل Motion | خارج الخطة إلا كصقل اختياري ضمن 5.6 |

---

## أسئلة مفتوحة تحتاج قرار المالك

1. **Write:** يخرج من تبويب التمارين ويصبح رابطاً اختيارياً قبل الجولة (توصيتنا)، أم يبقى بطاقة خامسة؟
2. **قائمة التردد للتغطية:** أي مصدر بترخيص حر نعتمد (مشتق من NGSL أو قائمة ترجمات أفلام)؟ وهل يُقبل حجم بضعة KB في الحزمة؟
3. **عتبات `tier()` (0.9 و 0.7) وسقف المكالمة المؤقت (9 دقائق):** هل نقبلها نقطة بداية حتى تتوفر بيانات المعايرة؟
4. **التصدير الاحتياطي:** هل يشمل الوسائط المستوردة (صوت وفيديو) افتراضياً، رغم الحجم الكبير المحتمل؟
5. **الاختبارات الطرفية (Playwright e2e):** هل ننقلها إلى Phase 1 لحماية إصلاحات P0 مبكراً، أم تبقى P2؟
