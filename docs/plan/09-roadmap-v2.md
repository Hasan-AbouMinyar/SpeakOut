# 09 — خارطة الطريق v2: التنفيذ المدموج بممرّات متوازية

> تاريخ الإعداد: 2026-12-08. تحلّ محل Phase 1–5 في `04-roadmap.md`. **Phase 0 يبقى كما هو حرفياً** (قيد التنفيذ الآن).
> تدمج بنود `04-roadmap.md` الباقية مع خطوات المناطق الجديدة: STRUCTURE-* و CONVERSATION-* (`06-new-structure.md`)، MODELS-* (`07-models-and-tools.md`)، VISUAL-* (`08-visual-redesign.md`)، وقواعد `05-learning-science.md`.
> قرارات المالك: Write يخرج من التمارين؛ `tier()` 0.9/0.7 وسقف 9 دقائق؛ النسخ الاحتياطي بلا وسائط افتراضياً (اختيار تفعيل)؛ **Playwright e2e ينتقل إلى Phase 1**.

## مبادئ الترتيب (إضافة على مبادئ 04)

1. **ممرّات بملكية ملفات منفصلة.** كل مرحلة مقسّمة إلى ممرّات (lanes). كل ملف له **مالك واحد** في المرحلة. لا يعدّل ممرّ ملفاً يملكه ممرّ آخر.
2. **القطع العابرة (cross-lane hunks):** إن احتاجت خطوة تعديلاً صغيراً في ملف يملكه ممرّ آخر، فالمالك ينفّذه كبند فرعي مذكور تحت ممرّه بعلامة ↩. لا PR يلمس ملفات ممرّين.
3. **عقود الواجهات أولاً.** في أول يوم من كل مرحلة تُثبَّت أنواع TypeScript للعقود بين الممرّات (مثلاً `TalkProps`، `ReviewSource`، `SpeakTaskProps`) في ملف `*.types.ts` يملكه الممرّ المنتِج، ثم تعمل الممرّات بالتوازي ضدها.
4. **لا نصقل ما سيُحذف.** أي تعديل في 04 على ملف سيُحذف أو يُعاد بناؤه (`Write.tsx`، `Run.tsx`، مراجعة القصص، MinedReview كشاشة، منتقي المشاهد) يُلغى أو يُقلَّص إلى الحد الأدنى الضروري للأمان.
5. **ترحيل الشاشات إلى الإطار** (TaskScreen، AnswerFooter، ResultFrame) يحدث **عند إعادة بناء الشاشة** في Phase 3–4، لا كموجة منفصلة في Phase 2.
6. **ملفات بمالك ثابت عبر المراحل:** `src/lib/db.ts` (مالك واحد، ترقية v7 واحدة في Phase 1، C-13)؛ `package.json` (ممرّ QA/البنية في كل مرحلة، الطلبات عبره).
7. **بوابة لكل مرحلة:** ناقد الفريق صاحب القرار + QA لكل خطوة، ومواصفة e2e للمرحلة خضراء قبل بدء التالية.

**اختصارات المراجعين:** فرق 04 (PM، EdTech، UX، UI، Motion، FE، BE، QA) + نقّاد المناطق الجديدة: **STR** (الهيكل)، **CONV** (المحادثة)، **MOD** (النماذج)، **VIS** (البصري).

---

## Phase 0: شبكة الأمان والأخطاء النازفة — **بلا تغيير**

البنود 0.1–0.6 كما في `04-roadmap.md` (سقف 540 ث، أمان التقدّم والنسخ الاحتياطي، حدود الأخطاء، حذف مخزن صوت المكالمة، استئناف Live، MicHealth). البوابة نفسها.
**ملاحظة واحدة:** قرار المالك «النسخ الاحتياطي يستبعد الوسائط المستوردة افتراضياً مع اختيار تفعيل» يدخل في 0.2 إن لم يكن مُنفّذاً؛ وإلا يُضاف في R4.6.

---

## Phase 1: الأسس — الإشارة، البيانات، المستوى الواحد، الحَكَم، البيانات المجانية، حزام e2e

**هدف المرحلة:** كل دليل (صوت، خطأ، عبارة، حقيقة) يُكتب في مكان واحد، بمستوى واحد، ويحميه e2e.

### الممرّ 1A — المايك والتقييم
**يملك:** `src/lib/speech.ts`، `src/lib/track.ts`، `src/lib/phonemes.ts`، `src/read/SayLine.tsx`، `src/read/Stories.tsx`، `src/Run.tsx`، `src/WordSheet.tsx`، `src/App.tsx`، `src/immerse/Player.tsx`، `src/immerse/VoiceQuestions.tsx`، `src/ui.tsx`.

- **R1.1 خط المايك الواحد + أخطاء Web Speech + وضع بلا Web Speech** (=04 §1.1، ADR-001)
  - depends_on: Phase 0
  - القبول: كما في 04 §1.1، **مع حذف** أي عمل في `Write.tsx`.
  - المراجعة: Motion + EdTech + QA
- **R1.2 مصدر العتبات `tier()`** (=04 §1.3، ADR-008)
  - depends_on: R1.1
  - القبول: كما في 04 §1.3 (0.9 hit، 0.7 near، بوابة الجولة 0.8 حتى تفكيكها في R3.8).
  - المراجعة: Motion + EdTech + QA
- ↩ قطع لممرّات أخرى: استدعاءات sfx في Stories وApp (لـR1.3)؛ تنظيف إشارة الذاكرة في Stories وSayLine (لـR1.5)؛ إزالة `state.bag`/`state.level` من Run وStories (لـR1.6، R1.7).

### الممرّ 1B — هدوء التغذية والمكالمة
**يملك:** `src/lib/sfx.ts`، `src/domain/companion/mood.ts`، `src/lib/callreview.ts`، `src/live/LiveTalk.tsx`، `src/screens/Home.tsx`، `src/learner/Diagnostic.tsx`، `src/immerse/Immerse.tsx`.

- **R1.3 حارس الأصوات ومعاني الأصوات** (=04 §1.2 مقلَّصاً، ADR-009)
  - depends_on: Phase 0
  - القبول: صفر sfx أثناء Live؛ `correction` إيماءة محايدة؛ hit وearn في المراجعة فقط؛ أصوات النتائج مكتومة والمايك مفتوح؛ AudioContext عند أول pointerdown. **يُلغى** «طيّ لوحة التصحيح إلى عدّاد» لأن R3.4 يحذف اللوحة كلها.
  - المراجعة: Motion + QA
