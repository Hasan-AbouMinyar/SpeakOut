# Design

<!-- Rebuilt on 2026-12-08 from the Lingo UI Kit (../Lingo-UI-Kit: lingo.css, lingo-fun.css, the Fun* screens). Tokens live in src/index.css.
     Contrast is checked by src/design/contrast.test.ts (every pair below, both modes); change a colour there and the test tells you. -->

## World: Lingo, playful
Taken from the Lingo UI Kit: a soft blue-white desk, white 28px sheets, **pastel cards with a flat 3D sticker popping out of the corner**, a periwinkle stage where the mascot talks in a white speech bubble, pill buttons with a soft blue glow, and a floating white pill nav with the current tab in a dark circle.

## Colour
| Token | Light | Dark | Use |
|---|---|---|---|
| `paper` | #F5F7FE (+ soft blue/lilac radial glows) | #0C1029 | the desk |
| `sheet` | #FFFFFF | #161C3F | sheets (`.desk`, `Card`), bubbles, nav |
| `card` | #F3F5FC | #1F2752 | soft fill, segmented-control track |
| `ink` | #0E1230 | #EEF1FF | text; the active tab circle |
| `muted` | #586083 | #A5AECB | secondary text (passes on every pastel) |
| `line` | #E7EAF5 | #2A3462 | dividers, chip/field borders |
| `act` / `act-soft` | #4560E8 / #EEF1FF | #8EA0FF / #232C62 | primary: links, selected, progress, icons |
| `cta` | #4A63EE | #5069EE | **the one main button per screen**: pill + `btn-glow` |
| `accent` | #FF8A3D | | the current stop only. **Never text** (2.3:1) |
| `hero-a` → `hero-b` | #4F68EF → #7489F4 | #3A52DC → #6075EE | `.hero`: the blue stage. Small white text on its upper half; the lower half passes for large text only |
| `p-blue … p-lime` | #DCE6FF #FFE0EC #FFF1B8 #D4F5E4 #E8DEFF #FFE3D1 #D6F0FF #F1FFC2 | darkened | pastel cards (`bg-p-*`) |
| `listen` | #7650E6 | #B4A0FF | anything you can hear |
| `hit` / `ambush` / `miss` | #0F7643 / #955800 / #BD3036 | #5FD08E / #F2B84B / #FF8A7A | verdict text only, always with an icon + words. Pass on white, the page and their own `/10` wash |
| `tint-hit` / `on-tint-hit` | #E6F6EE / #0F6E40 | #1D4036 / #7FE0A8 | verdict card: right |
| `tint-again` / `on-tint-again` | #FFF4CC / #7A4B00 | #433B1F / #F2C66B | verdict card: "one more time" |
| `tint-miss` / `on-tint-miss` | #FDECEE / #B0262C | #46263A / #FF9C90 | verdict card: missed |

Colour meanings never change: act-blue = action and progress; violet `listen` = anything you only hear; orange `accent` = the current stop; green/red = the verdict only; yellow = "one more time". Text on any pastel uses `ink` (it flips in dark mode). `--pastel-ink` is deprecated (navy in both modes, fails on dark pastels): no new text uses it.

## Type
- Arabic UI: **Readex Pro**, never letter-spaced. Latin display and numbers: **Outfit** 800 (`.fun`, `.en-display`, `.num`). English body: **Inter**.

