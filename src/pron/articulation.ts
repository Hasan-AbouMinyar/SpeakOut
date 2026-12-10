// How each English sound is made: lips, tongue, jaw, voice and air — the data behind the mouth diagram.
// Tips are written for Arabic speakers (what's different from Arabic, and the Arabic letter it's close to).

export type Lips = 'open' | 'closed' | 'round' | 'spread' | 'bite' // bite = lower lip on upper teeth (f/v)
export type Tongue = 'rest' | 'teeth' | 'ridge' | 'nearRidge' | 'postRidge' | 'back' | 'curl' | 'high' | 'low' | 'mid' | 'highBack'
export type Articulation = { lips: Lips; tongue: Tongue; jaw: number; voice: boolean; air?: 'puff' | 'hiss' | 'nose'; ar: string; tip: string }

export const ARTICULATION: Record<string, Articulation> = {
  p: { lips: 'closed', tongue: 'rest', jaw: 0.1, voice: false, air: 'puff', ar: 'ما فيش في العربي', tip: 'سكّر شفايفك وافتحها بنفخة هوا قوية — حط ورقة قدام فمك لازم تتحرك. الحنجرة ساكتة.' },
  b: { lips: 'closed', tongue: 'rest', jaw: 0.1, voice: true, ar: 'ب', tip: 'مثل الباء: شفايف مسكّرة والحنجرة تهتز، بدون نفخة.' },
  f: { lips: 'bite', tongue: 'rest', jaw: 0.2, voice: false, air: 'hiss', ar: 'ف', tip: 'سنونك الفوق على شفتك التحت، وطلّع هوا بدون صوت.' },
  v: { lips: 'bite', tongue: 'rest', jaw: 0.2, voice: true, air: 'hiss', ar: 'ما فيش في العربي', tip: 'نفس وضع f بالضبط، لكن خلّي حنجرتك تهتز (حط إيدك على رقبتك وحس بالرجفة).' },
  θ: { lips: 'open', tongue: 'teeth', jaw: 0.3, voice: false, air: 'hiss', ar: 'ث', tip: 'طرف لسانك يطلع شوية بين سنونك، وهوا بدون صوت — مثل الثاء بالضبط.' },
  ð: { lips: 'open', tongue: 'teeth', jaw: 0.3, voice: true, air: 'hiss', ar: 'ذ', tip: 'طرف لسانك بين سنونك مع اهتزاز — مثل الذال، مش د ولا ز.' },
  t: { lips: 'open', tongue: 'ridge', jaw: 0.25, voice: false, air: 'puff', ar: 'ت', tip: 'طرف اللسان على اللثة ورا السنون الفوق (مش على السنون)، مع نفخة خفيفة.' },
  d: { lips: 'open', tongue: 'ridge', jaw: 0.25, voice: true, ar: 'د', tip: 'طرف اللسان على اللثة ورا السنون الفوق، والحنجرة تهتز.' },
  s: { lips: 'spread', tongue: 'nearRidge', jaw: 0.15, voice: false, air: 'hiss', ar: 'س', tip: 'مثل السين: اللسان قريب من اللثة بدون ما يلمسها.' },
  z: { lips: 'spread', tongue: 'nearRidge', jaw: 0.15, voice: true, air: 'hiss', ar: 'ز', tip: 'مثل الزاي: نفس s مع اهتزاز الحنجرة.' },
  ʃ: { lips: 'round', tongue: 'postRidge', jaw: 0.2, voice: false, air: 'hiss', ar: 'ش', tip: 'مثل الشين مع شفايف مدوّرة لقدّام شوية.' },
  ʒ: { lips: 'round', tongue: 'postRidge', jaw: 0.2, voice: true, air: 'hiss', ar: 'ژ (ج شامية)', tip: 'شين لكن بصوت — مثل الجيم الشامية في "vision"، مش جيم ليبية.' },
  tʃ: { lips: 'round', tongue: 'postRidge', jaw: 0.2, voice: false, air: 'puff', ar: 'تش', tip: 'ت وبعدها ش بسرعة في نفس واحد: "تش".' },
  dʒ: { lips: 'round', tongue: 'postRidge', jaw: 0.2, voice: true, ar: 'ج', tip: 'مثل الجيم الليبية العادية: د وبعدها ژ بسرعة.' },
  k: { lips: 'open', tongue: 'back', jaw: 0.3, voice: false, air: 'puff', ar: 'ك', tip: 'ورا اللسان يلمس سقف الحلق اللين، مع نفخة.' },
  ɡ: { lips: 'open', tongue: 'back', jaw: 0.3, voice: true, ar: 'ڨ (ق ليبية)', tip: 'مثل القاف الليبية في "قال": ورا اللسان على سقف الحلق مع صوت.' },
  ŋ: { lips: 'open', tongue: 'back', jaw: 0.3, voice: true, air: 'nose', ar: 'ما فيش في العربي', tip: 'ورا اللسان على سقف الحلق والهوا يطلع من الأنف — ما تنطقش g في الآخر (sing = سِنْ).' },
  n: { lips: 'open', tongue: 'ridge', jaw: 0.2, voice: true, air: 'nose', ar: 'ن', tip: 'مثل النون: اللسان على اللثة والهوا من الأنف.' },
  m: { lips: 'closed', tongue: 'rest', jaw: 0.1, voice: true, air: 'nose', ar: 'م', tip: 'مثل الميم.' },
  l: { lips: 'open', tongue: 'ridge', jaw: 0.3, voice: true, ar: 'ل', tip: 'طرف اللسان على اللثة، وفي آخر الكلمة (people) خليها "لام غليظة" من ورا.' },
  r: { lips: 'round', tongue: 'curl', jaw: 0.25, voice: true, ar: 'مش ر', tip: 'لا تلمس سقف فمك أبداً ولا ترجّف اللسان: ارفع اللسان ورجّعه لورا شوية ودوّر شفايفك.' },
  w: { lips: 'round', tongue: 'highBack', jaw: 0.15, voice: true, ar: 'و', tip: 'دوّر شفايفك صغيرة كأنك بتقول "وو" — مش v (السنون ما يلمسوش الشفة).' },
  j: { lips: 'spread', tongue: 'high', jaw: 0.15, voice: true, ar: 'ي', tip: 'مثل الياء في "يا".' },
  h: { lips: 'open', tongue: 'mid', jaw: 0.35, voice: false, air: 'puff', ar: 'هـ', tip: 'مثل الهاء: نفَس خفيف من الحلق، مش خ.' },
  i: { lips: 'spread', tongue: 'high', jaw: 0.1, voice: true, ar: 'ي طويلة', tip: 'ابتسم وامدد: "إيي" طويلة (sheep).' },
  ɪ: { lips: 'open', tongue: 'high', jaw: 0.25, voice: true, ar: 'كسرة قصيرة', tip: 'كسرة قصيرة ومرتاحة، الفك ينزل شوية عن i (ship مش sheep).' },
  ɛ: { lips: 'open', tongue: 'mid', jaw: 0.45, voice: true, ar: 'إِ مفتوحة', tip: 'مثل "إ" مفتوحة شوية (bed).' },
  æ: { lips: 'spread', tongue: 'low', jaw: 0.8, voice: true, ar: 'ما فيش في العربي', tip: 'افتح فكك واجد وابتسم: بين "إ" و"آ" (cat, bad).' },
  ʌ: { lips: 'open', tongue: 'mid', jaw: 0.5, voice: true, ar: 'فتحة قصيرة', tip: 'فتحة قصيرة مرتاحة من وسط الفم: "أَ" (cup, but).' },
  ɑ: { lips: 'open', tongue: 'low', jaw: 0.85, voice: true, ar: 'آ من ورا', tip: 'افتح فمك واجد ونزّل لسانك: "آ" عميقة (father, hot).' },
  ɔ: { lips: 'round', tongue: 'low', jaw: 0.65, voice: true, ar: 'أُو مفتوحة', tip: 'افتح فمك ودوّر شفايفك شوية (thought, walk).' },
  ə: { lips: 'open', tongue: 'mid', jaw: 0.35, voice: true, ar: 'نص حركة', tip: 'أضعف صوت في الإنجليزي: "أ" سريعة مرتاحة بدون أي جهد (about, the).' },
  ɜ: { lips: 'open', tongue: 'mid', jaw: 0.35, voice: true, ar: 'ما فيش في العربي', tip: 'مثل ə لكن أطول ومشدود شوية (bird, work).' },
  u: { lips: 'round', tongue: 'highBack', jaw: 0.1, voice: true, ar: 'و طويلة', tip: 'دوّر شفايفك وامدد: "أوو" (food).' },
  ʊ: { lips: 'round', tongue: 'highBack', jaw: 0.25, voice: true, ar: 'ضمة قصيرة', tip: 'ضمة قصيرة مرتاحة (good, book).' },
  eɪ: { lips: 'spread', tongue: 'mid', jaw: 0.4, voice: true, ar: 'إي', tip: 'تبدا "إ" وتنتهي "ي": "إيْ" (day, make).' },
  oʊ: { lips: 'round', tongue: 'highBack', jaw: 0.4, voice: true, ar: 'أو', tip: 'تبدا "أ" وتدوّر شفايفك لـ"و": "أوْ" (go, home).' },
  aɪ: { lips: 'open', tongue: 'low', jaw: 0.75, voice: true, ar: 'آي', tip: '"آي" (my, time).' },
  aʊ: { lips: 'open', tongue: 'low', jaw: 0.75, voice: true, ar: 'آو', tip: '"آو" (now, house).' },
}