- ↩ قطع: حذف الدمج اليدوي للأهداف في LiveTalk (لـR1.6)؛ hunk `LiveSpeech` في LiveTalk (لـR1.1)؛ تباين Home (لـR1.13).

### الممرّ 1C — البيانات والمستوى والخيط
**يملك:** `src/lib/db.ts`، `src/lib/memory.ts`، `src/lib/store.ts`، `src/lib/prefs.ts`، `src/lib/learner.ts`، `src/domain/learner/mastery.ts`، `src/domain/learner/stopwords.ts`، `src/lib/facts.ts`، `src/domain/session/thread.ts`، `src/lib/storymaker.ts`، `src/screens/Settings.tsx`.

- **R1.4 ترقية Dexie v7 الواحدة** (=04 §1.4 + STRUCTURE-1 + مخطط CONVERSATION-4 + حقول MODELS-4)
  - depends_on: Phase 0
  - الملفات الإضافية: `src/lib/facts.ts`، `src/lib/facts.test.ts`
  - القبول:
    - ترقية v7 **واحدة** تضم: `reviews`، حقول phrases (`kind: chunk|word`، `source`)، `facts: '++id, &norm, category, at, lastUsed'`، `doneToday.ids` بأنواع المحطات، و`device`/`dtype` على `attempts`. لا v8.
    - لا جداول `items` ولا `evidence`.
    - ترحيل idempotent مُختبر على حالة مصدّرة حقيقية؛ الحقائق داخلة في نسخة 0.2 الاحتياطية.
    - `selectFacts()` ترجع ≤8 أحدث + حقيقة متابعة واحدة وتحدّث `lastUsed` (اختبار وحدة).
    - بقية قبول 04 §1.4 (الكلمات الوظيفية، مسافة التحرير 1، فشل الصوت لا يلمس FSRS).
  - المراجعة: EdTech + BE + STR + QA
- **R1.5 بنك العبارات الواحد** (=04 §1.5 بلا Write، ADR-005)
  - depends_on: R1.4
  - القبول: كما في 04 §1.5؛ قاعدة «استُعملت مرتين دون طلب ← مملوكة» واحدة في `memory.ts` مع اختبار؛ `state.bag/pending/graduated` تُرحَّل إلى `db.phrases`.
  - المراجعة: PM + EdTech + QA
- **R1.6 مستوى واحد** (=04 §1.6 بلا Write، ADR-006)
  - depends_on: R1.4
  - القبول: grep لا يجد `state.level` ولا `profile().level` كمصدر مستقل؛ شريحة المستوى محذوفة من الإعدادات؛ WordSheet ورف القصص يقرآن `overall(mastery)`.
  - المراجعة: PM + EdTech + QA
- **R1.7 SessionThread و`pickTargets(band, theme)`** (=STRUCTURE-2)
  - depends_on: R1.5، R1.6
  - القبول: `buildThread()` يرجع ≤3 أهداف، ≤8 حقائق، والمستوى = `overall(mastery)`؛ grep لا يجد `state.bag`.
  - المراجعة: STR + EdTech + QA

### الممرّ 1D — الحَكَم والبيانات المجانية
**يملك:** `src/ports/judge.ts` (جديد)، `src/adapters/judge.ts` (جديد)، `src/lib/gemini.ts`، `src/lib/immersion.ts`، `src/lib/dictionary.ts` (جديد)، `src/lib/tutor.ts`، `src/lib/examples.ts` (جديد)، `scripts/data/*`، `src/content/freq.json`، `public/data/tatoeba-*.json`، `docs/licenses.md`.

> **انحراف مقصود عن 04 §1.7:** المنفذ في `ports/judge.ts` لا `ports/speech.ts` (الأخير ملك ممرّ المحادثة في Phase 2). ونقل نقاط الاستدعاء يحدث في R2.7 لأن `SpeakTask` يملك تلك الملفات.

- **R1.8 منفذ Judge + محوّله** (=04 §1.7 جزء المنفذ، ADR-011)
  - depends_on: Phase 0
  - القبول: منفذ واحد؛ Groq يعمل عند 429؛ لا منفذ نسخ ثانٍ.
  - المراجعة: BE + MOD + QA
- **R1.9 تلميحات الحَكَم** (=MODELS-5)
  - depends_on: R1.8
  - القبول: القطع الهدف تُمرَّر `prompt` لـGroq وتلميحاً لـGemini؛ درجات GOP لا تتغيّر لعيّنة صوت ثابتة مع التلميح أو بدونه.
  - المراجعة: MOD + QA
- **R1.10 بيانات التردد NGSL** (=MODELS-1)
  - depends_on: —
  - القبول: `freq.json` <15 KB gzip وخارج الحزمة الأولى؛ الترخيص مسجّل في `docs/licenses.md` (الشحن محجوب حتى التحقق)؛ اختبار lemma/تصريف لأعلى 100 كلمة.
  - المراجعة: MOD + EdTech + QA
- **R1.11 طبقة القاموس المجاني** (=MODELS-2 جزء البيانات)
  - depends_on: —
  - القبول: البحث الثاني لنفس الكلمة بلا شبكة (`db.cache` بمفتاح `dict:<word>`)؛ `tutor.ts` لا يسأل Gemini عن IPA أو التعريف؛ لا رفع لإصدار Dexie. (واجهة WordSheet في R4.4.)
  - المراجعة: MOD + QA
- **R1.12 أمثلة Tatoeba نصاً** (=MODELS-6 جزء البيانات)
  - depends_on: R1.10
  - القبول: أزواج مغطاة ≥95% بـNGSL مع معرّفات النسب؛ الشظايا <2 MB؛ بلا صوت.
  - المراجعة: MOD + EdTech

### الممرّ 1E — أساس التصميم وحزام الجودة
**يملك:** `src/index.css`، `src/design/contrast.test.ts`، `src/Illo.tsx`، `src/shell/Shell.tsx`، `DESIGN.md`، `PRODUCT.md`، `docs/RFC-001-c1-c2-platform.md`، `playwright.config.ts`، `e2e/*`، `package.json`.

