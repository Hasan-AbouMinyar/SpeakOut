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
- `public/photos/*.webp` — photographs from **Wikimedia Commons**, cropped to 16:10, slightly desaturated and
  converted to WebP (changes made). Each keeps its own licence; the CC BY-SA ones require this credit, shown here
  and in Settings › About. Adapted copies of CC BY-SA photos are shared under the same licence.

| scene | photo | author | licence |
|---|---|---|---|
| `today` | [Cup of coffee (Serbian cuisine, Grand kava).jpg](https://commons.wikimedia.org/wiki/File:Cup_of_coffee_(Serbian_cuisine,_Grand_kava).jpg) | Petar Milošević | CC BY-SA 4.0 |
| `think` | [Lamp with lit incandescent light bulb and black background.jpg](https://commons.wikimedia.org/wiki/File:Lamp_with_lit_incandescent_light_bulb_and_black_background.jpg) | Basile Morin | CC BY-SA 4.0 |
| `listenTry` | [2023 Słuchawki Sennheiser HD 540.jpg](https://commons.wikimedia.org/wiki/File:2023_S%C5%82uchawki_Sennheiser_HD_540.jpg) | Jacek Halicki | CC BY-SA 4.0 |
| `speak` | [XLR-microphone.jpg](https://commons.wikimedia.org/wiki/File:XLR-microphone.jpg) | Kreuzschnabel | CC BY-SA 3.0 |
| `takeAway` | [Spiralbinderücken -- 2022 -- 9722.jpg](https://commons.wikimedia.org/wiki/File:Spiralbinder%C3%BCcken_--_2022_--_9722.jpg) | Dietmar Rabich | CC BY-SA 4.0 |
| `talk` | [Gray espresso cup with amaretto.jpg](https://commons.wikimedia.org/wiki/File:Gray_espresso_cup_with_amaretto.jpg) | Friedrich Haag | CC BY-SA 4.0 |
| `listenRead` | [Book 06490 20040730160049 L.jpg](https://commons.wikimedia.org/wiki/File:Book_06490_20040730160049_L.jpg) | Nevit Dilmen | CC BY-SA 3.0 |
| `sounds` | [Shure SM57 microphone.jpg](https://commons.wikimedia.org/wiki/File:Shure_SM57_microphone.jpg) | E bailey | CC BY-SA 4.0 |
| `map` | [Fernão Vaz Dourado 1575-1.jpg](https://commons.wikimedia.org/wiki/File:Fern%C3%A3o_Vaz_Dourado_1575-1.jpg) | Alvesgaspar | Public domain |
| `review` | [Spiralbinderücken -- 2022 -- 9739.jpg](https://commons.wikimedia.org/wiki/File:Spiralbinder%C3%BCcken_--_2022_--_9739.jpg) | Dietmar Rabich | CC BY-SA 4.0 |
| `welcome` | [Washington Dulles International Airport at Dusk.jpg](https://commons.wikimedia.org/wiki/File:Washington_Dulles_International_Airport_at_Dusk.jpg) | Joe Ravi (Shutterstock iStock Dreamstime) | CC BY-SA 3.0 |
| `empty` | [Peace lily - 2.jpg](https://commons.wikimedia.org/wiki/File:Peace_lily_-_2.jpg) | W.carter | CC BY-SA 4.0 |
| `rest` | [Makalali Game Reserve (ZA), Mond -- 2024 -- 1818.jpg](https://commons.wikimedia.org/wiki/File:Makalali_Game_Reserve_(ZA),_Mond_--_2024_--_1818.jpg) | Dietmar Rabich | CC BY-SA 4.0 |
| `offline` | [Cirrus uncinus clouds in the morning sky.jpg](https://commons.wikimedia.org/wiki/File:Cirrus_uncinus_clouds_in_the_morning_sky.jpg) | ADARSHluck | CC BY-SA 4.0 |
| `error` | [Dülmen, Leuste, Bäume im Nebel -- 2020 -- 5042 (bw).jpg](https://commons.wikimedia.org/wiki/File:D%C3%BClmen,_Leuste,_B%C3%A4ume_im_Nebel_--_2020_--_5042_(bw).jpg) | Dietmar Rabich | CC BY-SA 4.0 |
| `finish` | [Peak Sakharny Pseashkho.JPG](https://commons.wikimedia.org/wiki/File:Peak_Sakharny_Pseashkho.JPG) | SKas | CC BY-SA 4.0 |
