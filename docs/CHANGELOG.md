# Changelog

## 2026-12-11 — «صلّح جملتك»: your own mistakes come back as practice

- **A fourth review kind:** the most useful mistakes of each call and retell (at most 5: the verb first, small
  words after, never a vague rewrite, never one Ava already noted) become spaced-repetition cards, and so do Ava's
  own notes. The card shows the sentence you said with the wrong words struck and the kind of mistake; you say or
  type it right (pushed output, Swain 1995). The same mistake in a later call brings its card back at once.
- **Judged by both on-device models:** the expected sentence is right; the same mistake again is caught and named
  («نفس الغلطة»); and a sentence of your own is right too when the grammar corrector finds no mistake in it, the
  original mistake is gone, and the meaning model says it means the same («صحيحة بطريقتك») (`src/review/fix.ts`).
- Hints for these cards are written, in order: why it was wrong, the fix's first letters, the sentence.
- Practice › راجع › «صلّح جملك», with its own count; the cards also join the daily review after the others.
- «جملك» says which mistakes went to practice.

## 2026-12-11 — Every sentence you say, checked on your device

- **Grammar corrector on this device:** `gec-t5_small` (Apache-2.0, 94 MB once, ONNX int8) reads every sentence
  you said after a call or a retell and corrects it, with no internet. Chosen after measuring 6 open models on 40
  typical Arabic-speaker mistakes and 20 correct sentences: 34/40 corrected exactly, 1 false alarm. A small
  specialised model beat general LLMs 5 to 13 times its size (Qwen2.5-0.5B: 23/40 with 9 false alarms; Qwen2.5-1.5B: 28/40 with 5) (docs/plan/07 §3.2).
- **What kind of mistake, and why (in Arabic):** each correction is aligned word by word and classified (tense,
  agreement, verb form, questions, articles, prepositions, plurals, an extra pronoun, word order, a missing "it"…),
  with Arabic-speaker patterns explained on their own: I am agree, since three years, discuss about, I have 25
  years, the life, I am not swim, advices, afraid from (`src/domain/learner/edits.ts`).
- After a call or retell, «جملك»: how many sentences had no mistake, the kinds, the one to focus on, and each
  mistake marked with its reason. When the online coach can't answer, the call's fixes come from it.
- Kept with the call: the mistake map now sees every sentence, not only Ava's notes, and the share of error-free
  sentences counts toward grammar in your level.

## 2026-12-11 — Your grammar range, and a model that understands meaning

- **Grammar range (CEFR-J Grammar Profile):** 37 structures found in your own speech (present perfect, past
  continuous, passive, 2nd/3rd conditional, used to, wish, reported speech, should have, despite, the more… the
  more, inversion…), each with its CEFR level from the profile. Grammar in the level now counts the structures you
  produce, not only your mistakes (`src/domain/learner/grammarRange.ts`, source «التراكيب اللي تستعملها»).
  After a call or retell, «تراكيبك»: what you used, a quote of where, and one structure to try next with an example.
- **Meaning model (on this device):** `nli-deberta-v3-xsmall` (Apache-2.0, 87 MB once) checks whether your review
  answer means the same as the phrase in other words. Chosen after measuring 8 open models on 40 idiom pairs: the
  only one that never let a look-alike through (docs/plan/07 §3.1). Right meaning in other words is no longer a
  plain miss: «المعنى صح، قلتها بكلمات ثانية», and one more try with a hint.
- The ONNX runtime's WebAssembly files are served by the app's own server (`/ort`), for both models: no CDN.

## 2026-12-11 — Your words, by level (CEFR-J)

- New free data: the **CEFR-J Vocabulary Profile 1.5** (A1–B2, Tono Laboratory, TUFS; free with citation) and the
  **Octanove C1/C2 profile** (CC BY-SA 4.0): 8,679 words with their CEFR level, 23 KB, loaded only when needed
  (`scripts/data/build-cefr.ts` → `src/content/cefr.json`, `src/lib/cefrWords.ts`).
- The level now sees the **range** of your words, not only your mistakes: after each call or retell, the share of
  your words at B1 and above (lexical sophistication) and how varied they are (MATTR) give a lexis value
  (`src/domain/learner/lexis.ts`, source «مستوى الكلمات اللي تقولها»). Before, someone saying only "good, big,
  very" with no slips could score high vocabulary.
