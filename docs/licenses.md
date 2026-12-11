# Third-party data and model licences

Every external dataset or model the app ships or calls, with its licence and what we must show.
A data build script (`scripts/data/*`) refuses to run until its row carries the marker `<!-- <id>:verified -->`,
added by a person **after** reading the licence wording at the source. `ngsl` and `tatoeba` were checked against their source pages on 2026-12-08 (wording quoted below).

| id | What | Where used | Licence | Attribution shown | Status |
|---|---|---|---|---|---|
| `ngsl` | NGSL 1.2, NGSL-Spoken 1.2, NAWL 1.2 (Browne, Culligan & Phillips) — headwords only | `src/content/freq.json` via `scripts/data/build-freq.ts`; `src/lib/freq.ts` | CC BY-SA 4.0 — newgeneralservicelist.com: "licensed under a Creative Commons Attribution-ShareAlike 4.0 International License" (NGSL, NGSL-Spoken, NAWL pages) | "Word lists: NGSL / NAWL, CC BY-SA 4.0" in Settings › About (R4.4) | verified 2026-12-08 — built from `NGSL_12_stats.csv`, `NGSL-Spoken_12_stats.csv`, `NAWL_12_stats.csv` (newgeneralservicelist.com/s/…). Derived `freq.json` is shared under the same CC BY-SA 4.0 |
| `tatoeba` | Tatoeba English–Arabic sentence pairs, text only (ids kept per pair) | `public/data/tatoeba-b{1..6}.json` via `scripts/data/build-tatoeba.ts`; `src/lib/examples.ts` | CC BY 2.0 FR — tatoeba.org/en/downloads: "These files are released under CC BY 2.0 FR"; terms_of_use: BY = credit the sentence. Audio excluded: per-speaker licences | "Tatoeba · CC BY 2.0 FR" next to each example, linking `tatoeba.org/sentences/show/<id>` | verified 2026-12-08 — built from downloads.tatoeba.org/exports/per_language (eng, ara, eng-ara links) |
| `cefrj` | CEFR-J Vocabulary Profile 1.5 (Tono Laboratory, TUFS) + Octanove Vocabulary Profile C1/C2 1.0 (Octanove Labs) — headword + level only | `src/content/cefr.json` via `scripts/data/build-cefr.ts`; `src/lib/cefrWords.ts` | CEFR-J: github.com/openlanguageprofiles/olp-en-cefrj README: "can be used for research and commercial purposes with no charge, provided that you cite the dataset properly" (© Tono Laboratory, TUFS). Octanove C1/C2: CC BY-SA 4.0 | "The CEFR-J Wordlist Version 1.5, compiled by Yukio Tono, TUFS · Octanove Vocabulary Profile C1/C2, CC BY-SA 4.0" in Settings › About | verified 2026-12-11 — built from `cefrj-vocabulary-profile-1.5.csv` and `octanove-vocabulary-profile-c1c2-1.0.csv` (olp-en-cefrj, master). Derived `cefr.json` is shared under CC BY-SA 4.0 (the C1/C2 part requires it) |
| `wiktionary` | Free Dictionary API (`api.dictionaryapi.dev`), Wiktionary data | `src/lib/dictionary.ts` (runtime, the word only is sent; cached in `db.cache` as `dict:<word>`) | CC BY-SA 3.0 / 4.0 (Wiktionary); recordings carry their own licences (mostly CC BY-SA) | "Wiktionary · CC BY-SA" on the word card | in use at runtime (no data stored in the repo) |
| `cmudict` | CMU Pronouncing Dictionary (`cmu-pronouncing-dictionary`) | expected phonemes | BSD-2-Clause | — (licence text kept in `node_modules`) | OK |
| `wav2vec2` | `onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX` | phoneme scores (worker) | Apache-2.0 | — | OK |
| `nli` | `Xenova/nli-deberta-v3-xsmall` (ONNX of `cross-encoder/nli-deberta-v3-xsmall`, trained on SNLI + MultiNLI from `microsoft/deberta-v3-xsmall`) | review: "same meaning, other words" (`src/lib/meaning.worker.ts`), mirrored by `/hf` | Apache-2.0 (cross-encoder/nli-deberta-v3-xsmall model card) | — | OK |
| `gec` | `JonaWhisper/jonawhisper-gec-t5-small-onnx` (ONNX int8 export of `Unbabel/gec-t5_small`, T5-small fine-tuned for grammatical error correction, after Rothe et al. 2021) | after a call / retell: every sentence corrected on the device (`src/lib/corrector.worker.ts`), mirrored by `/hf` | Apache-2.0 (both model cards; the export scripts are GPL-3.0 but are not used or shipped) | — | OK |
| `cefrj-grammar` | CEFR-J Grammar Profile ver. 20180315 (Tono Laboratory, TUFS) — item levels only, 37 structures hand-mapped | `src/domain/learner/grammarRange.ts` (each structure keeps its profile id in `ref`) | same terms as `cefrj` above: free for research and commercial use with citation | cited with the wordlist in Settings › About | levels read 2026-12-11 from `cefrj-grammar-profile-20180315.csv` (CEFR-J level, else its EGP column) |
| `datamuse` | Datamuse API | collocations, next-word hints | free, no key; credit requested | "Datamuse" where its words show | OK |

## How to mark a licence verified

1. Open the source page, read the licence text, and note the exact wording and any attribution string it asks for.
2. Update the row above (licence, attribution) and append `<!-- <id>:verified -->` on its own line below this list.
3. Run the matching build script; commit its JSON output together with this file.

<!-- ngsl:verified -->
<!-- tatoeba:verified -->
<!-- cefrj:verified -->

## Pictures and the companion

- `public/icons/*.svg` — **Phosphor Icons** (duotone weight), © Phosphor Icons, **MIT License**
  (https://phosphoricons.com, npm `@phosphor-icons/core`). Copied by `scripts/icons.mjs`; drawn in one colour by CSS.
- `public/robot/*.webp` and the live 3D Ava (`src/companion/robot3d.ts`) — built for this app from a procedural
  three.js model. three.js © three.js authors, **MIT** (shipped in a lazy chunk).
