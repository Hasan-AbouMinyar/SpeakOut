# 07 — النماذج والأدوات المجانية: ماذا ننزّل، كيف نحمّل، ومتى نرجع لبديل

> تاريخ الإعداد: 2026-12-08. يبني على `01-research.md` §1.5 و§2، وADR-001/011/014/015، وبنود خارطة الطريق 1.7 و4.4 و5.13. تمّت مطابقته مع الكود (`package.json`، `server/live.ts`، `server/models.ts`، `server/tts.ts`، `src/lib/gemini.ts`، `src/lib/phoneme.worker.ts`، `src/domain/pronunciation/ctc.ts`، `src/lib/{rescue,callreview,datamuse,tutor,memory}.ts`). لم يُعدَّل أي ملف مصدر.
> **الأحكام:** ADOPT = نستعمله الآن، TRIAL = خلف علم (flag) ومشروط بقياس، SKIP = لا، KEEP = موجود وسليم، PARKED = مؤجل مع سبب.

## 0. المبدأ: قيمة للمتعلّم لكل ميغابايت

- لا نموذج جديد يدخل حزمة العميل إلا إذا أزال فشلاً يواجهه المتعلّم فعلاً.
- **البيانات المجانية بلا مفتاح** (قاموس، تردد، جمل أمثلة) تأتي أولاً: وزنها على الجهاز صفر، وتقلّل استدعاءات AI فتسرّع التطبيق.
- كل شيء ثقيل كسول (lazy)، يُخزَّن مرة، وله بديل بلغة بسيطة. **المتعلّم لا يختار محرّكاً أبداً**؛ التطبيق يختار بصمت (Hick، العبء المعرفي).
- أغلب المكاسب تأتي من **ميزات Gemini 4 Live غير المستعملة** ومن ربط ما هو موجود، لا من مزوّدين جدد.

## 1. ما في المستودع أصلاً (حقائق مُتحقَّق منها)

| القدرة | الموجود | ملاحظة |
|---|---|---|
| المكالمة الحية | `gemini-4-live` عبر `@google/genai` ^3.7، tokens لمرة واحدة من الخادم؛ transcription للدخل والخرج، `contextWindowCompression.slidingWindow`، `sessionResumption`، مؤقت نهاية دور 2.5 ث منخفض الحساسية؛ أداتان صامتتان `note_feedback` و`target_used`؛ 11 صوتاً مسموحاً | النواة حديثة |
| AI النصي | سلسلة Gemini المجانية (3.5/3.6/3.7/3.8 flash، flash-lite، `gemma-4-31b-it`) ثم Groq (`llama-3.3-70b-versatile`، `gpt-oss-120b`، `qwen3-32b`) | تبقى عقل المستوى B |
| النسخ والحكم | `transcribe()` في `src/lib/gemini.ts`: نسخ Gemini حرفي بتوقيتات كلمات، ثم Groq `whisper-large-v3-turbo` (verbose_json) عبر `/api/groq` | **الحكم سحابي ويعمل في كل المتصفحات**؛ Firefox وSafari ينقصهما التلوين الحي فقط |
| النطق | `onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX` بـ`dtype:'q4'` في worker، WebGPU وإلا WASM، عبر `/hf` بمرآة على قرص الحاسوب. الملف ≈241.7 MB | **النموذج الوحيد داخل المتصفح** |
| GOP | `src/domain/pronunciation/ctc.ts`: محاذاة Viterbi قسرية + GOP لكل فونيم (score، presence، heard) مع اختبارات؛ الـworker يرجع log-probs كاملة | لا حاجة لخوارزمية جديدة |
| TTS | `server/tts.ts`: ElevenLabs (بمفتاح فقط) ← Edge بتخزين قرص وحدود كلمات ← `speechSynthesis` في المتصفح | يبقى |
| الكلمات | `tutor.ts` يسأل `gemini-3.5-flash-lite` عن كل حقول الكلمة، cache بـ400 مدخلاً في localStorage؛ Dexie v6 فيه جدول `cache` | يُخفَّف بالقاموس المجاني |
| أخرى | `cmu-pronouncing-dictionary` (BSD-2)، Datamuse، `msedge-tts`، Web Speech، `ts-fsrs` | KEEP |

