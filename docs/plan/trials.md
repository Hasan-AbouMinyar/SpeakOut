# تجارب النماذج المجانية (تحضير 5E)

> قيس على: Apple M2 (8 أنوية)، Node 22.17، CPU فقط (بدون WebGPU)، 2026-12-08.
> السكربتات: `scripts/trials/` (`sentences.mjs`، `wav.mjs`، `tts-bench.mjs`، `stt-bench.mjs`).
> الاعتمادات نُصّبت في مجلد مؤقت `$TMPDIR/run-trials` (وليس في المستودع؛ `package.json` لم يُلمس).

## طريقة الإعادة

```sh
T="$TMPDIR/run-trials"; mkdir -p "$T/tx4"
(cd "$T" && npm i kokoro-js@1.2.1 msedge-tts@^2.1.1)          # transformers v3 (عبر kokoro-js)
(cd "$T/tx4" && npm i @huggingface/transformers@^4.3.2)        # v4 مثل التطبيق
cp scripts/trials/*.mjs "$T/" && cp scripts/trials/*.mjs "$T/tx4/"
cd "$T" && node tts-bench.mjs                                   # -> out/edge-*.wav, out/kokoro-*.wav, out/tts-results.json
cd "$T/tx4" && OUT=../out node stt-bench.mjs                    # -> out/stt-results.json (أضف GROQ_API_KEY لقياس Groq)
```

الجمل: 10 جمل قصيرة بمستوى A1–B1 فيها أخطاء متعلّم مقصودة (`Yesterday I go…`، `since five years`) لنتأكد أن STT ينسخ ما قيل لا ما «يجب» أن يقال.
الصوت مُركّب (Edge `en-US-AvaNeural` + Kokoro `af_heart`) → 20 مقطعاً، 16 kHz.
**تحذير:** صوت TTS نظيف وبلكنة أمريكية؛ WER على متعلّم ليبي حقيقي سيكون أعلى بكثير. هذه أرقام سرعة وترتيب نسبي، لا دقة نهائية.

## النتائج

### TTS (زمن أول صوت لكل جملة)

| المحرك | أول صوت p50 | أقصى | ملاحظات |
|---|---|---|---|
| msedge-tts (Ava، سحابي) | **1406 ms** | 6965 ms (اتصال بارد واحد) | إجمالي p50 1638 ms، 0 أخطاء من 10، توقيتات كلمات دقيقة، طبيعي جداً |
| Kokoro-82M q8 (CPU، Node، `kokoro-js@1.2.1`) | 1737 ms (الجملة كاملة) | 1874 ms | RTF ≈ 0.61؛ أول تحميل 143 ث (يشمل تنزيل 92 MB)؛ `stream()` لفقرة من 3 جمل: أول قطعة 3013 ms؛ بلا توقيتات كلمات؛ صوت طبيعي جيد، أقل تعبيراً قليلاً من Ava |

### STT (q8، CPU، transformers.js v4.3.2)

| النموذج | الحجم (onnx q8) | التحميل الأول* | WER Edge | WER Kokoro | زمن p50 / أقصى | ملاحظات |
|---|---|---|---|---|---|---|
| moonshine-tiny | 28 MB | 52 ث | 6.0% | 2.4% | **92 / 161 ms** | يقطع آخر الكلمة أحياناً (`likes ch`)، `to-morrow` |
| moonshine-base | 61 MB | 119 ث | **0%** | 3.6% | 121 / 226 ms | نفس القطع في جملة 7، «5» بدل five |
| whisper-tiny.en | 40 MB | 74 ث | 1.2% | 1.2% | 316 / 342 ms | خطأ الاسم «Ahmed» فقط |
| whisper-base.en | 75 MB | 81 ث | 1.2% | 1.2% | 458 / 503 ms | خطأ الاسم فقط؛ الأثبت |
| Groq whisper-large-v3-turbo | سحابي | — | لم يُقس | لم يُقس | — | `GROQ_API_KEY` غير موجود في `.env.local`؛ السكربت جاهز (`GROQ_API_KEY=… node stt-bench.mjs`) |
| Web Speech API | — | — | لا يقاس في Node | — | — | متصفح فقط؛ Chrome يرسل الصوت لـGoogle، Firefox بلا دعم |

\* التحميل الأول يشمل التنزيل من Hugging Face؛ التحميل من الذاكرة المخبّأة أسرع بكثير.
لم يصحّح أي نموذج أخطاء القواعد (`I go`، `since five years`) — جيد لمدرّب لغة.

### VAD — `@ricky0123/vad-web@0.0.31`

ممكن تقنياً: Silero v5 ≈ 2 MB، رخصة ISC، لكنه يعتمد `onnxruntime-web ^1.17` بنسخة خاصة (الحالية 1.31.1) فيضيف runtime ثانياً بجانب transformers.js v4، ويحتاج نسخ ملفات `.wasm`/`.onnx` إلى `public/`. لم يُشغّل (متصفح فقط، وPlaywright محجوز لمسار آخر).

