# 01 — البحث التقني الموحّد

> المصادر: ثلاث أوراق بحث (الكلام وتقنيات التعلّم، الحركة والصوت واللمس، أدلة تطبيقات اللغات). الأحجام والتأخيرات مأخوذة من صفحات المزوّدين أو مقالات طرف ثالث، وبعضها **غير مؤكد**، وذُكر ذلك حيث يهم.
> **تصحيح مهم بعد المناظرات:** ورقة الكلام قالت إن Gemini Live بلا ضغط ولا استئناف. ثلاثة فرق تحققت ووجدت أن `server/live.ts` يفعّل `contextWindowCompression` و`sessionResumption` أصلاً. الثغرة في العميل فقط (`src/adapters/gemini-live.ts` لا يحفظ المقبض، ويعامل `goAway` كخطأ قاتل). انظر ADR-003.

دلالة الأحكام:
- **ADOPT** = نعتمده الآن.
- **TRIAL** = نجرّبه بحدود واضحة.
- **SKIP** = لا نعتمده الآن.
- **KEEP** = موجود ونُبقيه.

---

## 1. الكلام: التعرّف الحي، والمحاذاة وتقييم النطق، وتحويل النص إلى صوت، والتكرار المتباعد، والمكالمات الحية

### 1.1 تحويل الكلام إلى نص حياً (مؤشر القراءة والألوان الحية)

| التقنية | ما هي | النضج والتكلفة | الحكم | ملاحظة بعد المناظرة |
|---|---|---|---|---|
| Web Speech `processLocally` + `phrases` | تعرّف على الجهاز (Chrome 139+، نماذج SODA)، و`phrases` تعطي وزناً لكلمات متوقعة | تجريبي، مجاني، Chrome فقط. لم يتأكد أن `phrases` وصلت إلى Chrome المستقر | **ADOPT خلف feature detection** | Backend: `processLocally` فقط إذا قال `SpeechRecognition.available()` إن حزمة en-US مثبّتة. `phrases` **لتتبّع المؤشر فقط**، لا للتلوين ولا للتقييم (وإلا سمعت الأذن الكلمة الصحيحة رغم خطأ النطق) |
| Moonshine v2 Streaming | مشفّر بنافذة انتباه منزلقة، tiny بعشرات الميغابايت، MIT | لا دعم رسمي في Transformers.js، وأخطاء ONNX مُبلّغ عنها | **TRIAL** بديلاً لـFirefox/Safari لاحقاً | لم يدخل الخطة. الخطة تبني وضعاً يعمل بلا Web Speech عبر Recorder والحَكَم |
| Whisper عبر Transformers.js (WebGPU) | نسخ دقيق في المتصفح | الطوابع الزمنية للكلمات تأتي في النهاية فقط، وturbo حجمه 800 ميغا أو أكثر | **SKIP للاستخدام الحي** | رُفض أيضاً كحَكَم حرفي غير متصل: يحذف um/uh ويضيف 150 ميغا تقريباً |

المصادر: https://developer.mozilla.org/docs/Web/API/SpeechRecognition/phrases · https://groups.google.com/a/chromium.org/g/blink-dev/c/FAoeEf5hcTg · https://huggingface.co/moonshine-ai/moonshine-streaming-tiny · https://arxiv.org/pdf/2602.12241 · https://github.com/huggingface/transformers.js/issues/820 · https://www.remotion.dev/docs/whisper-webgpu

### 1.2 المحاذاة القسرية وتقييم النطق

| التقنية | الحكم | السبب |
|---|---|---|
| wav2vec2 phoneme CTC + Viterbi forced alignment + GOP مبني على logits | **KEEP** | هذا ما يفعله المستودع الآن. ورقة 2025 تدعم GOP المبني على logits، وOpenPronounce يستخدم النموذج نفسه. لا بديل مفتوح أفضل منه في المتصفح |
| GOP بلا محاذاة (alignment-free، من Whisper أو CTC) | **TRIAL** كإشارة ثانية في `ctc.ts` | يتحمّل خروج المتعلم عن النص. لم يدخل أي مرحلة قبل Phase 5 |
| GOPT / HiPPO | **SKIP** | كود بحثي يحتاج بيانات تدريب. نعيد النظر بعد تراكم محاولات موسومة في `db.attempts` |
| Gemini كمقيّم نطق | **SKIP** على مستوى الأصوات | ضعيف على الأصوات المفردة. يبقى للتقييم الشامل حسب CEFR |

