# RFC-001: The Run → منصة C1–C2 (الجيل 2026)

الحالة: **موافق عليها · M0 و M1 خلصوا** · التاريخ: 2026-12-07

---

## 0. المهارات اللي نزلتها (find-skills)

| المجال | المهارة | المصدر / التثبيتات | الاستعمال |
|---|---|---|---|
| Speech-to-Speech | `gemini-live-api-dev` | google-gemini (رسمي) · 12.3K | Gemini 4 Live، ephemeral tokens، VAD، barge-in، transcription |
| Testing | `vitest` | antfu · 51K | اختبارات آلية لكل منطق التقييم والذاكرة |
| Architecture | `architecture-patterns` | wshobson · 26.5K | Clean / Hexagonal (ports & adapters) |
| موجودة من قبل | `transformers-js`، `design-motion-principles`، `userinterface-wiki`، `impeccable`، `text-to-speech`، `edge-tts`، `gemini-api-dev`، `arabic-design` | — | النطق على الجهاز، الحركة، الأصوات، التصميم |

لقيت وما نزلتش:
- **مهارات FSRS:** أقل من 50 تثبيت. مكتبة `ts-fsrs` الرسمية تكفي.
- **openai-realtime-voice:** فيها 193 تثبيت بس، ومصدرها غير موثوق. لو احتجناه نستعمل وثائق OpenAI الرسمية مباشرة.

## 1. حالة المشروع الحالية

- **التقنيات:** React 19 + Vite 8 + Tailwind 4 + TypeScript strict، وواجهة RTL.
- **حجم الكود:** حوالي 6,100 سطر في 33 ملف.
- **الخادم:** Vite middleware، والمفاتيح تبقى عليه:
  - `/api/interactions` يمر لـ Gemini.
  - `/api/groq` احتياطي.
  - `/api/tts`: أصوات Edge العصبية مع توقيت الكلمات، وElevenLabs اختياري.
  - `/hf`: نسخة محلية من الموديل.
- **البيانات:**
  - `localStorage`: حالة الجولة.
  - IndexedDB عن طريق Dexie (`the-run-learn` v2)، وجداولها: `progress`، `attempts`، `words` (فيها FSRS)، `answers`، `sounds`، `stories`.
- **الموجود ويشتغل:**
  - جولة الكلام: مرآة ← قتال ← تحليل ← إعادة.
  - الكتابة حرف حرف.
  - القراءة بصوتك مع تلوين مباشر للكلمات، وحَكَم Gemini.
  - موديل فونيمات على الجهاز (wav2vec2-espeak).
  - FSRS.
  - خطة يومية.
  - قصص مولّدة لك.
  - 14 قصة و30 قاعدة نطق.
- **المصادقة:** ما فيش. التطبيق لمستخدم واحد ويشتغل على جهازه (local-first).

### الفجوات

| # | الفجوة | الأثر |
|---|---|---|
| G1 | ما فيش محادثة صوتية حية. الموجود STT ← LLM ← TTS بالدور | ما فيش ضغط محادثة حقيقي ولا مقاطعة |
| G2 | التقييم الصوتي فونيمات بس: ما فيش GOP احتمالي، ولا تشديد مقاطع، ولا نغمة | ما نقدروش نقيسوا C1–C2 (التشديد والإيقاع هم الفرق) |
| G3 | ما فيش مدرب أداء وقت الكلام، ولا Native Rephrasing مصنّف حسب السياق | التحليل يجي متأخر بعد الجولة بس |
| G4 | FSRS يشتغل على كلمات مفردة بس، مش على جمل سياقية بالصوت | ناقص تعدين الجمل (Migaku) |
| G5 | ما فيش انغماس: لا YouTube، ولا بودكاست، ولا ملفات، ولا shadowing | ما فيش مدخلات أصلية |
| G6 | ذاكرة الأخطاء تحفظ أصوات وكلمات بس، مش نحو ولا collocations ولا passive/active | المحاكاة ما تقدرش تعيد أخطاءك داخل الحوار |
| G7 | ما فيش اختبارات آلية ولا lint ولا مجلد docs ولا provider interfaces | التوسع خطير |
| G8 | فيه رموز ✓ ✗ 💡 👌 في الواجهة | يخالف قاعدة: أيقونات SVG بدون إيموجي |

## 2. الموديلات المتاحة على مفتاحك (تحققت منها الآن)

| النوع | الموديلات |
|---|---|
| Live (bidi) | `gemini-4-live`، `gemini-4-live-translate`، `gemini-3.5-transcribe-live`، `gemini-3.8-live` (legacy) |
| TTS | `gemini-3.8-flash-tts`، `gemini-3.8-flash-lite-tts` (فيهم multi-speaker) |

