// What changed between what you said and its correction, and what KIND of mistake that was (in the spirit of ERRANT,
// Bryant et al. 2017: align the words, merge the changed stretch, classify it by rule). Pure functions, no model:
// the on-device corrector only returns the corrected sentence; this file turns it into a lesson with an Arabic reason.
// Contractions are expanded on both sides first, so "I'm" vs "I am" is never a mistake.

export type EditType =
  | 'agree' // he go → he goes, people is → people are
  | 'tense' // yesterday I go → went, I am married since → I have been married
  | 'form' // I am study → studying, must to finish → must finish
  | 'question' // where you live → where do you live
  | 'article' // a engineer → an engineer, the life → life
  | 'prep' // since three years → for, discuss about → discuss
  | 'plural' // childrens → children
  | 'pronoun' // my father he works → my father works
  | 'compare' // more taller → taller
  | 'order' // I like very much football → I like football very much
  | 'subject' // because is too hot → because it is too hot
  | 'adjective' // I am boring → I am bored
  | 'word' // make my homework → do my homework
  | 'other'

/** The mistake map's kinds (mistakes.ts). */
export type MapKind = 'grammar' | 'word' | 'calque' | 'collocation' | 'phrasing'

export type Edit = {
  type: EditType
  kind: MapKind
  /** The words you said (empty for a missing word). */
  from: string
  /** The words of the correction (empty for an extra word). */
  to: string
  whyAr: string
}

const CONTRACT: Record<string, string> = {
  "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not',
  "weren't": 'were not', "haven't": 'have not', "hasn't": 'has not', "hadn't": 'had not', "can't": 'can not', cannot: 'can not',
  "won't": 'will not', "wouldn't": 'would not', "couldn't": 'could not', "shouldn't": 'should not', "i'm": 'i am', "you're": 'you are',
  "we're": 'we are', "they're": 'they are', "it's": 'it is', "he's": 'he is', "she's": 'she is', "that's": 'that is',
  "there's": 'there is', "what's": 'what is', "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have',
  "i'll": 'i will', "you'll": 'you will', "we'll": 'we will', "they'll": 'they will', "i'd": 'i would', "let's": 'let us',
}

/** Lower-cased words, punctuation gone, contractions expanded. */
export function words(s: string): string[] {
  return s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/)
    .map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean)
    .flatMap(w => (CONTRACT[w] ?? w).split(' '))
}

type Op = { from: string[]; to: string[] }

/** Word-level alignment (Levenshtein), then adjacent changes merged into one edit. */
export function diff(a: string[], b: string[]): Op[] {
  const n = a.length, m = b.length
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)))
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  const steps: { eq: boolean; x?: string; y?: string }[] = []
  let i = n, j = m
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && d[i][j] === d[i - 1][j - 1]) { steps.push({ eq: true }); i--; j-- }
    else if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + 1) { steps.push({ eq: false, x: a[i - 1], y: b[j - 1] }); i--; j-- }
    else if (i > 0 && d[i][j] === d[i - 1][j] + 1) { steps.push({ eq: false, x: a[i - 1] }); i-- }
    else { steps.push({ eq: false, y: b[j - 1] }); j-- }
  }
  steps.reverse()
  const ops: Op[] = []
  let cur: Op | null = null
  for (const s of steps) {
    if (s.eq) { cur = null; continue }
    if (!cur) { cur = { from: [], to: [] }; ops.push(cur) }
    if (s.x) cur.from.push(s.x)
    if (s.y) cur.to.push(s.y)
  }
  return mergeOrder(ops, a, b)
}

/** "like very much football" → "like football very much" aligns as a delete and an insert: one word-order edit. */
function mergeOrder(ops: Op[], a: string[], b: string[]): Op[] {
  if (ops.length !== 2) return ops
  const [p, q] = ops
  const moved = (x: string[], y: string[]) => x.length > 0 && y.length === 0 && q.from.length === 0 && q.to.join(' ') === x.join(' ')
  if (moved(p.from, p.to) || (p.from.length === 0 && q.to.length === 0 && q.from.join(' ') === p.to.join(' '))) {
    // The span from the first change to the last, in both sentences.
    const sa = a.join(' '), sb = b.join(' ')
    const pre = commonPrefix(a, b), suf = commonSuffix(a.slice(pre), b.slice(pre))
    const from = a.slice(pre, a.length - suf), to = b.slice(pre, b.length - suf)
    if (sa !== sb && [...from].sort().join() === [...to].sort().join()) return [{ from, to }]
  }
  return ops
}

