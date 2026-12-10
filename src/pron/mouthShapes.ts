// The Sounds lane's data: the English sounds Arabic speakers find hardest, keyed by IPA.
// Each entry has the side-view articulation (shared with articulation.ts), a front view of the lips/teeth/tongue,
// an example word, the usual Arabic-speaker slip, and one short tip in simple Libyan-friendly Arabic.
// Contrasts are ordered by functional load (Munro & Derwing 2006; Brown 1991): high-load pairs first.
import { ARTICULATION, type Articulation } from './articulation'

/** Front view of the mouth. w/h are 0–1 of the lip opening; teeth = what shows; tongueOut = tip visible between the teeth. */
export type FrontView = { w: number; h: number; round: boolean; teeth: 'none' | 'top' | 'both' | 'bite'; tongueOut: boolean }

export type MouthShape = {
  ipa: string
  word: string // example word (English, shown LTR)
  slip: string // what Arabic speakers usually do instead (Arabic)
  tip: string // one short tip (Arabic)
  seq?: string[] // clusters: the sounds in order, animated one after another
}

// Sounds articulation.ts doesn't have yet (British short e and short o).
const EXTRA: Record<string, Articulation> = {
  e: { lips: 'open', tongue: 'mid', jaw: 0.4, voice: true, ar: 'إِ مفتوحة', tip: 'مثل "إ" مفتوحة شوية (bed, pen).' },
  ɒ: { lips: 'round', tongue: 'low', jaw: 0.8, voice: true, ar: 'أُ مفتوحة', tip: 'افتح فمك واجد ودوّر شفايفك شوية: "أُ" قصيرة (hot, dog).' },
}

/** Side-view articulation for any IPA we know (articulation.ts first, then the extras). */
export function articulationFor(ipa: string): Articulation | undefined {
  return ARTICULATION[ipa] ?? EXTRA[ipa]
}

/** Derive the front view from the side-view articulation, so the two drawings never disagree. */
export function frontView(a: Articulation): FrontView {
  const round = a.lips === 'round'
  if (a.lips === 'closed') return { w: 0.62, h: 0, round: false, teeth: 'none', tongueOut: false }
  if (a.lips === 'bite') return { w: 0.66, h: 0.14, round: false, teeth: 'bite', tongueOut: false }
  const w = round ? 0.32 + a.jaw * 0.2 : a.lips === 'spread' ? 0.86 : 0.66
  const h = Math.min(1, 0.12 + a.jaw * (round ? 0.7 : 0.9))
  const teeth: FrontView['teeth'] = a.jaw <= 0.2 || a.lips === 'spread' ? 'both' : 'top'
  return { w, h, round, teeth, tongueOut: a.tongue === 'teeth' }
}

export const MOUTH_SHAPES: Record<string, MouthShape> = {
  p: { ipa: 'p', word: 'pin', slip: 'تطلع ب', tip: 'سكّر شفايفك وافتحها بنفخة هوا قوية، وحنجرتك ساكتة. جرّب ورقة قدام فمك: لازم تتحرك.' },
  b: { ipa: 'b', word: 'bin', slip: 'عادي', tip: 'مثل الباء: شفايف مسكّرة والحنجرة تهتز، بدون نفخة.' },
  f: { ipa: 'f', word: 'fan', slip: 'عادي', tip: 'سنونك الفوق على شفتك التحت، وهوا بدون صوت.' },
  v: { ipa: 'v', word: 'van', slip: 'تطلع ف', tip: 'نفس وضع f، لكن حنجرتك تهتز. حط إيدك على رقبتك وحس بالرجفة.' },
  θ: { ipa: 'θ', word: 'think', slip: 'تطلع ت أو س', tip: 'طلّع طرف لسانك شوية بين سنونك ونفّخ بدون صوت، مثل الثاء.' },
  ð: { ipa: 'ð', word: 'this', slip: 'تطلع د أو ز', tip: 'طرف لسانك بين سنونك والحنجرة تهتز، مثل الذال.' },
  ɪ: { ipa: 'ɪ', word: 'ship', slip: 'تطلع ي طويلة (sheep)', tip: 'كسرة قصيرة ومرتاحة. لا تبتسم ولا تمدّها.' },
  e: { ipa: 'e', word: 'bed', slip: 'تقرب من ɪ أو æ', tip: '"إ" مفتوحة شوية، الفك ينزل نص نزلة.' },
  æ: { ipa: 'æ', word: 'cat', slip: 'تطلع e (bed)', tip: 'افتح فكك واجد وابتسم شوية: بين "إ" و"آ".' },
  ʌ: { ipa: 'ʌ', word: 'cup', slip: 'تطلع ɒ أو آ', tip: 'فتحة قصيرة من وسط الفم، الشفايف مرتاحة مش مدوّرة.' },
  ɒ: { ipa: 'ɒ', word: 'hot', slip: 'تطلع ʌ أو أو', tip: 'افتح فمك واجد ودوّر شفايفك شوية: "أُ" قصيرة.' },
  ə: { ipa: 'ə', word: 'about', slip: 'تنطق الحرف كامل كيف مكتوب', tip: 'أضعف صوت: "أ" سريعة مرتاحة بدون أي جهد. الحرف المكتوب ما يهمّش.' },
  r: { ipa: 'r', word: 'red', slip: 'ر مرجرجة', tip: 'لسانك ما يلمس شي ولا يرجف: ارفعه ورجّعه لورا شوية، ودوّر شفايفك.' },
  w: { ipa: 'w', word: 'west', slip: 'تطلع v', tip: 'دوّر شفايفك صغيرة "وو". سنونك ما يلمسوش شفتك.' },
  tʃ: { ipa: 'tʃ', word: 'chip', slip: 'تطلع ش', tip: 'ت وبعدها ش بسرعة في نفَس واحد: "تش". فيه ضربة في البداية.' },
  ʃ: { ipa: 'ʃ', word: 'ship', slip: 'تطلع تش', tip: 'مثل الشين، شفايف مدوّرة لقدّام، والهوا يمشي بدون ضربة.' },
  ŋ: { ipa: 'ŋ', word: 'sing', slip: 'تزيد g في الآخر', tip: 'ورا لسانك على سقف الحلق والهوا من أنفك. ما تنطقش g: sing = سِنْ.' },
  spr: { ipa: 'spr', word: 'spring', slip: 'تزيد حركة: إسبرنق', tip: 'لا تحط "إ" قبلها ولا بين الحروف: s-p-r ورا بعض في نفَس واحد.', seq: ['s', 'p', 'r'] },
  str: { ipa: 'str', word: 'street', slip: 'تزيد حركة: إستريت', tip: 'ابدا بالسين مباشرة: s-t-r لاصقين، بدون "إ" قبلهم.', seq: ['s', 't', 'r'] },
  nts: { ipa: 'nts', word: 'months', slip: 'تحذف حرف من الآخر', tip: 'خلّي الآخر كامل: n-t-s بسرعة، لا تحذف ولا تزيد حركة.', seq: ['n', 't', 's'] },
}

