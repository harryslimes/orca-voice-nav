// "Go back", "go forward" and how many places: taken from the words, never from the model. The model
// was often unsure of "back" (it also names Orca's own worktree history), and a turn it could not
// answer said "I couldn't find that". Pure: the worker walks the history (history.ts).
//
//   "go back", "back", "back again"             one place back
//   "go back twice", "back two steps", "go back 3 times"   that many places back
//   "two steps back", "2 steps back"            the same, said the other way
//   "go forward", "forward two steps"           the same, forwards
//   "go back to where I was before", "previous place"   one place back (the older phrasing)

export type HistoryCommand = { dir: 'back' | 'forward'; steps: number }
/** The option ids a history command answers with (the back option is BACK_ID, history.ts). */
export const FORWARD_ID = 'nav:forward'

/** The most places one command walks: a longer count is a mistake, and is not guessed at. */
export const MAX_STEPS = 10

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, once: 1, twice: 2, thrice: 3 }
const UNITS = '(?:steps?|times?|places?|screens?)'
const VERBS = '(?:go|navigate|take me|bring me|jump|step|head)'

/** Lowercase, punctuation and the usual fillers out, spaces collapsed. */
function plainWords(utterance: string): string {
  return utterance
    .toLowerCase()
    .replace(/[.,!?;:"]+/g, ' ')
    .replace(/\b(?:um+|uh+|okay|ok|hey|orca|please|now|just|so)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** A count as words or digits: "two", "twice", "3". Null for anything else. */
export function countOf(word: string | undefined): number | null {
  if (word === undefined) return 1
  if (/^\d{1,2}$/.test(word)) return Number(word)
  return NUMBERS[word] ?? null
}

const LEGACY_BACK = new RegExp(
  `^(?:${VERBS} )?back(?: again| one more| once more)?(?: to where i was(?: before)?| to the (?:last|previous) (?:place|one|screen))?$|^(?:go to )?(?:the )?previous (?:place|screen|location)$|^go back to where i was(?: before)?$`
)
/** "back", "go back twice", "back two steps", "forward 3 times": the direction, then an optional count and unit. */
const DIRECTION_FIRST = new RegExp(`^(?:${VERBS} )?(back|forward)(?: (\\S+))?(?: ${UNITS})?$`)
/** "two steps back", "2 times forward": the count, the unit, then the direction. */
const COUNT_FIRST = new RegExp(`^(?:${VERBS} )?(\\S+)(?: ${UNITS})? (back|forward)$`)

/** The history command an utterance is, or null when it is not one (a place to go to, a question, ...). */
export function historyCommand(utterance: string): HistoryCommand | null {
  const t = plainWords(utterance).replace(/ (?:again|one more|once more)$/, '')
  if (!t) return null
  if (LEGACY_BACK.test(t)) return { dir: 'back', steps: 1 }
  const first = DIRECTION_FIRST.exec(t)
  if (first) return withSteps(first[1] as 'back' | 'forward', countOf(first[2]))
  const second = COUNT_FIRST.exec(t)
  if (second) return withSteps(second[2] as 'back' | 'forward', countOf(second[1]))
  return null
}

function withSteps(dir: 'back' | 'forward', steps: number | null): HistoryCommand | null {
  return steps !== null && steps >= 1 && steps <= MAX_STEPS ? { dir, steps } : null
}