const commonPrefix = (a: string[], b: string[]) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i }
const commonSuffix = (a: string[], b: string[]) => { let i = 0; while (i < a.length && i < b.length && a[a.length - 1 - i] === b[b.length - 1 - i]) i++; return i }

// ---------- a small verb lexicon (the irregular verbs learners use most) ----------

const IRREGULAR = `be was been|begin began begun|break broke broken|bring brought brought|build built built|buy bought bought|
catch caught caught|choose chose chosen|come came come|cost cost cost|cut cut cut|do did done|draw drew drawn|drink drank drunk|
drive drove driven|eat ate eaten|fall fell fallen|feel felt felt|fight fought fought|find found found|fly flew flown|forget forgot forgotten|
get got gotten|give gave given|go went gone|grow grew grown|have had had|hear heard heard|hold held held|hurt hurt hurt|keep kept kept|
know knew known|leave left left|lend lent lent|let let let|lose lost lost|make made made|mean meant meant|meet met met|pay paid paid|
put put put|read read read|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said said|see saw seen|sell sold sold|
send sent sent|set set set|shut shut shut|sing sang sung|sit sat sat|sleep slept slept|speak spoke spoken|spend spent spent|
stand stood stood|steal stole stolen|swim swam swum|take took taken|teach taught taught|tell told told|think thought thought|
throw threw thrown|understand understood understood|wake woke woken|wear wore worn|win won won|write wrote written`
const LEMMA = new Map<string, string>()
for (const row of IRREGULAR.replace(/\s*\n\s*/g, '').split('|')) {
  const [base, past, pp] = row.trim().split(' ')
  for (const f of [base, past, pp]) if (!LEMMA.has(f) || f === base) LEMMA.set(f, base)
}
for (const [f, l] of Object.entries({ am: 'be', is: 'be', are: 'be', were: 'be', being: 'be', has: 'have', does: 'do', goes: 'go' })) LEMMA.set(f, l)

/** The dictionary form of a verb-like word (a guess for regular verbs: drop -s, -ed, -ing). */
export function lemma(w: string): string {
  const k = LEMMA.get(w)
  if (k) return k
  if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y'
  if (/(ches|shes|sses|xes|oes)$/.test(w)) return w.slice(0, -2)
  if (/[^s]s$/.test(w) && w.length > 3) return w.slice(0, -1)
  if (/ied$/.test(w)) return w.slice(0, -3) + 'y'
  if (/ed$/.test(w) && w.length > 4) return /([^aeiou])\1ed$/.test(w) ? w.slice(0, -3) : w.slice(0, -2)
  if (/ing$/.test(w) && w.length > 5) return /([^aeiou])\1ing$/.test(w) ? w.slice(0, -4) : w.slice(0, -3)
  return w
}

const ARTICLES = new Set(['a', 'an', 'the'])
const PREPS = new Set(['in', 'on', 'at', 'for', 'since', 'to', 'of', 'with', 'about', 'from', 'by', 'into', 'during', 'until', 'till', 'ago', 'than'])
const PRONOUNS = new Set(['he', 'she', 'it', 'they', 'we', 'i', 'you'])
const BE = new Set(['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being'])
const DO = new Set(['do', 'does', 'did'])
const PERFECT = new Set(['have', 'has', 'had', 'been'])
const MODAL = new Set(['will', 'would', 'can', 'could', 'must', 'should', 'may', 'might'])
const AUX = new Set([...BE, ...DO, ...PERFECT, ...MODAL])
const DET = new Set(['a', 'an', 'the', 'my', 'your', 'his', 'her', 'our', 'their', 'its', 'two', 'three', 'four', 'five', 'many', 'some', 'few', 'these', 'those', 'several', 'all', 'any', 'no', 'both'])
/** A word that usually sits right before a noun (an adjective): crude, but only used to tell "black hairs" from "mother cooks". */
const ADJ_LIKE = (w: string) => /(ful|ous|ive|al|ic|less|able|ible|y)$/.test(w) || ['long', 'short', 'black', 'white', 'big', 'small', 'old', 'new', 'good', 'bad', 'young', 'little', 'great', 'other', 'different'].includes(w)
const PRESENT_3 = (w: string) => /s$/.test(w) && lemma(w) !== w

// ---------- the reasons, in short Arabic (one line each) ----------