المصادر: https://arxiv.org/pdf/2506.12067 · https://github.com/Halleck45/OpenPronounce · https://arxiv.org/pdf/2603.25150 · https://arxiv.org/pdf/2509.03256 · https://arxiv.org/pdf/2512.04964 · https://arxiv.org/pdf/2503.11229

### 1.3 تحويل النص إلى صوت

| التقنية | الحكم | ملاحظة |
|---|---|---|
| Edge TTS (msedge-tts) | **KEEP** صوتاً رئيسياً | مجاني، يعطي أحداث حدود الكلمات للتظليل. الخطر أنه endpoint غير رسمي |
| Kokoro-82M (kokoro-js، Apache-2.0) | **TRIAL** (P2) | بديل غير متصل عندما يتعذّر `/api/tts`. الحجم 80–330 ميغا. الطوابع الزمنية تحتاج النسخة `-timestamped` (كما في HeadTTS). يعيد استخدام وكيل `/hf` ونمط الـworker |
| Piper web و KittenTTS | **SKIP** | أصوات أكثر تسطحاً لتمارين الاستماع |
| ElevenLabs | **SKIP** (لا إضافات مدفوعة) | المسار الاختياري الموجود يبقى كما هو |

المصادر: https://npmjs.com/package/kokoro-js · https://unpkg.com/@met4citizen/headtts@1.0.0/README.md · https://github.com/Mintplex-Labs/piper-tts-web · https://offlinetts.com/blog/browser-tts-showdown-kokoro-piper-kitten/

### 1.4 التكرار المتباعد

| التقنية | الحكم | ملاحظة بعد المناظرة |
|---|---|---|
| ts-fsrs v6 (FSRS-6) بالإعدادات الحالية | **KEEP** | |
| محسّن المعاملات لكل متعلم (fsrs-browser WASM أو `@open-spaced-repetition/binding`) | **TRIAL مؤجّل** | Backend: **نبدأ تسجيل المراجعات الآن** (جدول `reviews`)، لأن السجل لا يمكن استرجاعه لاحقاً. المحسّن نفسه مؤجّل: يحتاج COOP/COEP أو binding أصلية، والدرجات تلقائية فالمطابقة ستكون مشوّشة |

المصادر: https://unpkg.com/fsrs-browser@4.1.1/README.md · https://github.com/open-spaced-repetition/awesome-fsrs

### 1.5 واجهات المحادثة الصوتية الحية

| التقنية | الحكم | ملاحظة |
|---|---|---|
| Gemini Live (ephemeral token) | **KEEP + إكمال الاستئناف في العميل (P0)** | الاتصال الواحد يعيش نحو 10 دقائق ثم يرسل `goAway`، وسقف المكالمة 12 دقيقة. كل مكالمة طويلة تموت الآن. انظر ADR-003 |
| OpenAI gpt-realtime | **SKIP** | مدفوع (نحو 32 دولاراً لكل مليون token صوت داخل و64 خارج، رقم من طرف ثالث غير مؤكد) ويكرر Gemini Live. الفكرة المفيدة: إبقاء نافذة الصمت طويلة للمتكلمين البطيئين |
| حيل التأخير | **ADOPT** ما ليس موجوداً | سك الـtoken مسبقاً (بعد تثبيت المشهد، وإعادة السك إذا مضى عليه أكثر من 50 ثانية)؛ إيقاف التشغيل فور المقاطعة؛ تجنب tool calls داخل الدور |

المصادر: https://ai.google.dev/gemini-api/docs/live-api/best-practices · https://firebase.google.com/docs/ai-logic/live-api/sessions?api=dev · https://developers.openai.com/api/docs/models/gpt-realtime · https://developers.openai.com/api/docs/guides/realtime-costs

---

## 2. الحركة والصوت واللمس