- **R1.13 التوكنات + التباين** (=04 §2.1 مقدَّماً + VISUAL-1)
  - depends_on: —
  - القبول: كل زوج ≥4.5 (≥3 للكبير) في الوضعين؛ `--tint-*`/`--on-tint-*` للوضعين؛ `--mimo-a/b/c` والأزرق الافتراضي بلا تغيير مرئي؛ `[data-mic=open] .deco` متوقفة؛ متغيّر `short:`؛ لا نص جديد بـ`--pastel-ink`.
  - المراجعة: UI + VIS + QA
- **R1.14 عشرة أنواع Illo** (=VISUAL-2)
  - depends_on: —
  - القبول: 29 نوعاً، التعليق مطابق، `.deco` و`aria-hidden`، زيادة ≤10 KB gzip.
  - المراجعة: VIS + FE
- **R1.15 حزام Playwright e2e** (=04 §5.14 منقولاً بقرار المالك)
  - depends_on: Phase 0
  - الملفات: `playwright.config.ts`، `e2e/phase0.spec.ts`، `package.json`
  - القبول: Chromium بحجمي هاتف وحاسوب؛ سيناريوهات Phase 0 (استيراد/تصدير، حد الخطأ، انقطاع Live مموّه، MicHealth بمايك وهمي) خضراء في `npm run check`؛ محاكاة token وJudge قابلة لإعادة الاستعمال.
  - المراجعة: QA + FE
- **R1.16 كتابة السياسة وتصحيح الوثائق** (=04 §1.8)
  - depends_on: —
  - القبول: كما في 04 §1.8 + سياسة التصحيح المحدّثة (prompt أولاً في المراجعة، 05 §A.8).
  - المراجعة: PM + UI

**بوابة Phase 1:** `npm run check` + `e2e/phase0.spec.ts` + `e2e/phase1.spec.ts` (عبارة من المكالمة تظهر هدفاً في الجلسة التالية؛ مستوى واحد ظاهر في كل الشاشات). جلسة يدوية على Chrome وFirefox.

---

## Phase 2: المحرّكات المشتركة والإطار البصري

**هدف المرحلة:** كل الأجزاء التي ستُركّب منها الأسطح جاهزة ومختبرة: الإطار، التغذية، النتيجة، الماسكوت، محرّك مهام الكلام، المقيّم الواحد، Recall، نواة المحادثة، الدوال النقية.

### الممرّ 2A — الإطار والتغذية والنتيجة
**يملك:** `src/ui.tsx`، `src/ui/AnswerFooter.tsx`، `src/ui/ResultFrame.tsx`، `src/ui/FaceRate.tsx`، `src/ui/MicOrb.tsx`، `src/session/LessonBar.tsx`، `src/session/PromptCard.tsx`، `src/session/EnSlot.tsx`، `src/session/GapCard.tsx`، `src/lib/feedback.ts`، `src/index.css`.

- **R2.1 TaskScreen + LessonBar + PromptCard/EnSlot** (=04 §2.3 بلا ترحيل الشاشات + VISUAL-4)
  - depends_on: R1.13
  - القبول: `h-dvh` وsafe areas و`data-mic`؛ LessonBar بـ4 أجزاء والأول مملوء؛ X يخرج مباشرة إلا أثناء تسجيل/مكالمة/محاولة غير محفوظة؛ انحراف EnSlot ≤8px عبر 4 أنواع خطوات؛ الترجمة تحت EnSlot وخلف «المعنى» من B2.
  - المراجعة: UI + VIS + FE + QA
- **R2.2 AnswerFooter + `feedback()` + aria-live** (=04 §2.4 + VISUAL-5)
  - depends_on: R2.1
  - القبول: 3 حالات (hit / again بنسختي near وprompt / miss)؛ «صلّحتها بروحك» بعد again؛ إعلان واحد للحكم النهائي؛ reduced motion = لون فقط.
  - المراجعة: UI + Motion + EdTech + QA
- **R2.3 ResultFrame + FaceRate** (=04 §2.5 + VISUAL-6)
  - depends_on: R2.1، R2.6
  - القبول: الأسطر الثلاثة والزر = السطر الثالث؛ إحصاءات المقيس فقط؛ الطلاقة مقابل وسيط 4 جلسات وهبوطها «≈» محايد؛ ≤2 شرائح «تقدر تقول توا»؛ بلا تمرير عند 360×640.
  - المراجعة: UI + EdTech + QA
- **R2.4 MicOrb v2** (=VISUAL-7)
  - depends_on: R1.13
  - القبول: هالة بمستوى الدخل؛ حالة «المايك ساكت»؛ حلقة مؤقّت بنقاط 3 جولات بأزمنة يمرّرها المستدعي؛ قوس تفكير بطلب المستدعي فقط. (لا متغيّر «بالعربي» — محذوف، 06 §7.)
  - المراجعة: VIS + Motion + QA
- **R2.5 GapCard**
  - depends_on: R2.1
  - القبول: مقطع فرق واحد فقط في الـAPI؛ «قولها» يفتح SayLine.
  - المراجعة: VIS + EdTech

### الممرّ 2B — الماسكوت
**يملك:** `src/companion/Companion.tsx`، `src/companion/MimoBall.tsx`، `src/read/DictationLine.tsx`. (`mood.ts` ملك 2B في هذه المرحلة.) + `src/domain/companion/mood.ts`.

- **R2.6 انقسام الماسكوت** (=VISUAL-3)
  - depends_on: R1.13
  - القبول: `still` يوقف rAF (الأنماط ثابتة 500ms)؛ MimoBall SVG بلا hooks و60 نسخة <16ms؛ مزاجا `sleepy` و`nodding` مع `MOOD_AR`؛ DictationLine يستعمل MimoBall؛ لا وجه حزين معروض.
  - المراجعة: VIS + Motion + FE

### الممرّ 2C — محرّك مهام الكلام والمقيّم الواحد
**يملك:** `src/speak/SpeakTask.tsx`، `src/speak/SpeakTask.types.ts`، `src/read/SayLine.tsx`، `src/read/QuickQuiz.tsx`، `src/learner/Diagnostic.tsx`، `src/lib/diagnose.ts`، `src/immerse/VoiceQuestions.tsx`، `src/WordSheet.tsx`، `src/Run.tsx`، `src/lib/phonemes.ts`، `src/domain/pronunciation/analyse.ts`، `src/domain/pronunciation/ctc.ts`.