const WHY: Record<EditType, string> = {
  agree: 'الفعل لازم يتبع الفاعل: مع he / she / it نزيدوا s، ومع الجمع نقولوا are و were.',
  tense: 'الزمن هنا غيره: شوف الوقت اللي تحكي عليه (امبارح، من زمان، لين توا).',
  form: 'بعد هذي الكلمة الفعل ياخذ صيغة ثانية.',
  question: 'السؤال في الإنجليزي يحتاج do / does / did قبل الفاعل.',
  article: 'أداة التعريف أو التنكير (a / an / the) هنا غيرها.',
  prep: 'حرف الجر هنا غيره، وهذا يتحفظ مع الكلمة نفسها.',
  plural: 'المفرد والجمع: بعض الكلمات جمعها شاذ أو ما تتجمعش.',
  pronoun: 'الفاعل مذكور قبل، ما نعاودوهش بضمير.',
  compare: 'المقارنة يا بـ er يا بـ more، مش الزوز مع بعض.',
  order: 'ترتيب الكلمات في الإنجليزي غير العربي.',
  subject: 'الجملة الإنجليزية لازم فيها فاعل، حتى لو it أو there.',
  adjective: 'الصفة بـ ed لشعورك أنت، وبـ ing للحاجة اللي تسببه (bored / boring).',
  word: 'كلمة ثانية أنسب هنا.',
  other: 'صياغة أصح للجملة.',
}

/** Arabic-speaker patterns with their own reason (checked first): a calque from Arabic or a fixed pairing. */
const SPECIAL: { test: (f: string, t: string, said: string, next: string) => boolean; type: EditType; kind: MapKind; whyAr: string }[] = [
  { test: (f, t, s) => /\b(am|is|are)$/.test(f) && t === '' && /\b(am|is|are) agree/.test(s), type: 'form', kind: 'calque', whyAr: 'الفعل agree ما يحتاجش am قبله: نقولوا I agree، مش I am agree.' },
  { test: (f, t) => f === 'since' && t === 'for', type: 'prep', kind: 'calque', whyAr: 'نستعملوا for مع المدة (three years)، و since مع نقطة البداية (2015).' },
  { test: (f, t, s) => f === 'about' && !t && /\bdiscuss(ed|es|ing)? about\b/.test(s), type: 'prep', kind: 'calque', whyAr: 'الفعل discuss ما ياخذش about: نقولوا discuss the problem.' },
  { test: (f, t, s) => /\bexplain(ed|s)? me\b/.test(s) && (/\bto me\b/.test(t) || (f === 'me' && !t)), type: 'prep', kind: 'calque', whyAr: 'نقولوا explain it to me، مش explain me.' },
  { test: (f, t) => /^(have|has)$/.test(f) && /^(am|is|are)$/.test(t), type: 'word', kind: 'calque', whyAr: 'العمر في الإنجليزي بـ be: I am 25 years old.' },
  { test: (f, t) => /^(said|say|says)$/.test(f) && /^(told|tell|tells)$/.test(t), type: 'word', kind: 'collocation', whyAr: 'الفعل tell ياخذ الشخص مباشرة (told me)، أما say لا (said to me).' },
  { test: (f, t) => /^(make|made|making|makes)$/.test(f) && /^(do|did|doing|does)$/.test(t), type: 'word', kind: 'collocation', whyAr: 'الكلمات homework و work و exercise تاخذ do، مش make.' },
  { test: (f, t, s) => f === 'see' && t === 'seeing' && /forward to/.test(s), type: 'form', kind: 'collocation', whyAr: 'بعد looking forward to يجي الفعل بـ ing.' },
  { test: (f, t, _s, next) => f === 'the' && !t && GENERIC.has(next), type: 'article', kind: 'calque', whyAr: 'الأشياء العامة (life, people, money) نقولوها بدون the، عكس العربي.' },
  { test: (f, t) => BE.has(f) && DO.has(t), type: 'form', kind: 'calque', whyAr: 'النفي والسؤال مع الأفعال العادية بـ do / does / did، يعني نقولوا I do not swim، مش I am not swim.' },
  { test: (f, t) => f.split(' ').some(w => UNCOUNTABLE.has(w)) && !t.split(' ').some(w => UNCOUNTABLE.has(w)), type: 'plural', kind: 'calque', whyAr: 'الكلمات advice و information و news ما يتجمعوش في الإنجليزي: نقولوا some advice، مش advices.' },
  { test: (f, t) => f === 'from' && t === 'of', type: 'prep', kind: 'calque', whyAr: 'نقولوا afraid of و proud of و tired of، يعني of مش from زي العربي.' },
  { test: (f, t, s) => /\bwant(s|ed)? that\b/.test(s) && /\bthat\b/.test(f) && /\bto\b/.test(t), type: 'form', kind: 'calque', whyAr: 'نقولوا I want you to help، مش I want that you help.' },
]

