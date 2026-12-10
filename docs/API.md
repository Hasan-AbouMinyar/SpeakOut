# Server API (Vite middleware, localhost only)

All keys live in `.env.local` on the server side. The browser only talks to these routes.

| Route | Method | Body → Response | Notes |
|---|---|---|---|
| `/api/status` | GET | → `{ hasKey, hasGroq, hasEleven, voices }` | what's configured |
| `/api/interactions` | POST | Gemini Interactions API passthrough | adds `x-goog-api-key` |
| `/api/groq/*` | POST | Groq passthrough | optional backup |
| `/api/tts` | POST | `{ text, voice, rate }` → `{ audio (b64 mp3), mime, words[{w,s,e}], engine, voice }` | Edge neural (free) or ElevenLabs; disk cache `.tts-cache/` |
| `/api/live/token` | POST | `{ instruction, voice, accent }` → `{ token, model, config }` | one-use Gemini Live token; config locked (model `gemini-4-live`, tools, transcription, voice, accent). 400 no instruction · 413 too large · 429 quota · 503 no key |
| `/hf/<repo>/resolve/main/<file>` | GET | model file | allow-listed to the phoneme model; disk cache `.model-cache/` |

## Live session (client ↔ Gemini, after the token)

- Audio in: PCM 16-bit LE mono 16 kHz, ~40 ms chunks (`sendRealtimeInput({ audio })`).
- Audio out: PCM 16-bit LE mono 24 kHz.
- Tools (NON_BLOCKING, acknowledged with `scheduling: SILENT`):
  - `note_feedback { kind, said, better, why_ar }`
  - `target_used { phrase }`
- Mid-call instruction change: `sendContextUpdate({ systemInstruction })` (Pressure Dial).