### نماذج 2026 الجديدة (بحث ويب)

- **Moonshine v2 (streaming)** — فبراير 2026، MIT، مشفّر متدفّق بنافذة منزلقة → كلمات أثناء الكلام. مرشّح قوي لبديل Web Speech الحي في Firefox/Safari.
- **Parakeet TDT 0.6B v3 (ONNX، parakeet.js + WebGPU)** — دقيق جداً لكنه ≈600M؛ ثقيل للهاتف.
- **Qwen3-TTS (يناير 2026، Apache-2.0، 0.6–1.7B)** — جودة أعلى لكنه كبير جداً لعملية محلية خفيفة.
- **تقييم النطق المفتوح:** خيارات wav2vec2 phoneme ONNX (≈355 MB) وOpenPronounce (wav2vec2 + DTW) — كبيرة/غير ناضجة؛ مسار GOP الحالي يبقى.

## إعادة فحص Moonshine مع `max_new_tokens` (مراجعة QA)

`stt-bench.mjs` يمرّر الآن `max_new_tokens = ceil(sec*6.5)+4` لنماذج Moonshine تلقائياً (`CAP=0` لإلغائه). إعادة التشغيل (q8، CPU، نفس الـ20 مقطعاً):

| النموذج | WER Edge / Kokoro | p50 | ملاحظة |
|---|---|---|---|
| moonshine-tiny | 6.0% / **1.2%** (كان 2.4%) | 98 / 72 ms | اختفى قطع الكلمة الأخيرة |
| moonshine-base | 0% / **2.4%** (كان 3.6%) | 131 / 212 ms | — |