**الخادم محلي فقط (ADR-015):** Vite dev middleware على `localhost:5179`، فـ«التنزيلات» تأتي من قرص الحاسوب لا من بيانات الجوال. الكلفة الحقيقية على الهاتف هي الذاكرة (RAM) وزمن التحميل الأول.

**تعارضات إصدارات مُتحقَّق منها:** `kokoro-js@1.2.1` يحتاج `@huggingface/transformers ^3.5.1` والتطبيق على ^4.3؛ `@ricky0123/vad-web@0.0.31` يحتاج `onnxruntime-web ^1.17` خاصاً. أيّ منهما يضاعف وقت التشغيل.

---

## 2. شريك المحادثة الصوتية

### 2.1 Gemini 4 Live — KEEP المحرّك الأساسي، مع فتح ميزات

| الميزة | الحقيقة | الحكم |
|---|---|---|
| السرعة | أول صوت ≈0.39 ث (أسرع بأكثر من 3× من 3.8 Live). سياق 128K دخل / 64K خرج | KEEP. بلا `thinking_level` للحديث العادي |
| الطبقة المجانية | موجودة؛ لم نجد أرقاماً رسمية لحدود Live. السعر المدفوع ≈$0.005/د دخل و$0.018/د خرج (مصدر ثانوي) | تُقرأ الحدود من AI Studio لمفتاح المشروع. منطق «الميزانية» يبقى |
| `sendContextUpdate` | يغيّر التعليمات دون إعادة اتصال؛ يصفّر prefix cache | **ADOPT** بحد ≤1 كل 30 ث، فقط بنقرة («شوية بشوية»، «هادئ»، شريحة موضوع) |
| `google_search` | مدعوم؛ 5,000 طلب مجاني شهرياً مشتركة عبر نماذج Gemini 3+ | **ADOPT** في الوضع المفتوح فقط، عند أحداث حقيقية يثيرها المتعلّم، خلف `LIVE_SEARCH` |
| `audioStreamEnd` (VAD هجين) | العميل يقول «خلصت» | **ADOPT** زر «خلصت»؛ مؤقت 2.5 ث يبقى |
| `sendRealtimeInput({text})` | حقن نص أثناء البث | **ADOPT** لشرائح المواضيع والمساعدة (منفذ `sendText`) |
| 2,000+ صوت جاهز (`voices.list`) | الأصوات المصممة/المستنسخة تفشل في Live | **SKIP** للمنتقي؛ المجموعة المنتقاة + ≤3 أصوات مختبرة |
| التفكير في الخلفية | كل أداة يجب أن تكون `NON_BLOCKING`؛ يزيد الزمن | PARKED |
| الصوت الاستباقي (proactive audio) | دائماً مفعّل | التعليمات تُكتب لتناسبه |
| الحوار العاطفي (affective dialog) | أُزيل من الـAPI | **SKIP** |
| الفيديو الاستباقي | Preview | **SKIP** (التطبيق صوتي أولاً) |
| حدود الجلسة | بلا ضغط 15 د صوت؛ بالضغط بلا سقف؛ الاتصال ≈10 د (`goAway`)؛ مقبض الاستئناف ≈10 د | في الإعداد أصلاً؛ Phase 0 يكمل الاستئناف (ADR-003) |
| أدوات جديدة (`remember_fact`، `help_say`) | — | **SKIP**: المراجعة هي المستخرج الوحيد (انظر 06 §6.5) |

**نماذج Google المجاورة:**
- `gemini-3.5-transcribe-live` (نسخ متدفّق، وضع smart/verbatim): **PARKED**؛ TRIAL فقط إن تجاوز المستوى B 20% من المكالمات.
- `gemini-4-live-translate`: **SKIP** لـ«ساعدني نقولها»؛ Live الأساسي يفهم العربية الليبية أثناء المكالمة.

**البدائل:** OpenAI gpt-realtime (مدفوع) **SKIP**. نماذج كلام-إلى-كلام المفتوحة (Kyutai Moshi/Unmute، Qwen-Omni، Sesame CSM) تحتاج GPU خادم: **SKIP**.