- After a call or a retell, «كلماتك»: your vocabulary level that time, a small chart of A1…C2, your strongest
  words, and a stronger word for the everyday ones you leaned on (good → impressive, think → suppose…), pitched
  at your level or one above, one tap to add them to your phrase bank.
- The word card shows the word's CEFR level next to its IPA.

## 2026-12-10 — Learning-app redesign of the pictures, Practice and the talk menu

- Activities are marked by one clear tile (rounded blue square, white icon), the same tile everywhere, like the
  big learning apps; feelings (welcome, finish, rest, oops, empty) are shown by Ava herself, live 3D, in that mood.
  The cut-out object pictures are gone.
- Practice: today's pick is one feature card with Ava and a start button; the other activities are a clean list of
  rows (tile, title, one line, chevron) instead of tall cards with a small picture.
- Talk menu: scenario cards no longer put text over the icon.
- If a pull adds a library and `npm install` wasn't run, the dev server now says so.

## 2026-12-10 — Ava in live 3D, real photos, one-colour icons

- Ava is now a real 3D model in the page (three.js, loaded on its own after the first screen): drag her to turn her
  all the way round; she comes back to face you. Her face, expressions and lip shapes are painted live on her screen
  glass (`src/companion/robot3d.ts`; the shapes are shared with the static picture in `src/companion/faceArt.ts`).
  Without WebGL the static render shows, as before.
- The small pictures are Phosphor line icons (MIT) in the one accent colour, instead of the colourful 3D emoji.

## 2026-12-10 — SpeakOut, Ava in 3D, a calmer look

- The app is **SpeakOut**; the companion is **Ava (إيفا)** everywhere (she reads with the Ava neural voice).
- Ava is a real 3D render (three.js, studio light: `scripts/robot/`, images in `public/robot/`), with her face drawn in light on her screen so she still blinks, looks around and talks.
- Many more faces, picked from what she is saying while she says it (`moodFromLine`): curious for a question, laughing, wink, encouraging, skeptical, excited, plus the old ones; eyebrows now; no blush.
- Lip sync: the mouth follows the audio she is actually playing (Gemini Live and the reading voice). Each frame the sound's spectrum picks a lip shape (closed, ah, ee, oo, s/f) and its loudness opens the jaw; the lips close between words (`src/lib/visemes.ts`). No more random mouth movement.
- Calmer, more formal palette: one blue accent on greys, quieter shadows, no tilted stickers.
- Drawn illustrations (ear, bag, plane…) replaced with Microsoft Fluent 3D icons (MIT, `public/icons3d/`, credits in `docs/licenses.md`).

## 2026-12-10 — Noor is a robot

- New look for Noor everywhere (home, calls, result cards, little balls): a matte deep-blue robot with a black screen face, one ear fin and a small body, drawn in `companion/MimoBall.tsx` (flat fills, no gradient ids). Every mood still has its own face; blinking, gaze, the talking mouth and the body moves work as before. Roleplay colours use the same robot.
- Noor's palette tokens (`.mimo` in index.css) are now deep blue.

## 2026-12-10 — Fixes: covered button, path strip, reading voice

- Typing a story line (انسخ وأنت تشوف): the live stats (WPM · ACC · combo) and the «\\ للاستماع» hint were fixed to the bottom of the window and covered «السطر الجاي» on the laptop. They now sit in the line's own row; on a short window the line scrolls inside its box (so the result panel never lies on it), scrolls to the end when the line is done, the sentence size follows the window height, and the story art shrinks under 760px of height.
- Today (phone): the line between the four stations ran into the circles; it now runs edge to edge between them.
- Reading voice: the model's voice (Microsoft neural / ElevenLabs via the local server) is always tried first and a failed line is retried; the browser voice is the last resort for that line only, and takes over for a minute only when the local voice server is not running.

## 2026-12-07 — Redesign v3: one screen, one job