ملاحظة: كون الموديل موجود في القائمة ما يضمنش حصة الطبقة المجانية. `gemini-4-hydrogen` مثلاً كان 20 طلب في اليوم بس. في M1 نقيس الحصة الحقيقية قبل ما نبني عليها.

## 3. المبادئ المعمارية

**المبدأ:** Hexagonal (Ports & Adapters). منطق التعلم ما يعرفش مين المزوّد.

```
src/
  domain/          ← منطق خالص بدون React وبدون شبكة، ومختبر بالكامل
    pronunciation/   GOP، محاذاة، تشديد، نغمة، تفسير عربي (L1-aware)
    delivery/        حشو، WPM، وقفات، تردد
    memory/          FSRS للكلمات والجمل والأخطاء، Passive→Active
    learner/         Error & Mastery Graph، تشخيص CEFR، الخطة اليومية
    roleplay/        سيناريوهات، ضغط، حقن الأهداف
  ports/           ← واجهات TypeScript
    SpeechToSpeech   connect() → LiveSession { sendAudio, interrupt, on('audio'|'transcript'|'turn') }
    PronunciationScorer  score(audio, text) → { phonemes, words, stress, prosody }
    TextModel        askJSON(), stream()
    Synthesizer      speak(text, voice) → { audio, wordTimings }
    Transcriber      transcribe(audio) → verbatim + timestamps
  adapters/        ← التنفيذ لكل مزوّد
    gemini-live/  openai-realtime/  local-phoneme/  azure-pa/  edge-tts/  gemini-tts/  gemini-text/  groq/
  app/             ← React: الشاشات والمكوّنات فقط
server/            ← طبقة البروكسي والأسرار
  providers/       registry يختار المزوّد حسب المفاتيح الموجودة في .env
  routes/          /api/live/token، /api/tts، /api/podcast، /api/interactions، /hf
```

**قاعدة الاختيار والبديل:** كل port عنده سلسلة مزوّدين. المجاني والمحلي أولاً، والمدفوع يشتغل بس لو حطيت مفتاحه:

| Port | الافتراضي (مجاني) | ترقية اختيارية (مفتاح) | بديل عند الفشل |
|---|---|---|---|
| SpeechToSpeech | Gemini 4 Live (WebSocket + ephemeral token) | OpenAI Realtime (WebRTC) | الوضع الحالي (STT ← LLM ← TTS) |
| PronunciationScorer | wav2vec2 على الجهاز + CTC-GOP + تحليل pitch محلي | Azure Pronunciation Assessment (فيه طبقة مجانية شهرية)، SpeechSuper، Speechace | فونيمات بس |
| Synthesizer | Edge Neural (مع توقيت الكلمات) | ElevenLabs، Cartesia، Hume | Gemini TTS، ثم صوت المتصفح |
| Transcriber | `gemini-3.5-transcribe-live` / verbatim | — | Web Speech API |

**الأمان:**
- المفاتيح ما تطلعش من `.env.local` أبداً.
- Gemini Live يشتغل بـ **ephemeral token** يصدره `/api/live/token`: استعمال واحد، وصلاحية قصيرة، والموديل والإعدادات مقفولة.
- OpenAI يشتغل بـ client secret بنفس الطريقة.

## 4. مخطط البيانات الجديد (Dexie v3، local-first)

```ts
phrases:   '++id, text, status, due, source, createdAt, [status+due]'
  // جملة أو عبارة متعدّنة: text، translation، audio (Blob)، sourceRef (فيديو + توقيت)،
  // card (FSRS)، status: 'passive' | 'active'، usedInSpeech: number
errors:    'key, type, count, lastSeen, due'
  // type: 'phoneme' | 'stress' | 'grammar' | 'calque' | 'collocation' | 'lexis'
  // key مثلاً 'phoneme:p>b' أو 'calque:make a decision→take a decision'
  // examples[]، card (FSRS حتى الأخطاء تتراجع)
sessions:  '++id, kind, at'
  // kind: 'live' | 'roleplay' | 'shadow' | 'podcast' | 'diagnostic'
  // transcript (مع التوقيت)، metrics، rephrasings، phrasesUsed
sources:   'id, kind, createdAt'
  // youtube | audio | text | podcast: segments[] {start, end, en, ar, analysis}
profile:   'id'
  // صف واحد: CEFR لكل مهارة {pron, fluency, lexis, grammar}، L1 = 'ar-LY'، الأهداف، الاهتمامات
```