| التقنية | الحجم والترخيص | الحكم | ملاحظة بعد المناظرة |
|---|---|---|---|
| Motion (motion.dev) — `animate` mini | 2.3–3.2 kB، MIT | **TRIAL** فقط لحالات الخروج التي لا يقدر عليها CSS | الفرق فضّلت CSS (`@starting-style` + `allow-discrete`) لإغلاق الورقة، فلا اعتماد جديد الآن |
| GSAP 3.13+ | نحو 25 kB، رخصة «Standard No Charge» (ليست OSI) | **SKIP** | |
| Rive | runtime WASM نحو 100–200 kB، MIT | **SKIP الآن** | ميمو CSS خالص بحجم نحو 0 kB. نعيد النظر فقط لـvisemes مزامنة الشفاه |
| Lottie / dotLottie | 18–60 kB أو أكثر، MIT | **SKIP** للتميمة | |
| View Transitions API (same-document) | 0 kB، Baseline منذ 10/2025 | **ADOPT مخفّف (P2)** | تلاشٍ متقاطع (cross-fade) فقط، مع feature detection. **رُفضت** عناصر shared-element morph بإجماع 4 فرق |
| CSS scroll-driven animations | — | **SKIP** | لا تمرير للصفحة أصلاً |
| `@starting-style`، `allow-discrete`، `linear()` | 0 kB | **ADOPT جزئياً** | خروج الورقة والخلفية: نعم. نابض `linear()` بدل `--ease-spring`: **رفضه** فريق الحركة (غير مرئي للمتعلم)، وأبقاه فريق UI اختيارياً. الحل في Phase 5 اختياري |
| Web Audio synthesis (sfx.ts) | مجاني | **KEEP** | أُضيف: فتح AudioContext عند أول pointerdown، وكتم الأصوات والمايك مفتوح. **رُفض** الضاغط والـthrottle العام (يكسر أصوات الكتابة المقصودة) |
| Howler.js و audio sprites | — | **SKIP** | لا عينات مسجلة في التطبيق |
| Haptics `navigator.vibrate` | مجاني، Android فقط | **TRIAL (P2)** | أندرويد فقط، مفتاح «اهتزاز» واحد. **رُفض** اختراق iOS (`<input switch>`) و«الوضع الهادئ» |

ميزانية الحركة المتفق عليها:
- نحرّك فقط `transform` و`opacity` و`filter`.
- كل حركة صغيرة 300ms أو أقل، ودخول الشاشة 450ms أو أقل.
- عنصر متكرر واحد لكل شاشة (ميمو).
- أقل من 5 kB JS جديد.
- مع `prefers-reduced-motion` نستبدل الحركة بلون أو إطار، ولا نحذف الإشارة.

المصادر: https://motion.dev/docs/react-reduce-bundle-size · https://motion.dev/docs/feature-comparison · https://webflow.com/blog/gsap-becomes-free · https://gsap.com/blog/3-13/ · https://rive.app/blog/rive-as-a-lottie-alternative · https://callstack.com/blog/lottie-vs-rive-optimizing-mobile-app-animation · https://lottiefiles.com/blog/lottie-animations/lottiefiles-or-rive · https://web.dev/blog/same-document-view-transitions-are-now-baseline-newly-available · https://developer.chrome.com/blog/view-transitions-in-2025 · https://w3c.github.io/vibration/reports/implementation.html · https://swmansion.com/blog/haptic-feedback-on-the-web-why-the-web-deliberately-refuses-to-be-as-tactile-as-native-apps · https://npmjs.com/package/howler · https://github.com/tonistiigi/audiosprite

---

## 3. أدلة تعليم اللغات وتجربة المستخدم

| # | النمط | قوة الدليل | الحكم النهائي بعد المناظرات |
|---|---|---|---|
| 1 | Streak مع تسامح (Streak Freeze) | ادعاءات Duolingo الداخلية | **TRIAL بنسخة بلا ذنب:** «أيام نشطة هذا الأسبوع / 4» مع راحة تلقائية (P2، ضمن بطاقة التقدّم). **رُفض** الرهان وأي رسالة خسارة |
| 2 | توقيت التصحيح الشفهي | مراجعة 2023 بلا فائز واضح | **ADOPT سياسة مقسومة:** إعادة صياغة في المحادثة، وفوري في التمارين |
| 3 | شريك صوتي AI لتخفيف القلق | ضعيف إلى متوسط (تقارير ذاتية) | **ADOPT مخفّف:** مفتاح «هادئ» يثبّت مؤشر الضغط على الحد الأدنى، وضغط 1 بعد الغياب. **رُفض** تقييم القلق 1–5 ورسمه البياني |
| 4 | Shadowing | دراسات صغيرة كثيرة، المكسب في الإيقاع والطلاقة | **ADOPT مخفّف (P2):** 3 درجات بلا بوابات إجبارية |
| 5 | Comprehensible input بتغطية الكلمات المعروفة | Hu & Nation: نحو 98%؛ Webb et al. 2025: لا فرق بين 90 و95 و98% | **ADOPT (P1)** مع بذرة قائمة تردد لتجنّب البداية الباردة |
| 6 | مراجعة ما بعد المحادثة | منتجات Duolingo Max و Praktika و Speak | **موجود** (`callreview.ts`). نضيف تشغيل الحَكَم على النص الجزئي إذا انقطعت المكالمة |
| 7 | تدريب على مستوى الصوت (ELSA) | — | **SKIP**: المكافئ موجود. لكن خطوة «الصوت» في الخطة تصبح تمريناً حقيقياً |
| 8 | غموض الاتجاه في واجهات RTL | دراسة على 1,705 مستخدماً | **ADOPT تدقيق:** مكوّن Steps بـ`dir=ltr` لتقدّم السطر الإنجليزي و RTL للخطوات العربية |
| 9 | الإعداد الأول: القيمة قبل التسجيل | ممارسة منتجات | **TRIAL (P1):** شاشة FirstRun واحدة |
| 10 | إتاحة WCAG 2.2 | معيار | **ADOPT:** منطقة `aria-live` مشتركة، ونص مكافئ لكل صوت، وفحص التباين آلياً، وهدف 24px |
| 11 | اتصالات تشجيعية | — | **SKIP**: لا push، وتحية «اشتقنالك» تكفي |