### 2.2 المستوى B «مكالمة خفيفة» — ADOPT، من قطع موجودة فقط
- الإدخال: Web Speech ← المسجّل + `transcribe()` (Gemini ← Groq Whisper) ← الكتابة.
- العقل: `askJSON` على سلسلة Gemini ← Groq (`llama-3.3-70b-versatile`: مئات tokens/ث، أول token غالباً <0.5 ث).
- الصوت: `voice.ts` (Edge ← speechSynthesis) جملة بجملة.
- زمن الدور ≈1.5–3 ث مقابل ≈0.4 ث لـLive: بديل صامد، لا التجربة الرئيسية.

### 2.3 الحلقة المحلية بالكامل — PARKED (TRIAL مشروط بالبيانات)

| المرحلة | الحزمة / النموذج | الحجم، الترخيص | لماذا مؤجل |
|---|---|---|---|
| كشف الكلام | `@ricky0123/vad-web` (Silero v5) | ≈2 MB، MIT | ORT ثانٍ؛ قطع VAD يقاطع المتكلّم البطيء |
| STT | `onnx-community/moonshine-tiny-ONNX` (27M) / `moonshine-base-ONNX` (61M)، `{device:'webgpu', dtype:'q4'}` | ≈30–60 MB، MIT | التطبيق يحتاج الخادم وGemini للحكم أصلاً |
| STT بديل | `onnx-community/whisper-base` / `whisper-large-v3-turbo` | 150 MB / 800 MB+ | **SKIP** في المتصفح؛ Groq Whisper هو البديل السحابي (مجاني: 20 طلب/د، 2,000/يوم، 28,800 ث صوت/يوم، حد أدنى 10 ث لكل طلب) |
| LLM محلي | `@mlc-ai/web-llm` + Qwen3-1.7B q4f16 (≈1.1 GB) | Apache-2.0 | **SKIP**: ثقيل على الهواتف وعرض النطاق الليبي |
| TTS محلي | `kokoro-js` + `onnx-community/Kokoro-82M-v1.0-ONNX` | q8 ≈92 MB، Apache-2.0 | تعارض transformers v3/v4؛ انظر §5 |

**شرط البدء:** المستوى B يتعامل مع >20% من المكالمات لأسبوعين. حينها: vad-web hands-free بحشوة نهاية ≥1.2 ث، Moonshine وKokoro اختياريان، كلها خلف أعلام ومطفأة افتراضياً.

---

## 3. النطق

| البند | الحكم | التفاصيل |
|---|---|---|
| `wav2vec2-lv-60-espeak-cv-ft-ONNX` q4 (Apache-2.0، IPA من eSpeak، CTC) | **KEEP** النموذج الأساسي الوحيد | يُحمَّل عند أول SayLine أو SoundDrill، لا عند بدء التطبيق ولا في FirstRun |
| GOP الحالي في `ctc.ts` | **ADOPT للكلام الحر** | Run/Retell ومراجعة المكالمة تمرّر وحدات متوقعة مبنية من نص الـJudge (CMUdict + `expectedDetailed`) إلى `align()` و`gop()` نفسهما؛ النتائج تمر بـ`tier()` (0.9/0.7) وتُكتب في `db.sounds` |
| GOP بالـmax-logit/margin (arXiv 2506.12067) | PARKED | A/B غير متصل بعد ≈200 محاولة موسومة |
| `q4f16` على WebGPU | TRIAL خلف علم | يُرقّى فقط إن تحسّن زمن أول درجة وكان الاتفاق مع q4 ≥0.95 على 50 عيّنة |
| `facebook/wav2vec2-xlsr-53-espeak-cv-ft` | PARKED | لا تصدير ONNX جاهز؛ فقط إن ساءت نتائج lv-60 مع لهجات ليبية |
| `robg/speako-phoneme-recognizer` (TIMIT، 39 فونيم) | SKIP | مجموعة فونيمات أخشن، جودة غير مُتحقق منها |
| حكم Gemini الصوتي على الإيقاع | ADOPT كرأي ثانٍ «مدرّب» فقط | غير حتمي؛ لا يكون بوابة تقدّم أبداً |