- **R2.7 SpeakTask + مقيّم SayLine الواحد + نقل نقاط استدعاء الحَكَم** (=STRUCTURE-3 + 04 §1.7 جزء نقاط الاستدعاء)
  - depends_on: R1.2، R1.8، R2.1
  - القبول: الاختبار وسؤال «قل» لـA2 وVoiceQuestions تعمل عبر SpeakTask بمسجّل واحد ومسار Judge واحد؛ WordSheet وقراءة Run تستعمل SayLine؛ كل محاولة تكتب `db.sounds`؛ grep لا يجد مقيّم `useLive` خارج SayLine ولا `transcribe(state.transcribeModel` خارج المحوّل.
  - المراجعة: STR + BE + EdTech + QA
- **R2.8 GOP للكلام الحر** (=MODELS-4)
  - depends_on: R2.7
  - القبول: Run/Retell ومراجعة المكالمة تنتج `tier()` لكل كلمة وتكتب `db.sounds`؛ لا نموذج ولا خوارزمية GOP جديدة؛ اختبار وحدات متوقعة مشتقة من النص؛ تقييم إجابة 45 ث <3 ث على حاسوب متوسط (WASM).
  - المراجعة: MOD + BE + QA

### الممرّ 2D — المراجعة الواحدة
**يملك:** `src/review/Recall.tsx`، `src/review/sources.ts`، `src/review/sources.types.ts`، `src/immerse/MinedReview.tsx`، `src/read/Stories.tsx`، `src/lib/memory.ts`.

- **R2.9 شاشة Recall فوق `ReviewSource`** (=04 §4.1 + §4.2 + STRUCTURE-4 + VISUAL-10 جزء البطاقة)
  - depends_on: R1.4، R2.2 (للتذييل)، R2.7 (للمقيّم)
  - القبول: متتالٍ حسب المصدر بشريط واحد وسقف `min(due,12)`؛ لا خلط أنواع في الجديد (C-4)؛ الجمل المستخرجة بموجّه صوتي فقط وYouTube/blob سليمان؛ تقييم تلقائي (Good/Hard/Again) بلا أزرار، وFaceRate فقط للمستخرج بلا مايك؛ زر «تلميح» واحد بثلاث درجات؛ مراجعة القصص بالقراءة بصوت محذوفة؛ الكتابة افتراضية بلا Web Speech؛ قلب 320ms وcross-fade مع reduced motion.
  - المراجعة: EdTech + UX + VIS + QA

### الممرّ 2E — نواة المحادثة (بلا واجهة)
**يملك:** `src/domain/talk/instruction.ts`، `src/domain/talk/engine.ts`، `src/domain/talk/chips.ts`، `src/domain/talk/targets.ts` (+ اختباراتها)، `src/domain/talk/talk.types.ts`، `src/domain/roleplay/scenarios.ts`، `src/ports/speech.ts`، `src/adapters/gemini-live.ts`، `src/adapters/chain-talk.ts`، `server/live.ts`.

- **R2.10 مركّب التعليمات والافتتاحية** (=CONVERSATION-1)
  - depends_on: Phase 0 (0.1، 0.5)، R1.7
  - القبول: كل الخانات؛ الوضع المفتوح بلا نص عدائي أو ضغط؛ لقطة اختبار تطابق `buildInstruction` الحالي في وضع المشهد؛ `LiveOptions.opening` يحل محل النص المكتوب؛ الافتتاحية تسأل عن حقيقة المتابعة إن وُجدت.
  - المراجعة: CONV + EdTech + QA
- **R2.11 الخادم: severity + `google_search`** (=CONVERSATION-2)
  - depends_on: R2.10
  - القبول: `severity` 1–3 يمرّ إلى نوع Feedback؛ البحث فقط عند `mode==='open'` و`LIVE_SEARCH!=='off'`؛ قائمة VOICES مفروضة، بلا `voices.list`.
  - المراجعة: CONV + BE + QA
- **R2.12 منافذ `sendText`/`endTurn` + محوّل chain-talk + `pickEngine`** (=CONVERSATION-6 بلا واجهة + أجزاء المنفذ من CONVERSATION-3)
  - depends_on: R2.10، R1.8
  - القبول: chain-talk ينفّذ `SpeechToSpeech` من `lib/speech.ts` أو المسجّل+`transcribe()`، و`askJSON` (≤جملتين + feedback اختياري)، و`voice.ts` جملة بجملة؛ النقر أثناء صوت نور يطلق `interrupted`؛ كتابة الأدوار عند غياب المايك؛ `pickEngine` يختار B عند 429/503/502 أو الميزانية أو فشل WebSocket أو التفضيل؛ نفس الأحداث تصل للمراجعة من المحرّكين.
  - المراجعة: CONV + BE + QA
- **R2.13 بانيا الشرائح ومطابق الأهداف** (=أجزاء CONVERSATION-3 النقية)
  - depends_on: R1.7
  - القبول: 3 شرائح محلية (حقيقة/اهتمام/عبارة مستحقة) بلا AI؛ مطابق نصي مطبّع بلا تكرار (اختبارات وحدة).
  - المراجعة: CONV + QA

### الممرّ 2F — الدوال النقية والحزمة
**يملك:** `src/domain/session/strands.ts`، `src/domain/session/week.ts`، `src/domain/reading/coverage.ts`، `src/domain/pronunciation/functionalLoad.ts` (+ اختباراتها)، `src/content/storyIndex.ts`، `src/lib/learner.ts`، `src/App.tsx`، `package.json`، `e2e/phase2.spec.ts`.

- **R2.14 حمية الحزمة** (=04 §2.2، ADR-014)
  - depends_on: —
  - القبول: كما في 04 §2.2؛ الميزانية في `npm run check`.
  - المراجعة: FE + QA
- **R2.15 الدوال النقية للجلسة والتغطية والأصوات**
  - depends_on: R1.10
  - القبول: `strandMinutes(week)` نقية من طوابع موجودة بلا جدول؛ `week.ts` (بداية السبت محلياً، يوم الجلسة الرابع)؛ نواة `coverage.ts` من 04 §4.4 (<5ms لكل نص، lemmatization خفيف، استبعاد الكلمات الوظيفية)؛ `functionalLoad.ts` يرتّب /p/–/b/، /v/–/f/، /ɪ/–/e/، العناقيد قبل /θ ð/.
  - المراجعة: EdTech + STR + QA

