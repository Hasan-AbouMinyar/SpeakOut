# Third-party data and model licences

Every external dataset or model the app ships or calls, with its licence and what we must show.
A data build script (`scripts/data/*`) refuses to run until its row carries the marker `<!-- <id>:verified -->`,
added by a person **after** reading the licence wording at the source. `ngsl` and `tatoeba` were checked against their source pages on 2026-12-08 (wording quoted below).

| id | What | Where used | Licence | Attribution shown | Status |
|---|---|---|---|---|---|
| `ngsl` | NGSL 1.2, NGSL-Spoken 1.2, NAWL 1.2 (Browne, Culligan & Phillips) — headwords only | `src/content/freq.json` via `scripts/data/build-freq.ts`; `src/lib/freq.ts` | CC BY-SA 4.0 — newgeneralservicelist.com: "licensed under a Creative Commons Attribution-ShareAlike 4.0 International License" (NGSL, NGSL-Spoken, NAWL pages) | "Word lists: NGSL / NAWL, CC BY-SA 4.0" in Settings › About (R4.4) | verified 2026-12-08 — built from `NGSL_12_stats.csv`, `NGSL-Spoken_12_stats.csv`, `NAWL_12_stats.csv` (newgeneralservicelist.com/s/…). Derived `freq.json` is shared under the same CC BY-SA 4.0 |
| `tatoeba` | Tatoeba English–Arabic sentence pairs, text only (ids kept per pair) | `public/data/tatoeba-b{1..6}.json` via `scripts/data/build-tatoeba.ts`; `src/lib/examples.ts` | CC BY 2.0 FR — tatoeba.org/en/downloads: "These files are released under CC BY 2.0 FR"; terms_of_use: BY = credit the sentence. Audio excluded: per-speaker licences | "Tatoeba · CC BY 2.0 FR" next to each example, linking `tatoeba.org/sentences/show/<id>` | verified 2026-12-08 — built from downloads.tatoeba.org/exports/per_language (eng, ara, eng-ara links) |
| `wiktionary` | Free Dictionary API (`api.dictionaryapi.dev`), Wiktionary data | `src/lib/dictionary.ts` (runtime, the word only is sent; cached in `db.cache` as `dict:<word>`) | CC BY-SA 3.0 / 4.0 (Wiktionary); recordings carry their own licences (mostly CC BY-SA) | "Wiktionary · CC BY-SA" on the word card | in use at runtime (no data stored in the repo) |
| `cmudict` | CMU Pronouncing Dictionary (`cmu-pronouncing-dictionary`) | expected phonemes | BSD-2-Clause | — (licence text kept in `node_modules`) | OK |
| `wav2vec2` | `onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX` | phoneme scores (worker) | Apache-2.0 | — | OK |
| `datamuse` | Datamuse API | collocations, next-word hints | free, no key; credit requested | "Datamuse" where its words show | OK |

## How to mark a licence verified

1. Open the source page, read the licence text, and note the exact wording and any attribution string it asks for.
2. Update the row above (licence, attribution) and append `<!-- <id>:verified -->` on its own line below this list.
3. Run the matching build script; commit its JSON output together with this file.

<!-- ngsl:verified -->
<!-- tatoeba:verified -->

## Pictures and the companion

- `public/icons/*.svg` — **Phosphor Icons** (duotone weight), © Phosphor Icons, **MIT License**
  (https://phosphoricons.com, npm `@phosphor-icons/core`). Copied by `scripts/icons.mjs`; drawn in one colour by CSS.
- `public/robot/*.webp` and the live 3D Ava (`src/companion/robot3d.ts`) — built for this app from a procedural
  three.js model. three.js © three.js authors, **MIT** (shipped in a lazy chunk).
- `public/objects/*.webp` — the big scene pictures: real objects rendered for this app (studio light, cut out, soft
  shadow) from **Poly Haven** 3D models, **CC0** (public domain: no attribution required; credited here with thanks).
  Tools in `scripts/objects/`.

| scene | model | authors |
|---|---|---|
| `today` | [Alarm Clock 01](https://polyhaven.com/a/alarm_clock_01) | Yann Kervran, James Ray Cock |
| `think` | [Lightbulb 01](https://polyhaven.com/a/lightbulb_01) | Josh Dean |
| `listenTry` | [Portable Cassette Player](https://polyhaven.com/a/portable_cassette_player) | Mateusz Sadek |
| `speak` | [Megaphone 01](https://polyhaven.com/a/Megaphone_01) | Ethan Simon-Law |
| `takeAway` | [Binder Notebook](https://polyhaven.com/a/binder_notebook) | DaDrood |
| `talk` | [Tea Set 01](https://polyhaven.com/a/tea_set_01) | James Ray Cock, Rico Cilliers, Jurita Burger |
| `listenRead` | [Book Encyclopedia Set 01](https://polyhaven.com/a/book_encyclopedia_set_01) | John Malcolm |
| `sounds` | [Boombox](https://polyhaven.com/a/boombox) | Thomas Paul Mouilleron |
| `map` | [Seadogs Compass](https://polyhaven.com/a/seadogs_compass) | Benny Weimer |
| `review` | [Postcard Set 01](https://polyhaven.com/a/postcard_set_01) | James Ray Cock, Jurita Burger |
| `welcome` | [Vintage Suitcase](https://polyhaven.com/a/vintage_suitcase) | Maximilian Schuster |
| `empty` | [Potted Plant 01](https://polyhaven.com/a/potted_plant_01) | Rico Cilliers |
| `rest` | [Wooden Lantern 01](https://polyhaven.com/a/wooden_lantern_01) | James Ray Cock |
| `offline` | [Classic Laptop](https://polyhaven.com/a/classic_laptop) | Arrangemonk |
| `error` | [Magnifying Glass 01](https://polyhaven.com/a/magnifying_glass_01) | Nazar Borodavka |
| `finish` | [Brass Goblets](https://polyhaven.com/a/brass_goblets) | Tina |