### 3.1 فهم المعنى (أُضيف 2026-12-11) — ADOPT

**المشكلة:** المراجعة تحكم على الإجابة بتطابق الكلمات فقط؛ «decide» بدل «make up your mind» تُحسب غلط.

**القياس (40 زوج: 20 إعادة صياغة صحيحة، 20 جملة مشابهة الشكل بمعنى آخر، على عبارات اصطلاحية):**

| النموذج | النوع | الحجم q8 | الترتيب الصحيح | ملاحظة |
|---|---|---|---|---|
| all-MiniLM-L6-v2 | embeddings | 23 MB | 30/40 | «looking at it» قريبة من «looking forward to it» |
| bge-small-en-v1.5 | embeddings | 33 MB | 26/40 | |
| gte-small | embeddings | 33 MB | 29/40 | |
| mxbai-embed-xsmall-v1 | embeddings | 24 MB | 29/40 | |
| bge-base-en-v1.5 | embeddings | 105 MB | 31/40 | |
| stsb-TinyBERT-L4 | cross-encoder STS | 15 MB | 23/40 | |
| quora-distilroberta-base | cross-encoder paraphrase | 83 MB | 25/40 | |
| **nli-deberta-v3-xsmall** | **cross-encoder NLI** | **87 MB** | **40/40** | **ADOPT** |

**القاعدة:** «نفس المعنى» = استلزام في الاتجاهين، كل واحد ≥ 0.8 (`src/domain/learner/meaning.ts`). على العبارة وحدها لا داخل الجملة الكاملة: داخل الجملة قُبلت 2/20 جملة خاطئة (الكلمات المشتركة ترفع الدرجة)، وحدها 0/20 خاطئة و12/20 صحيحة. يقبل بحذر؛ إذا ما تأكدش يرجع للحكم العادي.

**الاستعمال:** في المراجعة فقط (Recall، ليس لجمل الاستماع)، بعد أن يقول التطابق «غلط/قريب»: إن كان المعنى نفسه ← «قريب» مع سطر «المعنى صح، قلتها بكلمات ثانية» ومحاولة ثانية بتلميح. لا يعطي «صح» أبداً: الهدف العبارة نفسها.

**التحميل:** worker على WASM، يُحمَّل في الخلفية عند فتح المراجعة (لا على ذاكرة <4 GB ولا مع توفير البيانات)، عبر `/hf` كنموذج النطق. جاهز في ≈3.6 ث من القرص، ≈100 ms لكل حكم. لا ينتظر التحميل أبداً: إن لم يكن جاهزاً يُحكم بدونه.

**ملفات وقت التشغيل:** ملفات WebAssembly لـonnxruntime تُخدم الآن من الخادم المحلي (`/ort`, من `node_modules`) للنموذجين، بدل cdn.jsdelivr.net: يعمل بلا إنترنت ولا طرف ثالث.

### 3.2 مصحّح الجمل على الجهاز (أُضيف 2026-12-11) — ADOPT

**المشكلة:** تحليل المكالمة كان كله عند Gemini/Groq: بدون نت أو مع 429 ما فيه تصحيح، ونقاط إيفا أثناء المكالمة تلتقط بعض الأخطاء فقط. المطلوب: كل جملة قلتها تتفحص على الجهاز.

**القياس (40 جملة فيها أخطاء شائعة عند متكلمي العربية + 20 جملة صحيحة لقياس الإنذار الكاذب):**

