import type { Skill } from '../domain/learner/mastery'
import type { MistakeKind } from '../domain/learner/mistakes'

export const SKILL_AR: Record<Skill, { name: string; hint: string }> = {
  pron: { name: 'النطق', hint: 'أصوات الحروف كما يسمعها الموديل على جهازك' },
  fluency: { name: 'الطلاقة', hint: 'السرعة، الحشو (um)، التوقف، طول جملك' },
  lexis: { name: 'المفردات', hint: 'الكلمة المناسبة، الـcollocations، الأسلوب' },
  grammar: { name: 'القواعد', hint: 'الأخطاء لكل 100 كلمة تقولها' },
}
export const KIND_AR: Record<MistakeKind, string> = {
  grammar: 'قواعد', word: 'كلمة غلط', collocation: 'كلمات ما تمشيش مع بعض', calque: 'ترجمة حرفية من العربي', phrasing: 'صياغة مش طبيعية', pronunciation: 'نطق',
}
export const SOURCE_AR: Record<string, string> = { diagnostic: 'اختبار المستوى', calls: 'المكالمات', reading: 'القراءة', phrases: 'العبارات اللي تستعملها', range: 'مستوى الكلمات اللي تقولها', structures: 'التراكيب اللي تستعملها',
  accuracy: 'جملك الصحيحة', runs: 'الحكي المتواصل' }