- **N+1:** كل الشاشات تقرا بـ `bulkGet` أو `where(...).anyOf` أو مؤشرات مركّبة مثل `[status+due]`، وما فيش استعلام داخل حلقة. الكتابة تصير في transaction وحدة لكل جلسة.

## 5. الميزات المقترحة من عندي (المرحلة 3)

1. **CTC-GOP بدون محاذاة:** نحسب posterior كل فونيم من نفس logits الموديل الموجود، فيطلع رقم ثقة لكل صوت بدل «صح/غلط». ونفس الحساب يكشف الحذف والإضافة.
2. **التشديد والنغمة على الجهاز:**
   - نستعمل توقيت حروف العلة من إطارات CTC.
   - لكل مقطع نحسب الطاقة والـ pitch (مكتبة `pitchy`) والمدة، ونقارنها بالتشديد الصحيح في قاموس CMU (ستميز `thirTEEN` عن `THIRty`).
   - نقارن منحنى نغمتك مع **صوت Edge المرجعي لنفس الجملة**، وهذا موجود عندنا ومخزّن.
3. **خريطة مخارج الحروف (SVG متحرك):** مقطع جانبي للفم يوضح وضع اللسان والشفايف لأصعب 12 صوت على متحدث العربي: p، v، θ، ð، ŋ، ɪ/i، æ/ɛ، ʌ، r، w، ə، tʃ.
4. **تشخيص CEFR تكيفي في 5 دقائق:** قراءة بصوت، ثم وصف موقف، ثم إعادة صياغة، ثم رد سريع تحت الضغط. يطلع مستوى لكل مهارة، والخطة تتبنى عليه.
5. **تحدي الاستدعاء النشط:** في المحادثة الحية تجيك 3 عبارات من FSRS لازم تستعملها. الموديل يتحقق من الـ transcript، والعبارة تتحول من passive لـ active.
6. **اقتراح الكلمة وقت التردد (Fluently):** لو سكتّ أكثر من 1.8 ثانية في نص الجملة، يطلع لك اقتراح بدون ما ينقطع الحوار. يصير عن طريق function call غير حاجب (NON_BLOCKING).
7. **Pressure Dial:** سرعة كلام الوكيل ولكنته وعدد المقاطعات وصعوبة الأسئلة كلهم يتغيروا حسب أدائك في نفس الجلسة.
8. **هندسة التكلفة:**
   - كاش للـ TTS والتحليلات، وهو موجود.
   - session resumption و context compression في Live. **الاثنين مضبوطين في الخادم** (`server/live.ts`، `liveConfig`): `contextWindowCompression: { slidingWindow: {} }` و`sessionResumption` (مع handle عند الاستئناف) يتقفلوا داخل الـtoken المؤقت، فالمتصفح ما يقدرش يغيّرهم. المتصفح يحفظ آخر handle بس ويطلب token جديد بيه لما الخط يطيح (محاولة وحدة لكل انقطاع، ADR-003). سقف المكالمة يقعد 9 دقايق لين يتأكد الاستئناف في مكالمة حقيقية.
   - ميزانية دقائق Live يومية.
   - كل التحليل الصوتي على جهازك، بصفر تكلفة.

## 6. حدود صريحة (لازم تعرفها قبل ما نبدأ)

- **YouTube:**
  - Gemini يفهم روابط YouTube العامة مباشرة، ونستعمله لنطلع النص المقطّع بالتوقيت.
  - الصوت نفسه ما نحملوهش: هذا ضد شروط YouTube. المقطع يتشغل من مشغّل YouTube المدمج.
  - لذلك shadowing فيديوهات YouTube يقيّم الفونيمات والإيقاع بس. مقارنة النغمة الكاملة تشتغل في الملفات الصوتية اللي ترفعها أنت، وفي الجمل اللي نقراها بصوت Edge.
- **Gemini Live يشتغل بـ WebSocket مش WebRTC.** لمستخدم واحد على localhost الفرق في التأخير صغير. WebRTC يجي مع OpenAI Realtime لو حطيت مفتاح.
- **المزوّدين المدفوعين** (OpenAI، SpeechSuper، Speechace، Chivox، Cartesia، Rime، Hume):
  - نبني لهم الـ interface والتسجيل في الـ registry.
  - لكن أي adapter نقدر نختبره فعلاً لازم يكون له مفتاح.
  - adapter من غير مفتاح يبقى غير مُختبر، وما نسميهوش «جاهز».
- **المصادقة:** مش لازمة لمستخدم واحد. لو تبي الموقع على الإنترنت لأكثر من شخص، هذا milestone منفصل (backend حقيقي + قاعدة بيانات + حسابات).