الأخطاء المتبقية كلها أسماء علم («Ackmad» بدل Ahmed) وتطبيع («5» بدل five، «to-morrow»، «Where's»)؛ أي أن WER الحقيقي أقل بعد تطبيع الأرقام والاختصارات. الإصلاح مُثبت إذن، ويجب نقله كما هو إلى `stt-local.worker.ts`.

## الأحكام

> المفتاح: **KEEP** = ADOPT لشيء موجود أصلاً في التطبيق (لا تغيير). لا يوجد ADOPT جديد في هذه الجولة: كل جديد إما TRIAL-LATER أو REJECT.

| النموذج | الحكم | السبب |
|---|---|---|
| msedge-tts | **KEEP** | أسرع أول صوت، توقيتات كلمات، مجاني، 0 أخطاء |
| Kokoro-82M q8 (عملية Node منفصلة) | **TRIAL-LATER** | يعمل محلياً بـRTF 0.6 لكنه أبطأ من Edge وبلا توقيتات كلمات؛ احتياط فقط عند فشل Edge >5%/7 أيام (R5.11) |
| Kokoro في المتصفح | **REJECT** | 92 MB + transformers v3 بجانب v4 |
| moonshine-tiny | **TRIAL-LATER** | الأسرع (92 ms) و28 MB؛ إصلاح قطع النهاية بـ`max_new_tokens` مُثبت (WER Kokoro 1.2%)؛ للمستوى B فقط |
| moonshine-base | **TRIAL-LATER** | أدق Moonshine لكن 61 MB؛ لا يتفوّق على whisper-tiny بثبات |
| Moonshine v2 streaming | **TRIAL-LATER** | الأهم للمراقبة: نسخ حي محلي يغطي ثغرة Firefox/Safari؛ ينتظر حزمة ONNX/transformers.js رسمية |
| whisper-tiny.en / base.en في المتصفح | **REJECT** | أبطأ 3–5× من Moonshine بلا فائدة دقة تذكر هنا؛ الحكم السحابي يكفي |
| Groq whisper-large-v3-turbo | **KEEP** (احتياط الحكم، غير مقاس هنا) | موجود ويعمل في التطبيق؛ لم يُقس لغياب المفتاح — أعد القياس قبل تغيير ترتيب الحكم |
| Web Speech | **KEEP** | المسار الحي في Chrome/Edge |
| vad-web (Silero) | **TRIAL-LATER** | فقط مع hands-free عند استعمال B >20%/أسبوعين؛ runtime ثانٍ |
| Qwen3-TTS، Parakeet 0.6B، wav2vec2 phoneme 355 MB | **REJECT** (الآن) | أحجام كبيرة لتطبيق ويب/هاتف |

## خطة الدمج لـ5E (كلها خلف أعلام ومطفأة افتراضياً)

1. **`src/lib/flags.ts`** — أعلام: `ttsKokoroFallback`، `sttLocalMoonshine` (`'off'|'tiny'|'base'`)، `vadHandsFree`. القيم الافتراضية `false/'off'`.
2. **Kokoro (`server/kokoro/*`)** — عملية Node مستقلة بـ`package.json` خاص (`kokoro-js@1.2.1`، transformers v3) تستمع على منفذ محلي (مثلاً 5179) وتُرجع WAV 24 kHz. `server/tts.ts` يستدعيها فقط إن فشل Edge والعلم مفعّل، بـ`engine:'kokoro-approx'` وتوقيتات كلمات مقدّرة (تقسيم المدة على عدد المقاطع). القرص: 92 MB نموذج + ≈330 MB `node_modules`. تسخين بجملة «Hi.» عند الإقلاع.
3. **Moonshine محلي (Level B)** — `src/lib/stt-local.worker.ts` بـtransformers.js v4 الموجودة (بلا اعتماد جديد): `pipeline('automatic-speech-recognition','onnx-community/moonshine-tiny-ONNX',{device:'webgpu',dtype:'q4'})` مع احتياط `wasm`/q8، و`max_new_tokens = ceil(sec*6.5)+4` لمنع القطع. تنزيل كسول عند أول استعمال فقط (28 MB)، يُخزّن في Cache Storage. يغذّي المسودة الحية فقط؛ الحكم يبقى Gemini ← Groq.
4. **VAD** — `@ricky0123/vad-web` فقط إذا فُعّل `vadHandsFree` (يتطلب فك قفل `package.json` بموافقة)، حشوة نهاية ≥1.2 ث، زر «خلصت» يبقى.
5. **بوابات الترقية:** Kokoro — فشل Edge >5%/7 أيام. Moonshine — WER ≤ Web Speech على 50 مقطعاً لمتعلّمين حقيقيين + p50 < 300 ms على هاتف متوسط. q4f16 — اتفاق ≥0.95 مع q4.

## حالة 5E (مُنفّذ، كله مطفأ افتراضياً)

- **الأعلام:** `src/lib/flags.ts` — المتصفح: `localStorage['run.flags'] = {"sttLocalMoonshine":"tiny"|"base"|"off","vadHandsFree":false}`؛ الخادم: `TTS_KOKORO_FALLBACK=1` (+ `KOKORO_URL` اختياري، الافتراضي `http://127.0.0.1:5179`). أي قيمة غير معروفة = مطفأ.
- **Moonshine:** المسار داخل `src/lib/phoneme.worker.ts` (رسالة `stt` منفصلة، تحميل كسول، webgpu/q4 ثم wasm/q8) بدل ملف `stt-local.worker.ts` جديد (خارج مسار الملكية). `src/adapters/chain-talk.ts` → `hearTurn`: بلا Web Speech والعلم مفعّل → Moonshine بـ`max_new_tokens = ceil(sec*6.5)+4`؛ نتيجة فارغة/فشل → الحَكَم (Gemini ← Groq) كما كان.
- **Kokoro:** `server/kokoro/index.mjs` (عملية Node مستقلة، `cd server/kokoro && npm i && npm start`، تسخين بـ«Hi.»، 127.0.0.1 فقط) و`server/kokoro/client.ts` → `kokoroFallback(text, rate)` يعيد `null` فوراً إن كان العلم مطفأً. **ربطه في `server/tts.ts` تسليم معلّق** (الملف خارج المسار).
- **VAD:** العلم `vadHandsFree` محجوز فقط؛ لا كود (يتطلب اعتماداً جديداً).
- الاختبارات: `src/lib/flags.test.ts`، `src/adapters/chain-talk.test.ts`.

## مصادر

- [Moonshine v2 (arXiv 2602.12241)](https://arxiv.org/abs/2602.12241) · [إعلان Moonshine Voice](https://petewarden.com/2026/02/13/announcing-moonshine-voice/)
- [Parakeet v3 streaming Space](https://huggingface.co/spaces/RobinsAIWorld/parakeet-v3-streaming/blob/main/README.md)
- [OpenPronounce](https://github.com/Halleck45/OpenPronounce) · [buddy-pronunciation-onnx](https://huggingface.co/asingingbird/buddy-pronunciation-onnx)
- [Kokoro-82M ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) (Apache-2.0) · [moonshine-tiny-ONNX](https://huggingface.co/onnx-community/moonshine-tiny-ONNX) (MIT) · [moonshine-base-ONNX](https://huggingface.co/onnx-community/moonshine-base-ONNX) (MIT) · [whisper-tiny.en / base.en](https://huggingface.co/onnx-community/whisper-tiny.en) (Apache-2.0 / أوزان OpenAI MIT) · [`@ricky0123/vad-web`](https://npmjs.com/package/@ricky0123/vad-web) (ISC؛ نموذج Silero VAD MIT) · [`msedge-tts`](https://npmjs.com/package/msedge-tts) (MIT؛ خدمة Microsoft غير رسمية بلا SLA — لذلك احتياط Kokoro) · [`kokoro-js`](https://npmjs.com/package/kokoro-js) (Apache-2.0)
- **الترخيص:** عند دمج أي نموذج في 5E يجب إضافة سطره إلى `docs/licenses.md` (ليس ضمن هذا المسار).