دليل إضافي من فريق EdTech، استُخدم في قرار مراجعة الاستدعاء: الاستدعاء الإنتاجي، من المعنى إلى الكلمة الإنجليزية (Nakata 2011؛ testing effect)، هو المهارة المستهدفة. المنتج يصف المشكلة بأنها بطء الاسترجاع.

المصادر: https://blog.duolingo.com/improving-the-streak · https://making.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals · https://www.frontiersin.org/articles/10.3389/fpsyg.2023.1026174 · https://heise.de/en/news/Duolingo-expands-offering-with-AI-video-calls-with-Lillie-and-more-9951940.html · https://ideas.repec.org/a/pal/palcom/v12y2025i1d10.1057_s41599-025-05550-z.html · https://doaj.org/article/795a8beda7374b28a05752a4a3f74774 · https://ora.ox.ac.uk/objects/uuid:3104cae1-3a6b-400a-b173-de44384238d2 · https://journals.sagepub.com/doi/10.1177/0033688218771380 · https://nflrc.hawaii.edu/rfl/item-detail/654 · https://www.lextutor.ca/cover/papers/schmitt_etal_2011.pdf · https://blog.duolingo.com/duolingo-max · https://apps.apple.com/app/1624701477 · https://elsaspeak.com/ · https://arxiv.org/pdf/2101.08070 · https://cris.iucc.ac.il/en/publications/exploring-ambidiguity-ui-item-direction-interpretation-by-arabic-/ · https://lennysnewsletter.com/p/behind-the-product-duolingo-streaks · https://www.w3.org/TR/WCAG22/ · https://www.nasdaq.com/articles/duolingo-expands-video-call-feature-android-adding-new-language-support-and-enhancements

---

## 4. ثغرات البحث الأصلية وأين عولجت

| الثغرة | المصدر | أين في الخطة |
|---|---|---|
| لا `phrases` و`processLocally` | الكلام #1 | Phase 1 — خطوة useListen (بقيود Backend) |
| الحَكَم الحرفي يعتمد على السحابة | الكلام #2 | **رُفض الآن**. منفذ Judge (Phase 1) يسمح بإضافته لاحقاً |
| لا صوت عصبي غير متصل | الكلام #3 | Phase 5 — تجربة Kokoro |
| FSRS بالأوزان الافتراضية | الكلام #4 | Phase 0 — سجل المراجعات فقط |
| Live بلا استئناف | الكلام #5 | Phase 0 — P0 |
| لا GOP بلا محاذاة | الكلام #6 | خارج الخطة الحالية (TRIAL مستقبلي) |
| لا تعرّف بديل عن Web Speech | الكلام #7 | Phase 1 — وضع بلا Web Speech (Recorder + الحَكَم) |
| لا View Transitions ولا حركات خروج | الحركة #1، #2 | Phase 5 |
| reduced-motion يحذف الإشارة | الحركة #3 | Phase 2 |
| لا haptics | الحركة #4 | Phase 5 |
| sfx بلا كتم مع المايك | الحركة #5 | Phase 1 |
| تغطية الكلمات، سياسة التوقيت، الإعداد الأول، aria-live، اتجاه bidi | EdTech | Phases 1–4 |