## 7. خطة التنفيذ (Milestones)

كل milestone يخلص بـ: `tsc` نظيف + lint + اختبارات Vitest + build + تجربة في المتصفح + تحديث docs و CHANGELOG.

| M | المحتوى | المخرَج |
|---|---|---|
| **M0 الأساس** | Vitest واختبارات للمنطق الحالي (track، phonemes، memory، learner) · ESLint · مجلد docs (ARCHITECTURE، DATABASE، API، ENV، CHANGELOG) · ports و registry · استبدال الإيموجي بأيقونات SVG | قاعدة آمنة للتوسع |
| **M1 المحادثة الحية** | `/api/live/token` · محوّل Gemini Live (AudioWorklet 16kHz، تشغيل 24kHz، barge-in، transcription للطرفين) · Roleplay Agents (مقابلة تقنية، مفاوضة، اجتماع، مناظرة، يومي) مع Pressure Dial · حقن ذاكرة الأخطاء والعبارات المستهدفة · مراجعة بعد الجلسة (Langua) · العبارات الجديدة تدخل FSRS | تكلم مع وكيل حي وتقدر تقاطعه |
| **M2 النطق العميق** | CTC-GOP · التشديد · منحنى النغمة مقارنة بالمرجع · خريطة المخارج SVG · تفسير مخصص لمتحدث العربي · محوّل Azure اختياري | تقييم فونيم + تشديد + نغمة |
| **M3 مدرب الأداء** | مقاييس حية (حشو، WPM، وقفات، تردد) · اقتراح الكلمة عند التوقف · Native Rephrasing (مهني، عفوي، موجز، مقنع) · فحص collocations | Yoodli + Fluently |
| **M4 الانغماس** | YouTube، صوت، أو نص ← جمل مقطّعة + ترجمة + تحليل · Shadowing · تعدين الجمل لـ FSRS مع الصوت · بودكاست حواري من مستند مع نص متزامن وأسئلة صوتية | Trancy + Migaku + Audio Overviews |
| **M5 الذاكرة والتشخيص** | Error & Mastery Graph (Dexie v3) · Passive→Active · تشخيص CEFR · الخطة اليومية v2 | الموقع يعرفك فعلاً |
| **M6 الصقل** | الأداء، الكاش، ميزانيات Live، مراجعة الحركة والأصوات، accessibility | جاهز للاستعمال اليومي |

**الترتيب المقترح:** M0 ثم M1 أولاً، لأن المحادثة الحية هي أكبر فجوة وهي هدفك الأساسي: الكلام. بعدها M2 ثم M5 ثم M3 ثم M4 ثم M6.

---

## 8. البدائل المجانية لكل خدمة مدفوعة (حسب طلبك: «حتى الميزة مش موجودة ضيفها، وشوف بدائل مجانية»)

| المدفوع في الطلب | البديل المجاني المعتمد | الحالة |
|---|---|---|
| OpenAI Realtime (WebRTC) | **Gemini 4 Live** على مفتاحك المجاني (WebSocket + token) | **شغّال ومُختبر:** أول صوت بعد حوالي 0.7 ثانية، والمقاطعة شغالة |
| Semantic VAD | VAD من سيرفر Gemini Live (يكشف نهاية الفكرة ويدعم المقاطعة) + Silero VAD محلي عن طريق `@ricky0123/vad-web` لاكتشاف التردد | Gemini شغّال · Silero في M3 |
| SpeechSuper / Speechace / Chivox | wav2vec2-espeak على الجهاز (موجود) + **CTC-GOP** و**التشديد** و**النغمة** (`pitchy`، MIT) نبنيهم بنفسنا | الفونيمات شغالة · الباقي في M2 |
| Azure Pronunciation Assessment | فيه طبقة مجانية شهرية: نضيفه adapter اختياري لو حطيت مفتاح | M2 (اختياري) |
| Cartesia / Rime / Hume | أصوات Edge العصبية (شغّالة) + **Kokoro-82M** في المتصفح (`kokoro-js`، Apache-2.0، WebGPU) + Gemini TTS متعدد المتحدثين | Edge شغّال · Kokoro و Gemini TTS في M4 |
| YouGlish / PlayPhrase | **Tatoeba** (جمل حقيقية مع تسجيلات ناطقين، رخصة CC) + Gemini يلقى أمثلة | M4 |
| Ludwig / Ozdic | **Datamuse API** (مجاني، بدون مفتاح، يعطي الكلمات اللي تجي قبل وبعد الكلمة) + تقييم Gemini | M3 |
| NotebookLM Audio Overviews | Gemini يكتب حوار بين متحدثين + Edge بصوتين مع توقيت كل كلمة = نص متزامن مجاني | M4 |
| Trancy (YouTube) | Gemini يفهم روابط YouTube العامة مباشرة ويطلع جمل بالتوقيت + مشغّل YouTube المدمج | M4 |
| قاموس صوتي | Free Dictionary API (`dictionaryapi.dev`) + قاموس CMU (موجود) | M3 |