| النموذج | النوع | الحجم | تصحيح مطابق | إنذار كاذب | ملاحظة |
|---|---|---|---|---|---|
| **Unbabel/gec-t5_small** (ONNX int8، greedy) | T5 مدرّب على تصحيح القواعد | **94 MB** | **34/40** | **1/20** | **ADOPT**، والست الباقيات تصحيحات صحيحة بصيغة ثانية؛ الإنذار الوحيد مسافة في o'clock (تُتجاهل) |
| Unbabel/gec-t5_small (PyTorch، beam 4) | | 240 MB | 32/40 | 1/20 | |
| visheratin/t5-efficient-mini-grammar-correction | T5 | 56 MB | 30/40 | 2/20 | ملفات ONNX بترتيب قديم |
| visheratin/t5-efficient-tiny-grammar-correction | T5 | 32 MB | 28/40 | 3/20 | |
| Qwen2.5-0.5B-Instruct | LLM عام | 480 MB | 23/40 | 9/20 | يعيد كتابة الجمل الصحيحة |
| Qwen3-0.6B | LLM عام | 570 MB | 28/40 | 2/20 | |
| Qwen2.5-1.5B-Instruct | LLM عام | 1.2 GB | 28/40 | 5/20 | ثقيل على التلفون ويحتاج WebGPU |
| vennify/t5-base-grammar-correction | T5 | — | — | — | رخصة غير تجارية (CC BY-NC-SA): مستبعد |

نموذج متخصص صغير يتفوق على نماذج لغة عامة أكبر منه من 5 لين 13 مرة في هذه المهمة، ويخدم على WASM بلا WebGPU.

**نص مكالمة واقعي (15 جملة):** صحّح كل الأخطاء، وترك الجمل الثلاث الصحيحة كما هي. في المتصفح: يجهز في ≈4 ث من القرص، ≈0.4 ث لكل جملة.

**من التصحيح للدرس (`src/domain/learner/edits.ts`):** النموذج يرجع الجملة مصححة فقط. على طريقة ERRANT (Bryant et al. 2017): محاذاة على مستوى الكلمات (Levenshtein)، دمج التغييرات المتجاورة، ثم تصنيف بالقواعد: زمن الفعل، الفعل مع الفاعل، صيغة الفعل، السؤال، أدوات التعريف، حروف الجر، المفرد والجمع، ضمير زايد، المقارنة، الترتيب، فاعل ناقص، صفة الشعور، اختيار الكلمة. أنماط خاصة بمتكلمي العربية لها سببها (I am agree، since three years، discuss about، I have 25 years، the life، I am not swim، advices، afraid from). الاختصارات تُفك قبل المقارنة.

**ما يُوثق به (`src/domain/learner/accuracy.ts`):** تصحيح يغيّر أكثر من نصف الكلمات = إعادة كتابة، لا يُعرض. الفواصل والحروف الكبيرة لا تُحسب.

**الاستعمال:**
- بعد المكالمة وإعادة الحكي: قسم «جملك»: كم جملة بدون أخطاء، أنواع الأخطاء، «ركّز على» (أكثر خطأ رئيسي تكرر، مش أكثر كلمة صغيرة)، وكل خطأ بسببه بالعربي.
- إذا فشل المراجِع على النت: تصحيحات المكالمة (≤3) تجي من المصحّح المحلي.
- يُحفظ في سجل المكالمة (`accuracy`): يدخل خريطة الأخطاء (بدون تكرار ما نبّهت عليه إيفا، وبدون «تراجعت» كاذبة لما المكالمات القديمة ما تفحصتش)، ونسبة الجمل الصحيحة دليل للقواعد في المستوى (≥8 جمل؛ error-free units، Foster & Skehan 1996).

**«صلّح جملتك» (المراجعة):** أهم 5 أخطاء من كل مكالمة/إعادة حكي (الفعل أولاً، لا «other»، لا تكرار لنقاط إيفا) تصير بطاقات FSRS في جدول `errors` (حقول `card`/`due`/`edit` بدون تغيير المخطط). الحكم (`src/review/fix.ts`): الجملة المتوقعة = صح؛ نفس الغلطة (الكلمة الغلط مع جارة وحدة من جاراتها) = غلط ويتسمّى؛ جملتك الخاصة = صح لما المصحّح ما يغيّرهاش + الغلطة الأصلية راحت + نموذج المعنى يقول نفس المعنى (بدون نموذج المعنى: ≥75٪ من كلمات الجملة المتوقعة). جُرّب في المتصفح بالنموذجين الحقيقيين: «I went to the beach with my friends last weekend» قُبلت لجملة مخزنة بترتيب آخر، و«Last weekend I go to the beach…» اتعرفت كنفس الغلطة.