## Shape and components (`src/ui.tsx`)
- Radii: sheets and pastel cards 28px, tiles/bubbles 20px, fields 14px, buttons/chips/nav are pills.
- `.fun-card` + `.illo-pop`: a pastel card that tilts on hover; its sticker pops out of the bottom corner.
- **Stickers** (`src/Illo.tsx`, 29 kinds, flat 3D: two-tone fill, white highlight, ground shadow): the 19 from the kit plus `mouth`, `ear`, `pencil`, `film`, `pin`, `bulb`, `moon`, `compass`, `loop`, `brain`. Always `aria-hidden` with class `.deco`; they sit at the edges of a task (intro, feedback, result), **never on the English line while the mic is open**.
- **Skill → pastel → sticker** (`SKILL_STICKER`, the same everywhere): listen lilac `ear` · speak pink `mic` · pronounce mint `mouth` · read yellow `books` · write peach `pencil` · talk blue `chat` · speed peach `loop` · memory blue `brain`.
- `Btn`: primary = periwinkle pill with glow (48px); ghost = white with a primary ring; danger; listen. `Chip`: white pill with a 1.5px ring, filled primary when on. Segmented controls: pill track (`card`) with a white raised thumb.
- **No page scrolls. One screen, one job.** Every screen is `h-dvh`, with at most one inner scroll area.
- **Short screens** (`short:` variant, height ≤ 640px, e.g. 360×640 or a phone on its side): drop stickers first, then shrink Mimo; never shrink the English line.
- **Phone** (`src/shell/Shell.tsx`): large Outfit/Readex title, content, a floating white pill nav (icons only, current tab in a dark ink circle, the call as a glowing periwinkle circle in the middle).
- **Laptop**: a white rail (mini Mimo + brand, nav items with `act-soft` active state, a pastel "call Noor" card at the bottom) and the page beside it.
- Tabs: **Today** (blue stage: bubble, Mimo, next step title, white "ابدأ"; the rest of the plan as pastel cards; laptop adds two figure cards), **Practice** (five pastel cards, the call card large), **Progress** (three pastel figure tiles, segmented skills/runs), **Settings** (grouped list with pastel icon tiles).
- Quiz options follow the kit's `.option`: 64px tall, 2px border, a numbered key square that turns green/red. Dictation: Mimo + a speech bubble for the instruction, and a pastel result card (mint / yellow / pink) with Mimo reacting.

## Noor (the companion), drawn as a robot
- One SVG drawing (`src/companion/MimoBall.tsx`; animated by `src/companion/Companion.tsx`; colours from the `.mimo*` tokens in index.css): a matte deep-blue robot, big rounded head with a black screen, one ear disc with a fin, a small body with arms and legs. The face is white light on the screen: half-dome eyes (round when wide, arcs when happy, low domes when sleepy) that move with her gaze, soft pink cheeks, a white mouth. Scales with font-size (size = 10em). Replaced the periwinkle Mimo blob on 2026-12-10 at the owner's request.
- Body colour comes from `--mimo-a/b/c` (light → mid → deep) plus `--mimo-shade` and `--mimo-glow`. **Noor is always the default blue**; `.mimo--pink | yellow | mint | orange | lilac` are for roleplay characters only.
- **No sad face is shown anywhere.** A correction never changes her face.
- Moods map to faces: idle/listening → smile, thinking → flat mouth + eyes up, speaking → mouth opens with her voice level, happy/proud → joy (closed-arc eyes, big open smile), concerned → sad, surprised → wow. Hops on joy/surprise, wobbles on concern, nods while you talk, floats otherwise. Blinks; pupils follow your pointer when calm, glance around otherwise. `onBlue` deepens her shadow on the stage.
- Feelings come from `src/domain/companion/mood.ts` (pure, tested):
  - call flow: connecting → thinking, she talks → speaking (mouth opens with her voice level), you talk → listening, quiet right after you → thinking
  - beats: target phrase used → proud (big smile, blush), correction → concerned, you got stuck → thinking, pressure up → surprised, down → happy
  - home greeting by time of day; after 3+ days away she says she missed you (never guilt).
- Where she appears: Today stage, the laptop rail, live-call picker and call, dictation prompt and result.

## Motion
Kept from before: screens enter (rise + unblur), lists stagger, earned things spring, wrong things shake twice. Noor/Mimo is the one living element; pastel cards spring-tilt on hover. Everything respects `prefers-reduced-motion`.
- **Mic open = stillness.** A task screen sets `data-mic="open"` while recording or in a call; `.deco` animations pause (`[data-mic=open] .deco`). Only the input halo and Noor's voice rings move.

## Correction policy (when and how we correct)
From 05-learning-science §A.8 (Lyster & Saito 2010: prompts beat recasts, most of all in free speech). One rule per context:

| Context | How we correct |
|---|---|
| **During a conversation** (the call, free talk) | **Recast only**: Noor says it the natural way and keeps going. Fluency and calm first: no correction panel, no sound, no worried face, no score. Mistakes are logged silently. |
| **After the conversation** (call review, Retell) | **Prompt first**: "جرّب تقولها أحسن — شوف الفعل" (a hint at *what* to fix, not the answer) → **one** chance to fix it yourself → then the model answer. A self-fix counts as *uptake* and is shown as «صلّحتها بروحك». At most ~3 corrections per review. |
| **Drills** (Recall, sounds, dictation) | Immediate, explicit feedback, as today. |

Every verdict shows an icon + words (never colour alone), and praise names the strategy, not the person.