**بوابة Phase 2:** كل المكوّنات في صفحة معرض (storybook-lite أو مسار dev) بالأحجام الخمسة والوضعين؛ اختبارات الوحدة خضراء؛ `e2e/phase2.spec.ts` (Recall حتى النهاية بمايك وهمي وبالكتابة؛ SpeakTask للاختبار؛ chain-talk بمحاكاة 429).

---

## Phase 3: الجلسة اليومية و«احكي مع نور»

**هدف المرحلة:** من Home إلى «خلصت اليوم» في جلسة واحدة بأربع محطات، والمكالمة مفتوحة يقودها المتعلّم.

### الممرّ 3A — مشغّل الجلسة واليوم والأبواب
**يملك:** `src/session/SessionRunner.tsx`، `src/session/steps/*.tsx`، `src/lib/learner.ts`، `src/screens/Home.tsx`، `src/screens/Practice.tsx`، `src/App.tsx`.

- **R3.1 SessionRunner بأربع محطات + اتحاد الخطة الجديد + الإنجاز وعقد الخروج** (=STRUCTURE-5 + 04 §3.1، ADR-012)
  - depends_on: R2.1–R2.3، R2.7، R2.9، R2.15
  - القبول: معرّفات الخطة `recall|input|talk|keep` + `drill|calibrate` اختياريان؛ مصدر المدخل بلا انتظار AI، وstorymaker مُسبق عند تحميل Home؛ الحد الأدنى دقيقتان ومسار العودة بعد 3 أيام (1←3←4) مُختبران؛ الخروج بعد المحطة 3 يحسب اليوم؛ منتصف الليل لا يكسر الحالة؛ لا toast ولا حركة ملصق والمايك مفتوح.
  - المراجعة: STR + UX + EdTech + QA
- **R3.2 Home البطل وشريط المسار** (=VISUAL-8 + بقايا 04 §3.2 «بداية هادئة بعد الغياب»)
  - depends_on: R3.1، R2.6
  - القبول: صفر قرارات للبدء وزر واحد؛ شريحة «دقيقتين بس»؛ عقد بأيقونة + نص و«غيّر» على الحالية؛ «أيام هذا الأسبوع x/4» بلا خسارة؛ `sleepy` بعد 3+ أيام؛ Figures محذوفة؛ لا StrandRing.
  - المراجعة: UX + VIS + QA
- **R3.3 تمرّن: 4 أبواب** (=VISUAL-9، يحل محل 04 §3.5)
  - depends_on: R1.14
  - القبول: 2×2 هاتف / 4 حاسوب؛ شارة `min(due,12)` على راجع؛ حلقة «اختيار اليوم»؛ Write ليس باباً ولا رابطاً.
  - المراجعة: PM + UX + VIS + QA
- ↩ قطع: حذف مسارات Write وRun من App (لـR3.8، R3.9)؛ ربط FirstRun (لـR3.10)؛ تشغيل الطابور العام من `queue.ts` (لـR3.5).

### الممرّ 3B — شاشة المكالمة ومراجعتها
**يملك:** `src/live/LiveTalk.tsx`، `src/live/TalkStage.tsx`، `src/live/TalkMenu.tsx`، `src/lib/callreview.ts`، `src/coach/Rephrase.tsx`، `src/learner/FactsSheet.tsx`، `src/lib/queue.ts`، `src/shell/Shell.tsx`، `src/live/Talk.types.ts`.

- **R3.4 المكالمة المفتوحة افتراضياً** (=CONVERSATION-3 واجهة + VISUAL-11 + بقايا 04 §3.2: سك مسبق ومفتاح «هادئ»)
  - depends_on: R2.10–R2.13، R2.4، R2.6
  - القبول: «احكي مع نور» يتصل بصفر اختيارات، المشاهد والضغط خلف «اختار مشهد» فقط؛ token يُسك عند التركيب ويُعاد بعد 50 ث؛ 3 شرائح تختفي بعد أول دور؛ «خلصت» = `endTurn()`؛ شرائح «عاودها/شوية بشوية/اشرحلي بالعربي» و`updateInstruction` ≤1 كل 30 ث؛ ورقة «⋯» تحوي الباقي؛ لوحة «تصحيح لحظي» وsfx التصحيح محذوفة؛ لا %، لا درجة، لا خط متموّج؛ الترجمة النصية تحت B2 افتراضياً ومحفوظة؛ احتفال الهدف مؤجل 800ms؛ مع المايك المفتوح تتحرك الهالة وحلقات الصوت فقط؛ نور زرقاء وشخصيات الدور MimoBall ملوّنة؛ FAB يفتح الوضع المفتوح.
  - المراجعة: CONV + VIS + UX + QA
- **R3.5 مراجعة نهاية المكالمة = المحطة 4** (=CONVERSATION-5 + VISUAL-10 جزء المراجعة)
  - depends_on: R3.4، R2.3، R2.5، R1.4
  - القبول: شخصية واعية بالمستوى وcoherence للمشهد فقط؛ المخطط يضيف `facts[]`، `helped[]`، `topics[]`، `canSayNow[]`؛ ≤3 تصحيحات prompt أولاً بمحاولة SayLine/Judge واحدة، والإصلاح = uptake؛ GapCard واحد؛ helped ← `addPhrases(source:'help')`، الأهداف ← `markPhrasesUsed`، أعلى 3 ← `recordErrors`، الحقائق ← facts؛ صفوف `kind:'talk'` مع mode وengine والقديمة مقروءة؛ فشل AI ← طابور + الأجزاء المحلية؛ مراجعة النص الجزئي بعد فشل الاستئناف؛ زر «التالي: …».
  - المراجعة: CONV + EdTech + QA
- **R3.6 شارة «مكالمة خفيفة» وربط المستوى B** (=CONVERSATION-6 واجهة)
  - depends_on: R3.4، R2.12
  - القبول: فشل A عند الاتصال ← B بصمت مع الشارة لا رسالة خطأ؛ لا تبديل تلقائي أثناء المكالمة.
  - المراجعة: CONV + QA
- **R3.7 ورقة «نور تتذكر…»** (=CONVERSATION-4 واجهة)
  - depends_on: R1.4
  - القبول: عرض، حذف واحدة، حذف الكل، مفتاح الإطفاء (بلا استخراج ولا حقن عند الإطفاء)، ملاحظة الإرسال إلى Gemini.
  - المراجعة: CONV + QA

