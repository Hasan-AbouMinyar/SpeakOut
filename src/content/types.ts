// Shapes of the built-in learning content (shipped with the app) — see stories.ts and phonics.ts.

export type CEFR = 'A2' | 'B1' | 'B2' | 'C1'

export type Line = {
  en: string // one sentence, 6–16 words, plain ASCII punctuation (' " , . ? !)
  ar: string // natural Arabic translation
}

export type Question =
  | { kind: 'choice'; q: string; qAr?: string; options: string[]; answer: number; whyAr: string } // comprehension or vocabulary
  | { kind: 'meaning'; word: string; options: string[]; answer: number; whyAr: string } // options in Arabic
  | { kind: 'say'; text: string; focus: string; tipAr: string } // read a sentence aloud; `focus` = the hard word in it

export type Story = {
  id: string // kebab-case, unique
  title: string
  titleAr: string
  level: CEFR
  topic: string
  minutes: number // estimated practice time
  lines: Line[]
  /** Arabic meaning for every content word in the story (lowercase key, as written in the text, e.g. "walking"). */
  gloss: Record<string, string>
  questions: Question[]
  /** Phonics rule ids (see phonics.ts) this story trains, most important first. */
  rules: string[]
}

export type PhonicsRule = {
  id: string
  title: string // English name, e.g. "Magic e"
  titleAr: string
  /** Regex (lowercase word) that detects the pattern in a word. */
  test: RegExp
  sound: string // how it sounds, simple respelling / IPA
  ruleAr: string // the rule in one or two short Arabic sentences
  trickAr: string // memory trick or practical tip for an Arabic speaker
  examples: string[]
  exceptions?: string[]
}