/** Nouns used in a general sense without "the" (an Arabic speaker adds it: الحياة → "the life"). */
const GENERIC = new Set(['life', 'people', 'money', 'time', 'nature', 'society', 'education', 'health', 'love', 'work', 'technology', 'history', 'science', 'sport', 'football', 'music', 'religion', 'politics', 'women', 'men', 'children', 'family'])
/** Uncountable in English, countable in Arabic: never with -s. */
const UNCOUNTABLE = new Set(['advices', 'informations', 'furnitures', 'homeworks', 'equipments', 'luggages', 'knowledges', 'researches', 'evidences', 'feedbacks', 'trafics', 'traffics', 'staffs'])

const has = (x: string[], s: Set<string>) => x.some(w => s.has(w))
const only = (x: string[], s: Set<string>) => x.length > 0 && x.every(w => s.has(w))

/** One edit's type, from the words on each side and the words around it. */
function typeOf(from: string[], to: string[], before: string | undefined): EditType {
  const f1 = from[0], t1 = to[0]
  if (from.length && to.length && [...from].sort().join() === [...to].sort().join()) return 'order'
  if ((only(from, ARTICLES) || !from.length) && (only(to, ARTICLES) || !to.length) && (from.length || to.length)) return 'article'
  if (from.length === 1 && f1 === 'to' && !to.length && before && MODAL.has(before)) return 'form'
  if ((only(from, PREPS) || !from.length) && (only(to, PREPS) || !to.length) && (from.length || to.length)) return 'prep'
  if (from.length === 1 && f1 === 'more' && !to.length) return 'compare'
  if (from.length === 1 && !to.length && PRONOUNS.has(f1)) return 'pronoun'
  if (!from.length && to.length === 1 && (t1 === 'it' || t1 === 'there')) return 'subject'
  if (!from.length && only(to, DO)) return 'question'
  // Same word, different ending.
  if (from.length === 1 && to.length === 1) {
    if (/ed$/.test(f1) && /ing$/.test(t1) || /ing$/.test(f1) && /ed$/.test(t1)) {
      if (f1.replace(/(ed|ing)$/, '') === t1.replace(/(ed|ing)$/, '')) return 'adjective'
    }
    const lf = lemma(f1), lt = lemma(t1)
    if (lf === lt) {
      if (BE.has(f1) && BE.has(t1)) return (f1 === 'was' || f1 === 'were') === (t1 === 'was' || t1 === 'were') ? 'agree' : 'tense'
      if (DO.has(f1) && DO.has(t1)) return (f1 === 'did') === (t1 === 'did') ? 'agree' : 'tense'
      if ((f1 === 'have' || f1 === 'has') && (t1 === 'have' || t1 === 'has')) return 'agree'
      if (/ing$/.test(t1) || /ing$/.test(f1)) return 'form'
      if (before && (DO.has(before) || MODAL.has(before) || before === 'to')) return 'form'
      // An -s taken away after a determiner, or added after one, is a noun's plural, not a verb's ending.
      const sOnly = (x: string, y: string) => x === y + 's' || x === y + 'es'
      if ((sOnly(f1, t1) || sOnly(t1, f1)) && (!before || DET.has(before) || (sOnly(f1, t1) && !PRONOUNS.has(before) && !/s$/.test(before) && ADJ_LIKE(before)))) return 'plural'
      if (PRESENT_3(t1) !== PRESENT_3(f1) && !/ed$/.test(f1 + t1)) {
        // go → goes / cook → cooks: agreement; a past form on one side: tense.
        const pastF = f1 !== lf && !PRESENT_3(f1), pastT = t1 !== lt && !PRESENT_3(t1)
        if (!pastF && !pastT) return 'agree'
      }
      if (before && (DO.has(before) || MODAL.has(before) || before === 'to')) return 'form'
      if (before && PERFECT.has(before)) return 'form'
      return 'tense'
    }
    if (/s$/.test(f1) && (f1.replace(/s$/, '') === t1 || f1 === t1 + 'es' || /rens$/.test(f1))) return 'plural'
    if (BE.has(f1) && BE.has(t1)) return 'agree'
  }
  if (from.length === 1 && to.length === 1 && AUX.has(f1) && AUX.has(t1)) return 'tense'
  if ((from.length || to.length) && [...from, ...to].every(w => PREPS.has(w) || ARTICLES.has(w))) return 'prep'
  if (to.length > from.length && has(to, PERFECT) && (has(from, BE) || !from.length || from.every(w => !AUX.has(w)))) return 'tense'
  if (has(from, MODAL) !== has(to, MODAL) && (f1 === 'will' || t1 === 'will')) return 'tense'
  if (from.length === 1 && !to.length && f1 === 'to') return 'form'
  if (has(from, BE) && !has(to, BE) && to.some(w => /ing$/.test(w))) return 'form'
  if (from.some(w => /s$/.test(w)) && to.length === from.length) {
    const sing = from.map(w => w.replace(/(ren)?s$/, '$1'))
    if (sing.join() === to.join() || from.map(w => w.replace(/s$/, '')).join() === to.join()) return 'plural'
  }
  if (from.length === 1 && to.length === 1) return 'word'
  return 'other'
}

