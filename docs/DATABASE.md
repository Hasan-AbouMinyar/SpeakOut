# Database (IndexedDB via Dexie, db `the-run-learn`)

Local-first: nothing leaves the device. Schema versions are additive migrations (Dexie `version(n).stores`).

| Table | Key / indexes | Since | Holds |
|---|---|---|---|
| `progress` | `storyId`, updatedAt, done | v1 | per-story position and scores |
| `attempts` | `++id`, storyId, `[storyId+line]`, mode, at | v1 | every typed / read line |
| `words` | `word`, due, strength, sayErrors, typeErrors | v1 (+`card` v2) | per-word stats + FSRS card |
| `answers` | `++id`, storyId, at | v1 | quiz answers |
| `sounds` | `key` (e.g. `p>b`), count, at | v2 | phoneme confusions from the on-device model |
| `stories` | `id`, createdAt | v2 | AI-written personal stories |
| `phrases` | `++id`, `&text`, status, due, createdAt, `[status+due]` | v3 | mined phrases: FSRS card, `passive`→`active` after 2 real uses in speech |
| `errors` | `key` (`type:said`), type, count, lastSeen | v3 | persistent mistake memory (grammar, calque, collocation…) |
| `calls` | `++id`, kind, at | v3 | live roleplay logs: turns, corrections, targets, pressure |
| `diagnostics` | `++id`, at | v4 | CEFR level tests: per-skill scale values (A1=0 … C2=5), examiner notes, transcripts |
| `sources` | `++id`, kind, createdAt, openedAt | v5 | Imported immersion sources (YouTube id, audio file Blob, text, podcast) with their sentences, translations, notes, phrases and podcast questions |
| `mined` | `++id`, &key, due, sourceId, createdAt | v5 | Sentences saved from immersion: FSRS card + real audio (16 kHz WAV clip, YouTube moment, or podcast voice). `key` = normalised sentence, one card per sentence |
| `cache` | key, until | v6 | Saved AI answers (rephrasings, sentence analysis) with an expiry, so the free quota is never spent twice on the same question |

`localStorage`: `the-run-v1` (run state: bag, history, settings), plus small UI prefs (`the-run-sound`, `the-run-voice`, `the-run-sounds`, `the-run-bench`).

## Access patterns (no N+1)

- `profile()` (learner.ts) reads everything the mastery model needs in ONE `Promise.all`: calls of the last 120 days (`where('at').above`), read attempts of 60 days, the last diagnostic (`orderBy('at').last()`), and two index counts on phrases (`status`, `[status+due]`). The model itself is a pure function (`domain/learner/mastery.ts`).

- `addPhrases` — one `where('text').anyOf(batch)` lookup, one `bulkAdd`.
- `targetPhrases` — compound index range `[status+due]` between `['passive',0]` and `['passive',now]`.
- `markPhrasesUsed` — `anyOfIgnoreCase` + one `bulkPut` in a transaction.
- `recordErrors` — one `bulkGet` + one `bulkPut` in a transaction.
- `recordWords` — one transaction per line (≤ 20 words).


## localStorage (small settings and counters)

| Key | What |
|---|---|
| `the-run-usage` | Today's AI requests per model and live-call seconds (resets at local midnight) |
| `the-run-live-budget` | Your daily live-call limit in minutes, or `none` |
| `the-run-bench` / `the-run-bench-why` | When each model is usable again, and why it is out (quota / busy / gone) |
