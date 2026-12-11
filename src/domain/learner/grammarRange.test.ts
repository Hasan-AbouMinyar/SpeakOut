import { describe, expect, it } from 'vitest'
import { grammarProfile, nextStructure, STRUCTURES } from './grammarRange'

const ids = (s: string) => grammarProfile([s]).hits.map(h => h.id)

describe('grammar structures: found where they are', () => {
  const cases: [string, string][] = [
    ["I'll call you tomorrow.", 'will'],
    ["We're going to visit my uncle next week.", 'goingTo'],
    ["I've worked here for two years.", 'presPerf'],
    ['I was driving home when you called.', 'pastProg'],
    ['Tripoli is bigger than Misrata.', 'compare'],
    ["It's the most beautiful place I know.", 'superl'],
    ["If it rains, we'll stay at home.", 'ifWill'],
    ['I have a friend who lives in London.', 'relative'],
    ["I don't know where he lives.", 'indirectQ'],
    ["I'm thinking about changing my job.", 'gerundPrep'],
    ['My boss let me leave early.', 'makeLet'],
    ['I have to finish this report today.', 'haveTo'],
    ['The bridge was built in 1960.', 'passive'],
    ['When I arrived, the meeting had already started.', 'pastPerf'],
    ['I used to play football every day.', 'usedTo'],
    ['If I had more time, I would learn to cook.', 'cond2'],
    ['I wish I had more time.', 'wish'],
    ['Although it was late, we kept working.', 'although'],
    ['I left early so that I could catch the bus.', 'soThat'],
    ['It was so hot that we stayed inside.', 'soAdjThat'],
    ["He's old enough to drive.", 'tooEnough'],
    ['She told me she was busy.', 'reported'],
    ['I really enjoy meeting new people.', 'verbIng'],
    ['He must be tired after that trip.', 'deduction'],
    ['This problem can be solved quickly.', 'modalPassive'],
    ["I'd rather stay home tonight.", 'rather'],
    ["I've been learning English for a year.", 'presPerfProg'],
    ['I should have called you earlier.', 'modalPerf'],
    ["This time tomorrow I'll be flying to Istanbul.", 'futProg'],
    ['I had my car repaired yesterday.', 'causative'],
    ['Despite the traffic, we arrived on time.', 'despite'],
    ['I moved to the city in order to find work.', 'inOrderTo'],
    ['The more you practise, the easier it gets.', 'theMore'],
    ["I'm not sure whether he'll come.", 'whether'],
    ['What I really need is a break.', 'cleft'],
    ['If I had known, I would have helped you.', 'cond3'],
    ['Not only was it cheap, but it was also fast.', 'inversion'],
  ]
  it.each(cases)('%s → %s', (s, id) => expect(ids(s)).toContain(id))

  it('Arabic names carry no Latin letters (the English form is its own field)', () => {
    for (const st of STRUCTURES) { expect(st.ar, st.id).not.toMatch(/[A-Za-z]/); expect(st.form, st.id).toMatch(/[a-z]/) }
  })

  it('every structure has an example that it finds itself', () => {
    for (const st of STRUCTURES) expect(ids(st.example), st.id).toContain(st.id)
  })
})

describe('grammar structures: no false alarms on look-alikes', () => {
  const none: [string, string][] = [
    ['It was interesting and the film was boring.', 'pastProg'],
    ['I was tired and I was interested in the job.', 'passive'],
    ['I am used to working at night.', 'usedTo'],
    ['I have a car and I have to go.', 'presPerf'],
    ["We're going to the beach.", 'goingTo'],
    ['Who lives here? Which one is yours?', 'relative'],
    ['If you want, we can go.', 'cond2'],
    ['I had a good morning.', 'pastPerf'],
  ]
  it.each(none)('%s ↛ %s', (s, id) => expect(ids(s)).not.toContain(id))
})

describe('grammar range', () => {
  const words = (s: string, n: number) => Array.from({ length: n }, () => s).join(' ')

  it('needs enough speech before it says anything', () => {
    expect(grammarProfile(["I've been learning English for a year."]).value).toBeNull()
  })

  it('more advanced structures give a higher range', () => {
    const simple = grammarProfile([words('I go to work and I like my job.', 6), "I'll call you. It is bigger than mine."]).value!
    const rich = grammarProfile([words('I go to work and I like my job.', 6), "I've been learning for a year. I should have started earlier. Despite the cost, it was worth it."]).value!
    expect(simple).toBeGreaterThan(1); expect(simple).toBeLessThan(2)
    expect(rich).toBeGreaterThan(3); expect(rich).toBeLessThan(4)
  })

  it('suggests a structure at your top level or one above that you did not use', () => {
    const p = grammarProfile(["I'll call you. It is bigger than mine."])
    expect(p.next).not.toBeNull()
    expect(p.hits.map(h => h.id)).not.toContain(p.next!.id)
    expect(p.next!.level).toBeGreaterThanOrEqual(1)
    expect(p.next!.level).toBeLessThanOrEqual(2)
    expect(nextStructure([])!.level).toBe(1)
  })
})