### الممرّ 3C — تفكيك الجولة ولوحة التحضير
**يملك:** `src/speak/Retell.tsx`، `src/speak/PlanPad.tsx`، `src/Run.tsx` (حذف)، `src/Write.tsx` (حذف)، `src/lib/store.ts`، `src/lib/grammar.ts`، `vite.config.ts`.

- **R3.8 Retell ×3 وتفكيك Run** (=STRUCTURE-7)
  - depends_on: R2.7، R2.8، R2.4
  - القبول: 60/45/30 تحت B2 و90/60/45 من B2، 20 ث تخطيط، بلا تصحيح بين الجولات؛ كلمة/دقيقة وMLR كصفوف `calls` بنوع `retell` تغذي الإتقان؛ المرآة مصدر مدخل، Replay ← إصلاح ذاتي؛ المجدول ×2.5 ومكيّف المستوى محذوفان؛ grep لا يجد سلاح/كمين/الحَكَم في النصوص؛ `Run.tsx` محذوف أو ≤غلاف توجيه.
  - المراجعة: STR + EdTech + QA
- **R3.9 لوحة «حضّر» + LanguageTool بعد المهمة + حذف Write** (=STRUCTURE-8 جزء اللوحة + MODELS-7 جزء القواعد)
  - depends_on: R3.8، R1.8
  - القبول: لا تصحيح أثناء المهمة؛ `/api/lt` يرفض الأصل الآخر وغير JSON و>20 KB (اختبارات)؛ استدعاء واحد بعد المهمة، 429 ← `checkSentence` بصمت؛ ≤1 بند يصل مراجعة المحطة 4 ويُحفظ في `db.errors`؛ لا LanguageTool على نصوص الكلام (grep + اختبار)؛ شاشة Write ومسارها محذوفان.
  - المراجعة: STR + MOD + BE + QA

### الممرّ 3D — الإعداد الأول
**يملك:** `src/screens/FirstRun.tsx`، `src/lib/mic.ts`، `src/lib/offline.ts`.

- **R3.10 FirstRun** (=04 §3.4 + VISUAL-15 جزء FirstRun)
  - depends_on: R2.4، R2.6، R1.4
  - القبول: فحص المفتاح والمتصفح، مقياس المايك، المرساة، 3 اهتمامات تزرع `facts`، إجابة 20 ث، «نبنيو خطتك»؛ المرساة تظهر في تحية Home؛ لا تظهر لمستخدم لديه بيانات.
  - المراجعة: UX + VIS + QA

### الممرّ 3Q — الجودة
**يملك:** `e2e/session.spec.ts`، `e2e/talk.spec.ts`.
- **R3.11 e2e الجلسة والمكالمة** (=CONVERSATION-7 + جزء من STRUCTURE-14)
  - depends_on: R3.1–R3.10
  - القبول: Home ← «خلصت اليوم» على الهاتف والحاسوب بـLive وJudge محاكيين؛ token 429 ← المستوى B مع الشارة؛ نقر شريحة ← `sendText`؛ لا واجهة تصحيح ولا sfx قبل الإنهاء؛ المراجعة ≤3 تصحيحات prompt أولاً؛ حذف حقيقة يعمل.
  - المراجعة: QA + CONV + STR

**بوابة Phase 3:** `e2e/session.spec.ts` و`e2e/talk.spec.ts` خضراء؛ أسبوع استخدام فعلي للمالك يؤكد أن الجلسة تُنجز بلا تنقّل يدوي.

---

## Phase 4: الأسطح — اسمع واقرأ، الأصوات، خريطتي، الإعدادات، الإيقاع الأسبوعي

### الممرّ 4A — اسمع واقرأ
**يملك:** `src/read/Stories.tsx`، `src/read/Library.tsx` (جديد)، `src/read/TypeLine.tsx`، `src/read/DictationLine.tsx`، `src/read/QuickQuiz.tsx`، `src/immerse/Immerse.tsx`، `src/immerse/Player.tsx`، `src/lib/storymaker.ts`، `src/lib/immersion.ts`.

- **R4.1 مكتبة ومشغّل واحد** (=STRUCTURE-9 + 04 §4.3 + VISUAL-12 + 04 §5.9 الترديد)
  - depends_on: R2.7، R3.1
  - القبول: مكتبة تضم المدمج والشخصي والمستورد والمرآة؛ المشغّل القول أولاً والعربية بعد المحاولة؛ الترديد بثلاث نقاط بلا بوابات (C-5)؛ الكتابة والإملاء خلف `pencil` (الإملاء افتراضي من B2)؛ MCQ لـA2 فقط ومن B1 «قل السطر من معناه»؛ حفظ قطعة ← `db.phrases`؛ الحاسوب: النص منطقة التمرير الوحيدة.
  - المراجعة: EdTech + PM + VIS + QA
- **R4.2 دمج التغطية** (=04 §4.4 الجزء التطبيقي)
  - depends_on: R4.1، R2.15
  - القبول: لا نسب قريبة من 0% لمستخدم جديد؛ الشارة عند كفاية البيانات؛ storymaker ≤8 كلمات جديدة وكلمة لكل سطر؛ البودكاست يستهدف ≥95%.
  - المراجعة: EdTech + QA

### الممرّ 4B — الأصوات وWordSheet
**يملك:** `src/pron/SoundDrill.tsx`، `src/pron/MouthGuide.tsx`، `src/pron/MelodyChart.tsx`، `src/WordSheet.tsx`، `src/coach/Collocations.tsx`.

- **R4.3 باب الأصوات** (=04 §3.3 + STRUCTURE-10 + VISUAL-13، يحسم C-2)
  - depends_on: R2.7، R2.15، R1.14
  - القبول: الأهداف بالحِمل الوظيفي × الأخطاء؛ ينتهي بعد 3 «واضح» أو 90 ث ثم «التالي»؛ بلاطتا الزوج أزرار في «أيهما سمعت»؛ تسميات واضح/قريب/مرة كمان، بلا «accent»؛ ResultFrame.
  - المراجعة: PM + UX + EdTech + VIS + QA