**ميزات من عندي (مش موجودة في أي منصة من المراجع):**
- **التحدي في وسط المكالمة:** العبارات المستهدفة تتحول للون الأخضر لحظة ما تقولها.
- **Pressure Dial:** الضغط يزيد وينقص وحده حسب أداءك.
- **الأخطاء القديمة ترجع لك:** الوكيل يصنع لك مواقف تحتاج فيها نفس القواعد اللي غلطت فيها.
- **منحنى نغمتك جنب نغمة الناطق الأصلي:** المرجع صوت Edge المخزّن عندنا، بصفر تكلفة (M2).

## 9. الحالة

| M | الحالة | التحقق |
|---|---|---|
| M0 | **خلص** | 32 اختبار Vitest · ESLint بدون أخطاء · build · docs (ARCHITECTURE، DATABASE، API، CHANGELOG) · أيقونات SVG بدل الإيموجي |
| M1 | **خلص** | اختبار حقيقي في المتصفح: صوت مسجّل دخل المايك ← تفريغ حرفي ← تصحيحين بالعربي ← كشف العبارة المستهدفة ← رد فيه تصحيح طبيعي (recast) ← مقاطعة شغالة ← مراجعة كاملة |
| M5 | **خلص** | نموذج مهارات (النطق، الطلاقة، المفردات، القواعد) يدمج اختبار المستوى + المكالمات + القراءة + العبارات بأوزان والأحدث أثقل · اختبار مستوى 5 دقائق مجرّب في المتصفح (التسجيل، الإيقاف التلقائي، تقييم الممتحن) · خريطة الأخطاء مع الاتجاه · الخطة اليومية v2 تبدا بأضعف مهارة · 56 اختبار |
| M6 | **خلص** | فحص axe-core على 7 شاشات: 0 مشاكل بعد التصليح · الكلمات تنفتح من الكيبورد (Tab ← Enter ← Escape يرجّعك للكلمة) · كاش الذكاء الاصطناعي: نفس السؤال ما يتسألش مرتين (مجرّب) · لوحة الاستهلاك وتنبيه الحصة في الرئيسية شغالين · المكالمة ما عادش تعيد الرسم 60 مرة في الثانية · 80 اختبار · `npm run check` نظيف · حد الـ12 دقيقة ما تجرّبش في مكالمة حقيقية (المايك مقفول في متصفح الاختبار) |
| M4 | **خلص** (يوتيوب والبودكاست ما تجرّبوش كاملين: الذكاء الاصطناعي كان مشغول) | مجرّب في المتصفح: استيراد نص ← جمل + ترجمة مخفية + ملاحظة + عبارات · المشغّل يوقف بالضبط آخر الجملة (3.00 ث) والمسافة تكمّل للجملة الجاية · حفظ جملة من ملف صوتي يقص مقطع WAV حقيقي (2.4 ث) · مراجعة بالصوت أول وFSRS يرجعها بعد 3 أيام · 74 اختبار · `npm run check` نظيف |
| M3 | **خلص** | مجرّب في مكالمة حقيقية في المتصفح: إنقاذ الكلمة يطلع بعد ~1.2 ث (كلمات تجي بعدها + تكملة للفكرة من الذكاء الاصطناعي) ويختفي لما الوكيل يتكلم · الوكيل يستنى 2.5 ث · السرعة من وقت الصوت الفعلي · إعادة الصياغة بأربع أساليب شغالة · collocations من Datamuse شغالة · 61 اختبار · `npm run check` نظيف |
| M2 | **خلص** (التشديد: قياس بدون حكم) | معايرة على تسجيلات حقيقية: النطق النظيف كله ≥ 0.6، أخطاء p→b و v→f و ʒ→ʃ تنكشف (0–0.33) · منحنى النغمة شغال مقابل صوت Edge (نفس الصوت = 100%، أصوات أصلية ثانية 65–93%) · 44 اختبار · `npm run check` نظيف · التشديد: إنذارين كاذبين من 20 على أصوات أصلية، فطفّينا الحكم وخلّينا الكارت يوري وين يتحط الضغط بس |
