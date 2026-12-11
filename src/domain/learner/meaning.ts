// "Same meaning, other words": the decision rule on top of the on-device NLI model (src/lib/meaning.ts).
// The model (cross-encoder/nli-deberta-v3-xsmall, Apache-2.0) gives P(entailment) for a → b and for b → a.
// Two sentences mean the same when EACH entails the other: one direction alone lets "I am looking at it" pass
// for "I'm looking forward to it" (0.92 one way, 0.01 the other). The bar is high on purpose: when unsure, no.
// Measured on 40 idiom pairs (docs/plan/07 §3.1): at 0.8 both ways, no look-alike passed and 12/20 paraphrases did.
// Judge the phrase and the answer ON THEIR OWN: put back into the full sentence, the shared words inflate the score
// (2/20 look-alikes passed that way).
export const SAME_MEANING = 0.8

export const sameMeaning = (ab: number, ba: number) => Math.min(ab, ba) >= SAME_MEANING