- **R4.4 WordSheet الجديد** (=MODELS-2 واجهة + MODELS-6 واجهة + VISUAL-15 جزء WordSheet)
  - depends_on: R1.11، R1.12، R2.7
  - القبول: التسجيل البشري قبل Edge وفشله صامت؛ سطر نسب CC BY-SA؛ «قولها من المعنى» رئيسي و«زيدها للمراجعة»؛ ≤2 أمثلة Tatoeba بالمستوى والعربية تحتها؛ يبقى كسولاً؛ استدعاءات Gemini للكلمات −60%.
  - المراجعة: MOD + VIS + QA

### الممرّ 4C — خريطتي
**يملك:** `src/screens/Progress.tsx`، `src/learner/MyMap.tsx`، `src/learner/SkillBars.tsx`، `src/ui/StrandRing.tsx`، `src/ui/BallPile.tsx`.

- **R4.5 خريطتي المدموجة** (=STRUCTURE-11 + VISUAL-14 + 04 §5.11)
  - depends_on: R2.15، R3.8، R2.6
  - القبول: تبويب واحد بلا تمرير للصفحة؛ StrandRing وزوج الطلاقة بـsparkline من أيام Retell؛ 5 ألواح؛ كومة كرات SVG واحدة بوجوه سعيدة/محايدة؛ جداول مخفية؛ «أقدر نقول» لا نقاط؛ مدخل الاختبار هنا؛ لا مسار ولا أقفال ولا اسم مرحلة؛ بلاطات Progress المكرّرة محذوفة.
  - المراجعة: STR + VIS + EdTech + QA

### الممرّ 4D — الإعدادات والتخزين وقياس الصوت
**يملك:** `src/screens/Settings.tsx`، `src/lib/storage.ts` (جديد)، `src/lib/phonemes.ts`، `server/models.ts`، `server/tts.ts`.

- **R4.6 الإعدادات الجديدة** (=STRUCTURE-12 + VISUAL-15 جزء الإعدادات)
  - depends_on: R3.7
  - القبول: «نور تتذكر…» مربوطة؛ يوم Retell محفوظ؛ ملصقات الأقسام؛ الوسائط في النسخ الاحتياطي مطفأة افتراضياً مع اختيار؛ لا شريحة مستوى؛ لا منتقي مستوى تصحيح؛ لا `voices.list`.
  - المراجعة: UX + CONV + VIS + QA
- **R4.7 استمرار النموذج والتحميل الصادق والمسار التقريبي** (=MODELS-3)
  - depends_on: R4.6
  - القبول: `persist()` مرة بعد أول تحميل لا عند البدء؛ سطر الحجم والتقدّم في أول مرة فقط؛ `deviceMemory<4` أو فشل ← «تقييم تقريبي» بلا علامات أصوات؛ سطر حالة واحد و«فرّغ المساحة» يحذف هذا المستودع فقط؛ قائمة السماح مصفوفة والمجهول 404 (اختبار).
  - المراجعة: MOD + FE + QA
- **R4.8 قياس TTS** (=MODELS-7 جزء القياس)
  - depends_on: —
  - القبول: عدّ الطلبات غير المخزّنة وفشل Edge يومياً؛ «الصوت: Edge ✓ / احتياطي N» في الاستهلاك.
  - المراجعة: MOD + BE

### الممرّ 4E — الإيقاع الأسبوعي والتلاشي
**يملك:** `src/lib/learner.ts`، `src/domain/session/week.ts`.

- **R4.9 الإيقاع الأسبوعي وتلاشٍ بالمستوى والعدّادات** (=STRUCTURE-13 + 04 §5.12 مدموجاً)
  - depends_on: R3.1، R3.8
  - القبول: الأسبوع يبدأ السبت محلياً وأول جلسة تسأل عن الموضوع؛ يوم Retell = يوم الجلسة الرابع أو اختيار المتعلّم؛ بعد 4 أيام محادثة مفتوحة فقط؛ المثال المحلول يتلاشى بعد 3 نجاحات لكل وضع؛ الترجمة خلف «المعنى» من B2؛ التداخل داخل العبارات النشطة عند احتفاظ ≥85%.
  - المراجعة: EdTech + STR + QA

### الممرّ 4Q — الجودة
**يملك:** `e2e/surfaces.spec.ts`.
- **R4.10 e2e الأسطح**: مكتبة ← مشغّل ← حفظ قطعة ← تظهر في Recall؛ SoundDrill ينتهي بالشرطين؛ خريطتي بلا تمرير؛ حذف حقيقة من الإعدادات. المراجعة: QA.

**بوابة Phase 4:** أسبوع استخدام فعلي؛ QA وEdTech يتحققان يدوياً أن Recall يعرض كلمات منسية حقاً وأن Retell يرسم نقطتين على الأقل.

---

## Phase 5: التقوية والصقل والتجارب المشروطة والبوابة النهائية