- New frame: native-style tab bar on the phone (Today, Practice, call, Progress, Settings), a side rail + panels board on the laptop. `App.tsx` is now just a router; tabs live in `src/screens/`, the frame in `src/shell/Shell.tsx`.
- No page scrolls: Today, Practice, Progress, Settings, the stories library and player, the speaking round, live-call picker, immersion, writing, level test and the map all fit one view (checked at 375×812 and 1280×800).
- Clutter removed: home banners (quota, pending analysis, Groq tip, rules) are gone; one auto-dismissing toast instead. Long helper texts cut to one line; story options behind a gear; step chips replaced by a thin progress line.
- Settings rebuilt as a grouped list with sub-pages (topics/level, reading voice, precise pronunciation, usage, how it works, advanced, app sounds).
- Noor more lifelike: shading, rim light, highlight, bevelled screen with LED lines, antenna beacon, and a body with arms and a breathing chest light on Today.
- 87 tests pass, build OK, axe-core 0 violations on the four tabs (phone size).

## 2026-12-07 — Redesign v2: soft blue, from the user's references

- New theme: periwinkle desk, white 28px sheets, blue for anything tappable, navy for the one main button, blue hero card; dark variant follows the device.
- New shared components in `ui.tsx`: `ScreenHeader`, round `BackLink`, `Chip`, `Stat`, `Bar` (striped progress), `Bubble`.
- Home rebuilt: greeting + date, hero card with Noor and her speech bubble, figure tiles, navy start button, plan rows with icon tiles, practice tiles, a floating bottom bar with a round call button.
- Noor recoloured (white shell, blue screen, white eyes); her eyes follow your pointer when she's calm.
- Live call: Noor on the blue stage with a speech bubble; picker cards, pressure and target chips restyled. Settings in sheets.
- axe-core: 0 violations on home (phone size). 87 tests.

## 2026-12-07 — Redesign: the study desk and Noor

### Added
- **Noor, a robot companion with a screen face** (`companion/Companion.tsx`, SVG, ~8 KB). Glowing pixel eyes and mouth morph between feelings (`domain/companion/face.ts`, 4 tests); she blinks, glances, floats, nods while you talk, and her mouth opens with the agent's voice. (A first version used a 3D human VRM model; replaced at the user's request with a robot, which also removed three.js and 11 MB of model.)
- **Feelings tied to the call** (`domain/companion/mood.ts`, 3 tests): listening, thinking, speaking, proud when you use a target phrase, concerned on a correction, thinking when you get stuck, surprised/happy when the pressure changes.
- Home greeting from Noor by time of day; a warm welcome after a few days away (no guilt).

### Changed
- New visual identity (see `DESIGN.md`): warm paper light theme by default, dark theme following the device, teal as the only action colour, violet for sound, Readex Pro + Lexend.
- Home rebuilt: one sheet with Noor, today's plan as a line of stops, one "ابدأ" button for the first step; other practice as a single list; progress as one quiet section.
- Live call: the orb is replaced by Noor on a dim stage; the picker shows her too.
- Back links point right (RTL) everywhere; settings is an icon button.
- axe-core: 0 violations on home in light and dark.


## 2026-12-07 — M6 polish

### Added
- **Usage and limits** (Settings → `budget/Usage.tsx`):
  - today's AI requests and live-call minutes
  - your own daily limit for live calls (15/30/45/60 min or none; default 30). It reminds, it doesn't lock.
  - every model's state: free / busy for a moment / out of today's quota, with when it comes back
- **Home notice** when the big models have used today's free quota, with when they're back ("بكرة الصبح الساعة 09:59"). Failures now make sense instead of a vague "busy".
- **Live call budgets:**
  - before the call: minutes left today
  - during the call: a warning a minute before the 12-minute cap, then a clean end that keeps the full review (Gemini Live sessions are cut near 15 minutes anyway)
- **Persistent AI cache** (`lib/aicache.ts`, Dexie v6 `cache`): the same rephrasing or sentence analysis is never asked twice (60–90 days). Expired answers are pruned when the browser is idle.
- Re-importing a YouTube video opens the saved copy instead of spending the quota again.
- Usage counting on every Gemini request. The bench now remembers why a model is out (quota / busy / gone).
- `domain/budget/budget.ts` with 6 tests (80 total).

### Performance
- The call screen no longer re-renders 60 times a second. The voice orbs move through refs; the clock and "speaking" state only update when they change.
- Run, Write and Stories load on demand (code-split). The main chunk went from 593 KB to 540 KB. What's left is mostly React and Dexie, which the first screen needs.