**التحميل:** worker بـonnxruntime-web مباشرة (مشفّر مرة، ثم المفكك كلمة كلمة). أول مرة يتحمّل بعد المكالمة (مش أثناءها، باش ما يزاحمش صوت المكالمة)؛ بعدها يبدأ مع المكالمة ويكون جاهز في نهايتها. لا على ذاكرة <4 GB ولا مع توفير البيانات.

**التحميل والتخزين:**
- أول تحميل يعرض سطراً صادقاً واحداً مع تقدّم: «أول مرة: نحمّل محلّل النطق (≈240 م.ب)، بعدها فوري». بلا نقرة تأكيد (الملف من المرآة المحلية).
- بعد أول تحميل ناجح: `navigator.storage.persist()` مرة واحدة.
- سطر حالة واحد في الإعدادات من `navigator.storage.estimate()`: الحجم، «جاهز»، «فرّغ المساحة» (يحذف مدخلات cache لهذا المستودع فقط).
- `server/models.ts`: قائمة السماح تصبح مصفوفة مستودعات صغيرة؛ المستودع المجهول يبقى 404. **لا سجل نماذج (registry) ولا ورقة تنزيلات** حتى يُعتمد نموذج متصفح ثانٍ.

**المسار منخفض الذاكرة** (`navigator.deviceMemory < 4` أو فشل التحميل): لا نموذج؛ تقييم على مستوى الكلمة (هل ظهرت الكلمة الهدف في نص الـJudge؟) بعنوان «تقييم تقريبي»، بلا علامات لكل صوت. **لا نقدّم أبداً فونيمات مشتقة من الإملاء كتغذية صوتية.**

**التسجيل:** كل صف `db.attempts` يحمل `device` و`dtype` لمقارنة المحرّكات لاحقاً.

---

## 4. تحويل الكلام إلى نص

- **التلوين الحي:** Web Speech على Chrome/Edge (`processLocally` خلف feature detection، ADR-001).
- **الحكم:** سلسلة Judge الحالية (Gemini ← Groq Whisper)، **بلا منفذ نسخ جديد** (ADR-011 هو المنفذ الوحيد).
- **تحسين واحد:** قطع اليوم الهدف تُمرَّر كـ`prompt` لـGroq وكنص تلميح لـGemini لتصحيح إملاء القطع. التلميح للإملاء فقط؛ الدرجة تأتي من GOP.
- **غير Chrome:** النص يظهر بعد كل إجابة بدل التلوين الحي، مع سطر «الألوان المباشرة تشتغل في Chrome». لا حجب.

## 5. تحويل النص إلى كلام

- **السلسلة تبقى:** ElevenLabs (اختياري) ← Edge بتخزين قرص وتوقيتات كلمات ← Web Speech.
- **قياس فقط:** `server/tts.ts` يعدّ الطلبات غير المخزّنة وفشل Edge يومياً؛ شاشة الاستهلاك تعرض «الصوت: Edge ✓ / احتياطي N مرة».
- **TRIAL مشروط (5.13):** يبدأ فقط إن فشل Edge في >5% من الطلبات غير المخزّنة خلال 7 أيام. Kokoro-82M q8 كـ**عملية Node منفصلة** على الحاسوب، فلا يلمس اعتماد transformers v3 حزمة العميل ولا عملية Vite. توقيتاته تقريبية (`engine:'kokoro-approx'`)، فالمؤشر يُبرز بلطف أكبر.
- **SKIP:** Kokoro في المتصفح (runtime مكرر + 92 MB)، Piper، KittenTTS (أصوات أسطح).

## 6. القواعد (لوحة «حضّر» فقط)