/** Sounds the guide can draw, in teaching order. */
export const FOCUS_SOUNDS = Object.keys(MOUTH_SHAPES)

export type Contrast = { a: string; b: string; load: number; pairs: [string, string][] }

/** Minimal pairs per contrast; load 1–5 (5 = most words told apart by it → teach first). */
export const CONTRASTS: Contrast[] = [
  { a: 'p', b: 'b', load: 5, pairs: [['pin', 'bin'], ['pack', 'back'], ['pear', 'bear'], ['cap', 'cab'], ['pie', 'buy'], ['rope', 'robe']] },
  { a: 'ɪ', b: 'e', load: 5, pairs: [['pin', 'pen'], ['bit', 'bet'], ['sit', 'set'], ['bill', 'bell'], ['did', 'dead']] },
  { a: 'e', b: 'æ', load: 5, pairs: [['bed', 'bad'], ['pen', 'pan'], ['men', 'man'], ['said', 'sad'], ['set', 'sat']] },
  { a: 'æ', b: 'ʌ', load: 4, pairs: [['cat', 'cut'], ['bag', 'bug'], ['hat', 'hut'], ['ran', 'run'], ['cap', 'cup']] },
  { a: 'ʌ', b: 'ɒ', load: 4, pairs: [['cup', 'cop'], ['luck', 'lock'], ['nut', 'not'], ['duck', 'dock'], ['shut', 'shot']] },
  { a: 'f', b: 'v', load: 4, pairs: [['fan', 'van'], ['fine', 'vine'], ['fast', 'vast'], ['leaf', 'leave'], ['ferry', 'very']] },
  { a: 'θ', b: 's', load: 3, pairs: [['think', 'sink'], ['thick', 'sick'], ['path', 'pass'], ['mouth', 'mouse'], ['thumb', 'sum']] },
  { a: 'θ', b: 't', load: 3, pairs: [['three', 'tree'], ['thin', 'tin'], ['bath', 'bat'], ['thank', 'tank'], ['both', 'boat']] },
  { a: 'ð', b: 'd', load: 3, pairs: [['they', 'day'], ['then', 'den'], ['those', 'doze'], ['though', 'dough'], ['breathe', 'breed']] },
  { a: 'tʃ', b: 'ʃ', load: 3, pairs: [['chip', 'ship'], ['chair', 'share'], ['watch', 'wash'], ['cheap', 'sheep'], ['catch', 'cash']] },
  { a: 'w', b: 'v', load: 2, pairs: [['west', 'vest'], ['wet', 'vet'], ['wine', 'vine'], ['wail', 'veil']] },
  { a: 'ŋ', b: 'n', load: 2, pairs: [['sing', 'sin'], ['thing', 'thin'], ['wing', 'win'], ['rang', 'ran'], ['bang', 'ban']] },
]

/** All contrasts that involve this sound, highest load first. */
export const contrastsFor = (ipa: string) => CONTRASTS.filter(c => c.a === ipa || c.b === ipa).sort((x, y) => y.load - x.load)

/** Which sound of a contrast a word stands for, if the word is in one of its pairs. */
export function soundOfWord(word: string): { ipa: string; contrast: Contrast } | null {
  const w = word.trim().toLowerCase()
  for (const c of CONTRASTS) for (const [x, y] of c.pairs) {
    if (x === w) return { ipa: c.a, contrast: c }
    if (y === w) return { ipa: c.b, contrast: c }
  }
  return null
}

/** Everything the guide needs for one IPA key, or null if we can't draw it. */
export function mouthShape(ipa: string) {
  const s = MOUTH_SHAPES[ipa]
  const steps = (s?.seq ?? [ipa]).map(articulationFor)
  if (steps.some(a => !a)) return null
  const arts = steps as Articulation[]
  return { ipa, shape: s ?? null, steps: arts, fronts: arts.map(frontView) }
}
