# Product

<!-- impeccable:product-schema 1 -->

## Platform

web (used equally on a laptop in Chrome and on a phone; both get full polish)

## Users
- **Primary (now):** the owner, a Libyan Arabic speaker, English B1–B2 aiming at C1–C2 *speaking*. Understands well and thinks in English, but after years away can't retrieve words fast. Has ADHD: rejects beginner apps, generic advice and long decision-heavy flows; commits only to a system that feels like his own.
- **Later:** other Arabic speakers (same situation) may join. The interface must stay understandable without the owner explaining it.

## Product Purpose
An English *speaking* trainer: the learner speaks out loud every session and the app turns what he says into the curriculum. Success = longer uninterrupted runs of speech, more native phrasing used unaided, and pronunciation errors that disappear over time.

## Positioning
Your own speech is the syllabus: live voice calls with an adaptive AI agent (it interrupts, recasts, raises pressure), per-sound pronunciation scoring on the device, a memory model that knows your weak sounds/words/mistakes, and real English (YouTube, audio, podcasts from your documents) cut into sentences you shadow and save. All on free AI tiers.

## Operating Context
- Short daily sessions guided by a daily plan (max 4 steps, ordered by the weakest skill).
- Main activities: the Run (45 s speaking waves), live roleplay calls (Gemini Live, voice to voice), graded stories (type + read aloud), immersion player, level test, progress map, word card on any English word.
- Microphone and headphones are part of every session; the app talks back with neural voices.

## Capabilities and Constraints
- React 19 + Vite + Tailwind v4 + TypeScript; local-first (IndexedDB); a thin local Node layer holds API keys.
- Interface language: Libyan-friendly Arabic, RTL; all practice text is English (LTR, isolated).
- Free AI quotas are limited and shared; the app shows usage and degrades gracefully when models are busy.
- One live call is capped at 9 minutes for now (under one Gemini Live connection) until session resumption is proven on a real call; then it goes back to 12. A daily live-minutes limit reminds, never locks.
- The companion is **Ava (إيفا)**, a small 3D **robot** (owner's choice, 2026-12-10; she was called Noor before; Ava is also the reading voice, en-US-AvaNeural): a deep-blue matte body, a big head with a black screen where her face is drawn in white light, one ear disc with a fin. It replaced the periwinkle Mimo blob. Ava is always blue; the other colours (same drawing) are roleplay characters.

## Brand Commitments
- Name: "SpeakOut" (the companion: Ava · إيفا, a robot). «الجولة» stays the name of the speaking round.
- Voice: short, direct, warm Libyan Arabic; no lecturing; never punishes missed days (no streak guilt).
- The user asked for the interface to be fun and easy on the eyes, to help studying.

## Evidence on Hand
- Real usage data stays on the device (calls, mistakes, sounds, saved sentences). No testimonials, customers or external metrics exist; do not invent any.

## Product Principles
1. Speaking first: every screen leads back to the learner talking.
2. One obvious next action; no decisions before starting.
3. Feedback is specific and kind, and its timing follows one policy (DESIGN.md, "Correction policy"): recasts only while talking, prompt-first after the talk, immediate in drills. Mistakes become tomorrow's practice, not a score to fear.
4. Built from the learner's own evidence, never generic.
5. Free and private by default.

## Accessibility & Inclusion
- ADHD: low clutter, one primary action per screen, visible progress, short steps, motion that informs rather than distracts, respects reduced motion.
- WCAG AA contrast, full keyboard use, screen-reader labels in Arabic, `lang="en"` on English text. (Audit with axe-core: 0 violations at the end of M6.)