- **المحرّك:** LanguageTool public API (`https://api.languagetool.org/v2/check`): مجاني 20 طلب/د لكل IP، 75 KB/د، 20 KB لكل طلب، LGPL، حتمي. عبر middleware جديد `/api/lt` (حواجز ADR-015: نفس الأصل، JSON فقط، جسم <20 KB، `language=en-US&motherTongue=ar`، بلا مفتاح).
- **التوقيت (بعد التوفيق):** يُستدعى **بعد انتهاء المهمة فقط** على نص التحضير، لا أثناء الكتابة. 429 أو أي خطأ ← رجوع صامت إلى `checkSentence`.
- **المخرج:** `rule.category` ← تسمية عربية قصيرة؛ ≤1 بند يدخل مراجعة المحطة 4 بصيغة prompt للإصلاح الذاتي؛ يُحفظ في `db.errors` عبر مسار الـJudge.
- **أبداً على نصوص الكلام** (كلام بلا ترقيم = إيجابيات كاذبة كثيرة).
- LanguageTool ذاتي الاستضافة (Docker، Java، ≈1 GB RAM): **SKIP**. LLM محلي صغير للتصحيح: **SKIP**.
- `note_feedback` + `callreview.ts` **KEEP** للأخطاء المنطوقة، مع حقل `severity` وسقف 3.

## 7. القاموس والتردد والأمثلة

| المورد | الترخيص | الحكم | الاستعمال |
|---|---|---|---|
| **Free Dictionary API** (`https://api.dictionaryapi.dev/api/v2/entries/en/<word>`) | بيانات Wiktionary، CC BY-SA؛ بلا مفتاح؛ CORS | **ADOPT** | يُستدعى من المتصفح مباشرة؛ يُخزَّن في `db.cache` بمفتاح `dict:<word>` بلا انتهاء (لا جدول جديد، لا بروكسي). WordSheet يشغّل **التسجيل البشري** (`phonetics[].audio`) أولاً ثم Edge. `tutor.ts` يسأل Gemini عن الترجمة العربية والمتلازمات فقط. سطر نسب «Wiktionary CC BY-SA». لا يُرسل إلا الكلمة |
| **NGSL 1.2 + NGSL-Spoken (≈721 كلمة) + NAWL** | CC BY-SA 4.0 (يُتحقق من الصياغة قبل الشحن) | **ADOPT** | سكربت بناء يكتب `src/content/freq.json` (`word → band`، ≈10 KB gzip)، يُستورد كسولاً من كود التغطية لا من Home. يغذّي تغطية 4.4، شارة التردد في WordSheet، وترتيب المنهج (NGSL-Spoken أولاً). الشحن محجوب حتى تُسجّل صياغة الترخيص في `docs/licenses.md` |
| **Tatoeba eng–ara، نص فقط** | CC BY 2.0 FR (نسبة مطلوبة) | **ADOPT** | سكربت يبقي الأزواج المغطاة ≥95% بـNGSL مع معرّفاتها للنسب؛ شظايا `public/data/tatoeba-b{1..6}.json` (1–2 MB إجمالاً)، شريحة مستوى واحدة لكل جلسة، مخزّنة. أمثلة في WordSheet وRecall والملاحظة. **بلا صوت Tatoeba** (تراخيص الصوت تختلف لكل متكلّم) |
| CMUdict | BSD-2 | KEEP | فونيمات الهدف |
| Datamuse | مجاني بلا مفتاح | KEEP | متلازمات وتلميح الكلمة التالية |
| Wiktextract / kaikki.org | CC BY-SA 4.0 + GFDL | PARKED | ترجمات Gemini العربية مخزّنة أصلاً |

**قواعد سكربتات البيانات:** في `scripts/data/`، تنزّل إلى مجلد مؤقت، لا تنفّذ ما تنزّله أبداً، وتُدخل ناتجها في المستودع. التطبيق في وقت التشغيل لا يتصل بأي طرف ثالث لهذه البيانات (باستثناء Free Dictionary API بالكلمة فقط).

---

## 8. مصفوفة الرجوع

| القدرة | Chrome/Edge | Android Chrome | Safari | Firefox |
|---|---|---|---|---|
| المكالمة | Gemini 4 Live ← مكالمة خفيفة | نفسه | نفسه | نفسه |
| التلوين الحي | Web Speech | Web Speech | النص بعد الإجابة | النص بعد الإجابة |
| الحكم | Gemini ← Groq | نفسه | نفسه | نفسه |
| الأصوات | wav2vec2 WebGPU | WASM، أو تقريبي مع ذاكرة قليلة | WebGPU/WASM | WASM |
| TTS | Edge ← Web Speech | نفسه | نفسه | نفسه |
| صوت الكلمة | تسجيل Wiktionary بشري ← Edge | نفسه | نفسه | نفسه |
| القواعد (تحضير) | LanguageTool ← `checkSentence` | نفسه | نفسه | نفسه |

