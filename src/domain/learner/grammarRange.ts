// Grammar range of YOUR speech: which structures you actually produced, and their CEFR level.
// The twin of lexis.ts: grammar in mastery.ts used to come from mistakes only, so short safe sentences with no
// slips looked like strong grammar. Here, structures are found in your own lines by patterns, and each carries its
// level from the CEFR-J Grammar Profile (ver. 20180315, Tono Laboratory, TUFS; free with citation), taking the
// CEFR-J level where the profile gives one, else its English Grammar Profile (EGP) column. `ref` = the profile id.
// Only structures a pattern can spot with few false alarms are listed; absence never counts against you.
// Pure.

export type Structure = {
  id: string
  ref: string
  /** 0 = A1 … 5 = C2 */
  level: number
  /** Arabic name, Arabic only (no Latin inside: mixed directions scramble). */
  ar: string
  /** The English form, shown on its own left-to-right. */
  form: string
  /** A model sentence to try it with. */
  example: string
  test: RegExp
}

/** Past participles: regular -ed plus the common irregular ones. */
const PP = String.raw`(?:\w+ed|been|done|gone|seen|taken|given|made|had|known|written|eaten|spoken|broken|chosen|driven|forgotten|gotten|got|told|said|found|brought|bought|thought|taught|caught|built|sent|spent|left|lost|paid|met|kept|held|felt|heard|understood|won|begun|become|put|read|let|hurt|cost|grown|shown|thrown|worn|drawn|fallen|flown|hidden|ridden|risen|sung|swum|woken|stolen)`
/** -ed/-ing words that are adjectives after "was/is", not verbs (avoids "it was interesting" = past progressive). */
const ADJ = String.raw`(?!(?:interesting|boring|amazing|exciting|annoying|surprising|confusing|tiring|relaxing|shocking|disappointing|embarrassing|frightening|amusing|charming|missing|something|anything|nothing|everything|morning|evening|building|tired|interested|excited|bored|married|worried|scared|surprised|pleased|satisfied|confused|embarrassed|disappointed|annoyed|amazed|shocked|relaxed|stressed|used|supposed|born|located|based|called|named|finished|closed|involved|related|qualified|experienced|crowded|talented|limited|retired|organized|organised|prepared|allowed|required)\b)`
const SUBJ = String.raw`(?:i|you|we|they|he|she|it|people|everyone|someone)`

