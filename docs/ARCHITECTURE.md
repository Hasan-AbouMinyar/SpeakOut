# Architecture

The Run is a **local-first, single-user** English speaking trainer. Everything personal stays on the learner's device (IndexedDB). A thin Node layer (Vite middleware) holds the API keys and proxies to AI providers.

## Layers (ports & adapters)

```
src/
  domain/        Pure learning logic. No React, no network, fully unit-tested.
    delivery/      metrics.ts — fillers, WPM, restarts, turn length
                   live.ts — live HUD stats (speed from voiced time) + "stuck" detection from mic levels
    roleplay/      scenarios.ts — scenes, agent instruction builder, Pressure Dial
    budget/        budget.ts — daily usage, live minutes, 12-min call cap, model health (free/busy/quota/gone)
    immersion/     segments.ts — timestamps, YouTube ids, sentence splitting, timed words → sentences, WAV clips
    learner/       cefr.ts — CEFR as a continuous scale (A1=0 … C2=5), weighted evidence fusion
                   mastery.ts — level per skill (pron, fluency, lexis, grammar) from diagnostic + calls + reading + phrases
                   mistakes.ts — corrections grouped by kind, rate per 100 words, trend (last 3 calls vs 3 before)
    pronunciation/ ctc.ts — CTC forced alignment (Viterbi) + per-sound GOP, calibrated verdicts
                   features.ts — pitch (McLeod, `pitchy`) + loudness every 10 ms
                   stress.ts — syllable prominence (loudness + pitch + length)
                   prosody.ts — sentence melody vs native: per-word time warp, correlation, ending, pauses
                   analyse.ts — one line → per-word report (sounds, added vowels, stress, timings)
  ports/         Interfaces the app depends on.
    speech.ts      SpeechToSpeech / LiveSession (full-duplex voice conversation)
  adapters/      One implementation per provider, behind a port.
    gemini-live.ts Gemini 4 Live over WebSocket (ephemeral token)
    audio/         AudioWorklet mic capture → 16 kHz PCM; 24 kHz playback queue with barge-in cut
  lib/           App services (older code, being moved into domain/ports over time).
    phonemes.ts    phoneme scoring (CMUdict expected vs wav2vec2 heard)
    sounds.ts + phoneme.worker.ts   on-device phoneme model (transformers.js, Web Worker)
    memory.ts      FSRS wrapper (ts-fsrs)
    db.ts          Dexie schema + data access (no N+1: bulk reads/writes, compound indexes)
    learner.ts     learner profile + daily plan
    storymaker.ts  AI personal stories
    callreview.ts  post-call review (native rephrasing, phrases, coherence)
    gemini.ts      text models: fallback chain, model bench, Groq backup; quickJSON = light models, ~3 s budget
    usage.ts       today's AI requests + live minutes (localStorage), your live-call limit
    aicache.ts     persistent AI answer cache (IndexedDB, with expiry)
    datamuse.ts    free Datamuse API: collocations + next words (only single dictionary words are sent)
    rescue.ts      word rescue when you stop mid-sentence (Datamuse + AI finish-the-thought)
    immersion.ts   import YouTube (Gemini watches the public video) / audio / text, podcast from a document, sentence mining
    rephrase.ts    one sentence in 4 registers (professional, casual, concise, persuasive)
    voice.ts / sfx.ts / mic.ts   TTS playback, UI sounds, shared mic stream
  learner/       Diagnostic (5-minute CEFR test), MyMap (skills + mistake map + sounds + phrases), SkillBars
  budget/        UsagePanel (settings) + QuotaNotice (home)
  immerse/       Immerse (import + library), Player (sentence player, shadowing, save), VoiceQuestions, MinedReview, youtube.ts (IFrame player)
  coach/         RephraseList (4 registers, tap to hear), Collocations (word card)
  pron/          Pronunciation UI: MouthGuide (SVG side-view mouth per sound), SoundGuide, MelodyChart
  live/          Live call UI (lazy-loaded)
  read/ …        Stories, typing, read-aloud UI
server/          Node side (runs inside the Vite dev server)
  live.ts        POST /api/live/token — one-use Gemini Live token, config locked server-side
  tts.ts         POST /api/tts — Edge neural voices (+ ElevenLabs optional), disk cache
  models.ts      GET /hf/* — Hugging Face model mirror with disk cache
```

## Pronunciation pipeline (on device, free)

```
your clip ──► worker: wav2vec2-espeak (q4, WebGPU/wasm) ──► log-probs T×V (20 ms) + greedy tokens
                     pitchy + RMS ──────────────────────► pitch & loudness (10 ms)
CMUdict ──► expected sounds + stress ──► CTC forced alignment ──► GOP per sound ──► good / close / wrong
                                                    └──► word & syllable timings ──► stress, melody
native clip (/api/tts, same voice as Listen) ──► same analysis ──► melody vs yours (MelodyChart)
```
Accent-tolerant on purpose: weak forms (`to` → tə), non-rhotic r (British), and a clipped first sound
are never counted as mistakes. Stress verdicts are off (`STRESS_VERDICTS`) until they're reliable.

Rule: `domain/` imports nothing from `adapters/`, `lib/` network code or React. UI composes domain + adapters.

## Live conversation flow

```
mic ─▶ AudioWorklet (resample → 16 kHz Int16, 40 ms chunks) ─▶ WebSocket ─▶ gemini-4-live
                                                                   │  server VAD, barge-in
speakers ◀─ PcmPlayer (24 kHz queue, clear() on `interrupted`) ◀────┤  audio
transcript (both sides) ◀───────────────────────────────────────────┤  input/output transcription
corrections panel ◀── note_feedback (NON_BLOCKING tool, SILENT ack) ┤
target chips ◀─────── target_used  (NON_BLOCKING tool)              ┘
Pressure Dial: after each agent turn → nextPressure() → sendContextUpdate(new instruction)
hang up → delivery() metrics + db (calls, errors, phrases) + reviewCall() (text model)
```

Security: the browser never sees `GEMINI_API_KEY`. `/api/live/token` mints a token with `uses: 1`, 1-minute connect window, 30-minute life, and `liveConnectConstraints` that lock model, tools, voice and instruction.

## Graceful degradation

| Failure | Behaviour |
|---|---|
| Live quota exhausted (429) / no key | clear Arabic message; the classic Run still works |
| Mic denied | message, no crash |
| Agent turn spent only on silent tool calls | adapter nudges the agent to reply aloud |
| Connection drop | fatal error → call ends → review of what was said |
| Review model busy | metrics + live corrections still shown, retry button |
| Phoneme model not downloaded | live colours + Gemini judge only |

## Quality gates

`npm run check` = `tsc -b` + `eslint .` + `vitest run` + `vite build`. All must pass before a milestone is done.