## 9. ملخّص الأحكام

- **ADOPT:** ميزات Gemini 4 Live (`sendContextUpdate` مقيّد، `google_search` في المفتوح، `audioStreamEnd`، `sendRealtimeInput`)، المستوى B من قطع موجودة، Groq كعقل احتياطي، GOP الحالي للكلام الحر، Free Dictionary API بصوت بشري، NGSL/NGSL-Spoken/NAWL، Tatoeba نصاً، LanguageTool للتحضير بعد المهمة، `persist()` وسطر حالة.
- **TRIAL مشروط بقياس:** q4f16 على WebGPU، Kokoro في عملية Node منفصلة (فشل Edge >5%)، vad-web + Moonshine + Kokoro للمستوى B (استعمال B >20%)، `gemini-3.5-transcribe-live`، margin GOP وxlsr-53 (بعد ≈200 محاولة موسومة).
- **SKIP:** OpenAI Realtime، نماذج speech-to-speech على GPU، WebLLM على الهواتف، Whisper في المتصفح، Piper/Kitten، LanguageTool على الكلام، affective dialog، proactive video، `live-translate` للمساعدة، منتقي 2,000 صوت، أدوات Live جديدة، Kokoro في المتصفح، سجل نماذج وورقة تنزيلات.

## 10. المقاييس قبل أي ترقية

- MB أول تحميل لكل شاشة؛ زمن أول درجة (p50 هاتف وحاسوب)؛ نسبة فشل Edge؛ ثواني Groq اليومية؛ نسبة مكالمات المستوى B؛ استدعاءات Gemini لتعريف الكلمات يومياً (الهدف: −60% بعد القاموس)؛ اتفاق GOP مع عيّنات موسومة.

## 11. غير مُتحقَّق — افحص قبل الشحن
- حدود الطبقة المجانية لـGemini 4 Live.
- نص ترخيص NGSL.
- اسم Cache API bucket في transformers.js v4 (لـ«فرّغ المساحة»).
- توفّر dictionaryapi.dev وسلوك CORS الحالي.
- حدود LanguageTool المجانية الحالية.
- إصدار vad-web.

## 12. المصادر
- [Gemini 4 Live model page (ai-tldr)](https://ai-tldr.dev/models/gemini-4-live/index.md)
- [Gemini 4 Live launch coverage](https://letsdatascience.com/news/google-launches-gemini-4-live-and-live-translate-voice-model-f61cde65)
- [Gemini 3.8 Live model card](https://aistudio.google.com/docs/models/gemini-3.8-live.md.txt)
- [Thinking in the Live API](https://ai.google.dev/gemini-api/docs/live-api/thinking)
- [Session management](https://ai.google.dev/gemini-api/docs/live-api/session-management)
- [Moonshine base ONNX](https://huggingface.co/onnx-community/moonshine-base-ONNX)
- [`@ricky0123/vad-web`](https://npmjs.com/package/@ricky0123/vad-web)
- [WebLLM paper](https://arxiv.org/html/2412.15803v2)
- [Groq rate limits](https://console.groq.com/docs/rate-limits)
- [LanguageTool public HTTP API](https://dev.languagetool.org/public-http-api)
- [`facebook/wav2vec2-xlsr-53-espeak-cv-ft`](https://huggingface.co/facebook/wav2vec2-xlsr-53-espeak-cv-ft)
- [Logit-based GOP (arXiv 2506.12067)](https://arxiv.org/pdf/2506.12067)
- [OpenPronounce](https://github.com/Halleck45/OpenPronounce)
- [Tatoeba terms of use](https://tatoeba.org/fi/terms_of_use)
- [New General Service List](https://en.wikipedia.org/wiki/New_General_Service_List)
