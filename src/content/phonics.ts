// Reading rules: how English letters turn into sounds, with tricks for an Arabic speaker.
// Each rule has a regex, so any word can be matched to its rules instantly, offline.
import type { PhonicsRule } from './types'

export const PHONICS: PhonicsRule[] = [
  // ---------- Silent letters ----------
  { id: 'magic-e', title: 'Magic e', titleAr: 'الـe الصامتة في الآخر', test: /[aeiou][^aeiouwxy]e$/, sound: 'a_e → /eɪ/, i_e → /aɪ/, o_e → /oʊ/, u_e → /juː/',
    ruleAr: 'حرف e في آخر الكلمة ما يتنطقش، لكنه يخلي الحرف المتحرك اللي قبله ينطق باسمه.',
    trickAr: 'اقرأ الحرف المتحرك كأنك تتهجّاه: make = "ميك" مش "ماك"، time = "تايم".',
    examples: ['make', 'time', 'home', 'cute', 'these'], exceptions: ['have', 'give', 'love', 'come', 'some', 'done'] },
  { id: 'silent-k', title: 'Silent k (kn)', titleAr: 'k صامتة قبل n', test: /^kn/, sound: 'kn → /n/',
    ruleAr: 'في أول الكلمة، kn تنطق n بس.', trickAr: 'know = "نو"، knife = "نايف". الـk موجودة للكتابة فقط.', examples: ['know', 'knife', 'knee', 'knock'] },
  { id: 'silent-w', title: 'Silent w (wr)', titleAr: 'w صامتة قبل r', test: /^wr/, sound: 'wr → /r/',
    ruleAr: 'wr في أول الكلمة تنطق r.', trickAr: 'write = "رايت"، wrong = "رونغ".', examples: ['write', 'wrong', 'wrap', 'wrist'] },
  { id: 'silent-b', title: 'Silent b (mb, bt)', titleAr: 'b صامتة بعد m أو قبل t', test: /(mb$|mbs$|bt)/, sound: 'mb → /m/, bt → /t/',
    ruleAr: 'b بعد m في آخر الكلمة، أو قبل t، ما تتنطقش.', trickAr: 'climb = "كلايم"، doubt = "داوت". لا تقول "كلايمب".', examples: ['climb', 'thumb', 'doubt', 'debt'] },
  { id: 'silent-gh', title: 'Silent gh', titleAr: 'gh صامتة', test: /(igh|eigh|aught|ought)/, sound: 'igh → /aɪ/, eigh → /eɪ/',
    ruleAr: 'gh وسط الكلمة غالباً صامتة. igh تنطق "آي"، eigh تنطق "إي".', trickAr: 'light = "لايت"، eight = "إيت"، thought = "ثوت".', examples: ['light', 'night', 'eight', 'thought', 'daughter'] },
  { id: 'silent-l', title: 'Silent l (alk, ould)', titleAr: 'l صامتة', test: /(alk|ould|alm)/, sound: 'alk → /ɔːk/, ould → /ʊd/',
    ruleAr: 'في alk و ould و alm، حرف l ما يتنطقش.', trickAr: 'walk = "ووك"، could = "كُد"، calm = "كام".', examples: ['walk', 'talk', 'could', 'would', 'should', 'calm'] },
  { id: 'silent-h', title: 'Silent h', titleAr: 'h صامتة', test: /^(hour|honest|honou?r)|^wh/, sound: 'wh → /w/',
    ruleAr: 'wh تنطق w في أغلب الكلمات، و h صامتة في hour و honest.', trickAr: 'what = "وات"، hour = "آوَر".', examples: ['what', 'when', 'why', 'hour', 'honest'], exceptions: ['who', 'whole'] },

  // ---------- Letter teams ----------
  { id: 'tion', title: '-tion / -sion', titleAr: 'المقطع tion و sion', test: /(tion|sion)s?$/, sound: 'tion → /ʃən/ "شِن"، sion → /ʒən/ or /ʃən/',
    ruleAr: 'tion في آخر الكلمة تنطق "شِن"، و sion تنطق "ژِن" أو "شِن".', trickAr: 'لا تقرأ t و i: nation = "نَي-شِن"، decision = "دِسِي-ژِن".', examples: ['nation', 'information', 'decision', 'mission'] },
  { id: 'ture', title: '-ture', titleAr: 'المقطع ture', test: /ture[sd]?$/, sound: '/tʃər/ "تشَر"',
    ruleAr: 'ture في آخر الكلمة تنطق "تشَر".', trickAr: 'future = "فيو-تشَر"، picture = "بِك-تشَر".', examples: ['future', 'picture', 'nature', 'culture'] },
  { id: 'ph', title: 'ph = f', titleAr: 'ph تنطق f', test: /ph/, sound: '/f/',
    ruleAr: 'ph دائماً تنطق f.', trickAr: 'phone = "فون"، photo = "فوتو".', examples: ['phone', 'photo', 'graph', 'physical'] },
  { id: 'th', title: 'th (two sounds)', titleAr: 'th لها صوتين', test: /th/, sound: 'voiced /ð/ "ذ" or voiceless /θ/ "ث"',
    ruleAr: 'th تنطق "ذ" في كلمات صغيرة مثل the, this, that، و "ث" في كلمات مثل think, three.', trickAr: 'عندك الصوتين في العربي! طلّع طرف لسانك بين أسنانك. لا تقولها "ز" أو "س" أو "ت".', examples: ['the', 'this', 'think', 'three', 'mother'] },
  { id: 'ch-sh', title: 'ch & sh', titleAr: 'ch و sh', test: /(ch|sh)/, sound: 'ch → /tʃ/ "تش"، sh → /ʃ/ "ش"',
    ruleAr: 'sh = "ش". ch غالباً = "تش"، وأحياناً "ك" في كلمات يونانية مثل school.', trickAr: 'chair = "تشير"، ship = "شِب"، school = "سكول".', examples: ['chair', 'teacher', 'ship', 'school', 'character'] },
  { id: 'ck', title: 'ck = k', titleAr: 'ck تنطق k', test: /ck/, sound: '/k/',
    ruleAr: 'ck بعد حرف متحرك قصير تنطق k واحدة.', trickAr: 'back = "باك"، quick = "كوِك".', examples: ['back', 'quick', 'clock', 'lucky'] },
  { id: 'qu', title: 'qu = kw', titleAr: 'qu تنطق kw', test: /qu/, sound: '/kw/',
    ruleAr: 'q دائماً معاها u، ويتنطقوا "كو".', trickAr: 'quick = "كوِك"، question = "كوِس-تشِن".', examples: ['quick', 'question', 'quiet', 'quality'] },
  { id: 'ng', title: '-ng', titleAr: 'ng في الآخر', test: /ng$|ing\b/, sound: '/ŋ/',
    ruleAr: 'ng صوت واحد من الأنف، والـg ما تنطقش كاملة.', trickAr: 'walking = "ووكِنغ" بنهاية ناعمة من الأنف، مش "ووكينج".', examples: ['walking', 'thing', 'long', 'morning'] },

  // ---------- Vowel teams ----------
  { id: 'ee-ea', title: 'ee / ea', titleAr: 'ee و ea', test: /(ee|ea)/, sound: '/iː/ long "ii"',
    ruleAr: 'ee و ea غالباً ينطقوا "إي" طويلة.', trickAr: 'meet و meat نفس النطق. استثناءات مهمة: bread, head, great.', examples: ['see', 'meet', 'read', 'team', 'clean'], exceptions: ['bread', 'head', 'great', 'break', 'dead'] },
  { id: 'ai-ay', title: 'ai / ay', titleAr: 'ai و ay', test: /(ai|ay)/, sound: '/eɪ/ "إي"',
    ruleAr: 'ai وسط الكلمة و ay في آخرها ينطقوا "إي".', trickAr: 'rain = "رين"، day = "دي". لا تقرأها "آي".', examples: ['rain', 'wait', 'day', 'play', 'always'], exceptions: ['said', 'says'] },
  { id: 'oa-ow', title: 'oa / ow (long o)', titleAr: 'oa و ow', test: /(oa|ow)/, sound: 'oa → /oʊ/; ow → /oʊ/ or /aʊ/',
    ruleAr: 'oa تنطق "أو". ow لها صوتين: "أو" في slow و "آو" في now.', trickAr: 'road = "رود"، slow = "سلو"، now = "ناو". لو شكّيت اسمعها.', examples: ['road', 'boat', 'slow', 'know', 'now', 'down'] },
  { id: 'ou', title: 'ou', titleAr: 'ou', test: /ou/, sound: '/aʊ/ usually',
    ruleAr: 'ou غالباً تنطق "آو".', trickAr: 'house = "هاوس"، out = "آوت". لكن you, young, touch مختلفة.', examples: ['house', 'out', 'about', 'found'], exceptions: ['you', 'young', 'touch', 'could', 'four'] },
  { id: 'oo', title: 'oo (two sounds)', titleAr: 'oo لها صوتين', test: /oo/, sound: 'long /uː/ (food) or short /ʊ/ (book)',
    ruleAr: 'oo إما "او" طويلة مثل food، أو قصيرة مثل book.', trickAr: 'قبل k تكون قصيرة غالباً: book, look, cook.', examples: ['food', 'school', 'room', 'book', 'look', 'good'] },
  { id: 'r-vowels', title: 'ar / or / er-ir-ur', titleAr: 'المتحرك قبل r', test: /(ar|or|er|ir|ur)(?![aeiouyr])/, sound: 'ar /ɑːr/, or /ɔːr/, er=ir=ur /ɜːr/',
    ruleAr: 'r تغيّر صوت المتحرك قبلها. er و ir و ur كلهم نفس الصوت.', trickAr: 'her, bird, turn نفس الصوت "ر" مع فم نص مفتوح. لا تقرأ bird "بيرد".', examples: ['car', 'start', 'for', 'her', 'first', 'turn'] },

  // ---------- Endings ----------
  { id: 'ed', title: '-ed (three sounds)', titleAr: 'ed لها ٣ أصوات', test: /[a-z]{2,}ed$/, sound: '/t/, /d/, or /ɪd/',
    ruleAr: 'ed تنطق "إد" بس بعد t أو d. بعد الأصوات المهموسة (p, k, s, sh, ch, f) تنطق "ت"، وغيرها "د".', trickAr: 'wanted = "وانتِد"، walked = "ووكت" (مش "ووكِد")، played = "بليد".', examples: ['wanted', 'needed', 'walked', 'stopped', 'played', 'opened'] },
  { id: 's-es', title: '-s / -es', titleAr: 's و es في الآخر', test: /[a-z]{2,}(es|s)$/, sound: '/s/, /z/, or /ɪz/',
    ruleAr: 'بعد صوت مهموس تنطق "س"، بعد صوت مجهور تنطق "ز"، وبعد s, sh, ch تنطق "إز".', trickAr: 'cats = "كاتس"، dogs = "دوغز"، watches = "واتشِز".', examples: ['cats', 'dogs', 'watches', 'boxes'] },
  { id: 'le', title: 'consonant + le', titleAr: 'مقطع le في الآخر', test: /[^aeiou]le$/, sound: '/əl/',
    ruleAr: 'حرف ساكن + le يصير مقطع لحاله ينطق "ـل" خفيفة.', trickAr: 'table = "تَي-بُل"، little = "لِ-تُل". لا تنطق الـe.', examples: ['table', 'little', 'simple', 'people'] },
  { id: 'ous-ful', title: '-ous / -ful / -less', titleAr: 'نهايات ous و ful و less', test: /(ous|ful|less)$/, sound: 'ous /əs/, ful /fəl/, less /ləs/',
    ruleAr: 'النهايات هذي تنطق خفيفة وسريعة، والضغط يكون على أول الكلمة.', trickAr: 'famous = "في-مَس"، useful = "يوس-فُل".', examples: ['famous', 'dangerous', 'useful', 'careless'] },

  // ---------- Soft letters & stress ----------
  { id: 'soft-c-g', title: 'Soft c and g', titleAr: 'c و g الناعمة', test: /(c[eiy]|g[eiy])/, sound: 'c → /s/, g → /dʒ/ before e, i, y',
    ruleAr: 'c قبل e و i و y تنطق "س"، و g قبلهم غالباً تنطق "ج".', trickAr: 'city = "سِتي"، age = "إيج". لكن get و give استثناء.', examples: ['city', 'center', 'age', 'large', 'energy'], exceptions: ['get', 'give', 'girl', 'begin'] },
  { id: 'double', title: 'Double consonant', titleAr: 'الحرف المضاعف', test: /([bcdfglmnprst])\1/, sound: 'one sound, short vowel before it',
    ruleAr: 'الحرف المضاعف ينطق مرة وحدة، ويعني أن المتحرك قبله قصير.', trickAr: 'happy = "هابي" مش "هاب-بي"؛ dinner متحركها قصير، diner طويل.', examples: ['happy', 'little', 'dinner', 'better'] },
  { id: 'schwa', title: 'Schwa (weak vowel)', titleAr: 'المتحرك الضعيف (شْوا)', test: /^(a|the|of|to|and|for|from|was|can|about|today|problem|banana)$|.{6,}/, sound: '/ə/ "أَ" خفيفة',
    ruleAr: 'في المقاطع غير المضغوطة، المتحرك يضعف ويصير صوت "أَ" قصير جداً.', trickAr: 'about = "أَ-باوت"، problem = "برو-بلَم". هذا سرّ الطلاقة: لا تنطق كل حرف بقوة.', examples: ['about', 'problem', 'banana', 'today', 'second'] },
  { id: 'stress', title: 'Word stress', titleAr: 'الضغط في الكلمة', test: /.{7,}/, sound: 'one syllable is louder and longer',
    ruleAr: 'في كل كلمة طويلة مقطع واحد أقوى وأطول. الأسماء غالباً الضغط في أولها، والأفعال في آخرها.', trickAr: 'REcord (اسم) و reCORD (فعل). لو غلطت في الضغط ما يفهموكش حتى لو الحروف صح.', examples: ['important', 'comfortable', 'develop', 'record'] },

  // ---------- Arabic-speaker traps ----------
  { id: 'p-b', title: 'p vs b', titleAr: 'p و b', test: /p/, sound: '/p/ with a puff of air',
    ruleAr: 'p صوت مهموس: الشفايف تتسكر وتطلع نفخة هوا، بدون صوت من الحنجرة.', trickAr: 'حط ورقة قدام فمك: مع p تتحرك، مع b لا. people مش "بيبول".', examples: ['people', 'problem', 'park', 'happy'] },
  { id: 'v-f', title: 'v vs f', titleAr: 'v و f', test: /v/, sound: '/v/ voiced',
    ruleAr: 'v مثل f لكن مع اهتزاز في الحنجرة.', trickAr: 'حط إصبعك على رقبتك: مع v تحس بالاهتزاز. very مش "فيري".', examples: ['very', 'video', 'have', 'over'] },
  { id: 'clusters', title: 'Consonant clusters', titleAr: 'الحروف الساكنة المتتالية', test: /^(spr|str|scr|spl|sp|st|sk|sm|sn|sl|sc|pl|pr|bl|br|cl|cr|dr|fl|fr|gl|gr|tr)/, sound: 'no vowel between them',
    ruleAr: 'العربي ما يبدأش بساكنين، فنضيف "إ" قبلها. في الإنجليزي ابدأ بالساكن مباشرة.', trickAr: 'street = "سْتريت" مش "إستريت"، school = "سْكول" مش "إسكول".', examples: ['street', 'school', 'spring', 'problem', 'drive'] },
]

/** Reading rules that apply to a word, most specific first. */
export function rulesFor(word: string): PhonicsRule[] {
  const w = word.toLowerCase().replace(/[^a-z]/g, '')
  if (!w) return []
  const broad = new Set(['schwa', 'stress', 'p-b', 'v-f'])
  const hits = PHONICS.filter(r => r.test.test(w) && !(r.exceptions ?? []).includes(w))
    // A specific ending explains the final e better than the magic-e rule (picture, table).
    .filter((r, _, all) => !(r.id === 'magic-e' && all.some(x => x.id === 'ture' || x.id === 'le')))
  // Specific patterns first; broad ones only if nothing specific matched.
  const specific = hits.filter(r => !broad.has(r.id))
  return (specific.length ? [...specific, ...hits.filter(r => broad.has(r.id) && r.id !== 'schwa' && r.id !== 'stress')] : hits).slice(0, 3)
}

export const ruleById = (id: string) => PHONICS.find(r => r.id === id)