### Accessibility
- Automated audit (axe-core) on home, settings, live, immersion, player, stories and the map: **0 violations** after the fixes below.
- One `<main>` landmark for the app; screens that had their own `<main>` now use `<section>`. Every screen has an `<h1>`.
- English text has `lang="en"`, so screen readers switch voice.
- Words can be opened from the keyboard: Tab to a word, Enter/Space opens its card, Escape closes it and focus returns. A mouse click doesn't leave focus on the word, so the typing screens keep their Space key.
- A visible focus ring (`:focus-visible`) everywhere.
- The pronunciation switch has a name. Errors use `role="alert"`. The word card is `aria-modal`.
- The amber colour was darkened (#a05200) for at least 4.5:1 even on its own tint.
- Auto-scroll respects "reduce motion".
- `index.html`: description and theme colour.

### Not done / not verified
- Sounds: reviewed, nothing changed (they already follow the sound switch and are short).
- The 12-minute cap could not be run in a real call here: the test browser blocks the microphone.

## 2026-12-07 — M4 immersion

### Added
- **Immersion screen** (`immerse/`): bring in real English four ways.
  - **YouTube link:** Gemini watches the public video (first 8 minutes) and writes every sentence with its time, an Arabic translation, a short note and phrases worth stealing. The video plays in the official embedded player (privacy-enhanced host).
  - **Audio file** (up to 15 MB): verbatim transcript with word times, cut into sentences on pauses. The file itself stays on this device.
  - **Text:** split into sentences, read by the neural voice.
  - **Podcast from your document** (PDF or text): two hosts (Andrew and Emma, two Edge voices) discuss it at your level, with the words lighting up as they speak. Afterwards, 3 questions you answer out loud; the AI checks the idea and shows how a native would answer.
- **Sentence player:** the sentence lights up as it plays. Options:
  - **sentence by sentence:** pauses after each one so you can repeat it
  - **repeat:** loops one sentence
  - **slower:** 0.75×
  - **translation:** blurred until you tap it
  - **keys:** space, arrows, R

  Each sentence also has **shadowing** (the full pronunciation check from M2), a **note** with its phrases ("+ to my phrases" feeds the live calls from M1/M5), and **save**.
- **Saved sentences (sentence mining):** each one gets its own FSRS card and keeps its real audio: a 16 kHz WAV clip cut from your file, the exact video moment, or the podcast voice. The review is **audio first**: you hear it, try to catch it, reveal it, then rate yourself (forgot / hard / caught / easy).
- Daily plan: a step for saved sentences that are due, after your main focus.
- `askJSON` now takes media input (video link, audio, PDF) and a timeout. A 400 error on media stops right away and does not bench the model. `speak()` takes a voice per call.
- Dexie v5: `sources`, `mined`. 13 new tests (74 total).

### Fixed during testing
- The "review saved sentences" button didn't appear right after saving.
- English sentences were right-aligned inside the Arabic page.

### Not verified live yet
- The YouTube import, the podcast and audio transcription could not be run end-to-end on 2026-12-07. The free daily quota for the main Gemini models was used up, and the light models answered "high demand". The player, the audio clips, saving, the review and the text import were verified in the browser.

## 2026-12-07 — M3 performance coach

### Added
- **Live delivery HUD** in calls: speaking speed (from the time your voice was actually on, not the call length), filler count and your most common filler.
- **Word rescue:** when you stop mid-sentence for ~1.2 s, chips appear: words that usually come next (Datamuse) and 2–3 ways to finish your thought (light AI models, fetched at 0.45 s so they are ready). If you hadn't started, it gives "keep talking" openers. They hide as soon as the agent speaks. The review lists every place you got stuck and what you could have said.
- **Patient listening:** the agent waits 2.5 s of silence before answering (Gemini Live VAD, low end-of-speech sensitivity), so thinking pauses are not cut.
- **Say it 4 ways** (`coach/Rephrase.tsx`): in the call review, each of your sentences can be rewritten professional / casual / concise / persuasive, with a short Arabic note and a play button.
- **Words that go together** (`coach/Collocations.tsx`) in the word card: words before/after it, adjectives with it (Datamuse, free, no key). Tap a pair to hear it.

### Fixed
- Speaking speed in the call review and in the mastery model was divided by the whole call time (too low) — now uses voiced time.
- A call could be saved twice if the review screen mounted again; it's now saved once per call.
- 5 new tests (61 total).

## 2026-12-07 — M5 memory & diagnosis

### Added
- **5-minute CEFR level test** (`learner/Diagnostic.tsx`): read one line (pronunciation), describe something for 45 s, rephrase politely for 25 s, answer a surprise question in 20 s (stops by itself). Answers are transcribed in the background while you move on. Fluency mixes measured delivery (speed, fillers, restarts, turn length) with an AI examiner using a CEFR rubric; vocabulary and grammar come from the examiner, with one real "you said → better" example each.
- **Mastery model** (`domain/learner/mastery.ts`): your level per skill (pronunciation, fluency, vocabulary, grammar) from the level test + live calls (corrections per 100 words, delivery) + reading aloud + phrases you now use. Recent evidence counts more (half weight after 30 days), and confidence is shown. Unknown skills stay unknown: no guessing.
- **Your map** (`learner/MyMap.tsx`): skills on one A1–C2 ruler with their sources, mistakes grouped by kind with a trend (improving / worse / same), the sounds you confuse, and phrases moving from understood to used.
- **Daily plan v2**: max 4 steps, ordered by the weakest skill (pronunciation → sound drill + reading; fluency/grammar → live call; vocabulary → personal story + live call). A brand-new learner starts with the level test; after 60 days it asks for a new one. The plan shows from day one.
- `diagnostics` table (Dexie v4). 12 new tests (56 total).

### Fixed during testing
- A transcript that failed because the AI was busy was scored as silence. It's now retried, and if the AI is still busy you get a retry button instead of an unfair score.

## 2026-12-07 — M2 deep pronunciation

### Added
- **Per-sound confidence (CTC-GOP):** the phoneme model's frame probabilities are force-aligned to the dictionary sounds (Viterbi), and each sound gets a 0–1 score → good / close / wrong. Calibrated on real recordings: clean speech ≥ 0.6 on every sound; p→b, v→f, ʒ→ʃ score 0–0.33.
- **Accent tolerance:** weak forms (to → tə, can → kən), non-rhotic r (British), and a clipped first sound are never marked wrong. Added vowels between consonants (the Arabic-speaker "is-treet") still are.
- **Sentence melody vs native (shadowing):** the same line read by the Listen voice is analysed the same way; your pitch melody (semitones around your own voice) is compared word by word: match %, question rise vs statement fall, pauses the native didn't make, pace.
- **Mouth guide:** SVG side view of lips, tongue, jaw, voice and air for 39 English sounds, with Arabic tips and the closest Arabic letter; the word card shows "what you said" next to "the right one".
- Word card: sound chips coloured by verdict; duplicate tips merged.
- Domain modules `src/domain/pronunciation/*` with 12 new tests (44 total).

### Measured, not shipped as a verdict
- **Word stress** is measured (loudness + pitch + length per syllable), but on native neural voices it gave 2 false alarms in 20 words and missed deliberate mis-stress, so `STRESS_VERDICTS = false`: no "wrong stress" is shown until it's reliable.

## 2026-12-07 — M0 foundation + M1 live conversation

### Added
- **Live roleplay calls** (Gemini 4 Live, speech-to-speech, full duplex): 6 scenes (tech interview, negotiation, team meeting, debate, investor pitch, everyday), barge-in, accent/voice per scene, both-side live transcript.
- **Silent live corrections** via a non-blocking tool: shown beside the call with an Arabic reason; the agent recasts the correct form aloud without stopping.
- **Pressure Dial**: the scene gets harder after two strong turns and easier after two weak ones (mid-call instruction update).
- **Active recall challenge**: 3 target phrases per call (due passive phrases + your bag); detected when you use them.
- **Post-call review**: speed, filler rate, restarts, live corrections, coherence score, native rephrasing by register (professional / casual / concise / persuasive), phrases saved to FSRS.
- **Error memory** (`errors` table) and **phrase mining** (`phrases` table, passive → active) — fed back into the next call.
- `/api/live/token` ephemeral tokens (key never reaches the browser).
- Vitest (32 tests), ESLint, `npm run check`, docs (architecture, database, API).
- SVG icon set; all emoji removed from the UI.

### Earlier the same day
- On-device phoneme analysis (wav2vec2-espeak + CMUdict), FSRS word memory, learner profile + daily plan, AI personal stories, model mirror `/hf`.