| الممرّ | يملك | الخطوات | depends_on | القبول المختصر | المراجعة |
|---|---|---|---|---|---|
| **5A** تقوية الخادم | `vite.config.ts`، `server/live.ts`، `src/lib/gemini.ts` | R5.1 (=04 §5.1) | Phase 4 | POST text/plain من أصل آخر مرفوض؛ حد للجسم؛ `serverStatus()` بـTTL 30 ث | QA + BE |
| **5B** تشغيل الصوت | `src/lib/voice.ts`، `src/immerse/Player.tsx`، `src/immerse/MinedReview.tsx`، `src/read/DictationLine.tsx`، `src/coach/Rephrase.tsx` | R5.2 (=04 §5.2) | Phase 4 | `RATE` و`useSpeak()`؛ Blob URL وسقف `proCache`؛ زر التشغيل بحالة «يشغّل» | FE + QA |
| **5C** نظام التصميم | `src/index.css`، `src/ui.tsx`، `src/icons.tsx`، `DESIGN.md`، `src/screens/Settings.tsx`، `src/read/Stories.tsx` | R5.3 (=04 §5.3 Toggle فقط)، R5.4 (=§5.4)، R5.5 (=§5.5)، R5.6 (=§5.6) | Phase 4 | Toggle واحد؛ لا radius ملصوق؛ DESIGN.md يطابق الكود؛ خروج الورقة وcross-fade مع feature detection | UI + VIS + QA |
| **5D** النظافة والتغذية | `src/lib/feedback.ts`، `src/review/Recall.tsx`، `src/review/sources.ts`، `src/lib/sounds.ts`، `src/lib/pronModel.ts`، `src/adapters/audio/pcm.ts`، `src/companion/Companion.tsx` | R5.7 (=§5.8 haptics)، R5.8 (=§5.10 طابور إعادة التعلّم)، R5.9 (=§5.16)، R5.10 (=§5.17 BiquadFilter بعد A/B) | Phase 4 | الاهتزاز مكتوم مع المايك؛ مفتاح الإتقان محذوف؛ `preloadCompanion` محذوف؛ الفلتر فقط إن تحسّن GOP | Motion + EdTech + BE + QA |
| **5E** التجارب المشروطة | `src/lib/flags.ts`، `src/adapters/chain-talk.ts`، `src/lib/phoneme.worker.ts`، `server/kokoro/*`، `docs/plan/trials.md` | R5.11 (=MODELS-8)، R5.12 (=CONVERSATION-8) | R4.7، R4.8، R3.6 | كلها خلف أعلام ومطفأة؛ q4f16 فقط باتفاق ≥0.95 وتحسّن p50؛ Kokoro عملية Node منفصلة فقط عند فشل Edge >5%/7 أيام؛ hands-free فقط عند استعمال B >20%/أسبوعين؛ المؤجلات مسجّلة بسببها | MOD + CONV + QA |
| **5Q** البوابة النهائية | `e2e/visual.spec.ts`، `e2e/motion.spec.ts`، `e2e/reachability.spec.ts` | R5.13 (=STRUCTURE-14 + VISUAL-16) | 5A–5D | لقطات كل شاشة بخمسة أحجام وبالوضعين؛ لا تمرير للمستند؛ انحراف EnSlot ≤8px؛ فحص الحركة بـ`getAnimations()` + عيّنات Companion؛ حلقات التركيز؛ axe بلا مشاكل خطيرة؛ F1–F15 تُبلغ في ≤نقرتين أو كخطوة؛ grep الهيكل (06 §5.11) نظيف | QA + VIS + STR |

**بوابة Phase 5:** كل ما سبق أخضر + قائمة قبول `08-visual-redesign.md` §7 كاملة.

---

## بنود 04 الملغاة أو المدموجة (ولماذا)

| بند 04 | المصير | السبب |
|---|---|---|
| تعديلات `Write.tsx` في 1.5، 1.6، 2.3، 2.5 | **ملغاة** | Write يُحذف (R3.9)؛ لا نصقل ما سيُحذف |
| ترحيل الشاشات في 2.3 و2.4 و2.5 (Run، Stories، Immerse، LiveTalk، MyMap…) | **مدموجة** في إعادة بناء كل شاشة (R3.x، R4.x) | كل هذه الشاشات يُعاد بناؤها؛ الترحيل المزدوج تكرار |
| 1.2 «طيّ لوحة التصحيح إلى عدّاد» | **ملغى** | R3.4 يحذف اللوحة كلها (recast فقط أثناء المكالمة) |
| 1.7 نقاط الاستدعاء | **منقولة** إلى R2.7 | ملفاتها ملك SpeakTask؛ المنفذ وحده في R1.8 |
| 2.1 التباين | **مقدَّم** إلى R1.13 | التوكنات أساس كل الرسومات الجديدة |
| 3.2 رابط «غيّر المشهد» من الخطة | **مستبدل** بالمكالمة المفتوحة (R3.4) | لا منتقي قبل المكالمة؛ المشاهد خلف «اختار مشهد». السك المسبق و«هادئ» والبداية الهادئة باقية في R3.2/R3.4 |
| 3.3 SoundDrill | **مدموج** في R4.3 | نفس الشيء + ترتيب الحِمل الوظيفي (يحسم C-2) |
| 3.5 أربع بطاقات (جولة/قصص/مكالمة/أصوات) + رابط «حضّر أولاً» | **مستبدل** بالأبواب الأربعة (R3.3) | الجولة تتفكّك؛ «حضّر» صار لوحة داخل احكي |
| 4.1 + 4.2 | **مدموجة** في R2.9 | شاشة Recall واحدة فوق ReviewSource |
| 4.3 | **مدموج** في R4.1 | نفس المشغّل الجديد |
| 4.4 | **مقسوم**: النواة R2.15، الدمج R4.2 | دالة نقية مبكرة لأن الجلسة تعتمد عليها |
| 5.3 جزء Steps | **ملغى** | LessonBar يحل محله |
| 5.7 «فرق الحَكَم» | **ملغى** | «الحَكَم» متقاعد؛ GapCard يؤدي الوظيفة |
| 5.9 الترديد | **مدموج** في R4.1 | وضع في المشغّل |
| 5.11 بطاقة التقدّم | **مدموجة** في R4.5 وR3.2 | خريطتي ونقاط الأسبوع |
| 5.12 مراجعة المرحلة 2 | **مدموجة** في R2.9 وR4.9 | ReviewSource يشمل العبارات من البداية؛ التداخل عند ≥85% |
| 5.13 Kokoro | **مشروط** في R5.11 | يحتاج قياس فشل Edge، وعملية منفصلة لتعارض transformers v3/v4 |
| 5.14 e2e | **مقدَّم** إلى R1.15 | قرار المالك |
| 5.15 session hooks | **ممتص** | تفكيك Run وبناء SessionRunner يحققانه |
| 5.18 مفتاح رسم Write | **ملغى** | C-1 محسوم بقرار المالك |

## جدول الاعتماد بين المراحل (مختصر)

```
Phase 0 ──► Phase 1 (1A مايك | 1B هدوء | 1C بيانات | 1D حَكَم+بيانات حرة | 1E تصميم+e2e)
           └► Phase 2 (2A إطار | 2B ماسكوت | 2C SpeakTask | 2D Recall | 2E نواة المحادثة | 2F دوال نقية+حزمة)
              └► Phase 3 (3A جلسة+Home+أبواب | 3B المكالمة+المراجعة | 3C Retell+حضّر | 3D FirstRun | 3Q)
                 └► Phase 4 (4A اسمع واقرأ | 4B أصوات+WordSheet | 4C خريطتي | 4D إعدادات+نماذج | 4E أسبوع | 4Q)
                    └► Phase 5 (5A خادم | 5B صوت | 5C تصميم | 5D نظافة | 5E تجارب | 5Q بوابة)
```

داخل كل مرحلة: الممرّات تبدأ معاً بعد تثبيت العقود؛ اعتمادات داخل المرحلة (مثل R2.9 على R2.2) تعني ترتيب الدمج لا تداخل الملفات.