const KIND: Record<EditType, MapKind> = {
  agree: 'grammar', tense: 'grammar', form: 'grammar', question: 'grammar', article: 'grammar', prep: 'collocation',
  plural: 'grammar', pronoun: 'calque', compare: 'grammar', order: 'phrasing', subject: 'calque', adjective: 'word', word: 'word', other: 'phrasing',
}

/** Every change between your sentence and its correction, typed, with a short Arabic reason. Pure. */
export function editsOf(said: string, better: string): Edit[] {
  const a = words(said), b = words(better)
  const plain = a.join(' ')
  // "my friend he cook" → "cooks" merges two mistakes: the extra pronoun, and the verb.
  const ops = diff(a, b).flatMap(op => op.from.length === op.to.length + 1 && op.to.length > 0 && PRONOUNS.has(op.from[0])
    ? [{ from: [op.from[0]], to: [] }, { from: op.from.slice(1), to: op.to }] : [op])
  const out = ops.map(op => {
    const from = op.from.join(' '), to = op.to.join(' ')
    // The word just before the change, in your sentence (where it starts).
    const at = locate(a, op.from, b, op.to)
    const next = a[at + op.from.length] ?? ''
    const special = SPECIAL.find(s => s.test(from, to, plain, next))
    if (special) return { type: special.type, kind: special.kind, from, to, whyAr: special.whyAr }
    const prev = a.slice(0, at).filter(w => w !== 'not').at(-1)
    const type = typeOf(op.from, op.to, prev)
    const why = type === 'form' && prev && DO.has(prev) ? 'بعد do / does / did الفعل يرجع لأصله (did not go).'
      : type === 'form' && prev && MODAL.has(prev) ? `بعد ${prev} الفعل يجي بأصله من غير to.`
      : WHY[type]
    return { type, kind: KIND[type], from, to, whyAr: why }
  })
  return out.filter((e, i) => i === 0 || e.whyAr !== out[i - 1].whyAr || e.kind !== 'calque')
}

/** Where an edit starts in `a` (first index whose words match `from`, or the shared prefix for an insertion). */
function locate(a: string[], from: string[], b: string[], to: string[]): number {
  if (from.length) {
    for (let i = 0; i + from.length <= a.length; i++) if (from.every((w, k) => a[i + k] === w)) return i
  }
  const j = to.length ? b.findIndex((_, i) => to.every((w, k) => b[i + k] === w)) : -1
  return j >= 0 ? Math.min(j, a.length) : 0
}

/** The edit a learner should see first: the verb (tense, agreement, form) before small words, style last; a calque first among equals. */
export function mainEdit(edits: Edit[]): Edit | null {
  const rank: EditType[] = ['tense', 'agree', 'question', 'form', 'subject', 'pronoun', 'prep', 'article', 'compare', 'plural', 'adjective', 'word', 'order', 'other']
  const calque = (e: Edit) => (e.kind === 'calque' ? 0 : 1)
  return [...edits].sort((x, y) => rank.indexOf(x.type) - rank.indexOf(y.type) || calque(x) - calque(y))[0] ?? null
}

/** Arabic names for the types (the "أخطاؤك" list). No Latin, so it never breaks right-to-left text. */
export const TYPE_AR: Record<EditType, string> = {
  agree: 'الفعل مع الفاعل', tense: 'زمن الفعل', form: 'صيغة الفعل', question: 'صياغة السؤال', article: 'أدوات التعريف',
  prep: 'حروف الجر', plural: 'المفرد والجمع', pronoun: 'ضمير زايد', compare: 'المقارنة', order: 'ترتيب الكلمات',
  subject: 'فاعل ناقص', adjective: 'صفة الشعور', word: 'اختيار الكلمة', other: 'صياغة',
}