export const STRUCTURES: Structure[] = [
  { id: 'will', ref: 'MD.will.AFF', level: 1, ar: 'المستقبل', form: "will / I'll", example: "I'll call you tomorrow.", test: /\b(?:will|'ll)\s+(?:not\s+|never\s+|probably\s+|definitely\s+)?(?!be\s+\w+ing)[a-z]+/ },
  { id: 'goingTo', ref: 'MD.be_going_to.AFF', level: 1, ar: 'خطة في المستقبل', form: 'going to', example: "We're going to visit my uncle next week.", test: /\b(?:am|is|are|'m|'re|'s)\s+(?:not\s+)?going\s+to\s+(?!the\b|a\b|an\b|my\b|your\b|his\b|her\b|our\b|their\b|this\b|that\b|school\b|work\b|bed\b|church\b|class\b)[a-z]+/ },
  { id: 'presPerf', ref: 'TA.PRPF.AFF', level: 1, ar: 'المضارع التام', form: 'have done', example: "I've worked here for two years.", test: new RegExp(String.raw`\b(?:have|has|'ve)\s+(?:not\s+|never\s+|already\s+|just\s+|ever\s+|always\s+|recently\s+)?(?!been\s+\w+ing)(?!to\b)${PP}\b`) },
  { id: 'pastProg', ref: 'TA.PASTPRG.AFF', level: 1, ar: 'الماضي المستمر', form: 'was doing', example: 'I was driving home when you called.', test: new RegExp(String.raw`\b(?:was|were)\s+(?:not\s+|just\s+|still\s+)?${ADJ}[a-z]+ing\b`) },
  { id: 'compare', ref: 'COMP.JJR.RBR.more', level: 1, ar: 'المقارنة', form: 'bigger than / more … than', example: 'Tripoli is bigger than Misrata.', test: /\b(?:[a-z]+er|more\s+[a-z]+|less\s+[a-z]+|better|worse)\s+than\b/ },
  { id: 'superl', ref: 'COMP.JJS.RBS.most', level: 1, ar: 'التفضيل', form: 'the best / the most …', example: "It's the most beautiful place I know.", test: /\bthe\s+(?:most\s+[a-z]+|least\s+[a-z]+|best|worst|[a-z]{3,}est)\b/ },
  { id: 'ifWill', ref: 'CL.if', level: 1, ar: 'الشرط الأول', form: 'if … will', example: "If it rains, we'll stay at home.", test: /\bif\b[^.?!]{1,60}\b(?:will|'ll|won't)\b/ },
  { id: 'relative', ref: 'PREL.who', level: 1, ar: 'جملة الوصل', form: 'who / which / where', example: 'I have a friend who lives in London.', test: /\b(?!(?:and|but|or|so|know|wonder|ask|tell|see|is|was)\b)[a-z]{3,},?\s+(?:who|which|whose|where)\s+(?:is|are|was|were|has|have|had|can|i|we|you|they|he|she|lives|works|[a-z]+s|[a-z]+ed)\b/ },
  { id: 'indirectQ', ref: 'INDQ.know.etc', level: 1, ar: 'السؤال غير المباشر', form: "I don't know where …", example: "I don't know where he lives.", test: /\b(?:know|wonder|understand|sure|explain|remember|tell me|ask(?:ed)?\s+\w+)\s+(?:what|where|when|why|how|who|if)\s+(?:i|you|we|they|he|she|it|the|this|that|there|[a-z]+s)\b/ },
  { id: 'gerundPrep', ref: 'VG.PREP_VG', level: 1, ar: 'حرف جر وبعده المصدر', form: 'before leaving', example: "I'm thinking about changing my job.", test: /\b(?:of|about|for|without|before|after|by|instead of|interested in|good at)\s+(?!(?:morning|evening|building|nothing|something|anything|everything|thing|king|spring|ring|during)\b)[a-z]{2,}ing\b/ },
  { id: 'makeLet', ref: 'CAUS.have.let.make', level: 1, ar: 'خلّي حد يدير حاجة', form: 'make / let me go', example: 'My boss let me leave early.', test: /\b(?:make|made|makes|making|let|lets)\s+(?:me|you|him|her|us|them|it|people)\s+(?!to\b|be\s+\w+ed\b)[a-z]+/ },
  { id: 'haveTo', ref: 'MD.have_to.AFF', level: 1, ar: 'الضرورة', form: 'have to', example: 'I have to finish this report today.', test: /\b(?:have|has|had)\s+to\s+(?!the\b|a\b|my\b)[a-z]+/ },
  { id: 'passive', ref: 'PASS.PAST.AFF', level: 1, ar: 'المبني للمجهول', form: 'was made', example: 'The bridge was built in 1960.', test: new RegExp(String.raw`\b(?:is|are|was|were|been|being)\s+(?:not\s+|already\s+|always\s+|often\s+|usually\s+)?${ADJ}${PP}\b(?!\s+(?:to|that)\b)`) },
  { id: 'pastPerf', ref: 'TA.PASTPF.AFF', level: 2, ar: 'الماضي التام', form: 'had done', example: 'When I arrived, the meeting had already started.', test: new RegExp(String.raw`\b(?:had|'d)\s+(?:not\s+|never\s+|already\s+|just\s+|ever\s+)?(?!to\b|better\b)${PP}\b`) },
  { id: 'usedTo', ref: 'MD.used_to.AFF', level: 2, ar: 'عادة في الماضي', form: 'used to', example: 'I used to play football every day.', test: /\b(?<!(?:am|is|are|was|were|be|get|got|getting)\s)used\s+to\s+(?![a-z]+ing\b)(?!the\b|a\b|it\b)[a-z]+/ },
  { id: 'cond2', ref: 'SUBJ.PAST.AFF', level: 2, ar: 'الشرط الثاني', form: 'if I had … I would', example: 'If I had more time, I would learn to cook.', test: /\bif\b[^.?!]{1,60}\b(?:would|'d|could|might)\s+(?!have\b)[a-z]+/ },
  { id: 'wish', ref: 'SUBJ.wish_PAST', level: 2, ar: 'أمنية', form: 'I wish I had …', example: 'I wish I had more time.', test: new RegExp(String.raw`\bwish\s+${SUBJ}\s+(?:were|was|had|could|knew|lived|did|didn't|wasn't|weren't|[a-z]+ed)\b`) },
  { id: 'although', ref: 'CL_after.etc', level: 2, ar: 'رغم أن', form: 'although / even though', example: 'Although it was late, we kept working.', test: /\b(?:although|even though|though\s+(?:i|you|we|they|he|she|it))\b/ },
  { id: 'soThat', ref: 'CL.so_that', level: 2, ar: 'لكي', form: 'so that', example: 'I left early so that I could catch the bus.', test: /\bso\s+that\s+(?:i|you|we|they|he|she|it|people|the)\b/ },
  { id: 'soAdjThat', ref: 'RBDEG.so_JJ.RB_that', level: 2, ar: 'لدرجة أن', form: 'so … that / such a …', example: 'It was so hot that we stayed inside.', test: /\b(?:so\s+[a-z]+\s+that|such\s+(?:a|an)\s+[a-z]+\s+[a-z]+)\b/ },
  { id: 'tooEnough', ref: 'RBDEG.too_to', level: 2, ar: 'أكثر من اللازم أو بما يكفي', form: 'too … to / … enough to', example: "He's old enough to drive.", test: /\b(?:too\s+[a-z]+\s+to\s+[a-z]+|[a-z]+\s+enough\s+to\s+[a-z]+)\b/ },
  { id: 'reported', ref: 'INDSP.tell', level: 2, ar: 'الكلام المنقول', form: 'she said she was …', example: 'She told me she was busy.', test: new RegExp(String.raw`\b(?:said|told\s+(?:me|him|her|us|them)|explained|mentioned)\s+(?:that\s+)?${SUBJ}\s+(?:would|was|were|had|could|didn't|wasn't|weren't)\b`) },
  { id: 'verbIng', ref: 'VG.VV_VG', level: 2, ar: 'فعل وبعده المصدر', form: 'enjoy doing', example: 'I really enjoy meeting new people.', test: /\b(?:enjoy|enjoyed|enjoys|avoid|avoided|finish|finished|mind|suggest|suggested|consider|considered|keep|kept|stop|stopped|miss|missed|imagine|recommend|recommended|practise|practice|practiced)\s+(?!(?:morning|evening|building|nothing|something|anything|everything|thing)\b)[a-z]{2,}ing\b/ },
  { id: 'deduction', ref: 'MD.must.AFF', level: 2, ar: 'الاستنتاج', form: 'must be / might be', example: 'He must be tired after that trip.', test: /\b(?:must|might|may|can't|cannot|could)\s+be\s+(?!able\b)[a-z]+/ },
  { id: 'modalPassive', ref: 'PASS.MD.AFF', level: 2, ar: 'المجهول مع الأفعال المساعدة', form: 'can be done', example: 'This problem can be solved quickly.', test: new RegExp(String.raw`\b(?:can|could|should|must|will|would|might|may)\s+(?:not\s+)?be\s+${ADJ}${PP}\b`) },
  { id: 'rather', ref: 'MD.would_rather.AFF', level: 2, ar: 'التفضيل والنصيحة', form: "I'd rather / had better", example: "I'd rather stay home tonight.", test: /\b(?:would|'d)\s+rather\b|\b(?:had|'d)\s+better\b/ },
  { id: 'presPerfProg', ref: 'TA.PRPFPRG.AFF', level: 3, ar: 'المضارع التام المستمر', form: 'have been doing', example: "I've been learning English for a year.", test: /\b(?:have|has|'ve)\s+(?:not\s+|just\s+)?been\s+[a-z]+ing\b/ },
  { id: 'modalPerf', ref: 'MD.MD_PF.AFF', level: 3, ar: 'ندم أو احتمال في الماضي', form: 'should have / could have', example: 'I should have called you earlier.', test: new RegExp(String.raw`\b(?:could|should|would|might|must|may)\s*(?:not\s+|n't\s+)?(?:have|'ve)\s+${PP}\b`) },
  { id: 'futProg', ref: 'TA.FUTPRG.AFF', level: 3, ar: 'المستقبل المستمر والتام', form: 'will be doing / will have done', example: "This time tomorrow I'll be flying to Istanbul.", test: new RegExp(String.raw`\b(?:will|'ll)\s+(?:be\s+[a-z]+ing|have\s+${PP})\b`) },
  { id: 'causative', ref: 'CAUS.have.get_NP_VN', level: 3, ar: 'خليت حد يديرها', form: 'have something done', example: 'I had my car repaired yesterday.', test: new RegExp(String.raw`\b(?:have|has|had|get|got|getting|having)\s+(?:my|your|his|her|our|their|the|it)\s+(?:[a-z]+\s+)?(?:repaired|fixed|cut|done|checked|cleaned|painted|delivered|changed|washed|installed|made|built|serviced|translated|printed)\b`) },
  { id: 'despite', ref: 'CL_after.etc', level: 3, ar: 'بالرغم من', form: 'despite / whereas', example: 'Despite the traffic, we arrived on time.', test: /\b(?:despite|in spite of|whereas|while\s+(?:i|you|we|they|he|she)\s+(?:was|were|am|is|are)?\s*[a-z]+,)\b/ },
  { id: 'inOrderTo', ref: 'TO.in_order_to_do', level: 3, ar: 'بهدف', form: 'in order to', example: 'I moved to the city in order to find work.', test: /\bin\s+order\s+(?:not\s+)?to\s+[a-z]+/ },
  { id: 'theMore', ref: 'COMP.the_the', level: 3, ar: 'كل ما … كل ما', form: 'the more …, the more …', example: 'The more you practise, the easier it gets.', test: /\bthe\s+(?:more|less|[a-z]+er)\b[^.?!]{1,40}\bthe\s+(?:more|less|[a-z]+er)\b/ },
  { id: 'whether', ref: 'CL.WH.whether', level: 3, ar: 'إذا كان … أو لا', form: 'whether', example: "I'm not sure whether he'll come.", test: /\bwhether\b/ },
  { id: 'cleft', ref: 'EMP.what.CLEFT.AFF', level: 3, ar: 'جملة التأكيد', form: 'What I need is …', example: 'What I really need is a break.', test: /\bwhat\s+(?:i|we|you|they|he|she)\s+(?:really\s+)?(?:mean|want|like|need|think|love|hate|liked|loved|meant|wanted|needed)\s+(?:is|was)\b/ },
  { id: 'cond3', ref: 'SUBJ.PASTPF.AFF', level: 4, ar: 'الشرط الثالث', form: 'if I had known, I would have …', example: "If I had known, I would have helped you.", test: new RegExp(String.raw`\bif\b[^.?!]{1,60}\b(?:had|'d)\s+${PP}\b[^.?!]{0,60}\b(?:would|could|might)\s*(?:have|'ve)\s+${PP}\b`) },
  { id: 'inversion', ref: 'SUBJ.INV.should', level: 4, ar: 'القلب للتأكيد', form: 'Not only … / Never have I …', example: 'Not only was it cheap, but it was also fast.', test: /\b(?:not only (?:do|does|did|is|was|are|were|have|has|had|can|will)|never (?:have|had|did|do) (?:i|we|they|he|she)|rarely (?:do|did|have) (?:i|we|they|he|she)|hardly had (?:i|we|they|he|she)|had (?:i|we|they|he|she) known)\b/ },
]

export type GrammarHit = { id: string; level: number; ar: string; form: string; said: string }
export type GrammarProfile = {
  tokens: number
  hits: GrammarHit[]
  /** On the 0–6 CEFR scale; null when there was too little speech to judge. */
  value: number | null
  /** One structure to try next: at your top level or one above, that you did not use. */
  next: Structure | null
}

export const MIN_TOKENS = 60

const sentencesOf = (lines: string[]) =>
  lines.flatMap(l => l.toLowerCase().replace(/[’`]/g, "'").split(/(?<=[.!?])\s+|\n+/)).map(s => s.trim()).filter(Boolean)

/** The words around a match (a few on each side), so the quote shows the structure, not a whole ramble. */
function around(s: string, at: number, len: number, pad = 24) {
  let a = Math.max(0, at - pad), b = Math.min(s.length, at + len + pad)
  while (a > 0 && s[a - 1] !== ' ') a--
  while (b < s.length && s[b] !== ' ') b++
  const quote = s.slice(a, b).trim().replace(/\bi\b/g, 'I').replace(/^[a-z]/, c => (a === 0 ? c.toUpperCase() : c))
  return `${a > 0 ? '… ' : ''}${quote}${b < s.length ? ' …' : ''}`
}

export function grammarProfile(lines: string[]): GrammarProfile {
  const sents = sentencesOf(lines)
  const tokens = sents.reduce((n, s) => n + (s.match(/[a-z']+/g)?.length ?? 0), 0)
  const hits: GrammarHit[] = []
  for (const st of STRUCTURES) {
    for (const s of sents) {
      const m = st.test.exec(s)
      if (m) { hits.push({ id: st.id, level: st.level, ar: st.ar, form: st.form, said: around(s, m.index, m[0].length) }); break }
    }
  }
  hits.sort((a, b) => b.level - a.level)
  // Range = the mean level of your three highest structures, then to the middle of that band (+0.5).
  // Missing slots count as A1: a single advanced structure is not yet a range.
  const top = [0, 1, 2].map(i => hits[i]?.level ?? 0)
  const value = tokens >= MIN_TOKENS && hits.length ? Math.min(5.99, top.reduce((a, b) => a + b, 0) / 3 + 0.5) : null
  return { tokens, hits, value, next: nextStructure(hits) }
}

/** i + 1: the easiest structure you did not use at your top level, else one level above. */
export function nextStructure(hits: GrammarHit[]): Structure | null {
  const used = new Set(hits.map(h => h.id))
  const at = hits[0]?.level ?? 1
  for (const l of [at, at + 1, at + 2]) {
    const s = STRUCTURES.find(x => x.level === l && !used.has(x.id))
    if (s) return s
  }
  return null
}

/** The grammar evidence for mastery.ts: lines → value on the scale, or null. */
export const grammarRangeOf = (lines: string[]) => grammarProfile(lines).value
