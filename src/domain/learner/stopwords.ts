// Function words: the glue of English. You meet them in every line, so they say nothing about what you know,
// and drilling them in review wastes your time (ADR-007). They never enter the word memory or the review queue.

const LIST = `a an the this that these those
i me my mine myself you your yours yourself he him his himself she her hers herself it its itself
we us our ours ourselves they them their theirs themselves
am is are was were be been being have has had having do does did doing done
will would shall should can could may might must
'm 're 's 've 'd 'll i'm you're he's she's it's we're they're i've you've we've they've i'd you'd he'd she'd we'd they'd
i'll you'll he'll she'll we'll they'll isn't aren't wasn't weren't don't doesn't didn't won't wouldn't can't couldn't
shouldn't haven't hasn't hadn't mustn't let's that's there's what's who's
and but or nor so yet if then than because as while though although
of to in on at by for with from up down out off over under into onto about after before
not no yes there here what which who whom whose when where why how
all any both each few more most other some such only own same too very just
oh ok okay`

export const STOPWORDS: ReadonlySet<string> = new Set(LIST.split(/\s+/).filter(Boolean))

/** A function word (case-insensitive; curly apostrophes count). */
export const isStopword = (w: string) => STOPWORDS.has(w.toLowerCase().replace(/[’‘]/g, "'"))

/** The content words only, in order, without repeats. */
export const contentWords = (words: string[]) => [...new Set(words.filter(w => w && !isStopword(w)))]
